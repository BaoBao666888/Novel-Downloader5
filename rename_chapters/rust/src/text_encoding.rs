use std::path::Path;

use encoding_rs::{BIG5, GB18030, WINDOWS_1252};
use serde::Serialize;

use crate::CoreError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct EncodingOption {
    pub id: &'static str,
    pub label: &'static str,
}

pub const READ_ENCODINGS: &[EncodingOption] = &[
    EncodingOption {
        id: "utf-8",
        label: "UTF-8",
    },
    EncodingOption {
        id: "utf-8-sig",
        label: "UTF-8 có BOM",
    },
    EncodingOption {
        id: "utf-16",
        label: "Unicode (UTF-16/BOM)",
    },
    EncodingOption {
        id: "utf-16-le",
        label: "Unicode (UTF-16 LE)",
    },
    EncodingOption {
        id: "utf-16-be",
        label: "Unicode (UTF-16 BE)",
    },
    EncodingOption {
        id: "gb18030",
        label: "Chinese GB18030",
    },
    EncodingOption {
        id: "gb2312",
        label: "Chinese GB2312",
    },
    EncodingOption {
        id: "cp936",
        label: "Chinese CP936/GBK",
    },
    EncodingOption {
        id: "big5",
        label: "Chinese Big5",
    },
    EncodingOption {
        id: "cp950",
        label: "Chinese CP950",
    },
];

pub const SAVE_ENCODINGS: &[EncodingOption] = &[
    EncodingOption {
        id: "utf-8",
        label: "UTF-8",
    },
    EncodingOption {
        id: "utf-8-sig",
        label: "UTF-8 có BOM",
    },
    EncodingOption {
        id: "utf-16",
        label: "Unicode (UTF-16/BOM)",
    },
    EncodingOption {
        id: "utf-16-le",
        label: "Unicode (UTF-16 LE)",
    },
    EncodingOption {
        id: "utf-16-be",
        label: "Unicode (UTF-16 BE)",
    },
    EncodingOption {
        id: "gb18030",
        label: "Chinese GB18030",
    },
    EncodingOption {
        id: "big5",
        label: "Chinese Big5",
    },
];

#[derive(Debug, Clone, Serialize)]
pub struct DecodedText {
    pub text: String,
    pub encoding: String,
    pub score: f64,
    pub needs_picker: bool,
}

pub fn normalize_newlines(text: &str) -> String {
    text.replace("\r\n", "\n").replace('\r', "\n")
}

pub fn encoding_label(encoding: &str) -> &str {
    let lower = encoding.trim().to_ascii_lowercase();
    for item in READ_ENCODINGS {
        if item.id == lower {
            return item.label;
        }
    }
    encoding
}

fn is_cjk_char(ch: char) -> bool {
    matches!(
        ch as u32,
        0x3400..=0x4DBF | 0x4E00..=0x9FFF | 0xF900..=0xFAFF
    )
}

fn is_vietnamese_mark(ch: char) -> bool {
    const MARKS: &str = concat!(
        "ăâđêôơư",
        "áàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩị",
        "óòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ",
        "ĂÂĐÊÔƠƯ",
        "ÁÀẢÃẠẮẰẲẴẶẤẦẨẪẬÉÈẺẼẸẾỀỂỄỆÍÌỈĨỊ",
        "ÓÒỎÕỌỐỒỔỖỘỚỜỞỠỢÚÙỦŨỤỨỪỬỮỰÝỲỶỸỴ"
    );
    MARKS.contains(ch)
}

fn is_printable_like(ch: char) -> bool {
    if matches!(ch, '\r' | '\n' | '\t') {
        return true;
    }
    !ch.is_control() && ch != '\u{FFFD}'
}

