use std::borrow::Cow;
use std::collections::HashMap;
use std::sync::OnceLock;

#[derive(Default)]
struct Conversion {
    chars: HashMap<char, &'static str>,
    phrases: HashMap<char, Vec<(&'static str, &'static str)>>,
}

fn entries(data: &'static str) -> impl Iterator<Item = (&'static str, &'static str)> {
    data.lines().filter_map(|line| {
        let (source, targets) = line.split_once('\t')?;
        Some((source, targets.split_whitespace().next()?))
    })
}

fn conversion() -> &'static Conversion {
    static CONVERSION: OnceLock<Conversion> = OnceLock::new();
    CONVERSION.get_or_init(|| {
        let mut map = Conversion::default();
        for (source, target) in entries(include_str!("opencc/TSCharacters.txt")) {
            if let Some(ch) = source.chars().next() {
                map.chars.insert(ch, target);
            }
        }
        for (source, target) in entries(include_str!("opencc/TSPhrases.txt")) {
            if let Some(ch) = source.chars().next() {
                map.phrases.entry(ch).or_default().push((source, target));
            }
        }
        for phrases in map.phrases.values_mut() {
            phrases.sort_unstable_by_key(|(source, _)| std::cmp::Reverse(source.len()));
        }
        map
    })
}

pub(super) fn simplify(text: &str) -> Cow<'_, str> {
    convert(text, |_, _, _| {})
}

pub(super) fn visit_conversion(text: &str, visitor: impl FnMut(usize, &str, &str)) {
    let _ = convert(text, visitor);
}

pub(super) fn original_range(
    text: &str,
    converted: std::ops::Range<usize>,
) -> Option<std::ops::Range<usize>> {
    let mut offset = 0;
    let mut range = None::<std::ops::Range<usize>>;
    convert(text, |start, source, converted_part| {
        let end = offset + converted_part.len();
        if end > converted.start && offset < converted.end {
            let source_end = start + source.len();
            if let Some(range) = &mut range {
                range.end = source_end;
            } else {
                range = Some(start..source_end);
            }
        }
        offset = end;
    });
    range
}

fn convert(text: &str, mut span: impl FnMut(usize, &str, &str)) -> Cow<'_, str> {
    let map = conversion();
    let mut rest = text;
    let mut copied = 0;
    let mut output = String::new();
    while let Some(ch) = rest.chars().next() {
        let start = text.len() - rest.len();
        let phrase = map
            .phrases
            .get(&ch)
            .and_then(|phrases| phrases.iter().find(|(source, _)| rest.starts_with(source)));
        let (len, converted) = match phrase {
            Some((source, target)) => (source.len(), Some(*target)),
            None => (ch.len_utf8(), map.chars.get(&ch).copied()),
        };
        span(start, &rest[..len], converted.unwrap_or(&rest[..len]));
        if let Some(converted) = converted.filter(|converted| *converted != &rest[..len]) {
            output.push_str(&text[copied..start]);
            output.push_str(converted);
            copied = start + len;
        }
        rest = &rest[len..];
    }
    if copied == 0 {
        return Cow::Borrowed(text);
    }
    output.push_str(&text[copied..]);
    Cow::Owned(output)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_phrase_exceptions_and_simplifies_other_characters() {
        assert_eq!(
            simplify("乾隆喝完乾杯，整理頭髮。"),
            "乾隆喝完干杯，整理头发。"
        );
        assert!(matches!(simplify("这里是简体"), Cow::Borrowed(_)));
    }
}
