use std::collections::{HashMap, HashSet};
use std::path::Path;

use crate::{CoreError, text_encoding::decode_txt_bytes};

use super::{
    quick_rules::{BUILTIN_RULES, Rule, is_number_start},
    simplified::simplify,
};

const MAX_DICTIONARY_BYTES: u64 = 384 * 1024 * 1024;
const MAX_OUTPUT_BYTES: usize = 32 * 1024 * 1024;

#[derive(Clone, Copy)]
pub enum WordKind {
    Name,
    Phrase,
    Pronoun,
    HanViet,
    Rule,
}

#[derive(Clone, Copy)]
pub struct QuickPolicy {
    pub names_first: bool,
    pub personal_first: bool,
    pub by_sentence: bool,
    pub simplify: bool,
    pub use_rules: bool,
    pub max_phrase: usize,
}

impl Default for QuickPolicy {
    fn default() -> Self {
        Self {
            names_first: true,
            personal_first: true,
            by_sentence: false,
            simplify: true,
            use_rules: true,
            max_phrase: 12,
        }
    }
}

#[derive(Default)]
pub struct QuickDictionary {
    names: Words,
    phrases: Words,
    pronouns: Words,
    hanviet: Words,
    prefix_rules: HashMap<char, Vec<Rule>>,
    number_rules: Vec<Rule>,
    rule_count: usize,
}

#[derive(Default)]
struct Words {
    entries: HashMap<u64, u32>,
    arena: Vec<u8>,
    count: usize,
    initials: HashSet<char>,
}

pub const MEANING_SEPARATORS: [char; 4] = ['/', '|', '\\', '¦'];

pub fn first_meaning(value: &str) -> &str {
    value
        .split(MEANING_SEPARATORS)
        .next()
        .unwrap_or_default()
        .trim()
}

pub const PACK_LIMIT: usize = 384 * 1024 * 1024;
const MAX_ARENA: usize = 640 * 1024 * 1024;
const HASH_START: u64 = 0xcbf29ce484222325;

fn hash_bytes(seed: u64, bytes: &[u8]) -> u64 {
    bytes.iter().fold(seed, |hash, &value| {
        (hash ^ u64::from(value)).wrapping_mul(0x100000001b3)
    })
}

#[derive(Default)]
pub struct WordPack {
    bytes: Vec<u8>,
    count: usize,
}

fn push_word(bytes: &mut Vec<u8>, word: &str, value: &str) -> Result<(), CoreError> {
    let word_len = u16::try_from(word.len())?;
    let value_len = u16::try_from(value.len())?;
    bytes.extend(word_len.to_le_bytes());
    bytes.extend(value_len.to_le_bytes());
    bytes.extend(word.as_bytes());
    bytes.extend(value.as_bytes());
    Ok(())
}

fn take_word(bytes: &[u8]) -> Option<(&str, &str, &[u8])> {
    let lengths = bytes.get(..4)?;
    let word_len = usize::from(u16::from_le_bytes([lengths[0], lengths[1]]));
    let value_len = usize::from(u16::from_le_bytes([lengths[2], lengths[3]]));
    let (word, rest) = bytes[4..].split_at_checked(word_len)?;
    let (value, rest) = rest.split_at_checked(value_len)?;
    Some((
        std::str::from_utf8(word).ok()?,
        std::str::from_utf8(value).ok()?,
        rest,
    ))
}

