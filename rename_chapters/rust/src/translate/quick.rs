use std::collections::{HashMap, HashSet};
use std::path::Path;

use crate::{CoreError, text_encoding::read_text_file_auto};

const MAX_DICTIONARY_BYTES: u64 = 48 * 1024 * 1024;
const MAX_ENTRIES: usize = 600_000;
const MAX_OUTPUT_BYTES: usize = 32 * 1024 * 1024;

#[derive(Default)]
pub struct QuickDictionary {
    entries: HashMap<u64, u32>,
    words: Vec<u8>,
    count: usize,
    initials: HashSet<char>,
    prefix_rules: HashMap<char, Vec<QuickRule>>,
    suffix_rules: HashMap<char, Vec<QuickRule>>,
    rule_count: usize,
}

struct QuickRule {
    prefix: String,
    suffix: String,
    pattern: String,
}

const PACK_LIMIT: usize = 64 * 1024 * 1024;
const MAX_ARENA: usize = 192 * 1024 * 1024;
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
            if word.is_empty() || word.len() > 320 || value.is_empty() || value.len() > 1024 {
                return Err("Từ khóa hoặc nghĩa QT không hợp lệ.".into());
            }
            push_word(&mut pack.bytes, word, value)?;
            pack.count += 1;
            if pack.count > MAX_ENTRIES || pack.bytes.len() > PACK_LIMIT {
                return Err("Nhóm QT vượt 600.000 từ khóa hoặc 64 MB.".into());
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
        result.extend(b"QTD1");
        result.push(mode);
        result.extend((self.count as u32).to_le_bytes());
        result.extend(payload);
        result
    }

    pub fn decode(bytes: &[u8]) -> Result<Self, CoreError> {
        let bad = || "Tệp từ điển QT đã xử lý bị lỗi.".to_owned();
        let header = bytes.get(..9).ok_or_else(bad)?;
        if !header.starts_with(b"QTD1") || bytes.len() > PACK_LIMIT + 9 {
            return Err(bad().into());
        }
        let count = u32::from_le_bytes(header[5..9].try_into()?) as usize;
        if count > MAX_ENTRIES {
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
            if word.is_empty() || value.is_empty() || word.len() > 320 || value.len() > 1024 {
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

pub fn read_entries(path: &Path) -> Result<String, CoreError> {
    read_text_file_auto(path, MAX_DICTIONARY_BYTES).map(|(text, _)| text)
}

pub fn parse_entries(text: &str) -> impl Iterator<Item = (&str, &str)> {
    text.lines()
        .filter_map(|line| line.split_once('='))
        .map(|(source, target)| (source.trim_start_matches('\u{feff}').trim(), target.trim()))
        .filter(|(source, target)| {
            !source.is_empty()
                && !source.starts_with('#')
                && source.chars().count() <= 80
                && !target.is_empty()
                && target.len() <= 1024
        })
}

impl QuickDictionary {
    pub fn add_entry(
        &mut self,
        source: &str,
        target: &str,
        short: bool,
        rules: bool,
    ) -> Result<(), CoreError> {
        let target = if short {
            target
                .split('/')
                .map(str::trim)
                .find(|part| !part.is_empty())
                .unwrap_or("")
        } else {
            target
        };
        if target.is_empty() {
            return Ok(());
        }
        if rules && let Some((prefix, suffix)) = source.split_once("{0}") {
            if (!prefix.is_empty() || !suffix.is_empty()) && target.contains("{0}") {
                if self.rule_count >= 1024 {
                    return Err("Tệp QT có quá nhiều mẫu luật nhân.".into());
                }
                let rule = QuickRule {
                    prefix: prefix.into(),
                    suffix: suffix.into(),
                    pattern: target.into(),
                };
                if let Some(first) = prefix.chars().next() {
                    self.prefix_rules.entry(first).or_default().push(rule);
                } else if let Some(last) = suffix.chars().next_back() {
                    self.suffix_rules.entry(last).or_default().push(rule);
                }
                self.rule_count += 1;
            }
            return Ok(());
        }
        let hash = hash_bytes(HASH_START, source.as_bytes());
        let new_word = self.find_word(source, hash).is_none();
        if (new_word && self.count >= MAX_ENTRIES)
            || self.words.len() + source.len() + target.len() + 8 > MAX_ARENA
        {
            return Err("Bộ từ điển QT vượt giới hạn 600.000 từ khóa hoặc bộ nhớ.".into());
        }
        let previous = self.entries.get(&hash).copied().unwrap_or(u32::MAX);
        let offset = self.words.len() as u32;
        self.words.extend(previous.to_le_bytes());
        push_word(&mut self.words, source, target)?;
        self.entries.insert(hash, offset);
        self.initials.extend(source.chars().next());
        if new_word {
            self.count += 1;
        }
        Ok(())
    }

    fn find_word(&self, source: &str, hash: u64) -> Option<&str> {
        let mut offset = *self.entries.get(&hash)?;
        while offset != u32::MAX {
            let bytes = self.words.get(offset as usize..)?;
            let link = u32::from_le_bytes(bytes.get(..4)?.try_into().ok()?);
            let (word, value, _) = take_word(bytes.get(4..)?)?;
            if word == source {
                return Some(value);
            }
            offset = link;
        }
        None
    }

    fn can_match(&self, first: char) -> bool {
        self.initials.contains(&first)
            || self.prefix_rules.contains_key(&first)
            || !self.suffix_rules.is_empty()
                && (super::text::is_cjk_char(first) || first.is_ascii_digit())
    }

    fn rules(&self, first: char, last: char) -> impl Iterator<Item = &QuickRule> {
        self.prefix_rules
            .get(&first)
            .into_iter()
            .flatten()
            .chain(self.suffix_rules.get(&last).into_iter().flatten())
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty() && self.rule_count == 0
    }

    pub fn translate(&self, text: &str, max_phrase: usize) -> Result<String, CoreError> {
        self.translate_scoped(text, max_phrase, None)
    }

    pub fn translate_scoped(
        &self,
        mut text: &str,
        max_phrase: usize,
        scope: Option<&Self>,
    ) -> Result<String, CoreError> {
        let find = |source: &str, hash| {
            scope
                .and_then(|index| index.find_word(source, hash))
                .or_else(|| self.find_word(source, hash))
        };
        let mut result = String::with_capacity(text.len());
        let mut previous_translation = false;
        while let Some(first) = text.chars().next() {
            let mut best = None;
            if self.can_match(first) || scope.is_some_and(|index| index.can_match(first)) {
                let mut hash = HASH_START;
                for (offset, ch) in text.char_indices().take(max_phrase.clamp(1, 80)) {
                    let end = offset + ch.len_utf8();
                    let segment = &text[..end];
                    hash = hash_bytes(hash, &text.as_bytes()[offset..end]);
                    if let Some(translated) = find(segment, hash) {
                        best = Some((end, std::borrow::Cow::Borrowed(translated)));
                        continue;
                    }
                    let candidates = scope
                        .into_iter()
                        .flat_map(|index| index.rules(first, ch))
                        .chain(self.rules(first, ch));
                    for rule in candidates {
                        let Some(place) = segment
                            .strip_prefix(&rule.prefix)
                            .and_then(|value| value.strip_suffix(&rule.suffix))
                            .filter(|value| !value.is_empty())
                        else {
                            continue;
                        };
                        let value = if place.bytes().all(|byte| byte.is_ascii_digit()) {
                            Some(place)
                        } else {
                            find(place, hash_bytes(HASH_START, place.as_bytes()))
                        };
                        if let Some(value) = value {
                            let translated = rule.pattern.replace("{0}", value);
                            best = Some((end, std::borrow::Cow::Owned(translated)));
                            break;
                        }
                    }
                }
            }
            if let Some((end, translation)) = best {
                if previous_translation || result.ends_with(|ch: char| ch.is_ascii_alphanumeric()) {
                    result.push(' ');
                }
                result.push_str(&translation);
                text = &text[end..];
                previous_translation = true;
            } else {
                if previous_translation && first.is_ascii_alphanumeric() {
                    result.push(' ');
                }
                result.push(first);
                text = &text[first.len_utf8()..];
                previous_translation = false;
            }
            if result.len() > MAX_OUTPUT_BYTES {
                return Err("Bản dịch QT vượt quá dung lượng cho phép.".into());
            }
        }
        Ok(super::text::normalize_vi_display_text(&result))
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
    fn translates_longest_phrase_and_rules() {
        let mut dictionary = QuickDictionary::default();
        for (source, target) in parse_entries(
            "你=nhĩ\n好=hảo\n你好=xin chào/chào\n萧炎=Tiêu Viêm\n小{0}=tiểu {0}\n第{0}章=chương {0}\n{0}君={0} quân",
        ) {
            dictionary.add_entry(source, target, true, true).unwrap();
        }
        assert_eq!(
            dictionary
                .translate("你好，萧炎！\n\nABC你好 小萧炎", 12)
                .unwrap(),
            "Xin chào, Tiêu Viêm!\n\nABC xin chào tiểu Tiêu Viêm",
        );
        assert_eq!(
            dictionary.translate("第11章：萧炎君。", 12).unwrap(),
            "Chương 11: Tiêu Viêm quân.",
        );
    }
}
