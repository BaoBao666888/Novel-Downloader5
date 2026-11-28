use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::split::{render_split_filename, sanitize_split_filename};
use crate::text_encoding::{
    decode_bytes_auto, encode_text_with_encoding, normalize_newlines, read_text_file_scored,
};
use crate::{CoreError, python};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TocMode {
    Append,
    Replace,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TextChange {
    pub index: usize,
    pub line_number: usize,
    pub before: String,
    pub after: String,
    #[serde(default, skip_serializing)]
    pub start_byte: Option<usize>,
    #[serde(default, skip_serializing)]
    pub end_byte: Option<usize>,
    #[serde(default, skip_serializing)]
    pub applied_text: Option<String>,
}

#[derive(Debug, Clone)]
pub struct Plan {
    pub file: PathBuf,
    pub original_sha256: [u8; 32],
    pub original_bytes: Vec<u8>,
    pub new_bytes: Vec<u8>,
    pub match_count: usize,
    pub toc_entries: Option<usize>,
    pub changes: Vec<TextChange>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PreviewSummary {
    pub file: String,
    pub match_count: usize,
    pub changed_count: usize,
    pub toc_entries: Option<usize>,
    pub changes: Vec<TextChange>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ApplyOutcome {
    pub file: String,
    pub backup: String,
    pub changed_count: usize,
}

#[derive(Serialize)]
struct RenumberRequest<'a> {
    action: &'static str,
    content: &'a str,
    find_regex: &'a str,
    replace_format: &'a str,
    start_num: i64,
}

#[derive(Serialize)]
struct ApplyTocRequest<'a> {
    action: &'static str,
    main_content: &'a str,
    toc_content: &'a str,
    toc_regex: &'a str,
    main_regex: &'a str,
    mode: &'static str,
}

#[derive(Serialize, Deserialize)]
pub struct ReplaceOptions {
    pub search: String,
    pub replacement: String,
    pub use_regex: bool,
    pub whole_word: bool,
    pub match_case: bool,
}

#[derive(Serialize)]
struct ReplaceRequest<'a> {
    action: &'static str,
    content: &'a str,
    #[serde(flatten)]
    options: ReplaceOptions,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FindOptions {
    pub search: String,
    pub use_regex: bool,
    pub whole_word: bool,
    pub match_case: bool,
    pub search_up: bool,
    pub cursor_utf16: usize,
    pub selection_start_utf16: Option<usize>,
    pub selection_end_utf16: Option<usize>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FindMatch {
    pub found: bool,
    pub start_utf16: usize,
    pub end_utf16: usize,
    pub line_number: usize,
    pub matched_text: String,
    pub wrapped: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContentChange {
    pub index: usize,
    pub line_number: usize,
    #[serde(default)]
    pub matched: String,
    pub before: String,
    pub after: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ContentTransformResult {
    pub new_content: String,
    pub match_count: usize,
    pub changed_count: usize,
    pub toc_entries: Option<usize>,
    pub truncated: bool,
    pub changes: Vec<ContentChange>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EditorSplitChunk {
    pub index: usize,
    pub name: String,
    pub preview: String,
    pub char_len: usize,
    pub start_utf16: usize,
    pub end_utf16: usize,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EditorSplitResult {
    pub chunks: Vec<EditorSplitChunk>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChunkSearchHit {
    pub index: usize,
    pub chunk_index: usize,
    pub line_number: usize,
    pub snippet: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChunkSearchResult {
    pub total: usize,
    pub hits: Vec<ChunkSearchHit>,
}

#[derive(Serialize)]
struct FindRequest<'a> {
    action: &'static str,
    content: &'a str,
    #[serde(flatten)]
    options: &'a FindOptions,
}

#[derive(Serialize)]
struct ReplaceContentRequest<'a> {
    action: &'static str,
    content: &'a str,
    #[serde(flatten)]
    options: &'a ReplaceOptions,
    limit: Option<usize>,
}

#[derive(Serialize)]
struct SplitContentRequest<'a> {
    action: &'static str,
    content: &'a str,
    regex: &'a str,
    position: &'a str,
}

#[derive(Serialize)]
struct SearchChunksRequest<'a> {
    action: &'static str,
    chunks: &'a [String],
    query: &'a str,
    use_regex: bool,
}

#[derive(Deserialize)]
struct ChangeSpan {
    start_byte: usize,
    end_byte: usize,
    applied_text: String,
}

#[derive(Deserialize)]
struct RawSplitChunk {
    index: usize,
    preview: String,
    char_len: usize,
    start_utf16: usize,
    end_utf16: usize,
    content: String,
}

#[derive(Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
enum PythonResponse {
    Ok {
        new_content: String,
        count: usize,
        toc_entries: Option<usize>,
        changes: Vec<TextChange>,
        #[serde(default)]
        spans: Vec<ChangeSpan>,
    },
    FindOk {
        found: bool,
        start_utf16: usize,
        end_utf16: usize,
        line_number: usize,
        matched_text: String,
        wrapped: bool,
    },
    ContentOk {
        new_content: String,
        count: usize,
        toc_entries: Option<usize>,
        changes: Vec<ContentChange>,
        #[serde(default)]
        truncated: bool,
    },
    SplitOk {
        chunks: Vec<RawSplitChunk>,
    },
    SearchChunksOk {
        total: usize,
        hits: Vec<ChunkSearchHit>,
    },
    Error {
        message: String,
    },
}

pub(crate) fn sha256(bytes: &[u8]) -> [u8; 32] {
    Sha256::digest(bytes).into()
}

fn read_text_with_bom_and_eol(
    path: &Path,
) -> Result<(Vec<u8>, bool, &'static str, String), CoreError> {
    let raw =
        fs::read(path).map_err(|err| format!("Không thể đọc tệp {}: {err}", path.display()))?;
    let has_bom = raw.starts_with(b"\xef\xbb\xbf");
    let body = if has_bom { &raw[3..] } else { &raw[..] };
    if let Some(owned) = std::str::from_utf8(body).ok().map(str::to_owned) {
        let eol = if owned.contains("\r\n") { "\r\n" } else { "\n" };
        return Ok((raw, has_bom, eol, owned));
    }
    let decoded = decode_bytes_auto(&raw);
    Ok((raw, false, "\n", decoded.text))
}

fn encode_with_bom_and_eol(content_lf: &str, has_bom: bool, eol: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(content_lf.len() + if has_bom { 3 } else { 0 });
    if has_bom {
        out.extend_from_slice(b"\xef\xbb\xbf");
    }
    if eol == "\r\n" {
        out.extend_from_slice(content_lf.replace('\n', "\r\n").as_bytes());
    } else {
        out.extend_from_slice(content_lf.as_bytes());
    }
    out
}

impl Plan {
    pub fn summary(&self) -> PreviewSummary {
        PreviewSummary {
            file: self.file.display().to_string(),
            match_count: self.match_count,
            changed_count: self.changes.len(),
            toc_entries: self.toc_entries,
            changes: self.changes.clone(),
        }
    }

    pub fn has_changes(&self) -> bool {
        self.original_bytes != self.new_bytes
    }

    pub fn filter_changes(&self, selected_indices: &[usize]) -> Result<Self, CoreError> {
        use std::collections::HashSet;

        let wanted: HashSet<usize> = selected_indices.iter().copied().collect();
        if wanted.is_empty() {
            return Err("Hãy chọn ít nhất một thay đổi để áp dụng.".into());
        }
        let chosen: Vec<TextChange> = self
            .changes
            .iter()
            .filter(|c| wanted.contains(&c.index))
            .cloned()
            .collect();
        if chosen.is_empty() || chosen.len() != wanted.len() {
            return Err("Danh sách thay đổi được chọn không hợp lệ.".into());
        }
        if chosen.len() == self.changes.len() {
            return Ok(self.clone());
        }

        let has_bom = self.original_bytes.starts_with(b"\xef\xbb\xbf");
        let body = if has_bom {
            &self.original_bytes[3..]
        } else {
            &self.original_bytes[..]
        };

        let mut rebuilt = Vec::with_capacity(self.original_bytes.len());
        if has_bom {
            rebuilt.extend_from_slice(b"\xef\xbb\xbf");
        }
        let mut cursor = 0usize;
        for change in &chosen {
            let (Some(start), Some(end), Some(applied)) = (
                change.start_byte,
                change.end_byte,
                change.applied_text.as_deref(),
            ) else {
                return Err("Thao tác này không hỗ trợ chọn từng dòng thay đổi.".into());
            };
            if start < cursor || end < start || end > body.len() {
                return Err("Vị trí thay đổi không hợp lệ.".into());
            }
            rebuilt.extend_from_slice(&body[cursor..start]);
            rebuilt.extend_from_slice(applied.as_bytes());
            cursor = end;
        }
        rebuilt.extend_from_slice(&body[cursor..]);

        Ok(Self {
            file: self.file.clone(),
            original_sha256: self.original_sha256,
            original_bytes: self.original_bytes.clone(),
            new_bytes: rebuilt,
            match_count: self.match_count,
            toc_entries: self.toc_entries,
            changes: chosen,
        })
    }

    pub fn undo_plan(&self) -> Self {
        Self {
            file: self.file.clone(),
            original_sha256: sha256(&self.new_bytes),
            original_bytes: self.new_bytes.clone(),
            new_bytes: self.original_bytes.clone(),
            match_count: self.match_count,
            toc_entries: self.toc_entries,
            changes: self
                .changes
                .iter()
                .map(|c| TextChange {
                    index: c.index,
                    line_number: c.line_number,
                    before: c.after.clone(),
                    after: c.before.clone(),
                    start_byte: None,
                    end_byte: None,
                    applied_text: None,
                })
                .collect(),
        }
    }
}

pub fn preview_renumber(
    file: &Path,
    find_regex: &str,
    replace_format: &str,
    start_num: i64,
    interpreter: Option<&Path>,
) -> Result<Plan, CoreError> {
    if find_regex.is_empty() {
        return Err("Hãy nhập biểu thức regex tìm kiếm.".into());
    }
    let (raw, has_bom, eol, text) = read_text_with_bom_and_eol(file)?;
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        RenumberRequest {
            action: "renumber",
            content: &text,
            find_regex,
            replace_format,
            start_num,
        },
        interpreter,
    )?;
    match response {
        PythonResponse::Ok {
            new_content,
            count,
            toc_entries,
            changes,
            ..
        } => {
            let new_bytes = encode_with_bom_and_eol(&new_content, has_bom, eol);
            Ok(Plan {
                file: file.to_path_buf(),
                original_sha256: sha256(&raw),
                original_bytes: raw,
                new_bytes,
                match_count: count,
                toc_entries,
                changes,
            })
        }
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho thao tác đánh số lại.".into()),
    }
}

pub fn preview_apply_toc(
    main_file: &Path,
    toc_file: &Path,
    toc_regex: &str,
    main_regex: &str,
    mode: TocMode,
    interpreter: Option<&Path>,
) -> Result<Plan, CoreError> {
    preview_apply_toc_with_text(
        main_file,
        Some(toc_file),
        None,
        toc_regex,
        main_regex,
        mode,
        interpreter,
    )
}

pub fn preview_apply_toc_with_text(
    main_file: &Path,
    toc_file: Option<&Path>,
    toc_content_override: Option<&str>,
    toc_regex: &str,
    main_regex: &str,
    mode: TocMode,
    interpreter: Option<&Path>,
) -> Result<Plan, CoreError> {
    if toc_regex.is_empty() || main_regex.is_empty() {
        return Err("Hãy nhập đầy đủ regex mục lục và regex truyện chính.".into());
    }
    let (raw, has_bom, eol, main_text) = read_text_with_bom_and_eol(main_file)?;
    let toc_text = if let Some(override_text) = toc_content_override {
        normalize_newlines(override_text)
    } else if let Some(path) = toc_file {
        read_text_file_scored(path, 64 * 1024 * 1024)?.text
    } else {
        return Err("Hãy chọn tệp mục lục hoặc nhập nội dung mục lục.".into());
    };
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        ApplyTocRequest {
            action: "apply_toc",
            main_content: &main_text,
            toc_content: &toc_text,
            toc_regex,
            main_regex,
            mode: match mode {
                TocMode::Append => "append",
                TocMode::Replace => "replace",
            },
        },
        interpreter,
    )?;
    match response {
        PythonResponse::Ok {
            new_content,
            count,
            toc_entries,
            changes,
            ..
        } => {
            let new_bytes = encode_with_bom_and_eol(&new_content, has_bom, eol);
            Ok(Plan {
                file: main_file.to_path_buf(),
                original_sha256: sha256(&raw),
                original_bytes: raw,
                new_bytes,
                match_count: count,
                toc_entries,
                changes,
            })
        }
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho thao tác áp mục lục.".into()),
    }
}

pub fn preview_replace(
    file: &Path,
    options: ReplaceOptions,
    interpreter: Option<&Path>,
) -> Result<Plan, CoreError> {
    let (raw, has_bom, _, text) = read_text_with_bom_and_eol(file)?;
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        ReplaceRequest {
            action: "replace",
            content: &text,
            options,
        },
        interpreter,
    )?;
    match response {
        PythonResponse::Ok {
            new_content,
            count,
            toc_entries,
            mut changes,
            spans,
        } => {
            let is_utf8 =
                std::str::from_utf8(raw.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&raw)).is_ok();
            let base_bytes = if is_utf8 {
                raw.clone()
            } else {
                encode_with_bom_and_eol(&text, false, "\n")
            };
            for (change, span) in changes.iter_mut().zip(spans) {
                change.start_byte = Some(span.start_byte);
                change.end_byte = Some(span.end_byte);
                change.applied_text = Some(span.applied_text);
            }
            Ok(Plan {
                file: file.to_path_buf(),
                original_sha256: sha256(&raw),
                original_bytes: base_bytes,
                // The replacement adapter retains the original newlines outside edits.
                new_bytes: encode_with_bom_and_eol(&new_content, has_bom, "\n"),
                match_count: count,
                toc_entries,
                changes,
            })
        }
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho thao tác thay thế.".into()),
    }
}

