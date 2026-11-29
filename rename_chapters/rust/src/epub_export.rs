use std::collections::BTreeMap;
use std::fs::File;
use std::io::Write;
use std::path::Path;

use serde::Deserialize;
use sha2::{Digest, Sha256};
use tempfile::{NamedTempFile, TempPath};
use zip::{CompressionMethod, ZipWriter, write::SimpleFileOptions};

use crate::CoreError;
use crate::vbook::offline::image_suffix;

const STYLE: &str = "body{line-height:1.65;margin:5%}h1{line-height:1.25}p{margin:.75em 0;white-space:pre-wrap}img{display:block;max-width:100%;height:auto;margin:0 auto}figure{margin:0 0 .5em}.cover{text-align:center}";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpubOptions {
    pub title: String,
    pub author: String,
    pub description: String,
    pub language: String,
    pub include_intro: bool,
    pub include_toc_page: bool,
    pub show_chapter_titles: bool,
}

struct Chapter {
    title: String,
    section: Option<String>,
}

pub struct EpubWriter {
    zip: ZipWriter<File>,
    stage: TempPath,
    options: EpubOptions,
    chapters: BTreeMap<usize, Chapter>,
    images: Vec<(String, &'static str)>,
    cover: Option<(String, &'static str)>,
    identity: Sha256,
}

impl EpubWriter {
    pub fn new(output: &Path, mut options: EpubOptions) -> Result<Self, CoreError> {
        options.title = xml(&options.title).trim().to_owned();
        options.author = xml(&options.author).trim().to_owned();
        if options.title.is_empty()
            || options.title.len() > 4096
            || options.author.len() > 4096
            || options.description.len() > 256 * 1024
        {
            return Err("Tên sách, tác giả hoặc giới thiệu không hợp lệ.".into());
        }
        let language = options.language.trim();
        let mut parts = language.split('-');
        if !parts.next().is_some_and(|part| {
            (2..=8).contains(&part.len()) && part.bytes().all(|c| c.is_ascii_alphabetic())
        }) || language.len() > 63
            || !parts.all(|part| {
                (1..=8).contains(&part.len()) && part.bytes().all(|c| c.is_ascii_alphanumeric())
            })
        {
            return Err("Mã ngôn ngữ không hợp lệ. Ví dụ: vi, en, zh-Hant.".into());
        }
        options.language = language.to_owned();
        let parent = output.parent().ok_or("Thiếu thư mục xuất sách.")?;
        let stage = NamedTempFile::new_in(parent)?;
        let (file, stage) = stage.into_parts();
        let mut writer = Self {
            zip: ZipWriter::new(file),
            stage,
            options,
            chapters: BTreeMap::new(),
            images: Vec::new(),
            cover: None,
            identity: Sha256::new(),
        };
        writer.zip.start_file(
            "mimetype",
            SimpleFileOptions::default().compression_method(CompressionMethod::Stored),
        )?;
        writer.zip.write_all(b"application/epub+zip")?;
        writer.add("META-INF/container.xml", br#"<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>"#)?;
        writer.add("EPUB/book.css", STYLE.as_bytes())?;
        Ok(writer)
    }

    fn add(&mut self, path: &str, content: &[u8]) -> Result<(), CoreError> {
        self.identity.update(path);
        self.identity.update(Sha256::digest(content));
        self.zip.start_file(
            path,
            SimpleFileOptions::default().compression_method(CompressionMethod::Deflated),
        )?;
        self.zip.write_all(content)?;
        Ok(())
    }

    fn page(&mut self, name: &str, title: &str, body: &str) -> Result<(), CoreError> {
        let language = &self.options.language;
        let content = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="{language}" lang="{language}">
<head><title>{title}</title><link rel="stylesheet" type="text/css" href="book.css"/></head><body>{body}</body></html>"#
        );
        self.add(&format!("EPUB/{name}"), content.as_bytes())
    }

    pub fn cover(&mut self, bytes: &[u8]) -> Result<(), CoreError> {
        let (extension, mime) = image_type(bytes)?;
        let path = format!("cover.{extension}");
        self.add(&format!("EPUB/{path}"), bytes)?;
        let title = self.options.title.clone();
        self.page("cover.xhtml", &title, &format!(
            "<section class=\"cover\" epub:type=\"cover\"><img src=\"{path}\" alt=\"{title}\"/></section>"
        ))?;
        self.cover = Some((path, mime));
        Ok(())
    }

    pub fn text(
        &mut self,
        index: usize,
        title: &str,
        section: Option<&str>,
        text: &str,
    ) -> Result<(), CoreError> {
        if text.trim().is_empty() {
            return Err("Nội dung chương trống.".into());
        }
        self.chapter(index, title, section, &paragraphs(text))
    }

    pub fn image(&mut self, index: usize, page: usize, bytes: &[u8]) -> Result<String, CoreError> {
        let (extension, mime) = image_type(bytes)?;
        let path = format!("image-{index}-{page}.{extension}");
        self.add(&format!("EPUB/{path}"), bytes)?;
        self.images.push((path.clone(), mime));
        Ok(path)
    }

    pub fn comic(
        &mut self,
        index: usize,
        title: &str,
        section: Option<&str>,
        images: &[String],
    ) -> Result<(), CoreError> {
        let body = images
            .iter()
            .enumerate()
            .map(|(index, path)| {
                format!(
                    "<figure><img src=\"{}\" alt=\"Trang {}\"/></figure>",
                    xml(path),
                    index + 1
                )
            })
            .collect::<String>();
        self.chapter(index, title, section, &body)
    }

    fn chapter(
        &mut self,
        index: usize,
        title: &str,
        section: Option<&str>,
        body: &str,
    ) -> Result<(), CoreError> {
        if self.chapters.contains_key(&index) {
            return Err("Mục lục có chương trùng.".into());
        }
        let mut title = xml(title.trim());
        if title.is_empty() {
            title = format!("Chương {}", index.saturating_add(1));
        }
        let heading = if self.options.show_chapter_titles {
            format!("<h1>{title}</h1>")
        } else {
            String::new()
        };
        self.page(
            &format!("chapter-{index}.xhtml"),
            &title,
            &format!("<section epub:type=\"chapter\">{heading}{body}</section>"),
        )?;
        self.chapters.insert(
            index,
            Chapter {
                title,
                section: section.map(xml).filter(|value| !value.trim().is_empty()),
            },
        );
        Ok(())
    }

    pub fn finish(mut self, output: &Path, modified: &str) -> Result<u64, CoreError> {
        if self.chapters.is_empty() {
            return Err("Chưa có chương nào để xuất.".into());
        }
        let intro = self.options.include_intro && !self.options.description.trim().is_empty();
        if intro {
            let description = paragraphs(&self.options.description);
            self.page(
                "intro.xhtml",
                "Giới thiệu",
                &format!(
                    "<section epub:type=\"introduction\"><h1>Giới thiệu</h1>{description}</section>"
                ),
            )?;
        }

        let mut nav = String::from("<nav epub:type=\"toc\" id=\"toc\"><h1>Mục lục</h1><ol>");
        let mut manifest = String::from(
            "<item id=\"nav\" href=\"nav.xhtml\" media-type=\"application/xhtml+xml\" properties=\"nav\"/><item id=\"style\" href=\"book.css\" media-type=\"text/css\"/>",
        );
        let mut spine = String::new();
        if let Some((image, mime)) = &self.cover {
            manifest.push_str(&format!("<item id=\"cover-image\" href=\"{image}\" media-type=\"{mime}\" properties=\"cover-image\"/>"));
            add_page_entry(&mut manifest, &mut spine, "cover");
        }
        if intro {
            add_page_entry(&mut manifest, &mut spine, "intro");
            nav.push_str("<li><a href=\"intro.xhtml\">Giới thiệu</a></li>");
        }
        if self.options.include_toc_page {
            spine.push_str("<itemref idref=\"nav\"/>");
        }

        let mut previous = None;
        for (index, chapter) in &self.chapters {
            let section = chapter.section.as_deref();
            if section != previous {
                if previous.is_some() {
                    nav.push_str("</ol></li>");
                }
                if let Some(section) = section {
                    nav.push_str(&format!("<li><span>{section}</span><ol>"));
                }
                previous = section;
            }
            nav.push_str(&format!(
                "<li><a href=\"chapter-{index}.xhtml\">{}</a></li>",
                chapter.title
            ));
            add_page_entry(&mut manifest, &mut spine, &format!("chapter-{index}"));
        }
        if previous.is_some() {
            nav.push_str("</ol></li>");
        }
        nav.push_str("</ol></nav>");
        self.page("nav.xhtml", "Mục lục", &nav)?;

        for (index, (path, mime)) in self.images.iter().enumerate() {
            manifest.push_str(&format!(
                "<item id=\"img-{index}\" href=\"{path}\" media-type=\"{mime}\"/>"
            ));
        }
        let title = &self.options.title;
        let language = &self.options.language;
        let author = &self.options.author;
        let creator = if author.is_empty() {
            String::new()
        } else {
            format!("<dc:creator>{author}</dc:creator>")
        };
        let description = if intro {
            format!(
                "<dc:description>{}</dc:description>",
                xml(&self.options.description)
            )
        } else {
            String::new()
        };
        self.identity.update(title);
        self.identity.update(author);
        let identifier = format!("{:x}", self.identity.clone().finalize());
        let package = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">urn:sha256:{identifier}</dc:identifier>
<dc:title>{title}</dc:title><dc:language>{language}</dc:language>{creator}{description}<meta property="dcterms:modified">{modified}</meta></metadata>
<manifest>{manifest}</manifest><spine>{spine}</spine></package>"#
        );
        self.add("EPUB/book.opf", package.as_bytes())?;
        let file = self.zip.finish()?;
        file.sync_all()?;
        let bytes = file.metadata()?.len();
        drop(file);
        self.stage.persist(output)?;
        Ok(bytes)
    }
}

fn add_page_entry(manifest: &mut String, spine: &mut String, id: &str) {
    manifest.push_str(&format!(
        "<item id=\"{id}\" href=\"{id}.xhtml\" media-type=\"application/xhtml+xml\"/>"
    ));
    spine.push_str(&format!("<itemref idref=\"{id}\"/>"));
}

fn image_type(bytes: &[u8]) -> Result<(&'static str, &'static str), CoreError> {
    if bytes.len() > 16 * 1024 * 1024 {
        return Err("Ảnh trong EPUB vượt quá 16 MB.".into());
    }
    match image_suffix(bytes) {
        Some("jpg") => Ok(("jpg", "image/jpeg")),
        Some("png") => Ok(("png", "image/png")),
        Some("gif") => Ok(("gif", "image/gif")),
        Some("webp") => Ok(("webp", "image/webp")),
        _ => Err("EPUB cần ảnh JPG, PNG, GIF hoặc WebP.".into()),
    }
}

fn paragraphs(text: &str) -> String {
    text.lines()
        .filter(|line| !line.trim().is_empty())
        .map(|line| format!("<p>{}</p>", xml(line)))
        .collect()
}

pub(crate) fn xml(value: &str) -> String {
    let mut result = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '&' => result.push_str("&amp;"),
            '<' => result.push_str("&lt;"),
            '>' => result.push_str("&gt;"),
            '"' => result.push_str("&quot;"),
            '\t'
            | '\n'
            | '\r'
            | '\u{20}'..='\u{d7ff}'
            | '\u{e000}'..='\u{fffd}'
            | '\u{10000}'..='\u{10ffff}' => result.push(ch),
            _ => {}
        }
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    #[test]
    fn epub_has_stored_mimetype_ordered_chapters_and_escaped_metadata() {
        let dir = tempfile::tempdir().unwrap();
        let out = dir.path().join("book.epub");
        let mut writer = EpubWriter::new(
            &out,
            EpubOptions {
                title: "Một & hai".into(),
                author: "Tác <giả>".into(),
                description: "Lời mở đầu".into(),
                language: "vi".into(),
                include_intro: true,
                include_toc_page: false,
                show_chapter_titles: false,
            },
        )
        .unwrap();
        writer
            .text(4, "Chương 5", Some("Quyển A"), "Nội dung & <chữ>\0")
            .unwrap();
        writer
            .text(2, "Chương 3", Some("Quyển A"), "Đoạn đầu")
            .unwrap();
        assert!(!out.exists());
        writer.finish(&out, "2026-11-29T00:00:00Z").unwrap();
        let mut zip = zip::ZipArchive::new(File::open(&out).unwrap()).unwrap();
        let mut first = zip.by_index(0).unwrap();
        assert_eq!(first.name(), "mimetype");
        assert_eq!(first.compression(), CompressionMethod::Stored);
        let mut mime = String::new();
        first.read_to_string(&mut mime).unwrap();
        assert_eq!(mime, "application/epub+zip");
        drop(first);
        let mut opf = String::new();
        zip.by_name("EPUB/book.opf")
            .unwrap()
            .read_to_string(&mut opf)
            .unwrap();
        assert!(opf.contains("Một &amp; hai"));
        assert!(opf.contains("Tác &lt;giả&gt;"));
        assert!(!opf.contains("idref=\"nav\""));
        assert!(opf.find("idref=\"chapter-2\"") < opf.find("idref=\"chapter-4\""));
        let mut chapter = String::new();
        zip.by_name("EPUB/chapter-4.xhtml")
            .unwrap()
            .read_to_string(&mut chapter)
            .unwrap();
        assert!(chapter.contains("Nội dung &amp; &lt;chữ&gt;"));
        assert!(!chapter.contains("<h1>"));
        let chapters = crate::reader_epub::list(&out).unwrap();
        assert_eq!(chapters.last().unwrap().title, "Chương 5");
    }
}
