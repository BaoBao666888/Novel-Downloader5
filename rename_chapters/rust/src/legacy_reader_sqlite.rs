use std::collections::HashSet;
use std::fs::{self, File};
use std::io;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rusqlite::{Connection, OpenFlags, Row, types::ValueRef};
use sha2::{Digest, Sha256};
use zip::{CompressionMethod, ZipWriter, write::SimpleFileOptions};

use super::is_supported_reader_extension;
use crate::CoreError;

pub(super) struct BookRow {
    pub book_id: String,
    pub title: String,
    pub author: String,
    pub source_type: String,
    pub source_path: String,
    pub recoverable: bool,
    pub last_chapter: Option<usize>,
    pub last_read_ratio: Option<f32>,
    pub notes: Option<String>,
    pub chapter_count: Option<usize>,
    pub word_count: Option<u64>,
}

struct ChapterRow {
    id: String,
    title: String,
    raw_key: String,
    words: u64,
}

fn columns(db: &Connection, table: &str) -> rusqlite::Result<HashSet<String>> {
    // Callers supply only known table names, and SQLite returns an empty list for a missing table.
    db.prepare(&format!("PRAGMA table_info({table})"))?
        .query_map([], |row| row.get(1))?
        .collect()
}

fn text(row: &Row<'_>, index: &str) -> rusqlite::Result<String> {
    Ok(match row.get_ref(index)? {
        ValueRef::Text(value) | ValueRef::Blob(value) => {
            String::from_utf8_lossy(value).trim().to_owned()
        }
        ValueRef::Integer(value) => value.to_string(),
        ValueRef::Real(value) => value.to_string(),
        ValueRef::Null => String::new(),
    })
}

fn integer(row: &Row<'_>, index: &str) -> rusqlite::Result<u64> {
    Ok(match row.get_ref(index)? {
        ValueRef::Integer(value) => value.max(0) as u64,
        ValueRef::Real(value) => value.max(0.0) as u64,
        ValueRef::Text(value) => String::from_utf8_lossy(value).trim().parse().unwrap_or(0),
        _ => 0,
    })
}

fn nonempty(value: String) -> Option<String> {
    (!value.is_empty()).then_some(value)
}

fn existing_source(value: String, local: &Path) -> String {
    if value.is_empty() || value.contains("://") {
        return String::new();
    }
    let parts: Vec<_> = value.split(['/', '\\']).collect();
    let parent = local.parent().unwrap_or(local);
    let mut candidates = Vec::new();
    for (marker, root) in [("reader_cache", local), ("local", parent)] {
        if let Some(index) = parts.iter().position(|part| *part == marker)
            && !parts[index..].contains(&"..")
        {
            candidates.push(root.join(parts[index..].iter().collect::<PathBuf>()));
        }
    }
    let path = Path::new(&value);
    if path.is_absolute() {
        candidates.push(path.to_path_buf());
    } else {
        candidates.extend([parent.join(path), local.join(path)]);
    }
    candidates
        .into_iter()
        .find_map(|candidate| {
            fs::symlink_metadata(&candidate)
                .ok()?
                .is_file()
                .then(|| {
                    candidate
                        .canonicalize()
                        .ok()
                        .map(|path| path.to_string_lossy().into_owned())
                })
                .flatten()
        })
        .unwrap_or(value)
}

fn raw_paths(chapters: &[ChapterRow], local: &Path) -> Option<Vec<PathBuf>> {
    chapters
        .iter()
        .map(|chapter| {
            let key = &chapter.raw_key;
            let digest = key.strip_prefix("raw_")?;
            if !(32..=128).contains(&digest.len()) || !digest.bytes().all(|b| b.is_ascii_hexdigit())
            {
                return None;
            }
            let path = local
                .join("reader_cache/ra")
                .join(format!("{key}.txt"))
                .canonicalize()
                .ok()?;
            (path.starts_with(local) && path.is_file()).then_some(path)
        })
        .collect()
}