fn create_backup_file(target: &Path, original_bytes: &[u8]) -> Result<PathBuf, CoreError> {
    let parent = target.parent().unwrap_or_else(|| Path::new("."));
    let name = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("chapter.txt");
    for suffix in 0..10_000usize {
        let candidate_name = if suffix == 0 {
            format!("{name}.bak")
        } else {
            format!("{name}.bak.{suffix}")
        };
        let candidate = parent.join(candidate_name);
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&candidate)
        {
            Ok(mut file) => {
                file.write_all(original_bytes)?;
                file.sync_all()?;
                return Ok(candidate);
            }
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists => continue,
            Err(err) => return Err(format!("Không thể tạo tệp sao lưu: {err}").into()),
        }
    }
    Err("Không thể tạo tên tệp sao lưu duy nhất.".into())
}

pub(crate) fn write_reviewed(
    file: &Path,
    expected: [u8; 32],
    new_bytes: &[u8],
) -> Result<PathBuf, CoreError> {
    let metadata =
        fs::symlink_metadata(file).map_err(|err| format!("Không thể kiểm tra tệp đích: {err}"))?;
    if !metadata.is_file() {
        return Err("Đích không phải tệp thường.".into());
    }
    if metadata.permissions().readonly() {
        return Err("Tệp đang ở chế độ chỉ đọc (read-only).".into());
    }

    let current_bytes =
        fs::read(file).map_err(|err| format!("Không thể đọc tệp nguồn trước khi ghi: {err}"))?;
    if sha256(&current_bytes) != expected {
        return Err("Nội dung tệp đã thay đổi sau khi xem trước. Hãy xem trước lại.".into());
    }

    let parent = file
        .parent()
        .filter(|path| !path.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    let mut staged = tempfile::NamedTempFile::new_in(parent)?;
    staged.write_all(new_bytes)?;
    staged.as_file().set_permissions(metadata.permissions())?;
    staged.as_file().sync_all()?;

    let backup = create_backup_file(file, &current_bytes)?;
    if fs::read(file)? != current_bytes {
        return Err("Nội dung tệp đã thay đổi trong lúc chuẩn bị lưu. Hãy xem trước lại.".into());
    }
    staged.persist(file).map_err(|err| {
        format!(
            "Không thể ghi tệp (bản sao lưu tại {}): {err}",
            backup.display()
        )
    })?;
    Ok(backup)
}

pub fn apply(plan: &Plan) -> Result<(ApplyOutcome, Plan), CoreError> {
    let backup = write_reviewed(&plan.file, plan.original_sha256, &plan.new_bytes)?;
    let outcome = ApplyOutcome {
        file: plan.file.display().to_string(),
        backup: backup.display().to_string(),
        changed_count: plan.changes.len(),
    };
    Ok((outcome, plan.undo_plan()))
}

pub fn save_text_atomic(
    path: &Path,
    content: &str,
    encoding: &str,
    create_backup: bool,
) -> Result<Option<PathBuf>, CoreError> {
    let normalized = normalize_newlines(content);
    let bytes = encode_text_with_encoding(&normalized, encoding)?;
    let parent = path
        .parent()
        .filter(|dir| !dir.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    fs::create_dir_all(parent)?;

    let mut backup_path = None;
    let mut existing_permissions = None;
    if let Ok(meta) = fs::symlink_metadata(path) {
        if !meta.is_file() {
            return Err("Đích không phải tệp thường.".into());
        }
        if meta.permissions().readonly() {
            return Err("Tệp đang ở chế độ chỉ đọc (read-only).".into());
        }
        existing_permissions = Some(meta.permissions());
        if create_backup {
            let current = fs::read(path)?;
            backup_path = Some(create_backup_file(path, &current)?);
        }
    }

    let mut staged = tempfile::NamedTempFile::new_in(parent)?;
    staged.write_all(&bytes)?;
    if let Some(perms) = existing_permissions {
        staged.as_file().set_permissions(perms)?;
    }
    staged.as_file().sync_all()?;
    staged.persist(path)?;
    Ok(backup_path)
}

fn utf16_offset_for_byte(s: &str, byte_idx: usize) -> usize {
    s[..byte_idx].encode_utf16().count()
}

fn byte_index_from_utf16(s: &str, target_utf16: usize) -> usize {
    let mut u16_pos = 0usize;
    for (byte_idx, ch) in s.char_indices() {
        if u16_pos >= target_utf16 {
            return byte_idx;
        }
        u16_pos += ch.len_utf16();
    }
    s.len()
}

fn find_literal_rust(content: &str, options: &FindOptions) -> Result<FindMatch, CoreError> {
    let normalized_content = normalize_newlines(content);
    let needle = normalize_newlines(&options.search);
    if needle.is_empty() {
        return Err("Hãy nhập nội dung cần tìm.".into());
    }

    let mut spans: Vec<(usize, usize)> = Vec::new();
    if options.match_case {
        for (start, matched) in normalized_content.match_indices(&needle) {
            spans.push((start, start + matched.len()));
        }
    } else {
        let needle_chars: Vec<char> = needle.chars().flat_map(char::to_lowercase).collect();
        if !needle_chars.is_empty() {
            for (start, _) in normalized_content.char_indices() {
                let mut matched_end = None;
                let mut n_idx = 0usize;
                for (offset, ch) in normalized_content[start..].char_indices() {
                    let mut ok = true;
                    for lc in ch.to_lowercase() {
                        if n_idx >= needle_chars.len() || lc != needle_chars[n_idx] {
                            ok = false;
                            break;
                        }
                        n_idx += 1;
                    }
                    if !ok {
                        break;
                    }
                    if n_idx == needle_chars.len() {
                        matched_end = Some(start + offset + ch.len_utf8());
                        break;
                    }
                }
                if let Some(end) = matched_end {
                    let prev_overlaps = spans.last().is_some_and(|(_, prev_end)| start < *prev_end);
                    if !prev_overlaps {
                        spans.push((start, end));
                    }
                }
            }
        }
    }

    if spans.is_empty() {
        return Ok(FindMatch {
            found: false,
            start_utf16: 0,
            end_utf16: 0,
            line_number: 0,
            matched_text: String::new(),
            wrapped: false,
        });
    }

    let anchor_u16 = if options.search_up {
        options
            .selection_start_utf16
            .unwrap_or(options.cursor_utf16)
    } else {
        options.cursor_utf16
    };
    let anchor_byte = byte_index_from_utf16(&normalized_content, anchor_u16);

    let (chosen, wrapped) = if options.search_up {
        if let Some(found) = spans.iter().rev().find(|(s, _)| *s < anchor_byte).copied() {
            (found, false)
        } else {
            (*spans.last().unwrap(), true)
        }
    } else if let Some(found) = spans.iter().find(|(s, _)| *s >= anchor_byte).copied() {
        (found, false)
    } else {
        (spans[0], true)
    };

    let start_utf16 = utf16_offset_for_byte(&normalized_content, chosen.0);
    let end_utf16 = utf16_offset_for_byte(&normalized_content, chosen.1);
    let line_number = normalized_content[..chosen.0].matches('\n').count() + 1;
    Ok(FindMatch {
        found: true,
        start_utf16,
        end_utf16,
        line_number,
        matched_text: normalized_content[chosen.0..chosen.1].to_owned(),
        wrapped,
    })
}

pub fn find_in_content(
    content: &str,
    options: &FindOptions,
    interpreter: Option<&Path>,
) -> Result<FindMatch, CoreError> {
    if options.search.is_empty() {
        return Err("Hãy nhập nội dung cần tìm.".into());
    }
    if !options.use_regex && !options.whole_word {
        return find_literal_rust(content, options);
    }
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        FindRequest {
            action: "find",
            content,
            options,
        },
        interpreter,
    )?;
    match response {
        PythonResponse::FindOk {
            found,
            start_utf16,
            end_utf16,
            line_number,
            matched_text,
            wrapped,
        } => Ok(FindMatch {
            found,
            start_utf16,
            end_utf16,
            line_number,
            matched_text,
            wrapped,
        }),
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho thao tác tìm kiếm.".into()),
    }
}

fn replace_plain_content(
    content: &str,
    options: &ReplaceOptions,
    limit: Option<usize>,
) -> ContentTransformResult {
    let content = normalize_newlines(content);
    let needle = normalize_newlines(&options.search);
    let replacement = normalize_newlines(&options.replacement);
    let max_changes = limit.map_or(usize::MAX, |count| count.max(1));
    let mut changes = Vec::new();
    let mut output = String::with_capacity(content.len());
    let mut count = 0;
    let mut previous = 0;
    let mut line = 1;
    for (start, matched) in content.match_indices(&needle) {
        count += 1;
        let end = start + matched.len();
        output.push_str(&content[previous..start]);
        output.push_str(&replacement);
        line += content[previous..start]
            .bytes()
            .filter(|byte| *byte == b'\n')
            .count();
        if changes.len() < max_changes {
            let condensed = |text: &str, limit| -> String {
                text.split_whitespace()
                    .collect::<Vec<_>>()
                    .join(" ")
                    .chars()
                    .take(limit)
                    .collect()
            };
            let (before, after) = if matched.contains('\n') || replacement.contains('\n') {
                (condensed(matched, 160), condensed(&replacement, 160))
            } else {
                let head = content[..start].rsplit('\n').next().unwrap_or_default();
                let tail = content[end..].split('\n').next().unwrap_or_default();
                let crop = |middle: &str| {
                    let head_len = head.chars().count();
                    let tail_len = tail.chars().count();
                    let cropped = head_len + tail_len > 140;
                    let mut result = String::new();
                    if cropped && head_len > 70 {
                        result.push_str("...");
                    }
                    result.extend(head.chars().skip(if cropped {
                        head_len.saturating_sub(70)
                    } else {
                        0
                    }));
                    result.push_str(middle);
                    result.extend(tail.chars().take(if cropped { 70 } else { tail_len }));
                    if cropped && tail_len > 70 {
                        result.push_str("...");
                    }
                    result.replace('\t', " ")
                };
                (crop(matched), crop(&replacement))
            };
            changes.push(ContentChange {
                index: count,
                line_number: line,
                matched: condensed(matched, 180),
                before,
                after,
            });
        }
        line += matched.bytes().filter(|byte| *byte == b'\n').count();
        previous = end;
    }
    output.push_str(&content[previous..]);
    ContentTransformResult {
        new_content: output,
        match_count: count,
        changed_count: count,
        toc_entries: None,
        truncated: changes.len() < count,
        changes,
    }
}

pub fn replace_in_content(
    content: &str,
    options: &ReplaceOptions,
    limit: Option<usize>,
    interpreter: Option<&Path>,
) -> Result<ContentTransformResult, CoreError> {
    if options.search.is_empty() {
        return Err("Hãy nhập nội dung cần tìm.".into());
    }
    if !options.use_regex && !options.whole_word && options.match_case {
        return Ok(replace_plain_content(content, options, limit));
    }
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        ReplaceContentRequest {
            action: "replace_content",
            content,
            options,
            limit,
        },
        interpreter,
    )?;
    match response {
        PythonResponse::ContentOk {
            new_content,
            count,
            toc_entries,
            changes,
            truncated,
        } => Ok(ContentTransformResult {
            new_content,
            match_count: count,
            changed_count: count,
            toc_entries,
            truncated,
            changes,
        }),
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho thao tác thay thế.".into()),
    }
}