impl WordPack {
    pub fn build<'a>(
        entries: impl IntoIterator<Item = (&'a str, &'a str)>,
    ) -> Result<Self, CoreError> {
        let mut pack = Self::default();
        for (word, value) in entries {
            if word.is_empty() || word.len() > 320 || value.len() > 1024 {
                return Err("Từ khóa hoặc nghĩa QT không hợp lệ.".into());
            }
            push_word(&mut pack.bytes, word, value)?;
            pack.count += 1;
            if pack.bytes.len() > PACK_LIMIT {
                return Err("Dữ liệu từ điển sau xử lý vượt 384 MB.".into());
            }
        }
        Ok(pack)
    }

    pub fn encode(&self) -> Vec<u8> {
        let compressed = miniz_oxide::deflate::compress_to_vec_zlib(&self.bytes, 4);
        let (mode, payload) = if compressed.len() < self.bytes.len() {
            (1, compressed.as_slice())
        } else {
            (0, self.bytes.as_slice())
        };
        let mut result = Vec::with_capacity(payload.len() + 9);
        result.extend(b"QTD2");
        result.push(mode);
        result.extend((self.count as u32).to_le_bytes());
        result.extend(payload);
        result
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, CoreError> {
        let bad = || "Tệp từ điển QT đã xử lý bị lỗi.".to_owned();
        let header = bytes.get(..9).ok_or_else(bad)?;
        if !matches!(&header[..4], b"QTD1" | b"QTD2") || bytes.len() > PACK_LIMIT + 9 {
            return Err(bad().into());
        }
        let count = u32::from_le_bytes(header[5..9].try_into()?) as usize;
        if count > PACK_LIMIT / 5 {
            return Err(bad().into());
        }
        let data = match header[4] {
            0 => bytes[9..].to_vec(),
            1 => miniz_oxide::inflate::decompress_to_vec_zlib_with_limit(&bytes[9..], PACK_LIMIT)
                .map_err(|_| bad())?,
            _ => return Err(bad().into()),
        };
        let pack = Self { bytes: data, count };
        let mut left = pack.bytes.as_slice();
        for _ in 0..count {
            let (word, value, tail) = take_word(left).ok_or_else(bad)?;
            if word.is_empty() || word.len() > 320 || value.len() > 1024 {
                return Err(bad().into());
            }
            left = tail;
        }
        if !left.is_empty() {
            return Err(bad().into());
        }
        Ok(pack)
    }

    pub fn count(&self) -> usize {
        self.count
    }

    pub fn entries(&self) -> impl Iterator<Item = (&str, &str)> {
        let mut bytes = self.bytes.as_slice();
        std::iter::from_fn(move || {
            let (word, value, tail) = take_word(bytes)?;
            bytes = tail;
            Some((word, value))
        })
    }
}

pub fn build_pack<'a>(
    previous: &'a WordPack,
    texts: impl IntoIterator<Item = &'a str>,
) -> Result<WordPack, CoreError> {
    let mut words: Vec<_> = previous.entries().collect();
    for text in texts {
        words.extend(parse_entries(text));
    }
    // Stable order retains the last definition across imports, including an empty meaning.
    words.sort_by(|left, right| left.0.cmp(right.0));
    words.dedup_by(|later, earlier| {
        if later.0 == earlier.0 {
            earlier.1 = later.1;
            true
        } else {
            false
        }
    });
    WordPack::build(words)
}

pub fn read_entries(path: &Path) -> Result<String, CoreError> {
    if !path.is_file() || std::fs::metadata(path)?.len() > MAX_DICTIONARY_BYTES {
        return Err("Chọn tệp TXT tối đa 384 MB.".into());
    }
    match String::from_utf8(std::fs::read(path)?) {
        Ok(text) => Ok(text),
        Err(raw) => decode_txt_bytes(raw.as_bytes()).map(|(text, _)| text),
    }
}

pub fn parse_entries(text: &str) -> impl Iterator<Item = (&str, &str)> {
    text.split(['\n', '\r'])
        .filter_map(|line| line.split_once('=').or_else(|| line.split_once('\t')))
        .map(|(source, target)| (source.trim_start_matches('\u{feff}').trim(), target.trim()))
        .filter(|(source, target)| {
            !source.is_empty()
                && !source.starts_with('#')
                && source.chars().count() <= 80
                && target.len() <= 1024
        })
}

impl Words {
    fn insert(
        &mut self,
        source: &str,
        target: &str,
        only_if_missing: bool,
    ) -> Result<(), CoreError> {
        let hash = hash_bytes(HASH_START, source.as_bytes());
        let new_word = self.get(source, hash).is_none();
        if only_if_missing && !new_word {
            return Ok(());
        }
        if self.arena.len() + source.len() + target.len() + 8 > MAX_ARENA {
            return Err("Bộ từ điển QT vượt dung lượng tra cứu 640 MB.".into());
        }
        let previous = self.entries.get(&hash).copied().unwrap_or(u32::MAX);
        let offset = self.arena.len() as u32;
        self.arena.extend(previous.to_le_bytes());
        push_word(&mut self.arena, source, target)?;
        self.entries.insert(hash, offset);
        self.initials.extend(source.chars().next());
        self.count += usize::from(new_word);
        Ok(())
    }

    fn get(&self, source: &str, hash: u64) -> Option<&str> {
        let mut offset = *self.entries.get(&hash)?;
        while offset != u32::MAX {
            let bytes = self.arena.get(offset as usize..)?;
            let link = u32::from_le_bytes(bytes.get(..4)?.try_into().ok()?);
            let (word, value, _) = take_word(bytes.get(4..)?)?;
            if word == source {
                return Some(value);
            }
            offset = link;
        }
        None
    }
}

