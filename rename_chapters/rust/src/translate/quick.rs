use std::collections::HashMap;
use std::path::Path;

use crate::{CoreError, text_encoding::read_text_file_auto};

#[derive(Default)]
pub struct QuickDictionary {
    children: HashMap<char, QuickDictionary>,
    translation: Option<Box<str>>,
}

impl QuickDictionary {
    pub fn load(directory: &Path) -> Result<Self, CoreError> {
        let nested = directory.join("root");
        let directory = if nested.is_dir() { &nested } else { directory };
        let mut dictionary = Self::default();
        let mut add_file = |name: &str| -> Result<(), CoreError> {
            let path = directory.join(name);
            if path.is_file() {
                let (text, _) = read_text_file_auto(&path, 64 * 1024 * 1024)?;
                dictionary.add(&text);
            }
            Ok(())
        };
        add_file("ChinesePhienAmWords.txt")?;
        if directory.join("VietPhrase.txt").is_file() {
            add_file("VietPhrase.txt")?;
        } else {
            add_file("VP-Tu_dien-Basic.txt")?;
            add_file("VietPhrase_Chung.txt")?;
        }
        for name in ["Pronouns 2.txt", "Pronouns.txt", "Names.txt", "Name2.txt"] {
            add_file(name)?;
        }
        if dictionary.children.is_empty() {
            return Err("Thư mục chưa có từ điển QT đọc được.".into());
        }
        Ok(dictionary)
    }

    fn add(&mut self, text: &str) {
        for (source, translations) in text.lines().filter_map(|line| line.split_once('=')) {
            let source = source.trim_start_matches('\u{feff}').trim();
            let Some(translation) = translations
                .split('/')
                .map(str::trim)
                .find(|value| !value.is_empty())
            else {
                continue;
            };
            if source.is_empty() || source.starts_with('#') || source.chars().count() > 80 {
                continue;
            }
            let mut node = &mut *self;
            for ch in source.chars() {
                node = node.children.entry(ch).or_default();
            }
            node.translation = Some(translation.into());
        }
    }

    pub fn translate(&self, mut text: &str) -> String {
        let mut result = String::with_capacity(text.len());
        let mut previous_translation = false;
        while let Some(first) = text.chars().next() {
            let mut node = self;
            let mut best = None;
            for (offset, ch) in text.char_indices() {
                let Some(child) = node.children.get(&ch) else {
                    break;
                };
                node = child;
                if let Some(translation) = &node.translation {
                    best = Some((offset + ch.len_utf8(), translation));
                }
            }
            if let Some((end, translation)) = best {
                if previous_translation || result.ends_with(|ch: char| ch.is_ascii_alphanumeric()) {
                    result.push(' ');
                }
                result.push_str(translation);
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
        }
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn translates_longest_phrase_and_preserves_lines() {
        let mut dictionary = QuickDictionary::default();
        dictionary.add("你=nhĩ\n好=hảo\n你好=xin chào/chào\n萧炎=Tiêu Viêm");
        dictionary.add("萧炎=Tiêu Viêm (tên)");
        assert_eq!(
            dictionary.translate("你好，萧炎！\n\nABC你好 未"),
            "xin chào，Tiêu Viêm (tên)！\n\nABC xin chào 未",
        );
    }
}
