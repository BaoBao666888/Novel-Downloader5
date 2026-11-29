use std::collections::BTreeMap;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::Deserialize;
use tempfile::NamedTempFile;
use zip::{CompressionMethod, ZipWriter, write::SimpleFileOptions};

use crate::{
    CoreError,
    epub_export::{EpubOptions, xml},
    reader_document::WORD_NS,
};

#[derive(Clone, Copy, Default, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BookFormat {
    #[default]
    Epub,
    Html,
    Docx,
    Markdown,
    Txt,
    Zip,
}

impl BookFormat {
    pub fn file_type(self) -> (&'static str, &'static str) {
        match self {
            Self::Epub => ("epub", "Sách EPUB"),
            Self::Html => ("html", "Trang HTML"),
            Self::Docx => ("docx", "Tài liệu Word"),
            Self::Markdown => ("md", "Tài liệu Markdown"),
            Self::Txt => ("txt", "Văn bản UTF-8"),
            Self::Zip => ("zip", "ZIP từng chương"),
        }
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct PlainTextOptions {
    pub bom: bool,
    pub windows_newlines: bool,
    pub chapter_file_titles: bool,
}

impl Default for PlainTextOptions {
    fn default() -> Self {
        Self { bom: false, windows_newlines: false, chapter_file_titles: true }
    }
}

struct Chapter {
    title: String,
    offset: u64,
    size: u64,
}

pub struct DocumentWriter {
    format: BookFormat,
    options: EpubOptions,
    chapters: BTreeMap<usize, Chapter>,
    contents: NamedTempFile,
    plain: PlainTextOptions,
}

impl DocumentWriter {
    pub fn new(path: &Path, format: BookFormat, options: EpubOptions) -> Result<Self, CoreError> {
        if format == BookFormat::Epub {
            return Err("Hãy dùng bộ xuất EPUB cho định dạng này.".into());
        }
        if options.title.trim().is_empty()
            || options.title.len() > 4096
            || options.author.len() > 4096
            || options.description.len() > 256 * 1024
            || options.language.len() > 63
        {
            return Err("Thông tin sách không hợp lệ.".into());
        }
        Ok(Self {
            format,
            options,
            chapters: BTreeMap::new(),
            contents: NamedTempFile::new_in(parent(path)?)?,
            plain: PlainTextOptions::default(),
        })
    }

    pub fn with_plain_options(mut self, plain: PlainTextOptions) -> Self {
        self.plain = plain;
        self
    }

    pub fn text(&mut self, index: usize, title: &str, text: &str) -> Result<(), CoreError> {
        if self.chapters.contains_key(&index) {
            return Err("Mục lục có chương trùng.".into());
        }
        if text.trim().is_empty() {
            return Err("Nội dung chương trống.".into());
        }
        let mut output = self.contents.as_file_mut();
        let offset = output.stream_position()?;
        let fallback = format!("Chương {}", index.saturating_add(1));
        let title = title.trim();
        let title = if title.is_empty() { &fallback } else { title };

        match self.format {
            BookFormat::Html => {
                writeln!(output, "<section id=\"chapter-{index}\">")?;
                if self.options.show_chapter_titles {
                    writeln!(output, "<h2>{}</h2>", xml(title))?;
                }
                html_paragraphs(&mut output, text)?;
                writeln!(output, "</section>")?;
            }
            BookFormat::Markdown => {
                writeln!(output, "<a id=\"chapter-{index}\"></a>\n")?;
                if self.options.show_chapter_titles {
                    writeln!(output, "## {}\n", markdown(title))?;
                }
                for line in text.lines() {
                    writeln!(output, "{}\n", markdown(line))?;
                }
            }
            BookFormat::Docx => {
                let heading = if self.options.show_chapter_titles {
                    title
                } else {
                    ""
                };
                writeln!(
                    output,
                    "<w:p>{}<w:bookmarkStart w:id=\"{index}\" w:name=\"chapter_{index}\"/>{}<w:bookmarkEnd w:id=\"{index}\"/></w:p>",
                    if heading.is_empty() {
                        ""
                    } else {
                        "<w:pPr><w:pStyle w:val=\"Heading1\"/></w:pPr>"
                    },
                    word_run(heading)
                )?;
                for line in text.lines() {
                    writeln!(output, "<w:p>{}</w:p>", word_run(line))?;
                }
            }
            BookFormat::Txt | BookFormat::Zip => {
                if self.format == BookFormat::Zip && self.plain.bom {
                    output.write_all(b"\xef\xbb\xbf")?;
                }
                let text = text.trim_start();
                let (first, rest) = text.split_once('\n').unwrap_or((text, ""));
                let has_title = first.trim() == title;
                if self.options.show_chapter_titles && !has_title {
                    plain_line(&mut output, title, self.plain)?;
                    plain_line(&mut output, "", self.plain)?;
                }
                let body = if !self.options.show_chapter_titles && has_title { rest.trim_start() } else { text };
                for line in body.lines() { plain_line(&mut output, line, self.plain)?; }
                if self.format == BookFormat::Txt { plain_line(&mut output, "", self.plain)?; }
            }
            BookFormat::Epub => unreachable!("checked in constructor"),
        }

        let size = output.stream_position()? - offset;
        self.chapters.insert(
            index,
            Chapter {
                title: title.to_owned(),
                offset,
                size,
            },
        );
        Ok(())
    }

    pub fn finish(mut self, path: &Path, cancel: &AtomicBool) -> Result<u64, CoreError> {
        if self.chapters.is_empty() {
            return Err("Chưa có chương nào để xuất.".into());
        }
        let mut stage = NamedTempFile::new_in(parent(path)?)?;
        if self.format == BookFormat::Docx {
            let mut zip = ZipWriter::new(stage.as_file_mut());
            let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
            for (name, value) in WORD_PARTS {
                zip.start_file(*name, opts)?;
                zip.write_all(value.as_bytes())?;
            }
            zip.start_file("docProps/core.xml", opts)?;
            write!(
                zip,
                r#"<?xml version="1.0" encoding="UTF-8"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>{}</dc:title><dc:creator>{}</dc:creator><dc:language>{}</dc:language></cp:coreProperties>"#,
                xml(&self.options.title),
                xml(&self.options.author),
                xml(&self.options.language)
            )?;
            zip.start_file("word/document.xml", opts.large_file(true))?;
            self.write_to(&mut zip, cancel)?;
            zip.finish()?;
        } else if self.format == BookFormat::Zip {
            self.write_archive(&mut stage, cancel)?;
        } else {
            self.write_to(&mut stage, cancel)?;
        }
        if cancel.load(Ordering::Relaxed) {
            return Err("Đã hủy xuất sách.".into());
        }
        stage.as_file().sync_all()?;
        let bytes = stage.as_file().metadata()?.len();
        stage.persist(path)?;
        Ok(bytes)
    }

    fn write_archive(&mut self, stage: &mut NamedTempFile, cancel: &AtomicBool) -> Result<(), CoreError> {
        let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        let mut zip = ZipWriter::new(stage.as_file_mut());
        zip.start_file("book.json", options)?;
        serde_json::to_writer(&mut zip, &serde_json::json!({
            "format": "novel-studio/chapters/v1",
            "title": self.options.title,
            "author": self.options.author,
            "description": if self.options.include_intro { self.options.description.as_str() } else { "" },
            "language": self.options.language,
        }))?;
        let mut toc = self.options.include_toc_page.then(String::new);
        let source = self.contents.as_file_mut();
        for (position, chapter) in &self.chapters {
            if cancel.load(Ordering::Relaxed) { return Err("Đã hủy xuất sách.".into()); }
            let number = position.checked_add(1).ok_or("Số chương không hợp lệ.")?;
            let name = if self.plain.chapter_file_titles {
                let title = crate::vbook::download::sanitize_entry_title(&chapter.title, number);
                format!("{number:08}/{title}.txt")
            } else {
                format!("{number:08}.txt")
            };
            if let Some(toc) = &mut toc {
                use std::fmt::Write;
                writeln!(toc, "{}\t{}", name, chapter.title.replace(['\n', '\r', '\t'], " "))?;
            }
            zip.start_file(name, options.large_file(true))?;
            copy_chapter(source, &mut zip, chapter)?;
        }
        if let Some(toc) = toc {
            zip.start_file("muc-luc.tsv", options)?;
            zip.write_all(toc.as_bytes())?;
        }
        zip.finish()?;
        Ok(())
    }

    fn write_to(&mut self, mut output: impl Write, cancel: &AtomicBool) -> Result<(), CoreError> {
        let EpubOptions {
            title,
            author,
            description,
            language,
            include_intro,
            include_toc_page,
            ..
        } = &self.options;
        let intro = *include_intro && !description.trim().is_empty();
        match self.format {
            BookFormat::Html => {
                writeln!(
                    output,
                    r#"<!doctype html><html lang="{}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="author" content="{}"><title>{}</title><style>body{{max-width:70ch;margin:2em auto;padding:0 1em;line-height:1.65;font:1.1em/1.65 Georgia,serif}}p{{white-space:pre-wrap}}a{{color:inherit}}h1,h2{{line-height:1.25}}</style></head><body><main><h1>{}</h1>"#,
                    xml(language),
                    xml(author),
                    xml(title),
                    xml(title)
                )?;
                if !author.is_empty() {
                    writeln!(output, "<p>{}</p>", xml(author))?;
                }
                if intro {
                    writeln!(output, "<aside>")?;
                    html_paragraphs(&mut output, description)?;
                    writeln!(output, "</aside>")?;
                }
                if *include_toc_page {
                    writeln!(
                        output,
                        "<nav aria-label=\"Mục lục\"><strong>Mục lục</strong><ol>"
                    )?;
                    for (index, chapter) in &self.chapters {
                        writeln!(
                            output,
                            "<li><a href=\"#chapter-{index}\">{}</a></li>",
                            xml(&chapter.title)
                        )?;
                    }
                    writeln!(output, "</ol></nav>")?;
                }
            }
            BookFormat::Markdown => {
                writeln!(output, "# {}\n", markdown(title))?;
                if !author.is_empty() {
                    writeln!(output, "{}\n", markdown(author))?;
                }
                if intro {
                    for line in description.lines() {
                        writeln!(output, "{}\n", markdown(line))?;
                    }
                }
                if *include_toc_page {
                    writeln!(output, "**Mục lục**\n")?;
                    for (index, chapter) in &self.chapters {
                        writeln!(output, "- [{}](#chapter-{index})", markdown(&chapter.title))?;
                    }
                    writeln!(output)?;
                }
            }
            BookFormat::Docx => {
                writeln!(
                    output,
                    r#"<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="{WORD_NS}"><w:body>"#
                )?;
                writeln!(
                    output,
                    "<w:p><w:pPr><w:pStyle w:val=\"Title\"/></w:pPr>{}</w:p>",
                    word_run(title)
                )?;
                if !author.is_empty() {
                    writeln!(output, "<w:p>{}</w:p>", word_run(author))?;
                }
                if intro {
                    for line in description.lines() {
                        writeln!(output, "<w:p>{}</w:p>", word_run(line))?;
                    }
                }
                if *include_toc_page {
                    writeln!(output, "<w:p>{}</w:p>", word_run("Mục lục"))?;
                    for (index, chapter) in &self.chapters {
                        writeln!(
                            output,
                            "<w:p><w:hyperlink w:anchor=\"chapter_{index}\">{}</w:hyperlink></w:p>",
                            word_run(&chapter.title)
                        )?;
                    }
                }
            }
            BookFormat::Txt => {
                if self.plain.bom { output.write_all(b"\xef\xbb\xbf")?; }
                plain_line(&mut output, title, self.plain)?;
                if !author.is_empty() { plain_line(&mut output, author, self.plain)?; }
                plain_line(&mut output, "", self.plain)?;
                if intro {
                    for line in description.lines() { plain_line(&mut output, line, self.plain)?; }
                    plain_line(&mut output, "", self.plain)?;
                }
                if *include_toc_page {
                    plain_line(&mut output, "Mục lục", self.plain)?;
                    for chapter in self.chapters.values() { plain_line(&mut output, &chapter.title, self.plain)?; }
                    plain_line(&mut output, "", self.plain)?;
                }
            }
            BookFormat::Zip => unreachable!("handled by write_archive"),
            BookFormat::Epub => unreachable!("checked in constructor"),
        }
        let spool = self.contents.as_file_mut();
        for chapter in self.chapters.values() {
            if cancel.load(Ordering::Relaxed) {
                return Err("Đã hủy xuất sách.".into());
            }
            copy_chapter(spool, &mut output, chapter)?;
        }
        match self.format {
            BookFormat::Html => writeln!(output, "</main></body></html>")?,
            BookFormat::Docx => writeln!(output, "</w:body></w:document>")?,
            BookFormat::Markdown | BookFormat::Txt => {}
            BookFormat::Zip => unreachable!("handled by write_archive"),
            BookFormat::Epub => unreachable!("checked in constructor"),
        }
        Ok(())
    }
}

fn copy_chapter(
    source: &mut std::fs::File, output: &mut impl Write, chapter: &Chapter,
) -> Result<(), CoreError> {
    source.seek(SeekFrom::Start(chapter.offset))?;
    if io::copy(&mut source.take(chapter.size), output)? != chapter.size {
        return Err("Không đọc đủ nội dung tạm.".into());
    }
    Ok(())
}

fn plain_line(output: &mut impl Write, text: &str, options: PlainTextOptions) -> io::Result<()> {
    output.write_all(text.as_bytes())?;
    output.write_all(if options.windows_newlines { b"\r\n" } else { b"\n" })
}

fn parent(path: &Path) -> Result<&Path, CoreError> {
    path.parent()
        .filter(|p| !p.as_os_str().is_empty())
        .ok_or_else(|| "Thiếu thư mục xuất sách.".into())
}

fn html_paragraphs(mut output: impl Write, text: &str) -> io::Result<()> {
    for line in text.lines().filter(|line| !line.trim().is_empty()) {
        writeln!(output, "<p>{}</p>", xml(line))?;
    }
    Ok(())
}

fn word_run(text: &str) -> String {
    let text = xml(text);
    let text = text.replace('\t', "</w:t><w:tab/><w:t xml:space=\"preserve\">");
    format!("<w:r><w:t xml:space=\"preserve\">{text}</w:t></w:r>")
}

fn markdown(text: &str) -> String {
    let mut escaped = String::with_capacity(text.len());
    for ch in text.chars() {
        match ch {
            '\n' | '\r' => escaped.push(' '),
            '<' => escaped.push_str("&lt;"),
            '>' => escaped.push_str("&gt;"),
            '&' => escaped.push_str("&amp;"),
            '\\' | '`' | '*' | '_' | '[' | ']' | '#' | '!' | '|' | '-' | '+' | '.' | ')' => {
                escaped.push('\\');
                escaped.push(ch);
            }
            other => escaped.push(other),
        }
    }
    escaped
}

const WORD_PARTS: &[(&str, &str)] = &[
    (
        "[Content_Types].xml",
        r#"<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>"#,
    ),
    (
        "_rels/.rels",
        r#"<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>"#,
    ),
    (
        "word/_rels/document.xml.rels",
        r#"<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>"#,
    ),
    (
        "word/styles.xml",
        r#"<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="44"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/></w:rPr></w:style></w:styles>"#,
    ),
];

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::{Library, ReadCache};

    fn options() -> EpubOptions {
        EpubOptions {
            title: "Đêm & sáng".into(),
            author: "Tác giả".into(),
            description: "Mở đầu & lời tựa".into(),
            language: "vi".into(),
            include_intro: true,
            include_toc_page: true,
            show_chapter_titles: true,
        }
    }

    #[test]
    fn text_and_zip_apply_chapter_selection_encoding_and_metadata() {
        let dir = tempfile::tempdir().unwrap();
        let cancel = AtomicBool::new(false);
        let plain = PlainTextOptions { bom: true, windows_newlines: true, chapter_file_titles: false };
        for format in [BookFormat::Txt, BookFormat::Zip] {
            let mut settings = options();
            settings.language = "zh-Hant".into();
            settings.show_chapter_titles = false;
            let path = dir.path().join(format!("selection.{}", format.file_type().0));
            let mut writer = DocumentWriter::new(&path, format, settings).unwrap().with_plain_options(plain);
            writer.text(3, "Chương bốn", "Chương bốn\n\nTiếng gió.").unwrap();
            writer.text(2, "Chương ba", "Nắng lên.").unwrap();
            writer.finish(&path, &cancel).unwrap();
            if format == BookFormat::Txt {
                let bytes = std::fs::read(&path).unwrap();
                assert!(bytes.starts_with(&[0xef, 0xbb, 0xbf]));
                let body = std::str::from_utf8(&bytes[3..]).unwrap();
                assert!(body.starts_with("Đêm & sáng\r\nTác giả\r\n"));
                assert!(body.contains("Mục lục\r\nChương ba\r\nChương bốn\r\n"));
                assert!(body.contains("Nắng lên.\r\n\r\nTiếng gió."));
            } else {
                let mut zip = zip::ZipArchive::new(std::fs::File::open(&path).unwrap()).unwrap();
                let mut chapter = Vec::new();
                zip.by_name("00000004.txt").unwrap().read_to_end(&mut chapter).unwrap();
                assert_eq!(&chapter[..3], &[0xef, 0xbb, 0xbf]);
                assert_eq!(&chapter[3..], "Tiếng gió.\r\n".as_bytes());
                assert!(zip.by_name("00000001.txt").is_err());
                let metadata = crate::library::import_metadata(&path);
                assert_eq!(metadata.language, "zh-Hant");
                assert_eq!(metadata.title, "Đêm & sáng");
            }
        }
    }

    #[test]
    fn exports_three_document_formats_and_imports_them_together() {
        let dir = tempfile::tempdir().unwrap();
        let mut paths = Vec::new();
        for format in [BookFormat::Docx, BookFormat::Html, BookFormat::Markdown] {
            let path = dir.path().join(format!("Sách.{}", format.file_type().0));
            let mut writer = DocumentWriter::new(&path, format, options()).unwrap();
            writer.text(19, "Trăng lên", "Sau cùng & kết.").unwrap();
            writer
                .text(3, "Bình minh", "Tiếng gió & <lá>\nDòng thứ hai.")
                .unwrap();
            assert!(!path.exists());
            assert!(writer.finish(&path, &AtomicBool::new(false)).unwrap() > 0);
            paths.push(path);
        }
        let library = Library::new(dir.path().join("library"));
        library.import(paths).unwrap();
        let items = library.list().unwrap();
        assert_eq!(items.len(), 3);
        let mut cache = ReadCache::default();
        for item in items {
            let list = library
                .chapters_cached(item.id(), &mut cache, None)
                .unwrap();
            let dawn = list
                .chapters
                .iter()
                .position(|chapter| chapter.title == "Bình minh")
                .unwrap();
            let dusk = list
                .chapters
                .iter()
                .position(|chapter| chapter.title == "Trăng lên")
                .unwrap();
            assert!(dawn < dusk);
            let chapter = library
                .read_chapter_without_progress(item.id(), dawn, &mut cache)
                .unwrap();
            assert!(
                chapter.text.contains("Tiếng gió & <lá>"),
                "{}",
                chapter.text
            );
            assert!(!chapter.text.contains("Sau cùng"));
        }
    }

    #[test]
    fn cancelling_export_preserves_existing_destination() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Một.html");
        std::fs::write(&path, b"keep").unwrap();
        let mut writer = DocumentWriter::new(&path, BookFormat::Html, options()).unwrap();
        writer.text(0, "Chương 1", "Dòng mở đầu.").unwrap();
        assert!(writer.finish(&path, &AtomicBool::new(true)).is_err());
        assert_eq!(std::fs::read(path).unwrap(), b"keep");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}