pub fn renumber_in_content(
    content: &str,
    find_regex: &str,
    replace_format: &str,
    start_num: i64,
    interpreter: Option<&Path>,
) -> Result<ContentTransformResult, CoreError> {
    if find_regex.is_empty() {
        return Err("Hãy nhập biểu thức regex tìm kiếm.".into());
    }
    let normalized = normalize_newlines(content);
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        RenumberRequest {
            action: "renumber",
            content: &normalized,
            find_regex,
            replace_format,
            start_num,
        },
        interpreter,
    )?;
    match response {
        PythonResponse::Ok {
            new_content,
            count,
            toc_entries,
            changes,
            ..
        } => Ok(ContentTransformResult {
            new_content,
            match_count: count,
            changed_count: changes.len(),
            toc_entries,
            truncated: false,
            changes: changes
                .into_iter()
                .map(|c| ContentChange {
                    index: c.index,
                    line_number: c.line_number,
                    matched: c.before.clone(),
                    before: c.before,
                    after: c.after,
                })
                .collect(),
        }),
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho thao tác đánh số lại.".into()),
    }
}

pub fn apply_toc_in_content(
    main_content: &str,
    toc_content: &str,
    toc_regex: &str,
    main_regex: &str,
    mode: TocMode,
    interpreter: Option<&Path>,
) -> Result<ContentTransformResult, CoreError> {
    if toc_regex.is_empty() || main_regex.is_empty() {
        return Err("Hãy nhập đầy đủ regex mục lục và regex truyện chính.".into());
    }
    let normalized_main = normalize_newlines(main_content);
    let normalized_toc = normalize_newlines(toc_content);
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        ApplyTocRequest {
            action: "apply_toc",
            main_content: &normalized_main,
            toc_content: &normalized_toc,
            toc_regex,
            main_regex,
            mode: match mode {
                TocMode::Append => "append",
                TocMode::Replace => "replace",
            },
        },
        interpreter,
    )?;
    match response {
        PythonResponse::Ok {
            new_content,
            count,
            toc_entries,
            changes,
            ..
        } => Ok(ContentTransformResult {
            new_content,
            match_count: count,
            changed_count: changes.len(),
            toc_entries,
            truncated: false,
            changes: changes
                .into_iter()
                .map(|c| ContentChange {
                    index: c.index,
                    line_number: c.line_number,
                    matched: c.before.clone(),
                    before: c.before,
                    after: c.after,
                })
                .collect(),
        }),
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho thao tác áp mục lục.".into()),
    }
}

