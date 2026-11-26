use std::collections::{HashMap, HashSet};
use std::path::Path;

use crate::{CoreError, text_encoding::read_text_file_auto};

const MAX_DICTIONARY_BYTES: u64 = 48 * 1024 * 1024;
const MAX_ENTRIES: usize = 600_000;
const MAX_OUTPUT_BYTES: usize = 32 * 1024 * 1024;

#[derive(Default)]
pub struct QuickDictionary {
    entries: HashMap<Box<str>, Box<str>>,
    initials: HashSet<char>,
    rules: Vec<(String, String, String)>,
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
                if self.rules.len() >= 1024 {
                    return Err("Tệp QT có quá nhiều mẫu luật nhân.".into());
                }
                self.rules
                    .push((prefix.into(), suffix.into(), target.into()));
            }
            return Ok(());
        }
        if self.entries.len() >= MAX_ENTRIES && !self.entries.contains_key(source) {
            return Err("Bộ từ điển QT vượt 600.000 mục. Hãy chọn bộ từ điển nhỏ hơn.".into());
        }
        self.initials.extend(source.chars().next());
        self.entries.insert(source.into(), target.into());
        Ok(())
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    pub fn translate(&self, mut text: &str, max_phrase: usize) -> Result<String, CoreError> {
        let mut result = String::with_capacity(text.len());
        let mut previous_translation = false;
        while let Some(first) = text.chars().next() {
            let mut best = None;
            if self.initials.contains(&first) || !self.rules.is_empty() {
                for (offset, ch) in text.char_indices().take(max_phrase.clamp(1, 80)) {
                    let end = offset + ch.len_utf8();
                    let segment = &text[..end];
                    if let Some(translated) = self.entries.get(segment) {
                        best = Some((end, std::borrow::Cow::Borrowed(translated.as_ref())));
                        continue;
                    }
                    if !(0x2E80..=0x9FFF).contains(&(ch as u32)) {
                        continue;
                    }
                    for (prefix, suffix, pattern) in &self.rules {
                        if let Some(place) = segment
                            .strip_prefix(prefix)
                            .and_then(|value| value.strip_suffix(suffix))
                            && let Some(value) = self.entries.get(place)
                        {
                            best =
                                Some((end, std::borrow::Cow::Owned(pattern.replace("{0}", value))));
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
        Ok(result)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn translates_longest_phrase_and_rules() {
        let mut dictionary = QuickDictionary::default();
        for (source, target) in
            parse_entries("你=nhĩ\n好=hảo\n你好=xin chào/chào\n萧炎=Tiêu Viêm\n小{0}=tiểu {0}")
        {
            dictionary.add_entry(source, target, true, true).unwrap();
        }
        assert_eq!(
            dictionary
                .translate("你好，萧炎！\n\nABC你好 小萧炎", 12)
                .unwrap(),
            "xin chào，Tiêu Viêm！\n\nABC xin chào tiểu Tiêu Viêm",
        );
    }
}
