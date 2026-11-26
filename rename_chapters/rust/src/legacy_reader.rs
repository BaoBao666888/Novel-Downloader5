use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::CoreError;
use crate::library::{LegacyImportResult, LegacyReaderBookEntry, Library};
use crate::python;

const LEGACY_READER_SCRIPT: &str = include_str!("legacy_reader_source.py");

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum LegacyBookStatus {
    Ready,
    AlreadyInLibrary,
    MissingSource,
    UnsupportedFormat,
}

#[derive(Debug, Clone, Serialize)]
pub struct LegacyBookPreview {
    pub book_id: String,
    pub title: String,
    pub author: String,
    pub source_type: String,
    pub source_path: String,
    pub last_chapter: Option<usize>,
    pub last_read_ratio: Option<f32>,
    pub notes: Option<String>,
    pub chapter_count: Option<usize>,
    pub word_count: Option<u64>,
    pub status: LegacyBookStatus,
}

#[derive(Debug, Clone, Serialize)]
pub struct LegacyReaderInspect {
    pub db_path: String,
    pub total_books: usize,
    pub ready_count: usize,
    pub existing_count: usize,
    pub missing_count: usize,
    pub unsupported_count: usize,
    pub books: Vec<LegacyBookPreview>,
}

#[derive(Serialize)]
struct PythonInspectRequest<'a> {
    db_path: &'a str,
    recovery_dir: Option<&'a Path>,
    restore: bool,
}

#[derive(Deserialize)]
struct PythonBookRow {
    book_id: String,
    title: String,
    #[serde(default)]
    author: String,
    #[serde(default)]
    source_type: String,
    #[serde(default)]
    source_path: String,
    #[serde(default)]
    recoverable: bool,
    #[serde(default)]
    last_chapter: Option<usize>,
    #[serde(default)]
    last_read_ratio: Option<f32>,
    #[serde(default)]
    notes: Option<String>,
    #[serde(default)]
    chapter_count: Option<usize>,
    #[serde(default)]
    word_count: Option<u64>,
}

#[derive(Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
enum PythonInspectResponse {
    Ok { books: Vec<PythonBookRow> },
    Error { message: String },
}

fn is_supported_reader_extension(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| {
            ext.eq_ignore_ascii_case("txt")
                || ext.eq_ignore_ascii_case("zip")
                || ext.eq_ignore_ascii_case("epub")
        })
}

#[derive(Debug)]
pub struct RecoverySources {
    pub reader: Option<std::path::PathBuf>,
    pub wikidich: Option<std::path::PathBuf>,
}

pub fn scan_studio_folder(root: &Path) -> Result<RecoverySources, CoreError> {
    if !root.is_dir() {
        return Err("Không tìm thấy thư mục Novel Studio.".into());
    }
    let find = |name: &str| {
        ["local", "", "tools/reader_server/local"]
            .iter()
            .map(|folder| root.join(folder).join(name))
            .find(|candidate| fs::symlink_metadata(candidate).is_ok_and(|meta| meta.is_file()))
    };
    Ok(RecoverySources {
        reader: find("reader_library.db").or_else(|| find("reader.db")),
        wikidich: find("wikidich_cache.json"),
    })
}

pub fn inspect_sqlite(
    library: &Library,
    db_path: &Path,
    interpreter: Option<&Path>,
) -> Result<LegacyReaderInspect, CoreError> {
    inspect_with_recovery(library, db_path, interpreter, None, false)
}

pub fn inspect_with_recovery(
    library: &Library,
    db_path: &Path,
    interpreter: Option<&Path>,
    recovery_dir: Option<&Path>,
    restore: bool,
) -> Result<LegacyReaderInspect, CoreError> {
    let db_str = db_path
        .to_str()
        .ok_or("Đường dẫn tệp SQLite không dùng UTF-8 hợp lệ.")?;
    let response: PythonInspectResponse = python::json(
        LEGACY_READER_SCRIPT,
        PythonInspectRequest {
            db_path: db_str,
            recovery_dir,
            restore,
        },
        interpreter,
    )?;
    let rows = match response {
        PythonInspectResponse::Ok { books } => books,
        PythonInspectResponse::Error { message } => return Err(message.into()),
    };

    let known = library.known_canonical_paths()?;
    let mut books = Vec::with_capacity(rows.len());
    let mut ready_count = 0usize;
    let mut existing_count = 0usize;
    let mut missing_count = 0usize;
    let mut unsupported_count = 0usize;

    for row in rows {
        let trimmed = row.source_path.trim();
        let status = if row.recoverable && !restore {
            ready_count += 1;
            LegacyBookStatus::Ready
        } else if trimmed.is_empty() {
            if row.source_type.trim().is_empty() {
                missing_count += 1;
                LegacyBookStatus::MissingSource
            } else {
                unsupported_count += 1;
                LegacyBookStatus::UnsupportedFormat
            }
        } else {
            let candidate = Path::new(trimmed);
            if !is_supported_reader_extension(candidate) {
                unsupported_count += 1;
                LegacyBookStatus::UnsupportedFormat
            } else if !fs::symlink_metadata(candidate).is_ok_and(|meta| meta.is_file()) {
                missing_count += 1;
                LegacyBookStatus::MissingSource
            } else if let Ok(canonical) = candidate.canonicalize() {
                if known.contains(&canonical) {
                    existing_count += 1;
                    LegacyBookStatus::AlreadyInLibrary
                } else {
                    ready_count += 1;
                    LegacyBookStatus::Ready
                }
            } else {
                missing_count += 1;
                LegacyBookStatus::MissingSource
            }
        };

        books.push(LegacyBookPreview {
            book_id: row.book_id,
            title: row.title,
            author: row.author,
            source_type: row.source_type,
            source_path: row.source_path,
            last_chapter: row.last_chapter,
            last_read_ratio: row.last_read_ratio,
            notes: row.notes,
            chapter_count: row.chapter_count,
            word_count: row.word_count,
            status,
        });
    }

    Ok(LegacyReaderInspect {
        db_path: db_path.display().to_string(),
        total_books: books.len(),
        ready_count,
        existing_count,
        missing_count,
        unsupported_count,
        books,
    })
}

