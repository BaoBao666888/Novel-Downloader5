use std::{fs::File, io::Read, path::Path};

use quick_xml::{Reader, events::Event};

use crate::{CoreError, library::SourceKind, reader_epub, text_encoding::decode_txt_bytes};

const LIMIT: u64 = 16 * 1024 * 1024;
pub(crate) const WORD_NS: &str = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

pub(crate) struct Document {
    pub text: String,
    pub encoding: String,
    pub headings: Vec<(usize, String)>,
}

pub(crate) fn load(path: &Path, kind: SourceKind) -> Result<Document, CoreError> {
    let file = File::open(path)?;
    if kind == SourceKind::Docx {
        let mut zip = zip::ZipArchive::new(file)?;
        let body = zip
            .by_name("word/document.xml")
            .map_err(|_| "Không tìm thấy phần văn bản chính trong tệp DOCX.")?;
        return read_word(&String::from_utf8(bounded(body)?)?);
    }
    let (source, encoding) = decode_txt_bytes(&bounded(file)?)?;
    let (text, headings) = if kind == SourceKind::Html {
        reader_epub::html_document_text(&source)
    } else {
        read_markdown(&source)
    };
    Ok(Document {
        text,
        encoding,
        headings,
    })
}

fn bounded(input: impl Read) -> Result<Vec<u8>, CoreError> {
    let mut data = Vec::new();
    input.take(LIMIT + 1).read_to_end(&mut data)?;
    if data.len() as u64 > LIMIT {
        return Err("Phần văn bản của tài liệu vượt quá 16 MB.".into());
    }
    Ok(data)
}

fn read_word(xml: &str) -> Result<Document, CoreError> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().expand_empty_elements = true;
    let mut output = Document {
        text: String::new(),
        encoding: "utf-8".to_owned(),
        headings: Vec::new(),
    };
    let mut in_body = false;
    let mut saw_body = false;
    let mut in_text = false;
    let mut paragraph = None::<(String, bool)>;
    loop {
        let event = reader
            .read_event()
            .map_err(|err| format!("Tệp DOCX có XML không hợp lệ: {err}"))?;
        match event {
            Event::Start(tag) => match tag.local_name().as_ref() {
                "body" => {
                    in_body = true;
                    saw_body = true;
                }
                "p" if in_body && paragraph.is_none() => paragraph = Some((String::new(), false)),
                "t" if paragraph.is_some() => in_text = true,
                "pStyle" | "outlineLvl" => {
                    if let Some((_, heading)) = &mut paragraph {
                        *heading |= tag.local_name().as_ref() == "outlineLvl"
                            || tag.attributes().flatten().any(|attr| {
                                attr.key.local_name().as_ref() == "val"
                                    && attr.value.get(..7).is_some_and(|prefix| {
                                        prefix.eq_ignore_ascii_case("heading")
                                    })
                            });
                    }
                }
                "br" | "cr" | "tab" => {
                    if let Some((text, _)) = &mut paragraph {
                        text.push(if tag.local_name().as_ref() == "tab" {
                            '\t'
                        } else {
                            '\n'
                        });
                    }
                }
                _ => {}
            },
            Event::Text(value) if in_text => {
                if let Some((text, _)) = &mut paragraph {
                    text.push_str(&value.xml_content(quick_xml::XmlVersion::Implicit1_0));
                }
            }
            Event::GeneralRef(reference) if in_text => {
                if let Some((text, _)) = &mut paragraph {
                    if let Some(ch) = reference
                        .resolve_char_ref()
                        .map_err(|_| "Ký tự DOCX không hợp lệ.")?
                    {
                        text.push(ch);
                    } else {
                        text.push_str(
                            quick_xml::escape::resolve_predefined_entity(&reference)
                                .ok_or("Tham chiếu DOCX không hợp lệ.")?,
                        );
                    }
                }
            }
            Event::End(tag) => match tag.local_name().as_ref() {
                "t" => in_text = false,
                "p" => {
                    if let Some((text, heading)) = paragraph.take() {
                        if heading && !text.trim().is_empty() {
                            output
                                .headings
                                .push((output.text.len(), text.trim().to_owned()));
                        }
                        output.text.push_str(&text);
                        output.text.push('\n');
                    }
                }
                "body" => in_body = false,
                _ => {}
            },
            Event::DocType(_) => return Err("Tệp DOCX có khai báo XML không được hỗ trợ.".into()),
            Event::Eof if !saw_body || in_body || paragraph.is_some() => {
                return Err("Phần văn bản DOCX chưa hoàn chỉnh.".into());
            }
            Event::Eof => break,
            _ => {}
        }
    }
    Ok(output)
}

fn read_markdown(markdown: &str) -> (String, Vec<(usize, String)>) {
    let mut text = String::new();
    let mut headings = Vec::new();
    let mut fence = None::<(char, usize)>;
    for line in markdown.lines() {
        let trimmed = line.trim_start();
        if line.len() - trimmed.len() <= 3
            && let Some(ch @ ('`' | '~')) = trimmed.chars().next()
        {
            let n = trimmed.chars().take_while(|value| *value == ch).count();
            if n >= 3 {
                if fence.is_some_and(|(mark, size)| {
                    ch == mark && n >= size && trimmed[n..].trim().is_empty()
                }) {
                    fence = None;
                } else if fence.is_none() {
                    fence = Some((ch, n));
                }
            }
        }
        let hashes = trimmed.bytes().take_while(|ch| *ch == b'#').count();
        if fence.is_none()
            && line.len() - trimmed.len() <= 3
            && (1..=6).contains(&hashes)
            && trimmed[hashes..].starts_with([' ', '\t'])
        {
            let title = trimmed[hashes..].trim();
            let without_marks = title.trim_end_matches('#');
            let title = if without_marks.ends_with([' ', '\t']) {
                without_marks.trim_end()
            } else {
                title
            };
            if !title.is_empty() {
                let title = unescape(title);
                headings.push((text.len(), title.clone()));
                text.push_str(&title);
                text.push('\n');
                continue;
            }
        }
        if !trimmed.starts_with("<a id=\"chapter-") || !trimmed.ends_with("\"></a>") {
            text.push_str(&unescape(line));
            text.push('\n');
        }
    }
    (text, headings)
}

fn unescape(line: &str) -> String {
    let mut chars = line.chars().peekable();
    let mut text = String::with_capacity(line.len());
    while let Some(ch) = chars.next() {
        if ch == '\\' && chars.peek().is_some_and(char::is_ascii_punctuation) {
            text.push(chars.next().expect("peeked punctuation"));
        } else {
            text.push(ch);
        }
    }
    reader_epub::decode_xml_entities(&text)
}
