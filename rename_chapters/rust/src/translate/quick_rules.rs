pub(super) const BUILTIN_RULES: &[(&str, &str)] = &[
    ("{year}年{num}月{num}日", "ngày {2} tháng {1} năm {0}"),
    ("{year}年{num}月{num}号", "ngày {2} tháng {1} năm {0}"),
    ("{num}月{num}日", "ngày {1} tháng {0}"),
    ("{num}月{num}号", "ngày {1} tháng {0}"),
    ("{year}年", "năm {0}"),
    ("{num}年", "{0} năm"),
    ("{num}月", "tháng {0}"),
    ("第{num}章", "chương {0}"),
    ("第{num}卷", "quyển {0}"),
    ("第{num}集", "tập {0}"),
    ("第{num}回", "hồi {0}"),
    ("百分之{num}", "{0}%"),
    ("{num}元人民币", "{0} nhân dân tệ"),
    ("{num}美元", "{0} đô la Mỹ"),
    ("{num}万元", "{0} vạn tệ"),
    ("{num}元", "{0} tệ"),
    ("{num}公斤", "{0} kg"),
    ("{num}千克", "{0} kg"),
    ("{num}公里", "{0} km"),
    ("{num}千米", "{0} km"),
    ("{num}厘米", "{0} cm"),
    ("{num}毫米", "{0} mm"),
    ("{num}平方米", "{0} m²"),
    ("{num}米", "{0} m"),
    ("{num}摄氏度", "{0} °C"),
    ("{num}小时", "{0} giờ"),
    ("{num}分钟", "{0} phút"),
    ("{num}秒", "{0} giây"),
];

pub(super) struct Rule {
    anchors: Vec<String>,
    years: Vec<bool>,
    template: String,
}

impl Rule {
    pub fn parse(mut source: &str, template: &str) -> Option<Self> {
        let mut anchors = Vec::new();
        let mut years = Vec::new();
        if template.is_empty() || template.contains(['¦', '|', '\\']) {
            return None;
        }
        while let Some((anchor, tail)) = source.split_once('{') {
            let (slot, rest) = tail.split_once('}')?;
            let index = years.len();
            if index >= 3 || index > 0 && anchor.is_empty() || anchor.contains('}') {
                return None;
            }
            match slot {
                "num" | "n" => years.push(false),
                "year" | "y" => years.push(true),
                "0" | "1" | "2" if usize::from(slot.as_bytes()[0] - b'0') == index => {
                    years.push(false);
                }
                _ => return None,
            }
            anchors.push(anchor.to_owned());
            source = rest;
        }
        if years.is_empty() || source.contains('}') {
            return None;
        }
        anchors.push(source.to_owned());
        if anchors.iter().all(String::is_empty) {
            return None;
        }
        for index in 0..years.len() {
            if !template.contains(&format!("{{{index}}}")) {
                return None;
            }
        }
        Some(Self {
            anchors,
            years,
            template: template.to_owned(),
        })
    }

    pub fn first(&self) -> Option<char> {
        self.anchors[0].chars().next()
    }

    pub fn translate(&self, text: &str) -> Option<(usize, String)> {
        let mut rest = text.strip_prefix(&self.anchors[0])?;
        let mut values = Vec::with_capacity(self.years.len());
        for (index, year) in self.years.iter().copied().enumerate() {
            let anchor = &self.anchors[index + 1];
            let raw;
            if anchor.is_empty() {
                let end = rest
                    .char_indices()
                    .take_while(|&(_, ch)| is_number_symbol(ch))
                    .last()
                    .map(|(offset, ch)| offset + ch.len_utf8())?;
                raw = rest[..end].trim_end_matches(['.', '．', ',', '，', '点', '點']);
                rest = &rest[raw.len()..];
            } else {
                (raw, rest) = rest.split_once(anchor)?;
            }
            values.push(number(raw, year)?);
        }
        let mut translated = self.template.clone();
        for (index, value) in values.into_iter().enumerate() {
            translated = translated.replace(&format!("{{{index}}}"), &value);
        }
        Some((text.len() - rest.len(), translated))
    }
}