pub fn import_sqlite(
    library: &Library,
    db_path: &Path,
    interpreter: Option<&Path>,
) -> Result<LegacyImportResult, CoreError> {
    import_with_recovery(library, db_path, interpreter, None)
}

pub fn import_with_recovery(
    library: &Library,
    db_path: &Path,
    interpreter: Option<&Path>,
    recovery_dir: Option<&Path>,
) -> Result<LegacyImportResult, CoreError> {
    let preview = inspect_with_recovery(
        library,
        db_path,
        interpreter,
        recovery_dir,
        recovery_dir.is_some(),
    )?;
    let entries = preview
        .books
        .into_iter()
        .map(|item| LegacyReaderBookEntry {
            title: item.title,
            author: item.author,
            source_path: item.source_path,
            last_chapter: item.last_chapter,
            last_read_ratio: item.last_read_ratio,
            notes: item.notes,
            chapter_count: item.chapter_count,
            word_count: item.word_count,
        })
        .collect();
    library.merge_legacy_entries(entries)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_both_backups_and_rebuilds_a_text_book_from_its_chapter_cache() {
        let root = tempfile::tempdir().unwrap();
        let source = root.path().join("Novel Studio cũ");
        let local = source.join("local");
        fs::create_dir_all(local.join("reader_cache/ra")).unwrap();
        let db = local.join("reader_library.db");
        let wiki = local.join("wikidich_cache.json");
        fs::write(
            &wiki,
            r#"{"username":"fixture","book_ids":["id"],"books":{}}"#,
        )
        .unwrap();
        let seed = r#"
import json, sqlite3, sys
path = json.load(sys.stdin)['path']
with sqlite3.connect(path) as db:
    db.executescript("""
    CREATE TABLE books (book_id TEXT, title TEXT, author TEXT, source_type TEXT, last_read_chapter_id TEXT, last_read_ratio REAL);
    CREATE TABLE chapters (chapter_id TEXT, book_id TEXT, chapter_order INTEGER, raw_key TEXT, title_raw TEXT);
    INSERT INTO books VALUES ('story','Truyện thử','Tác giả','txt','c2',.37);
    INSERT INTO chapters VALUES ('c1','story',1,'raw_0000000000000000000000000000000000000001','Mở đầu');
    INSERT INTO chapters VALUES ('c2','story',2,'raw_0000000000000000000000000000000000000002','Đoạn sau');
    """)
print("true")
"#;
        let _: bool = python::json(seed, serde_json::json!({"path": db}), None).unwrap();
        for index in 1..=2 {
            fs::write(
                local.join(format!("reader_cache/ra/raw_{index:040}.txt")),
                format!("Nội dung {index}"),
            )
            .unwrap();
        }
        let stored = root.path().join("data");
        let recovery = stored.join("legacy-reader-books");
        let library = Library::new(stored);
        let scan = scan_studio_folder(&source).unwrap();
        assert_eq!(scan.reader.as_deref(), Some(db.as_path()));
        assert_eq!(scan.wikidich.as_deref(), Some(wiki.as_path()));
        assert_eq!(
            inspect_with_recovery(&library, &db, None, Some(&recovery), false)
                .unwrap()
                .ready_count,
            1
        );
        assert!(!recovery.exists());
        assert_eq!(
            import_with_recovery(&library, &db, None, Some(&recovery))
                .unwrap()
                .imported,
            1
        );
        let book = library.list().unwrap().pop().unwrap();
        assert_eq!(book.last_chapter, Some(1));
        assert_eq!(book.last_read_ratio, Some(0.37));
        assert_eq!(book.profile.unwrap().author, "Tác giả");
        let zip = fs::read_dir(recovery)
            .unwrap()
            .next()
            .unwrap()
            .unwrap()
            .path();
        let chapters = crate::reader_zip::list(&zip).unwrap();
        assert_eq!(chapters[1].name, "00000002/Đoạn sau.txt");
        assert_eq!(
            inspect_with_recovery(&library, &db, None, zip.parent(), false)
                .unwrap()
                .existing_count,
            1
        );
    }

    #[test]
    fn inspects_and_imports_legacy_sqlite_readonly_without_mutating_db() {
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("library");
        let db_path = root.path().join("reader.db");
        let txt_ready = root.path().join("tien_hiep.txt");
        let txt_existing = root.path().join("da_co.txt");
        let missing_txt = root.path().join("missing.txt");

        fs::write(&txt_ready, "Chương 1\nA\nChương 2\nB\nChương 3\nC\n").unwrap();
        fs::write(&txt_existing, "Chương 1\nExisting\n").unwrap();

        let library = Library::new(data);
        library.import(vec![txt_existing.clone()]).unwrap();

        let py_seed = r#"
import sqlite3, sys
db_path, txt_ready, txt_existing, missing_txt = sys.argv[1:5]
conn = sqlite3.connect(db_path)
conn.executescript("""
CREATE TABLE books (
    book_id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    title_vi TEXT,
    author TEXT DEFAULT '',
    source_type TEXT NOT NULL,
    source_file_path TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    chapter_count INTEGER NOT NULL DEFAULT 0,
    last_read_chapter_id TEXT,
    last_read_ratio REAL,
    summary TEXT DEFAULT ''
);
CREATE TABLE chapters (
    chapter_id TEXT PRIMARY KEY,
    book_id TEXT NOT NULL,
    chapter_order INTEGER NOT NULL,
    word_count INTEGER NOT NULL DEFAULT 0,
    deleted_at TEXT DEFAULT ''
);
""")
conn.execute(
    "INSERT INTO books VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ("b1", "凡人", "Phàm Nhân Tu Tiên", "Vong Ngữ", "txt", txt_ready, "2026-01-01", "2026-01-02", 3, "c2", 0.42, "Đọc dở chương 2")
)
conn.execute(
    "INSERT INTO books VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ("b2", "Đã Có", "", "Tác Giả", "txt", txt_existing, "2026-01-01", "2026-01-01", 1, "e1", 0.1, "")
)
conn.execute(
    "INSERT INTO books VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ("b3", "Mất Tệp", "", "", "txt", missing_txt, "2026-01-01", "2026-01-01", 0, None, None, "")
)
conn.execute(
    "INSERT INTO books VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ("b4", "Nguồn Online", "", "", "vbook", "", "2026-01-01", "2026-01-01", 5, None, None, "")
)
conn.executemany(
    "INSERT INTO chapters VALUES (?, ?, ?, ?, ?)",
    [
        ("c0_del", "b1", 0, 999, "2026-01-01"),
        ("c1", "b1", 1, 100, ""),
        ("c2", "b1", 2, 250, ""),
        ("c3", "b1", 3, 300, ""),
        ("e1", "b2", 1, 50, ""),
    ]
)
conn.commit()
conn.close()
"#;
        let py = if cfg!(windows) { "python" } else { "python3" };
        assert!(
            std::process::Command::new(py)
                .args(["-I", "-B", "-c", py_seed])
                .arg(&db_path)
                .arg(&txt_ready)
                .arg(&txt_existing)
                .arg(&missing_txt)
                .status()
                .unwrap()
                .success()
        );

        let db_bytes_before = fs::read(&db_path).unwrap();

        let inspected = inspect_sqlite(&library, &db_path, None).unwrap();
        assert_eq!(inspected.total_books, 4);
        assert_eq!(inspected.ready_count, 1);
        assert_eq!(inspected.existing_count, 1);
        assert_eq!(inspected.missing_count, 1);
        assert_eq!(inspected.unsupported_count, 1);

        let b1 = inspected.books.iter().find(|b| b.book_id == "b1").unwrap();
        assert_eq!(b1.title, "Phàm Nhân Tu Tiên");
        assert_eq!(b1.status, LegacyBookStatus::Ready);
        assert_eq!(b1.last_chapter, Some(1));
        assert_eq!(b1.chapter_count, Some(3));
        assert_eq!(b1.word_count, Some(650));
        assert_eq!(b1.notes.as_deref(), Some("Đọc dở chương 2"));

        let imported = import_sqlite(&library, &db_path, None).unwrap();
        assert_eq!(imported.imported, 1);
        assert_eq!(imported.skipped_existing, 1);
        assert_eq!(imported.skipped_missing, 2);

        let items = library.list().unwrap();
        let added = items
            .iter()
            .find(|item| item.title == "Phàm Nhân Tu Tiên")
            .unwrap();
        assert_eq!(added.last_chapter, Some(1));
        assert_eq!(added.last_read_ratio, Some(0.42));
        assert_eq!(added.notes.as_deref(), Some("Đọc dở chương 2"));

        // Verify original SQLite database file remained completely untouched
        assert_eq!(fs::read(&db_path).unwrap(), db_bytes_before);
    }
}