fn restored_title(chapter: &ChapterRow, index: usize) -> String {
    if chapter.title.is_empty() {
        return format!("Chương {index}");
    }
    let title: String = chapter
        .title
        .chars()
        .take(100)
        .map(|ch| {
            if ch <= '\u{1f}' || "\\/:*?\"<>|".contains(ch) {
                '_'
            } else {
                ch
            }
        })
        .collect();
    let stem = title
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end()
        .to_ascii_lowercase();
    let dos_port = ["com", "lpt"].iter().any(|prefix| {
        stem.strip_prefix(prefix)
            .is_some_and(|tail| tail.chars().count() == 1 && "123456789¹²³".contains(tail))
    });
    if dos_port
        || matches!(
            stem.as_str(),
            "con" | "prn" | "aux" | "nul" | "conin$" | "conout$"
        )
    {
        format!("_{title}")
    } else {
        title
    }
}

fn recover_zip(
    destination: &Path,
    chapters: &[ChapterRow],
    paths: &[PathBuf],
) -> Result<(), CoreError> {
    let parent = destination
        .parent()
        .ok_or("Thiếu thư mục lưu truyện phục hồi.")?;
    fs::create_dir_all(parent)?;
    let mut staged = tempfile::NamedTempFile::new_in(parent)?;
    let mut writer = ZipWriter::new(staged.as_file_mut());
    let options = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .compression_level(Some(3));
    for (index, (chapter, path)) in chapters.iter().zip(paths).enumerate() {
        let index = index + 1;
        let title = restored_title(chapter, index);
        writer.start_file(format!("{index:08}/{title}.txt"), options)?;
        io::copy(&mut File::open(path)?, &mut writer)?;
    }
    writer.finish()?.sync_all()?;
    match staged.persist_noclobber(destination) {
        Ok(_) => Ok(()),
        Err(err) if err.error.kind() == io::ErrorKind::AlreadyExists && destination.is_file() => {
            Ok(())
        }
        Err(err) => Err(err.error.into()),
    }
}