fn digit(ch: char) -> Option<u8> {
    match ch {
        '0'..='9' => Some(ch as u8 - b'0'),
        '０'..='９' => Some((u32::from(ch) - u32::from('０')) as u8),
        '零' | '〇' | '○' => Some(0),
        '一' | '壹' => Some(1),
        '二' | '两' | '兩' | '贰' | '貳' => Some(2),
        '三' | '叁' | '參' => Some(3),
        '四' | '肆' => Some(4),
        '五' | '伍' => Some(5),
        '六' | '陆' | '陸' => Some(6),
        '七' | '柒' => Some(7),
        '八' | '捌' => Some(8),
        '九' | '玖' => Some(9),
        _ => None,
    }
}

fn multiplier(ch: char) -> Option<u128> {
    Some(match ch {
        '十' | '拾' => 10,
        '百' | '佰' => 100,
        '千' | '仟' => 1_000,
        '万' | '萬' => 10_000,
        '亿' | '億' => 100_000_000,
        '兆' => 1_000_000_000_000,
        _ => return None,
    })
}

pub(super) fn is_number_start(ch: char) -> bool {
    digit(ch).is_some() || multiplier(ch).is_some() || matches!(ch, '-' | '－' | '负' | '負')
}

fn is_number_symbol(ch: char) -> bool {
    is_number_start(ch) || matches!(ch, '点' | '點' | '.' | '．')
}

fn read_digits(text: &str) -> Option<String> {
    if text.is_empty() {
        return None;
    }
    text.chars()
        .map(|ch| Some(char::from(b'0' + digit(ch)?)))
        .collect()
}

fn integer(text: &str) -> Option<String> {
    if let Some((first, rest)) = text.split_once(',') {
        if first.chars().count() > 3 || rest.split(',').any(|group| group.chars().count() != 3) {
            return None;
        }
        let mut digits = read_digits(first)?;
        for group in rest.split(',') {
            digits.push_str(&read_digits(group)?);
        }
        return Some(digits);
    }
    if let Some(digits) = read_digits(text) {
        return Some(digits);
    }
    let (mut total, mut section, mut current) = (0_u128, 0_u128, None::<u128>);
    let (mut small, mut large) = (10_000, u128::MAX);
    for ch in text.chars() {
        if let Some(d) = digit(ch) {
            current = Some(
                current
                    .unwrap_or(0)
                    .checked_mul(10)?
                    .checked_add(d.into())?,
            );
            continue;
        }
        let factor = multiplier(ch)?;
        if factor < 10_000 {
            if factor >= small {
                return None;
            }
            section = section.checked_add(current.take().unwrap_or(1).checked_mul(factor)?)?;
            small = factor;
        } else {
            if factor >= large {
                return None;
            }
            let quantity = section.checked_add(current.take().unwrap_or(0))?.max(1);
            total = total.checked_add(quantity.checked_mul(factor)?)?;
            section = 0;
            small = 10_000;
            large = factor;
        }
    }
    Some(
        total
            .checked_add(section)?
            .checked_add(current.unwrap_or(0))?
            .to_string(),
    )
}

fn number(raw: &str, year: bool) -> Option<String> {
    if raw.is_empty() || raw.chars().count() > 24 {
        return None;
    }
    if year {
        return read_digits(raw).filter(|digits| (2..=4).contains(&digits.len()));
    }
    let (sign, body) = raw
        .strip_prefix(['-', '－', '负', '負'])
        .map_or(("", raw), |rest| ("-", rest));
    if body.is_empty() {
        return None;
    }
    if let Some((whole, fraction)) = body.split_once(['.', '．', '点', '點']) {
        return Some(format!(
            "{sign}{},{}",
            integer(whole)?,
            read_digits(fraction)?
        ));
    }
    Some(format!("{sign}{}", integer(body)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bounded_numeric_captures() {
        for (original, expected) in [
            ("二〇二六", "2026"),
            ("二万零三百零四", "20304"),
            ("两亿三千四百万", "234000000"),
            ("負三點五", "-3,5"),
        ] {
            assert_eq!(number(original, false).as_deref(), Some(expected));
        }
        assert!(number("墨画", false).is_none());
        let date = Rule::parse(BUILTIN_RULES[0].0, BUILTIN_RULES[0].1).unwrap();
        let original = "二零二六年十一月二十六日";
        assert_eq!(
            date.translate(original),
            Some((original.len(), "ngày 26 tháng 11 năm 2026".into()))
        );
    }
}
