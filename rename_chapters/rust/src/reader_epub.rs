use std::collections::{HashMap, HashSet};
use std::fs::File;
use std::path::Path;

use zip::ZipArchive;

use crate::CoreError;
use crate::library::natural_cmp;
use crate::reader_zip::{read_member, safe_member_name};
use crate::text_encoding::decode_zip_text;

const MAX_META_BYTES: usize = 2 * 1024 * 1024;
const MAX_HEADING_PROBE_BYTES: usize = 16 * 1024;

#[derive(Debug, Clone)]
pub struct EpubChapter {
    pub zip_index: usize,
    pub title: String,
    pub size: u64,
}

#[derive(Debug, Clone)]
struct ManifestItem {
    href_norm: String,
    media_type: String,
    is_nav: bool,
    is_cover: bool,
}

type ArchivePaths = (
    HashMap<String, (usize, u64)>,
    HashMap<String, String>,
    Vec<String>,
);

fn archive_entries(archive: &mut ZipArchive<File>) -> ArchivePaths {
    let mut files: HashMap<String, (usize, u64)> = HashMap::new();
    let mut files_lower: HashMap<String, String> = HashMap::new();
    let mut ordered_paths: Vec<String> = Vec::new();

    for index in 0..archive.len() {
        let Ok(file) = archive.by_index_raw(index) else {
            continue;
        };
        let Ok(norm) = safe_member_name(&file) else {
            continue;
        };
        let size = file.size();
        files_lower
            .entry(norm.to_ascii_lowercase())
            .or_insert_with(|| norm.clone());
        ordered_paths.push(norm.clone());
        files.insert(norm, (index, size));
    }

    (files, files_lower, ordered_paths)
}

pub fn metadata(path: &Path) -> Result<Option<crate::library::BookMetadata>, CoreError> {
    let mut archive = ZipArchive::new(File::open(path)?)?;
    let (files, lower, ordered) = archive_entries(&mut archive);
    let Some((index, _)) = find_opf_path(&mut archive, &files, &lower, &ordered)
        .and_then(|opf| resolve_archive_entry(&opf, &files, &lower))
    else {
        return Ok(None);
    };
    let (bytes, truncated) = read_member(&mut archive, index, MAX_META_BYTES)?;
    if truncated { return Ok(None); }
    let (xml, _) = decode_zip_text(&bytes, false);
    Ok(Some(read_dc_metadata(&xml)))
}

pub(crate) fn read_dc_metadata(xml: &str) -> crate::library::BookMetadata {
    use quick_xml::{Reader, events::Event};
    let mut result = crate::library::BookMetadata::default();
    let mut reader = Reader::from_str(xml);
    while let Ok(event) = reader.read_event() {
        let start = match event {
            Event::Start(start) => start,
            Event::Eof => break,
            _ => continue,
        };
        let field = match start.local_name().as_ref() {
            "title" => &mut result.title,
            "creator" => &mut result.author,
            "description" => &mut result.description,
            "language" => &mut result.language,
            _ => continue,
        };
        if !field.is_empty() { continue; }
        if let Ok(value) = reader.read_text(start.name()) {
            *field = decode_xml_entities(value.trim());
        }
    }
    result
}

pub fn cover(path: &Path, limit: usize) -> Result<Option<Vec<u8>>, CoreError> {
    let mut archive = ZipArchive::new(File::open(path)?)?;
    let (files, lower, ordered) = archive_entries(&mut archive);
    let manifest_cover = if let Some(opf) = find_opf_path(&mut archive, &files, &lower, &ordered)
        && let Some((index, _)) = resolve_archive_entry(&opf, &files, &lower)
    {
        let (bytes, truncated) = read_member(&mut archive, index, MAX_META_BYTES)?;
        let (xml, _) = decode_zip_text(&bytes, truncated);
        let parsed = parse_opf(&xml, parent_dir(&opf));
        parsed
            .manifest
            .values()
            .find(|item| item.is_cover)
            .or_else(|| {
                parsed
                    .cover_id
                    .as_ref()
                    .and_then(|id| parsed.manifest.get(id))
            })
            .map(|item| item.href_norm.clone())
    } else {
        None
    };
    let cover = manifest_cover.or_else(|| {
        ordered.into_iter().find(|name| {
            let name = name.rsplit('/').next().unwrap_or(name).to_ascii_lowercase();
            matches!(
                name.as_str(),
                "cover.jpg" | "cover.jpeg" | "cover.png" | "cover.webp"
            )
        })
    });
    if let Some(name) = cover
        && let Some((index, size)) = resolve_archive_entry(&name, &files, &lower)
        && size <= limit as u64
    {
        let (bytes, truncated) = read_member(&mut archive, index, limit)?;
        return Ok((!truncated).then_some(bytes));
    }
    Ok(None)
}