pub fn decoded_text_score(text: &str) -> f64 {
    let mut length = 0usize;
    let mut replacement = 0usize;
    let mut nulls = 0usize;
    let mut controls = 0usize;
    let mut printable = 0usize;
    let mut chinese = 0usize;
    let mut vietnamese = 0usize;
    let mut ascii_letters = 0usize;

    for ch in text.chars().take(40_000) {
        length += 1;
        if ch == '\u{FFFD}' {
            replacement += 1;
        }
        if ch == '\0' {
            nulls += 1;
        }
        if (ch as u32) < 32 && !matches!(ch, '\r' | '\n' | '\t') {
            controls += 1;
        }
        if is_printable_like(ch) {
            printable += 1;
        }
        if is_cjk_char(ch) {
            chinese += 1;
        } else if is_vietnamese_mark(ch) {
            vietnamese += 1;
        } else if ch.is_ascii_alphabetic() {
            ascii_letters += 1;
        }
    }

    if length == 0 {
        return 100.0;
    }

    let readable_bonus =
        ((chinese as f64) * 0.08 + (vietnamese as f64) * 0.35 + (ascii_letters as f64) * 0.02)
            .min(25.0);
    let bad_penalty = (replacement as f64) * 10.0 + (nulls as f64) * 18.0 + (controls as f64) * 4.0;
    (printable as f64 / length as f64) * 100.0 + readable_bonus - bad_penalty
}

pub fn ordered_text_encodings(raw: &[u8]) -> Vec<&'static str> {
    let mut list: Vec<&'static str> = Vec::with_capacity(READ_ENCODINGS.len());
    let mut add = |enc: &'static str| {
        if !list.contains(&enc) {
            list.push(enc);
        }
    };

    if raw.starts_with(b"\xff\xfe") || raw.starts_with(b"\xfe\xff") {
        add("utf-16");
        add("utf-16-le");
        add("utf-16-be");
    }

    add("utf-8-sig");
    add("utf-8");

    let sample_len = raw.len().min(8_000);
    let sample = &raw[..sample_len];
    if sample.len() >= 4 {
        let half_len = (sample.len() / 2).max(1);
        let even_nulls = sample.iter().step_by(2).filter(|&&b| b == 0).count();
        let odd_nulls = sample
            .iter()
            .skip(1)
            .step_by(2)
            .filter(|&&b| b == 0)
            .count();
        if (odd_nulls as f64 / half_len as f64) > 0.22 {
            add("utf-16-le");
            add("utf-16");
        }
        if (even_nulls as f64 / half_len as f64) > 0.22 {
            add("utf-16-be");
            add("utf-16");
        }
    }

    for enc in ["gb18030", "gb2312", "cp936", "big5", "cp950"] {
        add(enc);
    }
    list
}

fn decode_utf16_strict(bytes: &[u8], be: bool) -> Result<String, CoreError> {
    if !bytes.len().is_multiple_of(2) {
        return Err("Độ dài dữ liệu UTF-16 phải là số chẵn.".into());
    }
    let units: Vec<u16> = bytes
        .chunks_exact(2)
        .map(|pair| {
            if be {
                u16::from_be_bytes([pair[0], pair[1]])
            } else {
                u16::from_le_bytes([pair[0], pair[1]])
            }
        })
        .collect();
    let mut out = String::with_capacity(units.len());
    for item in char::decode_utf16(units) {
        let ch = item.map_err(|_| "Dữ liệu UTF-16 chứa surrogate không hợp lệ.")?;
        out.push(ch);
    }
    Ok(out)
}