pub fn split_in_content(
    content: &str,
    regex: &str,
    position: &str,
    name_format: &str,
    interpreter: Option<&Path>,
) -> Result<EditorSplitResult, CoreError> {
    if regex.trim().is_empty() {
        return Err("Vui lòng nhập regex.".into());
    }
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        SplitContentRequest {
            action: "split_content",
            content,
            regex,
            position,
        },
        interpreter,
    )?;
    match response {
        PythonResponse::SplitOk { chunks } => {
            let out = chunks
                .into_iter()
                .enumerate()
                .map(|(i, raw)| {
                    let rendered = render_split_filename(name_format, i + 1);
                    let clean = if rendered.contains('{') || rendered.contains('}') {
                        format!("part_{}.txt", i + 1)
                    } else {
                        let s = sanitize_split_filename(&rendered);
                        if s.is_empty() {
                            format!("part_{}.txt", i + 1)
                        } else {
                            s
                        }
                    };
                    EditorSplitChunk {
                        index: raw.index,
                        name: clean,
                        preview: raw.preview,
                        char_len: raw.char_len,
                        start_utf16: raw.start_utf16,
                        end_utf16: raw.end_utf16,
                        content: raw.content,
                    }
                })
                .collect();
            Ok(EditorSplitResult { chunks: out })
        }
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho thao tác chia nội dung.".into()),
    }
}