pub fn list(path: &Path) -> Result<Vec<EpubChapter>, CoreError> {
    let mut archive = ZipArchive::new(File::open(path)?)?;
    let (files, files_lower, ordered_paths) = archive_entries(&mut archive);

    let opf_path = find_opf_path(&mut archive, &files, &files_lower, &ordered_paths);
    let mut toc_titles: HashMap<String, String> = HashMap::new();
    let mut spine_entries: Vec<(String, usize, u64)> = Vec::new();
    let mut nav_or_ncx_paths: HashSet<String> = HashSet::new();

    if let Some(opf_rel) = opf_path
        && let Some((opf_idx, _)) = resolve_archive_entry(&opf_rel, &files, &files_lower)
        && let Ok((opf_bytes, truncated)) = read_member(&mut archive, opf_idx, MAX_META_BYTES)
    {
        let (opf_xml, _) = decode_zip_text(&opf_bytes, truncated);
        let opf_dir = parent_dir(&opf_rel);
        let parsed = parse_opf(&opf_xml, opf_dir);

        for item in parsed.manifest.values() {
            if item.is_nav
                || item
                    .media_type
                    .eq_ignore_ascii_case("application/x-dtbncx+xml")
                || item.href_norm.to_ascii_lowercase().ends_with(".ncx")
            {
                nav_or_ncx_paths.insert(item.href_norm.clone());
            }
        }

        // Ưu tiên EPUB 3 Nav trước, bổ sung/fallback EPUB 2 NCX nếu thiếu
        let mut nav_items: Vec<&ManifestItem> = parsed
            .manifest
            .values()
            .filter(|item| item.is_nav)
            .collect();
        nav_items.sort_by(|a, b| a.href_norm.cmp(&b.href_norm));
        for nav in nav_items {
            if let Some((nav_idx, _)) = resolve_archive_entry(&nav.href_norm, &files, &files_lower)
                && let Ok((bytes, trunc)) = read_member(&mut archive, nav_idx, MAX_META_BYTES)
            {
                let (html, _) = decode_zip_text(&bytes, trunc);
                let nav_dir = parent_dir(&nav.href_norm);
                for (target, title) in parse_epub3_nav(&html, nav_dir) {
                    toc_titles.entry(target).or_insert(title);
                }
            }
        }

        let ncx_item = parsed
            .spine_toc_id
            .as_deref()
            .and_then(|id| parsed.manifest.get(id))
            .or_else(|| {
                parsed.manifest.values().find(|item| {
                    item.media_type
                        .eq_ignore_ascii_case("application/x-dtbncx+xml")
                        || item.href_norm.to_ascii_lowercase().ends_with(".ncx")
                })
            });
        if let Some(ncx) = ncx_item
            && let Some((ncx_idx, _)) = resolve_archive_entry(&ncx.href_norm, &files, &files_lower)
            && let Ok((bytes, trunc)) = read_member(&mut archive, ncx_idx, MAX_META_BYTES)
        {
            let (xml, _) = decode_zip_text(&bytes, trunc);
            let ncx_dir = parent_dir(&ncx.href_norm);
            for (target, title) in parse_ncx(&xml, ncx_dir) {
                toc_titles.entry(target).or_insert(title);
            }
        }

        let mut seen_indices = HashSet::new();
        for idref in parsed.spine_idrefs {
            let Some(item) = parsed.manifest.get(&idref) else {
                continue;
            };
            if !is_content_item(item) {
                continue;
            }
            if let Some((zip_index, size)) =
                resolve_archive_entry(&item.href_norm, &files, &files_lower)
                && seen_indices.insert(zip_index)
            {
                spine_entries.push((item.href_norm.clone(), zip_index, size));
            }
        }
    }

    if spine_entries.is_empty() {
        let mut fallback_paths: Vec<String> = ordered_paths
            .into_iter()
            .filter(|p| is_html_path(p) && !nav_or_ncx_paths.contains(p))
            .collect();
        fallback_paths.sort_by(|a, b| natural_cmp(a, b));
        for path_str in fallback_paths {
            if let Some(&(zip_index, size)) = files.get(&path_str) {
                spine_entries.push((path_str, zip_index, size));
            }
        }
    }

    let mut chapters = Vec::with_capacity(spine_entries.len());
    for (idx, (href_norm, zip_index, size)) in spine_entries.into_iter().enumerate() {
        let mut title = lookup_toc_title(&href_norm, &toc_titles);
        if title.is_none()
            && let Ok((bytes, trunc)) =
                read_member(&mut archive, zip_index, MAX_HEADING_PROBE_BYTES)
        {
            let (snippet, _) = decode_zip_text(&bytes, trunc);
            title = extract_html_heading(&snippet);
        }
        let resolved_title = title
            .filter(|t| !t.is_empty() && !t.eq_ignore_ascii_case("unknown"))
            .unwrap_or_else(|| fallback_chapter_title(&href_norm, idx));
        chapters.push(EpubChapter {
            zip_index,
            title: resolved_title,
            size,
        });
    }

    Ok(chapters)
}

