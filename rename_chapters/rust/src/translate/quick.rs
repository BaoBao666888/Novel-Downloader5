use std::collections::{HashMap, HashSet};
use std::ops::Range;
use std::path::Path;

use serde::Serialize;

use crate::{CoreError, text_encoding::decode_txt_bytes};

use super::{
    quick_rules::{BUILTIN_RULES, Rule, is_number_start},
    simplified::{original_range, simplify, visit_conversion},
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
    pub han_viet_only: bool,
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
            han_viet_only: false,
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

pub fn simplified_chinese(text: &str) -> String {
    simplify(text).into_owned()
}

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
        short: bool,
    ) -> Result<(), CoreError> {
        let hash = hash_bytes(HASH_START, source.as_bytes());
        let new_word = self.get(source, hash).is_none();
        if only_if_missing && !new_word {
            return Ok(());
        }
        if self.arena.len() + source.len() + target.len() + 9 > MAX_ARENA {
            return Err("Bộ từ điển QT vượt dung lượng tra cứu 640 MB.".into());
        }
        let previous = self.entries.get(&hash).copied().unwrap_or(u32::MAX);
        let offset = self.arena.len() as u32;
        self.arena.extend(previous.to_le_bytes());
        self.arena.push(u8::from(short));
        push_word(&mut self.arena, source, target)?;
        self.entries.insert(hash, offset);
        self.initials.extend(source.chars().next());
        self.count += usize::from(new_word);
        Ok(())
    }

    fn get(&self, source: &str, hash: u64) -> Option<&str> {
        let (value, short) = self.get_raw(source, hash)?;
        Some(if short { first_meaning(value) } else { value })
    }

    fn get_raw(&self, source: &str, hash: u64) -> Option<(&str, bool)> {
        let mut offset = *self.entries.get(&hash)?;
        while offset != u32::MAX {
            let bytes = self.arena.get(offset as usize..)?;
            let link = u32::from_le_bytes(bytes.get(..4)?.try_into().ok()?);
            let (word, value, _) = take_word(bytes.get(5..)?)?;
            if word == source {
                return Some((value, bytes[4] != 0));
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
        let target = target.trim();
        let short = short || target.starts_with(MEANING_SEPARATORS);
        let words = match kind {
            WordKind::Name => &mut self.names,
            WordKind::Phrase => &mut self.phrases,
            WordKind::Pronoun => &mut self.pronouns,
            WordKind::HanViet => &mut self.hanviet,
            WordKind::Rule => unreachable!(),
        };
        // An explicitly simplified spelling wins over a converted spelling in the same table.
        words.insert(&simplified, target, simplified.as_ref() != source, short)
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

    pub fn meanings(
        &self,
        term: &str,
        policy: QuickPolicy,
        scope: Option<&Self>,
    ) -> Vec<String> {
        let term = if policy.simplify { simplify(term) } else { term.into() };
        let hash = hash_bytes(HASH_START, term.as_bytes());
        let dictionaries = if policy.personal_first {
            [scope, Some(self)]
        } else {
            [Some(self), scope]
        };
        let mut meanings = Vec::new();
        for dictionary in dictionaries.into_iter().flatten() {
            for words in dictionary.tables(policy.names_first) {
                if let Some((value, _)) = words.get_raw(&term, hash) {
                    for item in value.split(MEANING_SEPARATORS).map(str::trim) {
                        if !item.is_empty() && !meanings.iter().any(|old| old == item) {
                            meanings.push(item.to_owned());
                            if meanings.len() == 16 {
                                return meanings;
                            }
                        }
                    }
                }
            }
        }
        meanings
    }

    pub fn translate_scoped(
        &self,
        text: &str,
        policy: QuickPolicy,
        scope: Option<&Self>,
    ) -> Result<String, CoreError> {
        self.render(text, policy, scope, true, None)
    }

    pub fn translate_with_segments(
        &self,
        text: &str,
        policy: QuickPolicy,
        scope: Option<&Self>,
        first_capitalize: bool,
        person_name: bool,
    ) -> Result<(String, Vec<QuickSegment>), CoreError> {
        let mut trace = Vec::new();
        let normalized = if text.contains('\r') {
            std::borrow::Cow::Owned(text.replace("\r\n", "\n").replace('\r', "\n"))
        } else {
            std::borrow::Cow::Borrowed(text)
        };
        let translated = self.render(&normalized, policy, scope, first_capitalize, Some(&mut trace))?;
        let translated = if person_name {
            capitalize_name(&translated)
        } else {
            translated
        };
        let mut original = Vec::new();
        let mut offset = 0;
        let mut input = text.chars().peekable();
        for (byte, _) in normalized.char_indices() {
            original.push((byte, offset));
            let Some(ch) = input.next() else { break; };
            offset += ch.len_utf16();
            if ch == '\r' && input.peek() == Some(&'\n') {
                input.next();
                offset += 1;
            }
        }
        original.push((normalized.len(), offset));
        let mut origins = Vec::new();
        if policy.simplify {
            let mut converted = 0;
            visit_conversion(&normalized, |start, source, replacement| {
                let end = converted + replacement.len();
                if source.chars().count() == replacement.chars().count() {
                    origins.extend(source.char_indices().zip(replacement.char_indices()).map(
                        |((from, ch), (to, piece))| (converted + to, converted + to + piece.len_utf8(), start + from, start + from + ch.len_utf8()),
                    ));
                } else {
                    origins.push((converted, end, start, start + source.len()));
                }
                converted = end;
            });
        }
        let source_index = |byte| original.binary_search_by_key(&byte, |&(pos, _)| pos).ok().map(|i| original[i].1);
        let mut target = Vec::new();
        let mut offset = 0;
        for ch in translated.chars() {
            let end = offset + ch.len_utf16();
            if significant(ch) {
                target.push((offset, end));
            }
            offset = end;
        }
        if trace.last().map_or(0, |part| part.target.end) != target.len() {
            return Ok((translated, Vec::new()));
        }
        let segments = trace.into_iter().filter_map(|part| {
            let (from, to) = if policy.simplify {
                let first = origins.partition_point(|&(_, end, _, _)| end <= part.source.start);
                let end = origins.partition_point(|&(start, _, _, _)| start < part.source.end);
                (origins.get(first)?.2, origins.get(end.checked_sub(1)?)?.3)
            } else {
                (part.source.start, part.source.end)
            };
            let src_start = source_index(from)?;
            let trans_start = target[part.target.start].0;
            Some(QuickSegment {
                src_start,
                src_len: source_index(to)? - src_start,
                trans_start,
                trans_len: target[part.target.end - 1].1 - trans_start,
                kind: part.kind,
            })
        }).collect();
        Ok((translated, segments))
    }

    pub fn selection_match(
        &self,
        paragraph: &str,
        displayed: &str,
        range: Range<usize>,
        policy: QuickPolicy,
        scope: Option<&Self>,
    ) -> Result<Option<QuickSelection>, CoreError> {
        let characters: Vec<_> = displayed.chars().collect();
        let marks: Vec<_> = characters
            .iter()
            .copied()
            .enumerate()
            .filter_map(|(index, ch)| significant(ch).then_some(index))
            .collect();
        let mut start = marks.partition_point(|&index| index < range.start);
        let mut end = marks.partition_point(|&index| index < range.end);
        if start == end {
            return Ok(None);
        }
        // A mouse drag may start or end in the middle of a Vietnamese syllable.
        // Expand to its word boundary before choosing the smallest dictionary range.
        let letters = |left: usize, right: usize| {
            marks[left] + 1 == marks[right]
                && [characters[marks[left]], characters[marks[right]]].into_iter().all(|ch| {
                    !matches!(ch as u32, 0x3400..=0x9fff | 0xf900..=0xfaff | 0x20000..=0x323af)
                })
        };
        while start > 0 && letters(start - 1, start) {
            start -= 1;
        }
        while end < marks.len() && letters(end - 1, end) {
            end += 1;
        }
        let mut trace = Vec::new();
        let translated = self.render(paragraph, policy, scope, true, Some(&mut trace))?;
        if key(&translated) != key(displayed)
            || trace.last().map_or(0, |part| part.target.end) != marks.len()
        {
            return Ok(None);
        }
        let mut covered = trace
            .iter()
            .filter(|part| part.target.start < end && part.target.end > start);
        let Some(first) = covered.next() else {
            return Ok(None);
        };
        let last = covered.next_back().unwrap_or(first);
        let normalized = super::text::normalize_newlines(paragraph);
        let working = if policy.simplify {
            simplify(&normalized)
        } else {
            normalized.as_str().into()
        };
        let mut source = first.source.start..last.source.end;
        let mut target = first.target.start..last.target.end;
        // Refine either end only if its parts agree with the full dictionary meaning.
        let left = start..end.min(first.target.end);
        if left != first.target
            && let Some(part) = self.narrow_match(
                &working[first.source.clone()],
                displayed,
                &marks,
                first.target.clone(),
                left.clone(),
                policy,
                scope,
            )?
        {
            source.start = first.source.start + part.start;
            target.start = left.start;
            if std::ptr::eq(first, last) {
                source.end = first.source.start + part.end;
                target.end = left.end;
            }
        }
        let right = start.max(last.target.start)..end;
        if !std::ptr::eq(first, last)
            && right != last.target
            && let Some(part) = self.narrow_match(
                &working[last.source.clone()],
                displayed,
                &marks,
                last.target.clone(),
                right.clone(),
                policy,
                scope,
            )?
        {
            source.end = last.source.start + part.end;
            target.end = right.end;
        }
        let source = if policy.simplify {
            original_range(&normalized, source)
        } else {
            Some(source)
        };
        let Some(source) = source else {
            return Ok(None);
        };
        let leading = normalized[..source.start].chars().count();
        let trailing = normalized[..source.end].chars().count();
        if trailing - leading > 80 {
            return Ok(None);
        }
        Ok(Some(QuickSelection {
            source_start: leading,
            source_end: trailing,
            target_start: marks[target.start],
            target_end: marks[target.end - 1] + 1,
        }))
    }

    #[allow(clippy::too_many_arguments)]
    fn narrow_match(
        &self,
        original: &str,
        displayed: &str,
        marks: &[usize],
        bounds: Range<usize>,
        selection: Range<usize>,
        policy: QuickPolicy,
        scope: Option<&Self>,
    ) -> Result<Option<Range<usize>>, CoreError> {
        let mut offsets: Vec<_> = original.char_indices().map(|(offset, _)| offset).collect();
        if offsets.len() < 2 || offsets.len() > 16 {
            return Ok(None);
        }
        offsets.push(original.len());
        let term = key(displayed);
        let target: Vec<_> = term.chars().collect();
        if target.len() != marks.len() {
            return Ok(None);
        }
        let expected = |range: Range<usize>| target[range].iter().collect::<String>();
        let before = expected(bounds.start..selection.start);
        let chosen = expected(selection.clone());
        let after = expected(selection.end..bounds.end);
        let compare = |text: &str| {
            self.translate_scoped(
                text,
                QuickPolicy {
                    use_rules: false,
                    ..policy
                },
                scope,
            )
            .map(|result| key(&result))
        };
        for size in 1..offsets.len() - 1 {
            for parts in offsets.windows(size + 1) {
                let start = parts[0];
                let end = parts[size];
                if compare(&original[start..end])? == chosen
                    && compare(&original[..start])? == before
                    && compare(&original[end..])? == after
                {
                    return Ok(Some(start..end));
                }
            }
        }
        Ok(None)
    }

    fn render(
        &self,
        text: &str,
        policy: QuickPolicy,
        scope: Option<&Self>,
        first_capitalize: bool,
        trace: Option<&mut Vec<TracePart>>,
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
            if policy.han_viet_only && i != 3 {
                return [None, None];
            }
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
            source_base: input.as_ptr() as usize,
            significant_len: 0,
            trace,
        };
        let matches = Matcher {
            tables,
            kinds: if policy.names_first { [2, 1, 4, 3] } else { [1, 2, 4, 3] },
            max_phrase: policy.max_phrase.clamp(1, 80),
        };
        let rules = if policy.personal_first {
            [scope, Some(self)]
        } else {
            [Some(self), scope]
        };
        let use_rules = policy.use_rules && !policy.han_viet_only;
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
                            use_rules.then_some(rules),
                        )?;
                        start = end;
                    }
                }
            }
            let fragment = &line[start..];
            if let Some(paragraph) = fragment.strip_suffix('\n') {
                matches.render(paragraph, &mut render, use_rules.then_some(rules))?;
                render.raw(&fragment[paragraph.len()..])?;
            } else {
                matches.render(fragment, &mut render, use_rules.then_some(rules))?;
            }
        }
        Ok(super::text::normalize_qt_display_text(&render.text, first_capitalize))
    }
}