fn original_path(path: &Path) -> String {
    let path = path.to_string_lossy();
    if let Some(unc) = path.strip_prefix(r"\\?\UNC\") {
        return format!(r"\\{unc}");
    }
    path.strip_prefix(r"\\?\").unwrap_or(&path).to_owned()
}

pub(super) fn read(
    path: &Path,
    recovery: Option<&Path>,
    restore: bool,
) -> Result<Vec<BookRow>, CoreError> {
    if !path.is_file() {
        return Err(format!("Không tìm thấy tệp cơ sở dữ liệu: {}", path.display()).into());
    }
    let path = path.canonicalize()?;
    let local = path.parent().ok_or("Thiếu thư mục dữ liệu Reader cũ.")?;
    let db = Connection::open_with_flags(
        &path,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .map_err(|error| format!("Không mở được SQLite Reader cũ: {error}"))?;
    db.busy_timeout(Duration::from_secs(3))?;
    db.execute_batch("PRAGMA trusted_schema=OFF; BEGIN")?;
    let books = columns(&db, "books")?;
    if books.is_empty() {
        return Err("Tệp SQLite không chứa bảng books của Reader cũ.".into());
    }
    let optional = |field: &str, table: &HashSet<String>| {
        if table.contains(field) {
            field.to_owned()
        } else {
            format!("NULL AS {field}")
        }
    };
    let fields = [
        "title_vi",
        "author",
        "author_vi",
        "source_type",
        "source_file_path",
        "chapter_count",
        "last_read_chapter_id",
        "last_read_ratio",
        "summary",
    ]
    .map(|field| optional(field, &books));
    let order = if ["updated_at", "created_at"]
        .iter()
        .all(|field| books.contains(*field))
    {
        "updated_at DESC,created_at DESC"
    } else {
        "rowid DESC"
    };
    let mut statement = db.prepare(&format!(
        "SELECT book_id,title,{} FROM books ORDER BY {order}",
        fields.join(",")
    ))?;
    let mut rows = statement.query([])?;

    let chapters = columns(&db, "chapters")?;
    let mut chapter_statement = if !chapters.is_empty() {
        let order = if chapters.contains("chapter_order") {
            "chapter_order,rowid"
        } else {
            "rowid"
        };
        let active = if chapters.contains("deleted_at") {
            " AND trim(COALESCE(deleted_at,''))=''"
        } else {
            ""
        };
        let title = if chapters.contains("title_vi") && chapters.contains("title_raw") {
            "COALESCE(NULLIF(title_vi,''),title_raw) AS title_raw".to_owned()
        } else {
            optional("title_raw", &chapters)
        };
        let raw = optional("raw_key", &chapters);
        let words = optional("word_count", &chapters);
        Some(db.prepare(&format!("SELECT chapter_id,{raw},{words},{title} FROM chapters WHERE book_id=?1{active} ORDER BY {order}"))?)
    } else {
        None
    };
    let mut result = Vec::new();
    while let Some(row) = rows.next()? {
        let book_id = text(row, "book_id")?;
        let source_type = text(row, "source_type")?;
        let title = nonempty(text(row, "title_vi")?)
            .or(nonempty(text(row, "title")?))
            .or_else(|| nonempty(book_id.clone()))
            .unwrap_or_else(|| "Truyện chưa đặt tên".into());
        let author = nonempty(text(row, "author_vi")?).unwrap_or(text(row, "author")?);
        let mut source_path = existing_source(text(row, "source_file_path")?, local);
        let mut recoverable = false;
        let mut last_chapter = None;
        let mut chapter_count = integer(row, "chapter_count")?
            .try_into()
            .unwrap_or(usize::MAX);
        let mut word_count = 0u64;
        let last_read_ratio = match row.get_ref("last_read_ratio")? {
            ValueRef::Real(value) if value.is_finite() => Some(value.clamp(0.0, 1.0) as f32),
            ValueRef::Integer(value) => Some(value.clamp(0, 1) as f32),
            _ => None,
        };
        if let Some(statement) = chapter_statement.as_mut().filter(|_| !book_id.is_empty()) {
            let chapters: Vec<_> = statement
                .query_map([&book_id], |chapter| {
                    Ok(ChapterRow {
                        id: text(chapter, "chapter_id")?,
                        raw_key: text(chapter, "raw_key")?,
                        title: text(chapter, "title_raw")?,
                        words: integer(chapter, "word_count")?,
                    })
                })?
                .collect::<rusqlite::Result<_>>()?;
            if !chapters.is_empty() {
                chapter_count = chapters.len();
                word_count = chapters
                    .iter()
                    .fold(0u64, |sum, chapter| sum.saturating_add(chapter.words));
                let last = text(row, "last_read_chapter_id")?;
                last_chapter = nonempty(last)
                    .and_then(|id| chapters.iter().rposition(|chapter| chapter.id == id));
                let candidate = Path::new(&source_path);
                if matches!(
                    source_type.to_ascii_lowercase().as_str(),
                    "txt" | "zip" | "epub" | "novel"
                ) && (!candidate.is_file() || !is_supported_reader_extension(candidate))
                {
                    let identity =
                        Sha256::digest(format!("{}|{book_id}", original_path(local)).as_bytes());
                    let dest = recovery.map(|folder| folder.join(format!("{identity:x}.zip")));
                    if let Some(existing) = dest.as_ref().filter(|path| path.is_file()) {
                        source_path = existing.to_string_lossy().into_owned();
                    } else if let Some(paths) = raw_paths(&chapters, local) {
                        recoverable = true;
                        if let Some(dest) = dest.as_ref().filter(|_| restore) {
                            recover_zip(dest, &chapters, &paths)?;
                            source_path = dest.to_string_lossy().into_owned();
                        }
                    }
                }
            }
        }
        result.push(BookRow {
            book_id,
            title,
            author,
            source_type,
            source_path,
            recoverable,
            last_chapter,
            last_read_ratio,
            notes: nonempty(text(row, "summary")?),
            chapter_count: (chapter_count > 0).then_some(chapter_count),
            word_count: (word_count > 0).then_some(word_count),
        });
    }
    Ok(result)
}