pub fn read_chapter(
    path: &Path,
    zip_index: usize,
    limit: usize,
) -> Result<(String, String, bool), CoreError> {
    let mut archive = ZipArchive::new(File::open(path)?)?;
    read_archived_chapter(&mut archive, zip_index, limit)
}

pub(crate) fn read_archived_chapter(
    archive: &mut ZipArchive<File>,
    zip_index: usize,
    limit: usize,
) -> Result<(String, String, bool), CoreError> {
    {
        let file = archive.by_index_raw(zip_index)?;
        let norm = safe_member_name(&file)?;
        if !is_html_path(&norm) {
            return Err("Mục này không phải nội dung chương HTML/XHTML hợp lệ.".into());
        }
    }
    let (bytes, truncated) = read_member(archive, zip_index, limit)?;
    let (raw_html, encoding) = decode_zip_text(&bytes, truncated);
    let plain = html_to_plain_text(&raw_html);
    Ok((plain, encoding, truncated))
}

fn find_opf_path(
    archive: &mut ZipArchive<File>,
    files: &HashMap<String, (usize, u64)>,
    files_lower: &HashMap<String, String>,
    ordered_paths: &[String],
) -> Option<String> {
    if let Some((container_idx, _)) =
        resolve_archive_entry("META-INF/container.xml", files, files_lower)
        && let Ok((bytes, trunc)) = read_member(archive, container_idx, MAX_META_BYTES)
    {
        let (xml, _) = decode_zip_text(&bytes, trunc);
        for token in scan_xml_tags(&xml) {
            if let TagKind::Start { name, attrs, .. } = token
                && local_name(name).eq_ignore_ascii_case("rootfile")
                && let Some(full_path) = attr_value(&attrs, "full-path")
            {
                let norm = resolve_rel_path("", &decode_xml_entities(&percent_decode(full_path)));
                if resolve_archive_entry(&norm, files, files_lower).is_some() {
                    return Some(norm);
                }
            }
        }
    }
    ordered_paths
        .iter()
        .find(|p| p.to_ascii_lowercase().ends_with(".opf"))
        .cloned()
}

struct ParsedOpf {
    manifest: HashMap<String, ManifestItem>,
    cover_id: Option<String>,
    spine_toc_id: Option<String>,
    spine_idrefs: Vec<String>,
}

fn parse_opf(xml: &str, opf_dir: &str) -> ParsedOpf {
    let mut manifest = HashMap::new();
    let mut cover_id = None;
    let mut spine_toc_id = None;
    let mut spine_idrefs = Vec::new();
    let mut in_spine = false;

    for token in scan_xml_tags(xml) {
        match token {
            TagKind::Start {
                name,
                attrs,
                self_closing,
            } => {
                let local = local_name(name);
                if local.eq_ignore_ascii_case("item") {
                    if let (Some(id), Some(href)) =
                        (attr_value(&attrs, "id"), attr_value(&attrs, "href"))
                    {
                        let decoded = decode_xml_entities(&percent_decode(href));
                        let href_norm = resolve_rel_path(opf_dir, strip_fragment(&decoded));
                        let media_type = attr_value(&attrs, "media-type")
                            .unwrap_or_default()
                            .trim()
                            .to_owned();
                        let is_nav = attr_value(&attrs, "properties").is_some_and(|props| {
                            props
                                .split_whitespace()
                                .any(|tok| tok.eq_ignore_ascii_case("nav"))
                        });
                        let is_cover = attr_value(&attrs, "properties").is_some_and(|props| {
                            props
                                .split_whitespace()
                                .any(|tok| tok.eq_ignore_ascii_case("cover-image"))
                        });
                        manifest.insert(
                            id.to_owned(),
                            ManifestItem {
                                href_norm,
                                media_type,
                                is_nav,
                                is_cover,
                            },
                        );
                    }
                } else if local.eq_ignore_ascii_case("meta")
                    && attr_value(&attrs, "name")
                        .is_some_and(|name| name.eq_ignore_ascii_case("cover"))
                {
                    cover_id = attr_value(&attrs, "content").map(ToOwned::to_owned);
                } else if local.eq_ignore_ascii_case("spine") {
                    if !self_closing {
                        in_spine = true;
                    }
                    if let Some(toc) = attr_value(&attrs, "toc") {
                        spine_toc_id = Some(toc.to_owned());
                    }
                } else if in_spine
                    && local.eq_ignore_ascii_case("itemref")
                    && let Some(idref) = attr_value(&attrs, "idref")
                {
                    let linear_no = attr_value(&attrs, "linear")
                        .is_some_and(|v| v.trim().eq_ignore_ascii_case("no"));
                    if !linear_no || spine_idrefs.is_empty() {
                        spine_idrefs.push(idref.to_owned());
                    }
                }
            }
            TagKind::End(name) => {
                if local_name(name).eq_ignore_ascii_case("spine") {
                    in_spine = false;
                }
            }
            TagKind::Text(_) => {}
        }
    }

    ParsedOpf {
        manifest,
        cover_id,
        spine_toc_id,
        spine_idrefs,
    }
}