type WordTables<'a> = [[Option<&'a Words>; 2]; 4];

struct Matcher<'a> {
    kinds: [u8; 4],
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
                output.emit(&text[start..end], &value, 5)?;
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
            output.emit(&text[start..end], value, self.kinds[self.tables.len() - tables.len()])?;
            text = &text[end..];
        }
        self.words(text, output, next)
    }
}

type WordTablesPart<'a> = [[Option<&'a Words>; 2]];

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct QuickSelection {
    pub source_start: usize,
    pub source_end: usize,
    pub target_start: usize,
    pub target_end: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickSegment {
    src_start: usize,
    src_len: usize,
    trans_start: usize,
    trans_len: usize,
    #[serde(rename = "type")]
    kind: u8,
}

fn capitalize_name(text: &str) -> String {
    let mut start = true;
    let mut result = String::with_capacity(text.len());
    for ch in text.chars() {
        if start && ch.is_alphabetic() {
            result.extend(ch.to_uppercase());
            start = false;
        } else {
            result.push(ch);
            start = ch.is_whitespace() || ch == '-';
        }
    }
    result
}

struct TracePart {
    kind: u8,
    source: Range<usize>,
    target: Range<usize>,
}

fn significant(ch: char) -> bool {
    ch.is_alphanumeric() || ('\u{0300}'..='\u{036f}').contains(&ch)
}

fn key(text: &str) -> String {
    text.chars()
        .filter(|&ch| significant(ch))
        .flat_map(char::to_lowercase)
        .collect()
}

struct Output<'a> {
    text: String,
    translated: bool,
    source_base: usize,
    significant_len: usize,
    trace: Option<&'a mut Vec<TracePart>>,
}