impl QuickDictionary {
    pub fn add_builtin_rules(&mut self) -> Result<(), CoreError> {
        for (pattern, template) in BUILTIN_RULES {
            self.add_entry(WordKind::Rule, pattern, template, false, false)?;
        }
        Ok(())
    }

    pub fn add_entry(
        &mut self,
        kind: WordKind,
        source: &str,
        target: &str,
        short: bool,
        convert: bool,
    ) -> Result<(), CoreError> {
        let simplified = if convert {
            simplify(source)
        } else {
            source.into()
        };
        if matches!(kind, WordKind::Rule) {
            if let Some(rule) = Rule::parse(&simplified, target) {
                if self.rule_count >= 1024 + BUILTIN_RULES.len() {
                    return Err("Tệp QT có quá nhiều quy tắc.".into());
                }
                if let Some(first) = rule.first() {
                    self.prefix_rules.entry(first).or_default().push(rule);
                } else {
                    self.number_rules.push(rule);
                }
                self.rule_count += 1;
            }
            return Ok(());
        }
        let target = if short || target.trim().starts_with(MEANING_SEPARATORS) {
            first_meaning(target)
        } else {
            target.trim()
        };
        let words = match kind {
            WordKind::Name => &mut self.names,
            WordKind::Phrase => &mut self.phrases,
            WordKind::Pronoun => &mut self.pronouns,
            WordKind::HanViet => &mut self.hanviet,
            WordKind::Rule => unreachable!(),
        };
        // An explicitly simplified spelling wins over a converted spelling in the same table.
        words.insert(&simplified, target, simplified.as_ref() != source)
    }

    pub fn is_empty(&self) -> bool {
        [&self.names, &self.phrases, &self.pronouns, &self.hanviet]
            .iter()
            .all(|words| words.count == 0)
            && self.rule_count == 0
    }

    fn tables(&self, names_first: bool) -> [&Words; 4] {
        let (first, second) = if names_first {
            (&self.names, &self.phrases)
        } else {
            (&self.phrases, &self.names)
        };
        [first, second, &self.pronouns, &self.hanviet]
    }

    fn rules(&self, ch: char) -> impl Iterator<Item = &Rule> {
        self.prefix_rules.get(&ch).into_iter().flatten().chain(
            self.number_rules
                .iter()
                .filter(move |_| is_number_start(ch)),
        )
    }

    pub fn translate_scoped(
        &self,
        text: &str,
        policy: QuickPolicy,
        scope: Option<&Self>,
    ) -> Result<String, CoreError> {
        self.render(text, policy, scope, None)
    }

    /// Find exact dictionary matches within the paragraph that supplied the selection.
    pub fn matching_originals(
        &self,
        paragraph: &str,
        selected: &str,
        policy: QuickPolicy,
        scope: Option<&Self>,
    ) -> Result<Vec<String>, CoreError> {
        let key = |text: &str| {
            text.split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
                .to_lowercase()
        };
        let needle = key(selected);
        let mut trace = Vec::new();
        self.render(paragraph, policy, scope, Some(&mut trace))?;
        let mut candidates = Vec::new();
        for start in 0..trace.len() {
            let mut source = String::new();
            let mut translation = String::new();
            for (original, meaning) in trace.iter().skip(start).take(12) {
                if meaning.trim().is_empty() {
                    break;
                }
                source.push_str(original);
                if !translation.is_empty() {
                    translation.push(' ');
                }
                translation.push_str(meaning);
                if key(&super::text::normalize_qt_display_text(&translation)) == needle
                    && source.chars().count() <= 80
                    && !candidates.contains(&source)
                {
                    candidates.push(source.clone());
                    if candidates.len() == 8 {
                        return Ok(candidates);
                    }
                }
            }
        }
        Ok(candidates)
    }