fn parse_epub3_nav(html: &str, nav_dir: &str) -> Vec<(String, String)> {
    let mut toc_links = Vec::new();
    let mut any_nav_links = Vec::new();
    let mut nav_depth = 0usize;
    let mut current_nav_is_toc = false;
    let mut active_href: Option<String> = None;
    let mut active_text = String::new();

    for token in scan_xml_tags(html) {
        match token {
            TagKind::Start {
                name,
                attrs,
                self_closing,
            } => {
                let local = local_name(name);
                if local.eq_ignore_ascii_case("nav") && !self_closing {
                    if nav_depth == 0 {
                        current_nav_is_toc = attrs.iter().any(|(k, v)| {
                            local_name(k).eq_ignore_ascii_case("type")
                                && v.split_whitespace()
                                    .any(|tok| tok.eq_ignore_ascii_case("toc"))
                        });
                    }
                    nav_depth += 1;
                } else if nav_depth > 0
                    && local.eq_ignore_ascii_case("a")
                    && !self_closing
                    && let Some(href) = attr_value(&attrs, "href")
                {
                    let decoded = decode_xml_entities(&percent_decode(href));
                    let target = resolve_rel_path(nav_dir, strip_fragment(&decoded));
                    if !target.is_empty() {
                        active_href = Some(target);
                        active_text.clear();
                    }
                }
            }
            TagKind::End(name) => {
                let local = local_name(name);
                if local.eq_ignore_ascii_case("a")
                    && let Some(href) = active_href.take()
                {
                    let cleaned = collapse_whitespace(&decode_xml_entities(&active_text));
                    active_text.clear();
                    if !cleaned.is_empty() {
                        if current_nav_is_toc {
                            toc_links.push((href, cleaned));
                        } else {
                            any_nav_links.push((href, cleaned));
                        }
                    }
                } else if local.eq_ignore_ascii_case("nav") && nav_depth > 0 {
                    nav_depth -= 1;
                    if nav_depth == 0 {
                        current_nav_is_toc = false;
                    }
                }
            }
            TagKind::Text(txt) => {
                if active_href.is_some() {
                    active_text.push_str(txt);
                }
            }
        }
    }

    if !toc_links.is_empty() {
        toc_links
    } else {
        any_nav_links
    }
}

fn parse_ncx(xml: &str, ncx_dir: &str) -> Vec<(String, String)> {
    let mut results = Vec::new();
    let mut label_stack: Vec<Option<String>> = Vec::new();
    let mut in_nav_label = false;
    let mut in_text = false;
    let mut text_buf = String::new();

    for token in scan_xml_tags(xml) {
        match token {
            TagKind::Start {
                name,
                attrs,
                self_closing,
            } => {
                let local = local_name(name);
                if local.eq_ignore_ascii_case("navPoint") && !self_closing {
                    label_stack.push(None);
                } else if local.eq_ignore_ascii_case("navLabel") && !self_closing {
                    in_nav_label = true;
                } else if in_nav_label && local.eq_ignore_ascii_case("text") && !self_closing {
                    in_text = true;
                    text_buf.clear();
                } else if local.eq_ignore_ascii_case("content")
                    && let Some(src) = attr_value(&attrs, "src")
                {
                    let decoded = decode_xml_entities(&percent_decode(src));
                    let target = resolve_rel_path(ncx_dir, strip_fragment(&decoded));
                    if !target.is_empty()
                        && let Some(Some(label)) = label_stack.last()
                    {
                        results.push((target, label.clone()));
                    }
                }
            }
            TagKind::End(name) => {
                let local = local_name(name);
                if local.eq_ignore_ascii_case("text") && in_text {
                    in_text = false;
                    let cleaned = collapse_whitespace(&decode_xml_entities(&text_buf));
                    text_buf.clear();
                    if !cleaned.is_empty()
                        && let Some(slot) = label_stack.last_mut()
                        && slot.is_none()
                    {
                        *slot = Some(cleaned);
                    }
                } else if local.eq_ignore_ascii_case("navLabel") {
                    in_nav_label = false;
                    in_text = false;
                } else if local.eq_ignore_ascii_case("navPoint") {
                    label_stack.pop();
                }
            }
            TagKind::Text(txt) => {
                if in_text {
                    text_buf.push_str(txt);
                }
            }
        }
    }

    results
}