pub fn decode_with_encoding(raw: &[u8], encoding: &str) -> Result<String, CoreError> {
    let enc = encoding.trim().to_ascii_lowercase();
    let decoded = match enc.as_str() {
        "utf-8" => std::str::from_utf8(raw)
            .map_err(|err| format!("Không giải mã được bằng UTF-8: {err}"))?
            .to_owned(),
        "utf-8-sig" => {
            let body = raw.strip_prefix(b"\xef\xbb\xbf").unwrap_or(raw);
            std::str::from_utf8(body)
                .map_err(|err| format!("Không giải mã được bằng UTF-8 BOM: {err}"))?
                .to_owned()
        }
        "utf-16" => {
            if let Some(rest) = raw.strip_prefix(b"\xff\xfe") {
                decode_utf16_strict(rest, false)?
            } else if let Some(rest) = raw.strip_prefix(b"\xfe\xff") {
                decode_utf16_strict(rest, true)?
            } else {
                decode_utf16_strict(raw, false)?
            }
        }
        "utf-16-le" => {
            let body = raw.strip_prefix(b"\xff\xfe").unwrap_or(raw);
            decode_utf16_strict(body, false)?
        }
        "utf-16-be" => {
            let body = raw.strip_prefix(b"\xfe\xff").unwrap_or(raw);
            decode_utf16_strict(body, true)?
        }
        "gb18030" | "gb2312" | "cp936" | "gbk" => GB18030
            .decode_without_bom_handling_and_without_replacement(raw)
            .ok_or_else(|| format!("Không giải mã được bằng {}.", encoding_label(&enc)))?
            .into_owned(),
        "big5" | "cp950" => BIG5
            .decode_without_bom_handling_and_without_replacement(raw)
            .ok_or_else(|| format!("Không giải mã được bằng {}.", encoding_label(&enc)))?
            .into_owned(),
        _ => {
            return Err(format!("Không hỗ trợ bảng mã '{encoding}'.").into());
        }
    };
    Ok(normalize_newlines(&decoded))
}