    fn render(
        &self,
        text: &str,
        policy: QuickPolicy,
        scope: Option<&Self>,
        trace: Option<&mut Vec<(String, String)>>,
    ) -> Result<String, CoreError> {
        let normalized = if text.contains('\r') {
            super::text::normalize_newlines(text).into()
        } else {
            text.into()
        };
        let text: std::borrow::Cow<'_, str> = normalized;
        let input = if policy.simplify {
            simplify(&text)
        } else {
            text.as_ref().into()
        };
        let common = self.tables(policy.names_first);
        let personal = scope.map(|book| book.tables(policy.names_first));
        let tables = std::array::from_fn(|i| {
            let private = personal.as_ref().map(|tables| tables[i]);
            if policy.personal_first {
                [private, Some(common[i])]
            } else {
                [Some(common[i]), private]
            }
        });
        let mut render = Output {
            text: String::with_capacity(input.len()),
            translated: false,
            trace,
        };
        let matches = Matcher {
            tables,
            max_phrase: policy.max_phrase.clamp(1, 80),
        };
        let rules = if policy.personal_first {
            [scope, Some(self)]
        } else {
            [Some(self), scope]
        };
        for line in input.split_inclusive('\n') {
            let mut start = 0;
            if policy.by_sentence {
                for (offset, ch) in line.char_indices() {
                    let end = offset + ch.len_utf8();
                    let decimal = matches!(ch, '.' | '．')
                        && line[..offset].ends_with(|c: char| c.is_ascii_digit())
                        && line[end..].starts_with(|c: char| c.is_ascii_digit());
                    if !decimal
                        && matches!(
                            ch,
                            '。' | '！' | '？' | '.' | '．' | '!' | '?' | ';' | '；' | '…'
                        )
                    {
                        matches.render(
                            &line[start..end],
                            &mut render,
                            policy.use_rules.then_some(rules),
                        )?;
                        start = end;
                    }
                }
            }
            let fragment = &line[start..];
            if let Some(paragraph) = fragment.strip_suffix('\n') {
                matches.render(paragraph, &mut render, policy.use_rules.then_some(rules))?;
                render.raw("\n")?;
            } else {
                matches.render(fragment, &mut render, policy.use_rules.then_some(rules))?;
            }
        }
        Ok(super::text::normalize_qt_display_text(&render.text))
    }
}

type WordTables<'a> = [[Option<&'a Words>; 2]; 4];

struct Matcher<'a> {
    tables: WordTables<'a>,
    max_phrase: usize,
}

impl Matcher<'_> {
    fn render(
        &self,
        mut text: &str,
        output: &mut Output<'_>,
        rules: Option<[Option<&QuickDictionary>; 2]>,
    ) -> Result<(), CoreError> {
        if let Some(rules) = rules {
            while let Some((start, end, value)) = text.char_indices().find_map(|(start, ch)| {
                let mut matching = rules
                    .into_iter()
                    .flatten()
                    .flat_map(|dictionary| dictionary.rules(ch))
                    .peekable();
                matching.peek()?;
                let candidate = &text[start..];
                let limit = candidate
                    .char_indices()
                    .nth(self.max_phrase.max(32))
                    .map_or(candidate.len(), |(end, _)| end);
                let mut found = None;
                for rule in matching {
                    if let Some((len, value)) = rule.translate(&candidate[..limit])
                        && found.as_ref().is_none_or(|(old, _)| len > *old)
                    {
                        found = Some((len, value));
                    }
                }
                found.map(|(len, value)| (start, start + len, value))
            }) {
                self.words(&text[..start], output, &self.tables)?;
                output.emit(&text[start..end], &value)?;
                text = &text[end..];
            }
        }
        self.words(text, output, &self.tables)
    }

    fn words(
        &self,
        mut text: &str,
        output: &mut Output<'_>,
        tables: &WordTablesPart<'_>,
    ) -> Result<(), CoreError> {
        let Some((table, next)) = tables.split_first() else {
            return output.raw(text);
        };
        if table.iter().flatten().all(|words| words.count == 0) {
            return self.words(text, output, next);
        }
        while let Some((start, end, value)) = text.char_indices().find_map(|(start, ch)| {
            if !table
                .iter()
                .flatten()
                .any(|words| words.initials.contains(&ch))
            {
                return None;
            }
            let mut hash = HASH_START;
            let mut best = None;
            for (offset, ch) in text[start..].char_indices().take(self.max_phrase) {
                let end = start + offset + ch.len_utf8();
                hash = hash_bytes(hash, &text.as_bytes()[start + offset..end]);
                if let Some(value) = table
                    .iter()
                    .flatten()
                    .find_map(|words| words.get(&text[start..end], hash))
                {
                    best = Some((start, end, value));
                }
            }
            best
        }) {
            self.words(&text[..start], output, next)?;
            output.emit(&text[start..end], value)?;
            text = &text[end..];
        }
        self.words(text, output, next)
    }
}

type WordTablesPart<'a> = [[Option<&'a Words>; 2]];