fn extract_html_heading(html: &str) -> Option<String> {
    let mut title_text: Option<String> = None;
    let mut h_text: Option<String> = None;
    let mut capture_kind: Option<&str> = None;
    let mut buf = String::new();

    for token in scan_xml_tags(html) {
        match token {
            TagKind::Start {
                name, self_closing, ..
            } if !self_closing => {
                let local = local_name(name);
                if local.eq_ignore_ascii_case("h1")
                    || local.eq_ignore_ascii_case("h2")
                    || local.eq_ignore_ascii_case("h3")
                {
                    if h_text.is_none() {
                        capture_kind = Some("h");
                        buf.clear();
                    }
                } else if local.eq_ignore_ascii_case("title") && title_text.is_none() {
                    capture_kind = Some("title");
                    buf.clear();
                }
            }
            TagKind::End(name) => {
                let local = local_name(name);
                if capture_kind == Some("h")
                    && (local.eq_ignore_ascii_case("h1")
                        || local.eq_ignore_ascii_case("h2")
                        || local.eq_ignore_ascii_case("h3"))
                {
                    let cleaned = collapse_whitespace(&decode_xml_entities(&buf));
                    if !cleaned.is_empty() {
                        h_text = Some(cleaned);
                    }
                    capture_kind = None;
                    buf.clear();
                } else if capture_kind == Some("title") && local.eq_ignore_ascii_case("title") {
                    let cleaned = collapse_whitespace(&decode_xml_entities(&buf));
                    if !cleaned.is_empty() && !cleaned.eq_ignore_ascii_case("unknown") {
                        title_text = Some(cleaned);
                    }
                    capture_kind = None;
                    buf.clear();
                }
            }
            TagKind::Text(txt) => {
                if capture_kind.is_some() {
                    buf.push_str(txt);
                }
            }
            _ => {}
        }
        if h_text.is_some() {
            break;
        }
    }

    h_text.or(title_text)
}

pub(crate) fn html_to_plain_text(html: &str) -> String {
    html_document(html, false).0
}

pub(crate) fn html_document_text(html: &str) -> (String, Vec<(usize, String)>) {
    html_document(html, true)
}

fn html_document(html: &str, with_headings: bool) -> (String, Vec<(usize, String)>) {
    let body_slice = slice_body(html);
    let mut raw_out = String::with_capacity(body_slice.len() / 2);
    let mut skip_tag: Option<String> = None;
    let mut heading = None;
    let mut headings = Vec::new();

    for token in scan_xml_tags(body_slice) {
        match token {
            TagKind::Start {
                name, self_closing, ..
            } => {
                let local = local_name(name).to_ascii_lowercase();
                if skip_tag.is_some() {
                    continue;
                }
                if !self_closing
                    && (matches!(local.as_str(), "script" | "style" | "head" | "svg")
                        || with_headings && local == "nav")
                {
                    skip_tag = Some(local);
                    continue;
                }
                if with_headings && !self_closing && matches!(local.as_str(), "h1" | "h2" | "h3") {
                    raw_out.push('\n');
                    heading = Some(raw_out.len());
                }
                if matches!(local.as_str(), "br" | "hr") {
                    raw_out.push('\n');
                }
            }
            TagKind::End(name) => {
                let local = local_name(name).to_ascii_lowercase();
                if let Some(ref skipping) = skip_tag {
                    if *skipping == local {
                        skip_tag = None;
                    }
                    continue;
                }
                if matches!(local.as_str(), "h1" | "h2" | "h3")
                    && let Some(start) = heading.take()
                {
                    let title = raw_out[start..]
                        .split_whitespace()
                        .collect::<Vec<_>>()
                        .join(" ");
                    if !title.is_empty() {
                        headings.push((start, title));
                    }
                }
                if matches!(
                    local.as_str(),
                    "p" | "div"
                        | "h1"
                        | "h2"
                        | "h3"
                        | "h4"
                        | "h5"
                        | "h6"
                        | "blockquote"
                        | "section"
                        | "article"
                        | "pre"
                ) {
                    raw_out.push_str("\n\n");
                } else if matches!(local.as_str(), "li" | "tr") {
                    raw_out.push('\n');
                }
            }
            TagKind::Text(txt) => {
                if skip_tag.is_none() {
                    raw_out.push_str(&decode_xml_entities(txt));
                }
            }
        }
    }

    if headings.is_empty() {
        return (normalize_plain_lines(&raw_out), headings);
    }
    let mut text = String::new();
    let mut previous = 0;
    for (start, _) in &mut headings {
        let end = *start;
        let segment = normalize_plain_lines(&raw_out[previous..end]);
        if !segment.is_empty() {
            text.push_str(&segment);
            text.push_str("\n\n");
        }
        *start = text.len();
        previous = end;
    }
    text.push_str(&normalize_plain_lines(&raw_out[previous..]));
    (text, headings)
}