pub fn decode_bytes_auto(raw: &[u8]) -> DecodedText {
    let mut best: Option<(f64, usize, &'static str, String)> = None;
    for (order, enc) in ordered_text_encodings(raw).into_iter().enumerate() {
        let Ok(text) = decode_with_encoding(raw, enc) else {
            continue;
        };
        let score = decoded_text_score(&text);
        let replace_best = match &best {
            None => true,
            Some((best_score, best_order, _, _)) => {
                score > *best_score
                    || ((score - *best_score).abs() < f64::EPSILON && order < *best_order)
            }
        };
        if replace_best {
            best = Some((score, order, enc, text));
        }
    }

    if let Some((score, _, enc, text)) = best {
        let needs_picker = needs_encoding_picker(&text, enc, score);
        return DecodedText {
            text,
            encoding: enc.to_owned(),
            score,
            needs_picker,
        };
    }

    let lossy = normalize_newlines(&String::from_utf8_lossy(raw));
    let score = decoded_text_score(&lossy);
    DecodedText {
        text: lossy,
        encoding: "utf-8-replace".to_owned(),
        score,
        needs_picker: true,
    }
}

pub fn needs_encoding_picker(text: &str, encoding: &str, score: f64) -> bool {
    encoding == "utf-8-replace"
        || score < 45.0
        || text
            .chars()
            .take(8_000)
            .any(|ch| ch == '\u{FFFD}' || ch == '\0')
}

pub fn encode_text_with_encoding(text: &str, encoding: &str) -> Result<Vec<u8>, CoreError> {
    let enc = encoding.trim().to_ascii_lowercase();
    match enc.as_str() {
        "utf-8" => Ok(text.as_bytes().to_vec()),
        "utf-8-sig" => {
            let mut out = Vec::with_capacity(text.len() + 3);
            out.extend_from_slice(b"\xef\xbb\xbf");
            out.extend_from_slice(text.as_bytes());
            Ok(out)
        }
        "utf-16" => {
            let mut out = Vec::with_capacity(2 + text.len() * 2);
            out.extend_from_slice(b"\xff\xfe");
            for unit in text.encode_utf16() {
                out.extend_from_slice(&unit.to_le_bytes());
            }
            Ok(out)
        }
        "utf-16-le" => {
            let mut out = Vec::with_capacity(text.len() * 2);
            for unit in text.encode_utf16() {
                out.extend_from_slice(&unit.to_le_bytes());
            }
            Ok(out)
        }
        "utf-16-be" => {
            let mut out = Vec::with_capacity(text.len() * 2);
            for unit in text.encode_utf16() {
                out.extend_from_slice(&unit.to_be_bytes());
            }
            Ok(out)
        }
        "gb18030" => {
            let (bytes, _, had_errors) = GB18030.encode(text);
            if had_errors {
                return Err("Nội dung chứa ký tự không thể mã hóa sang GB18030.".into());
            }
            Ok(bytes.into_owned())
        }
        "big5" => {
            let (bytes, _, had_errors) = BIG5.encode(text);
            if had_errors {
                return Err("Nội dung chứa ký tự không thể mã hóa sang Big5.".into());
            }
            Ok(bytes.into_owned())
        }
        _ => Err(format!("Không hỗ trợ lưu bằng bảng mã '{encoding}'.").into()),
    }
}

pub fn read_text_file_scored(path: &Path, max_bytes: u64) -> Result<DecodedText, CoreError> {
    if !path.is_file() {
        return Err("Không tìm thấy tệp văn bản.".into());
    }
    let meta = std::fs::metadata(path)?;
    if max_bytes > 0 && meta.len() > max_bytes {
        let mb = max_bytes.div_ceil(1024 * 1024);
        return Err(format!("Tệp vượt quá giới hạn {mb} MB.").into());
    }
    let raw = std::fs::read(path)?;
    Ok(decode_bytes_auto(&raw))
}

pub fn preview_file_encoding(
    path: &Path,
    encoding: &str,
    max_chars: usize,
) -> Result<String, CoreError> {
    if !path.is_file() {
        return Err("Không tìm thấy tệp văn bản.".into());
    }
    let meta = std::fs::metadata(path)?;
    let max_bytes = 64 * 1024 * 1024u64;
    if meta.len() > max_bytes {
        return Err("Tệp vượt quá giới hạn 64 MB.".into());
    }
    let raw = std::fs::read(path)?;
    let text = decode_with_encoding(&raw, encoding)?;
    if max_chars == 0 {
        return Ok(text);
    }
    Ok(text.chars().take(max_chars).collect())
}

pub(crate) fn decode_txt_bytes(raw: &[u8]) -> Result<(String, String), CoreError> {
    if let Some(rest) = raw.strip_prefix(b"\xef\xbb\xbf") {
        let text = std::str::from_utf8(rest)
            .map_err(|_| "Tệp TXT không dùng UTF-8 hợp lệ.")?
            .replace("\r\n", "\n")
            .replace('\r', "\n");
        return Ok((text, "utf-8-bom".to_owned()));
    }
    if let Some(rest) = raw.strip_prefix(b"\xff\xfe") {
        let units: Vec<u16> = rest
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        let text = String::from_utf16_lossy(&units)
            .replace("\r\n", "\n")
            .replace('\r', "\n");
        return Ok((text, "utf-16le".to_owned()));
    }
    if let Some(rest) = raw.strip_prefix(b"\xfe\xff") {
        let units: Vec<u16> = rest
            .chunks_exact(2)
            .map(|c| u16::from_be_bytes([c[0], c[1]]))
            .collect();
        let text = String::from_utf16_lossy(&units)
            .replace("\r\n", "\n")
            .replace('\r', "\n");
        return Ok((text, "utf-16be".to_owned()));
    }
    if let Ok(utf8) = std::str::from_utf8(raw) {
        return Ok((
            utf8.replace("\r\n", "\n").replace('\r', "\n"),
            "utf-8".to_owned(),
        ));
    }
    let text = GB18030
        .decode_without_bom_handling_and_without_replacement(raw)
        .ok_or("Tệp TXT không phải UTF-8, UTF-16 hay GB18030 hợp lệ.")?;
    Ok((
        text.replace("\r\n", "\n").replace('\r', "\n"),
        "gb18030".to_owned(),
    ))
}

pub(crate) fn decode_zip_text(raw: &[u8], truncated: bool) -> (String, String) {
    let utf8 = raw.strip_prefix(b"\xef\xbb\xbf").unwrap_or(raw);
    if truncated
        && let Err(error) = std::str::from_utf8(utf8)
        && error.error_len().is_none()
        && let Ok((text, encoding)) =
            decode_txt_bytes(&raw[..raw.len() - (utf8.len() - error.valid_up_to())])
    {
        return (text, encoding);
    }
    if let Ok(decoded) = decode_txt_bytes(raw) {
        return decoded;
    }
    if raw.starts_with(b"\xef\xbb\xbf") {
        return (
            String::from_utf8_lossy(utf8)
                .replace("\r\n", "\n")
                .replace('\r', "\n"),
            "utf-8-lossy".to_owned(),
        );
    }
    let (text, _) = WINDOWS_1252.decode_without_bom_handling(raw);
    (
        text.replace("\r\n", "\n").replace('\r', "\n"),
        "windows-1252".to_owned(),
    )
}

/// Đọc tệp văn bản bất kỳ với tự động nhận diện bảng mã (`UTF-8`, `UTF-16`, `GB18030`)
/// và giới hạn dung lượng an toàn trước khi nạp vào bộ nhớ.
pub fn read_text_file_auto(
    path: &std::path::Path,
    max_bytes: u64,
) -> Result<(String, String), CoreError> {
    if !path.is_file() {
        return Err("Không tìm thấy tệp văn bản.".into());
    }
    let meta = std::fs::metadata(path)?;
    if max_bytes > 0 && meta.len() > max_bytes {
        let mb = max_bytes.div_ceil(1024 * 1024);
        return Err(format!("Tệp vượt quá giới hạn {mb} MB.").into());
    }
    let raw = std::fs::read(path)?;
    decode_txt_bytes(&raw)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn auto_detects_and_roundtrips_supported_encodings() {
        let sample = "第1章 Khởi đầu\nNội dung tiếng Việt và 中文.";
        for enc in ["utf-8", "utf-8-sig", "utf-16", "utf-16-le", "utf-16-be"] {
            let encoded = encode_text_with_encoding(sample, enc).unwrap();
            let decoded = decode_bytes_auto(&encoded);
            assert!(!decoded.needs_picker, "encoding={enc}");
            assert_eq!(decoded.text, sample);
            assert_eq!(decode_with_encoding(&encoded, enc).unwrap(), sample);
        }

        let zh = "第一章 风起青萍之末\n正文内容。";
        let (gb_bytes, _, had_err) = GB18030.encode(zh);
        assert!(!had_err);
        let decoded_gb = decode_bytes_auto(&gb_bytes);
        assert_eq!(decoded_gb.encoding, "gb18030");
        assert_eq!(decoded_gb.text, zh);
        assert!(!decoded_gb.needs_picker);

        let zh_tw = "第1章 風起青萍之末\n繁體正文測試內容。";
        let big5_bytes = encode_text_with_encoding(zh_tw, "big5").unwrap();
        assert_eq!(decode_with_encoding(&big5_bytes, "big5").unwrap(), zh_tw);
    }

    #[test]
    fn flags_picker_for_invalid_bytes_and_previews_file_encoding() {
        let bad = b"hello\xff\xfe\xfdworld";
        let decoded = decode_bytes_auto(bad);
        assert!(decoded.needs_picker);

        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("gb.txt");
        let zh = "第二章 江湖夜雨十年灯";
        let bytes = encode_text_with_encoding(zh, "gb18030").unwrap();
        std::fs::write(&file, &bytes).unwrap();
        let scored = read_text_file_scored(&file, 1024 * 1024).unwrap();
        assert_eq!(scored.encoding, "gb18030");
        assert_eq!(scored.text, zh);

        let preview = preview_file_encoding(&file, "gb18030", 5).unwrap();
        assert_eq!(preview, "第二章 江");
    }
}