impl Output<'_> {
    fn check_size(&self) -> Result<(), CoreError> {
        if self.text.len() > MAX_OUTPUT_BYTES {
            return Err("Bản dịch QT vượt quá dung lượng cho phép.".into());
        }
        Ok(())
    }

    fn record(&mut self, original: &str, piece: &str, kind: u8) {
        if let Some(trace) = self.trace.as_mut() {
            let length = piece.chars().filter(|&ch| significant(ch)).count();
            if length == 0 {
                return;
            }
            let source = original.as_ptr() as usize - self.source_base;
            let start = self.significant_len;
            self.significant_len += length;
            trace.push(TracePart {
                kind,
                source: source..source + original.len(),
                target: start..self.significant_len,
            });
        }
    }

    fn emit(&mut self, original: &str, piece: &str, kind: u8) -> Result<(), CoreError> {
        self.record(original, piece, kind);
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
        if self.trace.is_some() {
            for (offset, ch) in piece.char_indices() {
                let text = &piece[offset..offset + ch.len_utf8()];
                self.record(text, text, 0);
            }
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
    fn qt_bridge_segments_follow_javascript_utf16_offsets() {
        let mut dictionary = QuickDictionary::default();
        dictionary.add_entry(WordKind::Name, "张三", "Trương Tam", false, false).unwrap();
        dictionary.add_entry(WordKind::Phrase, "你好", "xin chào", false, false).unwrap();
        let source = "  🌙\r\n張三，你好！";
        let (translated, segments) = dictionary.translate_with_segments(
            source, QuickPolicy::default(), None, false, false,
        ).unwrap();
        let name = segments.iter().find(|segment| segment.kind == 2).unwrap();
        assert_eq!(name.src_start, 6);
        assert_eq!(name.src_len, 2);
        let result = translated.encode_utf16().collect::<Vec<_>>();
        assert_eq!(String::from_utf16(&result[name.trans_start..name.trans_start + name.trans_len]).unwrap(), "Trương Tam");
        assert!(segments.iter().any(|segment| segment.kind == 1));
        assert!(dictionary.translate_with_segments("你好", QuickPolicy::default(), None, false, false).unwrap().0.starts_with("xin"));
    }

    #[test]
    fn han_viet_only_uses_readings_and_keeps_qt_punctuation() {
        let mut common = QuickDictionary::default();
        let mut personal = QuickDictionary::default();
        common
            .add_entry(WordKind::Phrase, "你好", "chào", false, false)
            .unwrap();
        common
            .add_entry(WordKind::HanViet, "你", "nhĩ", false, false)
            .unwrap();
        common
            .add_entry(WordKind::HanViet, "好", "hảo", false, false)
            .unwrap();
        personal
            .add_entry(WordKind::Name, "你好", "tên riêng", false, false)
            .unwrap();
        let policy = QuickPolicy {
            han_viet_only: true,
            ..QuickPolicy::default()
        };
        assert_eq!(
            common
                .translate_scoped("你好！\n你好。", policy, Some(&personal))
                .unwrap(),
            "Nhĩ hảo!\nNhĩ hảo."
        );
    }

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
    fn selection_uses_position_and_refines_a_composable_han_viet_name() {
        let mut dict = words(WordKind::Phrase, "蕭炎=Tiêu Viêm\n小炎=Tiêu Viêm");
        for (source, target) in [("萧", "tiêu"), ("炎", "viêm")] {
            dict.add_entry(WordKind::HanViet, source, target, true, true)
                .unwrap();
        }
        let policy = QuickPolicy::default();
        let raw = "蕭炎。小炎";
        let shown = "Tiêu Viêm. Tiêu Viêm";
        let first = dict
            .selection_match(raw, shown, 6..8, policy, None)
            .unwrap()
            .unwrap();
        assert_eq!(
            first,
            QuickSelection {
                source_start: 1,
                source_end: 2,
                target_start: 5,
                target_end: 9
            }
        );
        let second = dict
            .selection_match(raw, shown, 11..20, policy, None)
            .unwrap()
            .unwrap();
        assert_eq!(
            second,
            QuickSelection {
                source_start: 3,
                source_end: 5,
                target_start: 11,
                target_end: 20
            }
        );
        let traditional = dict
            .selection_match(raw, shown, 0..4, policy, None)
            .unwrap()
            .unwrap();
        assert_eq!(traditional.source_start..traditional.source_end, 0..1);
    }

    #[test]
    fn selection_tracks_the_chapter_after_a_hidden_line_disappears() {
        let dict = words(
            WordKind::Phrase,
            "廣告=\n密林=Rừng rậm\n少年=Thiếu niên",
        );
        let policy = QuickPolicy::default();
        let raw = "廣告\n密林。\n少年。";
        let shown = dict.translate_scoped(raw, policy, None).unwrap();
        assert!(!shown.starts_with('\n'));
        let selected = dict.selection_match(raw, &shown, 1..6, policy, None).unwrap().unwrap();
        assert_eq!(selected.source_start..selected.source_end, 3..5);
        assert_eq!(selected.target_start..selected.target_end, 0..8);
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