fn slice_body(html: &str) -> &str {
    let lower = html.to_ascii_lowercase();
    let Some(body_open) = lower.find("<body") else {
        return html;
    };
    let Some(gt_rel) = lower[body_open..].find('>') else {
        return html;
    };
    let start = body_open + gt_rel + 1;
    let end = lower[start..]
        .rfind("</body>")
        .map_or(html.len(), |rel| start + rel);
    html.get(start..end).unwrap_or(html)
}

fn normalize_plain_lines(raw: &str) -> String {
    let normalized = raw.replace("\r\n", "\n").replace('\r', "\n");
    let mut out = String::with_capacity(normalized.len());
    let mut consecutive_blank = 0usize;

    for line in normalized.split('\n') {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            if !out.is_empty() && consecutive_blank == 0 {
                out.push('\n');
                consecutive_blank = 1;
            }
        } else {
            if !out.is_empty() && !out.ends_with('\n') {
                out.push('\n');
            }
            out.push_str(trimmed);
            out.push('\n');
            consecutive_blank = 0;
        }
    }

    while out.ends_with('\n') {
        out.pop();
    }
    out
}

enum TagKind<'a> {
    Start {
        name: &'a str,
        attrs: Vec<(&'a str, &'a str)>,
        self_closing: bool,
    },
    End(&'a str),
    Text(&'a str),
}

fn scan_xml_tags(input: &str) -> Vec<TagKind<'_>> {
    let bytes = input.as_bytes();
    let mut tokens = Vec::new();
    let mut cursor = 0usize;

    while cursor < bytes.len() {
        let Some(rel_lt) = input[cursor..].find('<') else {
            if cursor < bytes.len() {
                tokens.push(TagKind::Text(&input[cursor..]));
            }
            break;
        };
        let lt = cursor + rel_lt;
        if lt > cursor {
            tokens.push(TagKind::Text(&input[cursor..lt]));
        }

        if input[lt..].starts_with("<!--") {
            if let Some(end_rel) = input[lt + 4..].find("-->") {
                cursor = lt + 4 + end_rel + 3;
                continue;
            }
            break;
        }
        if input[lt..].starts_with("<![CDATA[") {
            if let Some(end_rel) = input[lt + 9..].find("]]>") {
                tokens.push(TagKind::Text(&input[lt + 9..lt + 9 + end_rel]));
                cursor = lt + 9 + end_rel + 3;
                continue;
            }
            break;
        }
        if input[lt..].starts_with("<?") {
            if let Some(end_rel) = input[lt + 2..].find("?>") {
                cursor = lt + 2 + end_rel + 2;
                continue;
            }
            break;
        }
        if input[lt..].starts_with("<!") {
            if let Some(end_rel) = find_tag_end(&input[lt + 2..]) {
                cursor = lt + 2 + end_rel + 1;
                continue;
            }
            break;
        }

        let Some(gt_rel) = find_tag_end(&input[lt + 1..]) else {
            tokens.push(TagKind::Text(&input[lt..]));
            break;
        };
        let raw_tag = input[lt + 1..lt + 1 + gt_rel].trim();
        cursor = lt + 1 + gt_rel + 1;

        if let Some(rest) = raw_tag.strip_prefix('/') {
            let name = rest.split_whitespace().next().unwrap_or_default();
            if !name.is_empty() {
                tokens.push(TagKind::End(name));
            }
            continue;
        }

        let (body, self_closing) = if let Some(stripped) = raw_tag.strip_suffix('/') {
            (stripped.trim_end(), true)
        } else {
            (raw_tag, false)
        };
        if let Some((name, attrs)) = parse_tag_header(body) {
            tokens.push(TagKind::Start {
                name,
                attrs,
                self_closing,
            });
        }
    }

    tokens
}

fn find_tag_end(slice: &str) -> Option<usize> {
    let mut quote: Option<u8> = None;
    for (idx, b) in slice.bytes().enumerate() {
        match quote {
            Some(q) if b == q => quote = None,
            None if b == b'"' || b == b'\'' => quote = Some(b),
            None if b == b'>' => return Some(idx),
            _ => {}
        }
    }
    None
}

fn parse_tag_header(body: &str) -> Option<(&str, Vec<(&str, &str)>)> {
    let bytes = body.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() && bytes[i].is_ascii_whitespace() {
        i += 1;
    }
    let name_start = i;
    while i < bytes.len() && !bytes[i].is_ascii_whitespace() {
        i += 1;
    }
    if i == name_start {
        return None;
    }
    let name = &body[name_start..i];
    let mut attrs = Vec::new();

    while i < bytes.len() {
        while i < bytes.len() && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= bytes.len() {
            break;
        }
        let key_start = i;
        while i < bytes.len() && !bytes[i].is_ascii_whitespace() && bytes[i] != b'=' {
            i += 1;
        }
        let key = &body[key_start..i];
        while i < bytes.len() && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i < bytes.len() && bytes[i] == b'=' {
            i += 1;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i < bytes.len() && (bytes[i] == b'"' || bytes[i] == b'\'') {
                let q = bytes[i];
                i += 1;
                let val_start = i;
                while i < bytes.len() && bytes[i] != q {
                    i += 1;
                }
                let val = &body[val_start..i];
                if i < bytes.len() {
                    i += 1;
                }
                attrs.push((key, val));
            } else {
                let val_start = i;
                while i < bytes.len() && !bytes[i].is_ascii_whitespace() {
                    i += 1;
                }
                attrs.push((key, &body[val_start..i]));
            }
        } else if !key.is_empty() {
            attrs.push((key, ""));
        }
    }

    Some((name, attrs))
}