pub fn search_split_chunks(
    chunks: &[String],
    query: &str,
    use_regex: bool,
    interpreter: Option<&Path>,
) -> Result<ChunkSearchResult, CoreError> {
    if query.trim().is_empty() {
        return Err("Nhập nội dung cần tìm.".into());
    }
    let response: PythonResponse = python::json(
        include_str!("text_tools_source.py"),
        SearchChunksRequest {
            action: "search_chunks",
            chunks,
            query,
            use_regex,
        },
        interpreter,
    )?;
    match response {
        PythonResponse::SearchChunksOk { total, hits } => Ok(ChunkSearchResult { total, hits }),
        PythonResponse::Error { message } => Err(message.into()),
        _ => Err("Phản hồi Python không hợp lệ cho tìm kiếm phần chia.".into()),
    }
}

pub fn write_split_chunks(
    output_dir: &Path,
    chunks: &[(String, String)],
    overwrite: bool,
) -> Result<usize, CoreError> {
    fs::create_dir_all(output_dir)?;
    let mut written = 0usize;
    let mut seen = std::collections::HashSet::new();
    for (idx, (raw_name, raw_content)) in chunks.iter().enumerate() {
        let cleaned = normalize_newlines(raw_content);
        let trimmed = cleaned.trim();
        if trimmed.is_empty() {
            continue;
        }
        let clean_name = sanitize_split_filename(raw_name);
        let base_name = if clean_name.is_empty() {
            format!("part_{}.txt", idx + 1)
        } else {
            clean_name
        };
        let mut final_name = base_name.clone();
        if !seen.insert(final_name.to_ascii_lowercase()) {
            let (stem, ext) = final_name
                .rsplit_once('.')
                .map_or((final_name.as_str(), ""), |(s, e)| (s, e));
            let mut n = 2usize;
            loop {
                let candidate = if ext.is_empty() {
                    format!("{stem}_{n}")
                } else {
                    format!("{stem}_{n}.{ext}")
                };
                if seen.insert(candidate.to_ascii_lowercase()) {
                    final_name = candidate;
                    break;
                }
                n += 1;
            }
        }
        let target = output_dir.join(&final_name);
        if target.exists() && !overwrite {
            return Err(format!("Tệp '{}' đã tồn tại trong thư mục đích.", final_name).into());
        }
        save_text_atomic(&target, trimmed, "utf-8", false)?;
        written += 1;
    }
    Ok(written)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plain_replacement_keeps_preview_limit_and_line_numbers_without_python() {
        let options = ReplaceOptions {
            search: "第1章\r\n𠮷".into(),
            replacement: "Mở đầu\n".into(),
            use_regex: false,
            whole_word: false,
            match_case: true,
        };
        let result = replace_in_content(
            "Đầu\r\n第1章\r\n𠮷\n第1章\n𠮷",
            &options,
            Some(1),
            Some(Path::new("missing-python-test")),
        )
        .unwrap();
        assert_eq!(result.new_content, "Đầu\nMở đầu\n\nMở đầu\n");
        assert_eq!(result.match_count, 2);
        assert_eq!(result.changes[0].line_number, 2);
        assert_eq!(result.changes[0].matched, "第1章 𠮷");
        assert!(result.truncated);
    }

    #[test]
    fn renumber_preview_apply_and_undo_preserve_bom_and_crlf() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("story.txt");
        let original = b"\xef\xbb\xbfCh. 10\r\nNoi dung 1\r\nCh. 99\r\nNoi dung 2\r\n";
        fs::write(&file, original).unwrap();

        let plan = preview_renumber(&file, r"^Ch\.\s*\d+", "Chương {num}", 1, None).unwrap();
        assert_eq!(plan.match_count, 2);
        assert_eq!(plan.changes.len(), 2);
        assert_eq!(plan.changes[0].before, "Ch. 10");
        assert_eq!(plan.changes[0].after, "Chương 1");
        assert_eq!(plan.changes[1].after, "Chương 2");

        let (outcome, undo_plan) = apply(&plan).unwrap();
        assert_eq!(outcome.changed_count, 2);
        assert_eq!(
            fs::read(&file).unwrap(),
            b"\xef\xbb\xbfCh\xc6\xb0\xc6\xa1ng 1\r\nNoi dung 1\r\nCh\xc6\xb0\xc6\xa1ng 2\r\nNoi dung 2\r\n"
        );
        assert_eq!(fs::read(&outcome.backup).unwrap(), original);

        // Stale check fails if file changes before undo
        fs::write(&file, b"tampered").unwrap();
        assert!(apply(&undo_plan).is_err());

        // Restore applied bytes and undo cleanly
        fs::write(&file, &plan.new_bytes).unwrap();
        let (_undo_out, _) = apply(&undo_plan).unwrap();
        assert_eq!(fs::read(&file).unwrap(), original);
    }

    #[test]
    fn apply_toc_supports_append_and_replace_modes() {
        let dir = tempfile::tempdir().unwrap();
        let main = dir.path().join("main.txt");
        let toc = dir.path().join("toc.txt");
        fs::write(&main, "第1章\nBody 1\n第2章\nBody 2\n第3章\nBody 3\n").unwrap();
        fs::write(&toc, "第1章 Khởi đầu\n第2章 Cao trào\n").unwrap();

        let append_plan = preview_apply_toc(
            &main,
            &toc,
            r"^(第\d+章)",
            r"^第\d+章$",
            TocMode::Append,
            None,
        )
        .unwrap();
        assert_eq!(append_plan.toc_entries, Some(2));
        assert_eq!(append_plan.changes.len(), 2);
        assert_eq!(append_plan.changes[0].after, "第1章 Khởi đầu");
        assert_eq!(
            String::from_utf8(append_plan.new_bytes.clone()).unwrap(),
            "第1章 Khởi đầu\nBody 1\n第2章 Cao trào\nBody 2\n第3章\nBody 3\n"
        );

        let replace_plan = preview_apply_toc(
            &main,
            &toc,
            r"^(第\d+章)",
            r"^第\d+章$",
            TocMode::Replace,
            None,
        )
        .unwrap();
        assert_eq!(replace_plan.changes.len(), 2);
        assert_eq!(replace_plan.changes[1].after, "第2章 Cao trào");
    }

    #[test]
    fn replacement_preserves_mixed_endings_bom_and_rolls_back_exactly() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("story.txt");
        let original = "\u{feff}第1章\r\nMột chương\n第2章\rDòng mới";
        let expected = "\u{feff}Chương 1\r\nMột chương\nChương 2\rDòng mới";
        fs::write(&file, original).unwrap();
        let plan = preview_replace(
            &file,
            ReplaceOptions {
                search: r"(?m)^第(\d+)章$".into(),
                replacement: "Chương $1".into(),
                use_regex: true,
                whole_word: true,
                match_case: false,
            },
            None,
        )
        .unwrap();
        assert_eq!(plan.match_count, 2);
        assert_eq!(plan.changes[1].line_number, 3);
        assert_eq!(plan.new_bytes, expected.as_bytes());
        assert_eq!(fs::read(&file).unwrap(), original.as_bytes());

        let (outcome, undo) = apply(&plan).unwrap();
        assert_eq!(fs::read(&file).unwrap(), expected.as_bytes());
        assert_eq!(fs::read(outcome.backup).unwrap(), original.as_bytes());
        apply(&undo).unwrap();
        assert_eq!(fs::read(&file).unwrap(), original.as_bytes());
    }

    #[test]
    fn selective_replace_applies_only_checked_matches_and_undoes_cleanly() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("selective.txt");
        let original = b"\xef\xbb\xbfold one\r\nold two\r\nold three\r\n";
        fs::write(&file, original).unwrap();

        let plan = preview_replace(
            &file,
            ReplaceOptions {
                search: "old".into(),
                replacement: "new".into(),
                use_regex: false,
                whole_word: true,
                match_case: true,
            },
            None,
        )
        .unwrap();
        assert_eq!(plan.changes.len(), 3);

        let subset = plan.filter_changes(&[1, 3]).unwrap();
        assert_eq!(subset.changes.len(), 2);
        let (outcome, undo_plan) = apply(&subset).unwrap();
        assert_eq!(outcome.changed_count, 2);
        assert_eq!(
            fs::read(&file).unwrap(),
            b"\xef\xbb\xbfnew one\r\nold two\r\nnew three\r\n"
        );
        apply(&undo_plan).unwrap();
        assert_eq!(fs::read(&file).unwrap(), original);
    }

    #[test]
    fn editor_content_operations_find_replace_renumber_toc_and_split() {
        let sample = "Dòng 1 😀\nChương 10 Mở đầu\nThử tìm chữ\nChương 20 Tiếp";
        let hit = find_in_content(
            sample,
            &FindOptions {
                search: "tìm CHỮ".into(),
                use_regex: false,
                whole_word: false,
                match_case: false,
                search_up: false,
                cursor_utf16: 0,
                selection_start_utf16: None,
                selection_end_utf16: None,
            },
            None,
        )
        .unwrap();
        assert!(hit.found);
        assert_eq!(hit.line_number, 3);
        let expected_start = "Dòng 1 😀\nChương 10 Mở đầu\nThử ".encode_utf16().count();
        assert_eq!(hit.start_utf16, expected_start);

        let wrapped_up = find_in_content(
            sample,
            &FindOptions {
                search: "Chương".into(),
                use_regex: false,
                whole_word: false,
                match_case: true,
                search_up: true,
                cursor_utf16: 0,
                selection_start_utf16: Some(0),
                selection_end_utf16: Some(0),
            },
            None,
        )
        .unwrap();
        assert!(wrapped_up.found);
        assert!(wrapped_up.wrapped);
        assert_eq!(wrapped_up.line_number, 4);

        let replaced = replace_in_content(
            sample,
            &ReplaceOptions {
                search: r"Chương (\d+)".into(),
                replacement: "第$1章".into(),
                use_regex: true,
                whole_word: false,
                match_case: true,
            },
            Some(200),
            None,
        )
        .unwrap();
        assert_eq!(replaced.changed_count, 2);
        assert!(replaced.new_content.contains("第10章 Mở đầu"));

        let renumbered =
            renumber_in_content(&replaced.new_content, r"^第\d+章", "第{num}章", 1, None).unwrap();
        assert_eq!(renumbered.changed_count, 2);
        assert!(renumbered.new_content.contains("第1章 Mở đầu"));
        assert!(renumbered.new_content.contains("第2章 Tiếp"));

        let split_res = split_in_content(
            &renumbered.new_content,
            r"^第\d+章",
            "before",
            "phan_{num}.txt",
            None,
        )
        .unwrap();
        assert_eq!(split_res.chunks.len(), 3);
        assert_eq!(split_res.chunks[1].name, "phan_2.txt");

        let chunk_strings: Vec<String> =
            split_res.chunks.iter().map(|c| c.content.clone()).collect();
        let chunk_search = search_split_chunks(&chunk_strings, "Tiếp", false, None).unwrap();
        assert_eq!(chunk_search.total, 1);
        assert_eq!(chunk_search.hits[0].chunk_index, 2);

        let dir = tempfile::tempdir().unwrap();
        let pairs: Vec<(String, String)> = split_res
            .chunks
            .iter()
            .map(|c| (c.name.clone(), c.content.clone()))
            .collect();
        let count = write_split_chunks(dir.path(), &pairs, false).unwrap();
        assert_eq!(count, 3);
        assert!(dir.path().join("phan_2.txt").is_file());
    }
}
