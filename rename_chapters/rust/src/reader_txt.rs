//! Heading and metadata rules used when importing a plain-text book.
use std::sync::LazyLock;

use regex::{Regex, RegexSet};
use serde::Deserialize;

use crate::{CoreError, library::BookMetadata};

const RULES: &[(&str, &str)] = &[
    (
        "cn",
        r"^第\s*[\d一二三四五六七八九十百千万萬零〇两兩]+\s*[章节節卷回集部篇][^\n]{0,120}$",
    ),
    (
        "vi",
        r"(?i)^(?:chương|chuong|hồi|hoi)\s*(?:\d+|[ivxlcdm]+\b)[^\n]{0,120}$",
    ),
    ("en", r"(?i)^chapter\s*(?:\d+|[ivxlcdm]+\b)[^\n]{0,120}$"),
    (
        "pipe",
        r"^\d{1,4}\s*[｜|]\s*\d{1,4}[.、．]\s*[^\d\s][^\n]{0,80}$",
    ),
    (
        "number",
        r"^(?:\d{1,5}|[一二三四五六七八九十百千零两]{1,8})[.\-、:：)）]\s*[^\d\s][^\n]{0,80}$",
    ),
    ("space", r"^\d{1,4}\s+[^\d\s][^\n]{1,80}$"),
];
static HEADINGS: LazyLock<RegexSet> =
    LazyLock::new(|| RegexSet::new(RULES.iter().map(|(_, pattern)| *pattern)).unwrap());
static STAMP: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\s*(?:\[[^\]]*\]|【[^】]+】)\s*").unwrap());
static FILE_AUTHOR: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)\s*(?:作者\s*[:：]|作家\s*[:：]|作者\s+|\sby\s+)\s*(.+)$").unwrap()
});

#[derive(Clone, Deserialize)]
#[serde(default)]
pub struct Rules {
    pub disabled: Vec<String>,
    pub custom: String,
    pub size: usize,
    pub fallback: bool,
}

impl Default for Rules {
    fn default() -> Self {
        Self {
            disabled: vec![],
            custom: String::new(),
            size: 4500,
            fallback: true,
        }
    }
}

fn custom_headings(patterns: &str) -> Result<RegexSet, CoreError> {
    if patterns.len() > 8192 {
        return Err("Các regex bổ sung quá dài.".into());
    }
    let mut rows = Vec::new();
    for (index, line) in patterns.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        if rows.len() >= 16 {
            return Err("Chỉ lưu tối đa 16 regex bổ sung.".into());
        }
        let re = regex::RegexBuilder::new(line)
            .size_limit(1 << 20)
            .build()
            .map_err(|err| format!("Regex dòng {} không hợp lệ: {err}", index + 1))?;
        if re.is_match("") {
            return Err(format!("Regex dòng {} khớp cả dòng trống.", index + 1).into());
        }
        rows.push(line);
    }
    Ok(regex::RegexSetBuilder::new(rows)
        .size_limit(2 << 20)
        .build()?)
}

pub fn validate_custom_headings(patterns: &str) -> Result<(), CoreError> {
    custom_headings(patterns).map(|_| ())
}

pub(crate) fn heading(line: &str) -> bool {
    HEADINGS.is_match(line.trim())
}

pub(crate) fn metadata(stem: &str, text: &str) -> BookMetadata {
    let mut stem = stem.trim();
    while let Some(tag) = STAMP.find(stem) {
        stem = &stem[tag.end()..];
    }
    let mut data = BookMetadata {
        title: stem.to_owned(),
        ..Default::default()
    };
    if let Some(found) = FILE_AUTHOR.captures(stem) {
        data.title = stem[..found.get(0).unwrap().start()].trim().to_owned();
        data.author = found[1].trim().to_owned();
    }
    if let Some(quoted) = data
        .title
        .split_once('《')
        .and_then(|(_, rest)| rest.split_once('》'))
    {
        data.title = quoted.0.trim().to_owned();
    }
    let mut candidate = String::new();
    let mut summary = false;
    for line in text
        .lines()
        .take(96)
        .map(str::trim)
        .filter(|line| !line.is_empty())
    {
        if heading(line) {
            break;
        }
        if let Some((label, value)) = line.split_once([':', '：']) {
            let value = value.trim();
            match label.trim().to_lowercase().as_str() {
                "书名" | "書名" | "小说名" | "小說名" | "作品名" | "文名" | "标题" | "標題"
                | "title" | "tên truyện" | "tên sách" => {
                    if !value.is_empty() {
                        data.title = value.trim_matches(['《', '》']).to_owned();
                    }
                    continue;
                }
                "作者" | "作家" | "author" | "tác giả" => {
                    if !value.is_empty() {
                        data.author = value.to_owned();
                    }
                    if !candidate.is_empty() && data.title == stem {
                        data.title = std::mem::take(&mut candidate);
                    }
                    continue;
                }
                "简介" | "簡介" | "内容简介" | "內容簡介" | "description" | "summary" | "mô tả"
                | "giới thiệu" | "văn án" => {
                    summary = true;
                    data.description.push_str(value);
                    continue;
                }
                "link" | "url" | "网址" | "網址" | "website" | "web" => continue,
                _ => {}
            }
        }
        if summary {
            if data.description.len() >= 12_000 {
                break;
            }
            if !data.description.is_empty() {
                data.description.push('\n');
            }
            data.description.extend(line.chars().take(4000));
        } else if candidate.is_empty() && line.chars().count() <= 100 {
            candidate = line.trim_matches(['《', '》']).to_owned();
        }
    }
    data
}