fn local_name(name: &str) -> &str {
    name.rsplit_once(':').map_or(name, |(_, local)| local)
}

fn attr_value<'a>(attrs: &[(&'a str, &'a str)], wanted: &str) -> Option<&'a str> {
    attrs
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(wanted))
        .map(|(_, v)| *v)
}

fn strip_fragment(href: &str) -> &str {
    href.split('#').next().unwrap_or(href).trim()
}

fn parent_dir(path: &str) -> &str {
    path.rsplit_once('/').map_or("", |(dir, _)| dir)
}

fn resolve_rel_path(base_dir: &str, target: &str) -> String {
    let trimmed = target.replace('\\', "/");
    let combined = if trimmed.starts_with('/') || base_dir.is_empty() {
        trimmed
    } else {
        format!("{base_dir}/{trimmed}")
    };
    let mut parts: Vec<&str> = Vec::new();
    for seg in combined.split('/') {
        match seg {
            "" | "." => {}
            ".." => {
                parts.pop();
            }
            other => parts.push(other),
        }
    }
    parts.join("/")
}

fn resolve_archive_entry(
    norm: &str,
    files: &HashMap<String, (usize, u64)>,
    files_lower: &HashMap<String, String>,
) -> Option<(usize, u64)> {
    if let Some(&hit) = files.get(norm) {
        return Some(hit);
    }
    files_lower
        .get(&norm.to_ascii_lowercase())
        .and_then(|actual| files.get(actual).copied())
}

fn lookup_toc_title(href_norm: &str, toc_titles: &HashMap<String, String>) -> Option<String> {
    if let Some(t) = toc_titles.get(href_norm) {
        return Some(t.clone());
    }
    toc_titles
        .iter()
        .find(|(k, _)| k.eq_ignore_ascii_case(href_norm))
        .map(|(_, v)| v.clone())
}

fn is_content_item(item: &ManifestItem) -> bool {
    let mt = item.media_type.to_ascii_lowercase();
    if mt == "application/xhtml+xml" || mt == "text/html" || mt == "application/x-dtbook+xml" {
        return true;
    }
    mt.is_empty() && is_html_path(&item.href_norm)
}

fn is_html_path(path: &str) -> bool {
    let lower = path.to_ascii_lowercase();
    lower.ends_with(".xhtml") || lower.ends_with(".html") || lower.ends_with(".htm")
}

fn fallback_chapter_title(href_norm: &str, index: usize) -> String {
    let leaf = href_norm.rsplit('/').next().unwrap_or(href_norm);
    let stem = leaf
        .rsplit_once('.')
        .map_or(leaf, |(prefix, _)| prefix)
        .trim();
    if stem.is_empty() {
        format!("Chương {}", index + 1)
    } else {
        stem.to_owned()
    }
}