struct Output<'a> {
    text: String,
    translated: bool,
    trace: Option<&'a mut Vec<(String, String)>>,
}

impl Output<'_> {
    fn check_size(&self) -> Result<(), CoreError> {
        if self.text.len() > MAX_OUTPUT_BYTES {
            return Err("Bản dịch QT vượt quá dung lượng cho phép.".into());
        }
        Ok(())
    }

    fn emit(&mut self, original: &str, piece: &str) -> Result<(), CoreError> {
        if let Some(trace) = self.trace.as_mut() {
            trace.push((original.to_owned(), piece.to_owned()));
        }
        if !piece.is_empty() {
            if self.translated || self.text.ends_with(|ch: char| ch.is_ascii_alphanumeric()) {
                self.text.push(' ');
            }
            self.text.push_str(piece);
            self.translated = true;
        }
        self.check_size()
    }

    fn raw(&mut self, piece: &str) -> Result<(), CoreError> {
        if !piece.trim().is_empty()
            && let Some(trace) = self.trace.as_mut()
        {
            trace.push((String::new(), String::new()));
        }
        if !piece.is_empty() {
            if self.translated && piece.starts_with(|ch: char| ch.is_ascii_alphanumeric()) {
                self.text.push(' ');
            }
            self.text.push_str(piece);
            self.translated = false;
        }
        self.check_size()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn word_pack_round_trips_and_rejects_damaged_entries() {
        let data = ["你好=chào", "萧炎=Tiêu Viêm", "小{0}=tiểu {0}"].join("\n");
        let pack = WordPack::build(parse_entries(&data)).unwrap();
        let mut encoded = pack.encode();
        let restored = WordPack::decode(&encoded).unwrap();
        assert_eq!(restored.count(), 3);
        assert!(restored.entries().eq(pack.entries()));
        encoded[5] = 4;
        assert!(WordPack::decode(&encoded).is_err());

        let mut compressed = [b"QTD1".as_slice(), &[1, 1, 0, 0, 0]].concat();
        compressed.extend(miniz_oxide::deflate::compress_to_vec_zlib(
            &[1, 0, 1, 0, 0xff, 0xff],
            4,
        ));
        assert!(WordPack::decode(&compressed).is_err());
    }

    #[test]
    #[ignore = "large dictionary import and lookup"]
    fn imports_two_million_phrases_retaining_last_meaning() {
        use std::fmt::Write;
        let mut text = String::new();
        for i in 0..2_000_000 {
            writeln!(text, "字{i:07}=một cụm từ dùng để kiểm tra từ điển lớn").unwrap();
        }
        text.push_str("字1999999=cuối\n字0100000=\n");
        let pack = build_pack(&WordPack::default(), [text.as_str()]).unwrap();
        drop(text);
        assert_eq!(pack.count(), 2_000_000);
        assert!(pack.bytes.len() > 64 << 20);
        let encoded = pack.encode();
        drop(pack);
        let pack = WordPack::decode(&encoded).unwrap();
        let mut dict = QuickDictionary::default();
        for (source, target) in pack.entries() {
            dict.add_entry(WordKind::Phrase, source, target, false, false)
                .unwrap();
        }
        for (key, expected) in [("字0100000", ""), ("字1999999", "cuối")] {
            assert_eq!(
                dict.phrases
                    .get(key, hash_bytes(HASH_START, key.as_bytes())),
                Some(expected)
            );
        }
    }

    #[test]
    fn selection_lists_matching_originals_without_guessing_between_homonyms() {
        let dictionary = words(
            WordKind::Phrase,
            "萧炎=Tiêu Viêm\n小炎=Tiêu Viêm\n少爷=thiếu gia",
        );
        let policy = QuickPolicy {
            use_rules: false,
            ..QuickPolicy::default()
        };
        assert_eq!(
            dictionary
                .matching_originals("萧炎。小炎少爷", "Tiêu Viêm", policy, None)
                .unwrap(),
            ["萧炎", "小炎"]
        );
        assert_eq!(
            dictionary
                .matching_originals("萧炎。小炎少爷", "Tiêu Viêm thiếu gia", policy, None)
                .unwrap(),
            ["小炎少爷"]
        );
        assert!(
            dictionary
                .matching_originals("萧炎", "Viêm", policy, None)
                .unwrap()
                .is_empty()
        );
    }

    fn words(kind: WordKind, entries: &str) -> QuickDictionary {
        let mut dictionary = QuickDictionary::default();
        for (source, target) in parse_entries(entries) {
            dictionary
                .add_entry(kind, source, target, true, true)
                .unwrap();
        }
        dictionary
    }

    #[test]
    fn hidden_meaning_consumes_the_match_and_blocks_alternatives() {
        let mut dictionary = words(
            WordKind::Phrase,
            "你好=xin chào/chào\n的话=|lời nói\n啊=\n吗=¦chăng\n呢=\\nhỉ",
        );
        dictionary
            .add_entry(WordKind::HanViet, "话", "thoại", true, false)
            .unwrap();
        assert_eq!(
            dictionary
                .translate_scoped("你好啊的话吗呢！你好。", QuickPolicy::default(), None)
                .unwrap(),
            "Xin chào! Xin chào.",
        );
        assert_eq!(
            dictionary
                .translate_scoped("的话", QuickPolicy::default(), None)
                .unwrap(),
            ""
        );
        let hidden = WordPack::build(parse_entries("啊=\n")).unwrap();
        let persisted = WordPack::decode(&hidden.encode()).unwrap();
        assert_eq!(persisted.entries().next(), Some(("啊", "")));
        let mut old = WordPack::build(parse_entries("啊=a")).unwrap().encode();
        old[..4].copy_from_slice(b"QTD1");
        assert_eq!(
            WordPack::decode(&old).unwrap().entries().next(),
            Some(("啊", "a"))
        );
    }

    #[test]
    fn kind_precedence_reserves_overlaps_and_scope_controls_equal_words() {
        let mut dictionary = words(WordKind::Name, "萧炎=Tiêu Viêm\n墨画=Mặc Họa");
        dictionary
            .add_entry(WordKind::Phrase, "小萧炎", "tiểu hỏa", true, true)
            .unwrap();
        dictionary
            .add_entry(WordKind::Phrase, "小", "tiểu", true, true)
            .unwrap();
        let private = words(WordKind::Name, "墨画=Họa Mặc");
        let mut policy = QuickPolicy::default();
        assert_eq!(
            dictionary
                .translate_scoped("小萧炎，墨画。", policy, Some(&private))
                .unwrap(),
            "Tiểu Tiêu Viêm, Họa Mặc."
        );
        policy.names_first = false;
        policy.personal_first = false;
        assert_eq!(
            dictionary
                .translate_scoped("小萧炎，墨画。", policy, Some(&private))
                .unwrap(),
            "Tiểu hỏa, Mặc Họa."
        );
        let hidden = words(WordKind::Name, "墨画=");
        policy.personal_first = true;
        assert_eq!(
            dictionary
                .translate_scoped("墨画", policy, Some(&hidden))
                .unwrap(),
            ""
        );
    }

    #[test]
    fn paragraph_mode_and_simplification_are_independent_options() {
        let dictionary = words(
            WordKind::Phrase,
            "你好！再见=chào tạm biệt\n你好=xin chào\n再见=tạm biệt",
        );
        let mut policy = QuickPolicy::default();
        assert_eq!(
            dictionary
                .translate_scoped("你好！再見\n再見", policy, None)
                .unwrap(),
            "Chào tạm biệt\nTạm biệt"
        );
        policy.by_sentence = true;
        assert_eq!(
            dictionary
                .translate_scoped("你好！再見", policy, None)
                .unwrap(),
            "Xin chào! Tạm biệt"
        );
        policy.simplify = false;
        assert!(
            dictionary
                .translate_scoped("你好！再見", policy, None)
                .unwrap()
                .ends_with("再見")
        );
    }

    #[test]
    fn rules_handle_numeric_context_without_replacing_names() {
        let mut dictionary = words(WordKind::Name, "墨画=Mặc Họa");
        dictionary.add_builtin_rules().unwrap();
        dictionary
            .add_entry(WordKind::Rule, "小{0}", "tiểu {0}", false, true)
            .unwrap();
        let mut policy = QuickPolicy::default();
        assert_eq!(
            dictionary
                .translate_scoped(
                    "二〇二六年十一月二十六日。十二元，负三点五公里。第11章。",
                    policy,
                    None
                )
                .unwrap(),
            "Ngày 26 tháng 11 năm 2026. 12 tệ, -3,5 km. Chương 11.",
        );
        assert_eq!(
            dictionary.translate_scoped("小墨画", policy, None).unwrap(),
            "小Mặc Họa"
        );
        policy.use_rules = false;
        assert_eq!(
            dictionary.translate_scoped("十二元", policy, None).unwrap(),
            "十二元"
        );
    }
}