pub(crate) fn points(
    text: &str,
    rules: &Rules,
    custom: &str,
    after: bool,
) -> Result<(Vec<usize>, bool), CoreError> {
    let pattern = custom.trim();
    if pattern.len() > 4096 {
        return Err("Mẫu chia quá dài.".into());
    }
    let custom = (!pattern.is_empty())
        .then(|| {
            regex::RegexBuilder::new(pattern)
                .multi_line(true)
                .size_limit(2 << 20)
                .build()
        })
        .transpose()
        .map_err(|err| format!("Mẫu chia không hợp lệ: {err}"))?;
    let saved = custom_headings(&rules.custom)?;
    let mut saved_hits = Vec::new();
    let mut hits = Vec::new();
    let mut offset = 0;
    for raw in text.split_inclusive('\n') {
        let line = raw.trim();
        if line.len() <= 520
            && HEADINGS
                .matches(line)
                .iter()
                .any(|index| !rules.disabled.iter().any(|id| id == RULES[index].0))
        {
            hits.push(offset);
        }
        if !line.is_empty() && !saved.is_empty() && saved.is_match(line) {
            saved_hits.push(if after {
                offset + raw.trim_end().len()
            } else {
                offset
            });
            if saved_hits.len() > 10_000 {
                return Err("Regex khớp quá 10.000 mốc chương.".into());
            }
        }
        offset += raw.len();
    }
    // Short numbered body lists can resemble chapter headings. A recognizable
    // sequence is preferable to splitting on every numbered paragraph.
    if custom.is_none() && hits.len() >= 5 {
        let short = hits
            .windows(2)
            .filter(|pair| text[pair[0]..pair[1]].trim().chars().take(62).count() < 62)
            .count();
        let numbered = hits.iter().all(|&index| {
            let start = text[index..].trim_start();
            start.starts_with(|ch: char| ch.is_ascii_digit())
        });
        let sequential = numbered
            && hits
                .windows(2)
                .filter(|pair| {
                    let number = |index| {
                        text[index..]
                            .trim_start()
                            .split(|ch: char| !ch.is_ascii_digit())
                            .next()
                            .and_then(|value| value.parse::<usize>().ok())
                    };
                    number(pair[0])
                        .zip(number(pair[1]))
                        .is_some_and(|(a, b)| a.checked_add(1) == Some(b))
                })
                .count()
                * 2
                >= hits.len();
        if numbered && !sequential && short * 2 >= hits.len() {
            hits.clear();
        }
    }
    hits.extend(saved_hits);
    if let Some(regex) = custom {
        hits.extend(
            regex
                .find_iter(text)
                .filter(|hit| !hit.is_empty())
                .map(|hit| if after { hit.end() } else { hit.start() }),
        );
    }
    hits.sort_unstable();
    hits.dedup();
    let synthetic = hits.is_empty();
    if synthetic && !text.trim().is_empty() {
        hits.push(0);
        if rules.fallback && pattern.is_empty() {
            let target = rules.size.clamp(800, 40_000);
            let mut since = 0;
            for (index, ch) in text.char_indices() {
                if since >= target.saturating_mul(2)
                    || since >= target && matches!(ch, '\n' | '。' | '！' | '？' | '.' | '!' | '?')
                {
                    let start = if ch.is_whitespace()
                        || matches!(ch, '。' | '！' | '？' | '.' | '!' | '?')
                    {
                        index + ch.len_utf8()
                    } else {
                        index
                    };
                    if start < text.len()
                        && text[start..].chars().take(target / 4).count() >= target / 4
                    {
                        hits.push(start);
                        since = usize::from(start == index);
                        continue;
                    }
                    break;
                }
                since += 1;
            }
        }
    }
    if !pattern.is_empty() && synthetic {
        return Err(crate::split::NO_MATCHES.into());
    }
    Ok((hits, synthetic))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saved_patterns_mix_with_standard_headings_and_validate_before_saving() {
        let rules = Rules {
            custom: String::from(r"^Tập \d+$"),
            ..Default::default()
        };
        let text = "Tập 1\nMột.\nChương 2\nHai.\nTập 3\nBa.";
        let hits = points(text, &rules, "", false).unwrap().0;
        assert_eq!(
            hits,
            vec![0, text.find("Chương").unwrap(), text.find("Tập 3").unwrap()]
        );
        assert!(
            validate_custom_headings("ok\n[")
                .unwrap_err()
                .to_string()
                .contains("dòng 2")
        );
        assert!(validate_custom_headings(".*").is_err());
    }

    #[test]
    fn reader_rules_recognize_multilingual_numbered_and_compact_titles() {
        let text = "Tên truyện: Mùa gió\nTác giả: Lê An\nMô tả: Chuyện làng\nvà biển.\nChương1: Biển\nMột dòng.\n001｜2. Núi\nMột đoạn.\n第三章 風\nKết.";
        let data = metadata("[Gói] Khác", text);
        assert_eq!(
            (
                data.title.as_str(),
                data.author.as_str(),
                data.description.as_str()
            ),
            ("Mùa gió", "Lê An", "Chuyện làng\nvà biển.")
        );
        let (hits, synthetic) = points(text, &Rules::default(), "", false).unwrap();
        assert!(!synthetic);
        assert_eq!(hits.len(), 3);
        assert_eq!(
            points(
                text,
                &Rules {
                    disabled: vec!["pipe".into()],
                    ..Rules::default()
                },
                "",
                false
            )
            .unwrap()
            .0
            .len(),
            2
        );
    }
}