fn collapse_whitespace(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn percent_decode(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0usize;
    while i < bytes.len() {
        if bytes[i] == b'%'
            && i + 2 < bytes.len()
            && let (Some(hi), Some(lo)) = (hex_val(bytes[i + 1]), hex_val(bytes[i + 2]))
        {
            out.push((hi << 4) | lo);
            i += 3;
            continue;
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

pub(crate) fn decode_xml_entities(input: &str) -> String {
    if !input.contains('&') {
        return input.to_owned();
    }
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(amp) = rest.find('&') {
        out.push_str(&rest[..amp]);
        let after = &rest[amp + 1..];
        if let Some(semi) = after.find(';')
            && semi <= 12
        {
            let entity = &after[..semi];
            if let Some(ch) = resolve_entity(entity) {
                out.push_str(ch);
                rest = &after[semi + 1..];
                continue;
            }
            if let Some(decoded) = resolve_numeric_entity(entity) {
                out.push(decoded);
                rest = &after[semi + 1..];
                continue;
            }
        }
        out.push('&');
        rest = after;
    }
    out.push_str(rest);
    out
}

fn resolve_entity(entity: &str) -> Option<&'static str> {
    match entity {
        "amp" => Some("&"),
        "lt" => Some("<"),
        "gt" => Some(">"),
        "quot" => Some("\""),
        "apos" => Some("'"),
        "nbsp" => Some(" "),
        "mdash" => Some("—"),
        "ndash" => Some("–"),
        "hellip" => Some("…"),
        "ldquo" => Some("“"),
        "rdquo" => Some("”"),
        "lsquo" => Some("‘"),
        "rsquo" => Some("’"),
        _ => None,
    }
}

fn resolve_numeric_entity(entity: &str) -> Option<char> {
    let body = entity.strip_prefix('#')?;
    let code = if let Some(hex) = body.strip_prefix('x').or_else(|| body.strip_prefix('X')) {
        u32::from_str_radix(hex, 16).ok()?
    } else {
        body.parse::<u32>().ok()?
    };
    char::from_u32(code)
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use zip::write::SimpleFileOptions;

    use super::*;

    fn build_epub(entries: &[(&str, &[u8])]) -> (tempfile::TempDir, std::path::PathBuf) {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("sample.epub");
        let file = File::create(&path).unwrap();
        let mut writer = zip::ZipWriter::new(file);
        let opts = SimpleFileOptions::default();
        for (name, body) in entries {
            writer.start_file(name, opts).unwrap();
            writer.write_all(body).unwrap();
        }
        writer.finish().unwrap();
        (dir, path)
    }

    #[test]
    fn lists_and_reads_epub2_ncx_chapters_safely() {
        let container = br#"<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>"#;
        let opf = br#"<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0">
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="c1" href="Text/ch%201.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="Text/ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="c1"/>
    <itemref idref="c2"/>
  </spine>
</package>"#;
        let ncx = r#"<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/">
  <navMap>
    <navPoint id="p1" playOrder="1">
      <navLabel><text>Chương 1: Khởi đầu &amp; Kỳ ngộ</text></navLabel>
      <content src="Text/ch%201.xhtml#top"/>
    </navPoint>
    <navPoint id="p2" playOrder="2">
      <navLabel><text>第2章 剑气</text></navLabel>
      <content src="Text/ch2.xhtml"/>
    </navPoint>
  </navMap>
</ncx>"#
            .as_bytes();
        let ch1 = r#"<!DOCTYPE html><html><head><title>Ch1</title><style>p{color:red}</style></head>
<body><script>alert(1)</script><p>Đoạn một &ldquo;xin chào&rdquo;.</p><p>Dòng hai<br/>xuống dòng&#x21;</p></body></html>"#
            .as_bytes();
        let ch2 =
            r#"<html><body><h1>Tiêu đề 2</h1><p>Nội dung hai&hellip;</p></body></html>"#.as_bytes();

        let (_dir, path) = build_epub(&[
            ("mimetype", b"application/epub+zip"),
            ("META-INF/container.xml", container),
            ("OEBPS/content.opf", opf),
            ("OEBPS/toc.ncx", ncx),
            ("OEBPS/Text/ch 1.xhtml", ch1),
            ("OEBPS/Text/ch2.xhtml", ch2),
            ("../evil.xhtml", b"<html><body>bad</body></html>"),
        ]);

        let chapters = list(&path).unwrap();
        assert_eq!(chapters.len(), 2);
        assert_eq!(chapters[0].title, "Chương 1: Khởi đầu & Kỳ ngộ");
        assert_eq!(chapters[1].title, "第2章 剑气");

        let (text1, enc1, trunc1) =
            read_chapter(&path, chapters[0].zip_index, 1024 * 1024).unwrap();
        assert_eq!(enc1, "utf-8");
        assert!(!trunc1);
        assert_eq!(text1, "Đoạn một “xin chào”.\n\nDòng hai\nxuống dòng!");
    }

    #[test]
    fn lists_epub3_nav_and_falls_back_to_html_heading() {
        let container = br#"<container><rootfiles><rootfile full-path="EPUB/pkg.opf"/></rootfiles></container>"#;
        let opf = br#"<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <manifest>
    <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="s1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="s2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="s1"/>
    <itemref idref="s2"/>
  </spine>
</package>"#;
        let nav = r#"<html xmlns:epub="http://www.idpf.org/2007/ops"><body>
  <nav epub:type="toc"><ol><li><a href="ch1.xhtml">Mở màn EPUB 3</a></li></ol></nav>
</body></html>"#
            .as_bytes();
        let ch1 = r#"<html><body><p>Nội dung một</p></body></html>"#.as_bytes();
        let ch2 = r#"<html><body><h2>Chương 2 từ thẻ H2</h2><p>Nội dung hai</p></body></html>"#
            .as_bytes();

        let (_dir, path) = build_epub(&[
            ("META-INF/container.xml", container),
            ("EPUB/pkg.opf", opf),
            ("EPUB/nav.xhtml", nav),
            ("EPUB/ch1.xhtml", ch1),
            ("EPUB/ch2.xhtml", ch2),
        ]);

        let chapters = list(&path).unwrap();
        assert_eq!(chapters.len(), 2);
        assert_eq!(chapters[0].title, "Mở màn EPUB 3");
        assert_eq!(chapters[1].title, "Chương 2 từ thẻ H2");
    }
}
