use std::cmp::Ordering;
use std::collections::{HashMap, HashSet};
use std::fs::{self, File, Metadata, OpenOptions};
use std::io::{self, BufReader, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::time::Instant;

use serde::{Deserialize, Serialize};

use crate::text_encoding::{decode_txt_bytes, decode_zip_text};
use crate::{CoreError, reader_document, reader_epub, reader_zip};

const FORMAT_VERSION: u32 = 1;
const PAGE_BYTES: usize = 16 * 1024;
const MAX_CHAPTER_BYTES: usize = 2 * 1024 * 1024;
const MAX_TXT_SCAN_BYTES: u64 = 64 * 1024 * 1024;
const BLOB_MAGIC: &[u8; 4] = b"NSZ1";
const MAX_COMPRESSION_SAMPLE_BYTES: usize = 256 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SourceKind {
    Txt,
    Zip,
    Epub,
    Docx,
    Html,
    Markdown,
}

#[derive(Debug, Clone, Serialize)]
pub struct ChapterMeta {
    pub index: usize,
    pub title: String,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize)]
pub struct ChapterList {
    pub book_id: u32,
    pub kind: SourceKind,
    pub encoding: String,
    pub chapters: Vec<ChapterMeta>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ChapterContent {
    pub index: usize,
    pub title: String,
    pub text: String,
    pub encoding: String,
    pub total_chapters: usize,
    pub truncated: bool,
    #[serde(default)]
    pub edited: bool,
}

pub struct Library {
    directory: PathBuf,
}

#[derive(Deserialize, Serialize)]
struct Catalog {
    version: u32,
    next_id: u32,
    entries: Vec<Entry>,
}

impl Default for Catalog {
    fn default() -> Self {
        Self {
            version: FORMAT_VERSION,
            next_id: 1,
            entries: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct BookMetrics {
    pub chapter_count: usize,
    pub word_count: u64,
    pub char_count: u64,
    pub source_bytes: u64,
    pub compressed_bytes: u64,
    pub stamp: String,
}

fn default_next_bookmark_id() -> u32 {
    1
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct Bookmark {
    pub id: u32,
    pub chapter_index: usize,
    pub chapter_title: String,
    pub ratio: f32,
    #[serde(default)]
    pub note: String,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(default)]
pub struct BookProfile {
    pub language: String,
    pub author: String,
    pub description: String,
    pub categories: Vec<String>,
    pub shortcut: bool,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(default)]
pub struct BookMetadata {
    pub title: String,
    pub author: String,
    pub description: String,
    pub language: String,
}

impl BookProfile {
    pub fn normalize(&mut self) {
        let language = self.language.trim().replace('_', "-");
        self.language = if language.len() <= 63 && language.split('-').enumerate().all(|(index, part)| {
            if index == 0 { (2..=8).contains(&part.len()) && part.bytes().all(|ch| ch.is_ascii_alphabetic()) }
            else { (1..=8).contains(&part.len()) && part.bytes().all(|ch| ch.is_ascii_alphanumeric()) }
        }) { language } else { String::new() };
        self.author = self.author.trim().chars().take(300).collect();
        self.description = self.description.trim().chars().take(40_000).collect();
        let mut distinct = HashSet::new();
        self.categories.retain_mut(|name| {
            *name = name.trim().chars().take(80).collect();
            !name.is_empty() && distinct.insert(name.to_lowercase())
        });
        self.categories.truncate(48);
    }
}

pub fn is_han(ch: char) -> bool {
    matches!(ch as u32, 0x3400..=0x4dbf | 0x4e00..=0x9fff | 0xf900..=0xfaff | 0x20000..=0x323af)
}

#[derive(Deserialize, Serialize)]
struct Entry {
    id: u32,
    path: PathBuf,
    #[serde(default)]
    edit_on_open: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    profile: Option<BookProfile>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    source_size: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    title: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    cover_url: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    last_chapter: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    last_read_ratio: Option<f32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    notes: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    bookmarks: Vec<Bookmark>,
    #[serde(default = "default_next_bookmark_id")]
    next_bookmark_id: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    metrics: Option<BookMetrics>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LibraryStats {
    pub book_count: usize,
    pub txt_count: usize,
    pub zip_count: usize,
    pub epub_count: usize,
    pub document_count: usize,
    pub measured_books: usize,
    pub total_chapters: usize,
    pub total_words: u64,
    pub total_chars: u64,
    pub total_source_bytes: u64,
    pub total_compressed_bytes: u64,
    pub compression_ratio_percent: u8,
    pub elapsed_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
pub struct LegacyReaderBookEntry {
    pub title: String,
    #[serde(default)]
    pub author: String,
    pub source_path: String,
    #[serde(default)]
    pub last_chapter: Option<usize>,
    #[serde(default)]
    pub last_read_ratio: Option<f32>,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub chapter_count: Option<usize>,
    #[serde(default)]
    pub word_count: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct LegacyImportResult {
    pub imported: usize,
    pub skipped_existing: usize,
    pub skipped_missing: usize,
}

#[derive(Serialize)]
pub struct Item {
    pub(crate) id: u32,
    pub(crate) title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) profile: Option<BookProfile>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) cover_url: Option<String>,
    pub(crate) path: String,
    pub(crate) kind: SourceKind,
    pub edit_on_open: bool,
    pub(crate) size: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) last_chapter: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) last_read_ratio: Option<f32>,
    pub(crate) bookmark_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) notes: Option<String>,
}

impl Item {
    pub fn id(&self) -> u32 {
        self.id
    }
}

#[derive(Debug, Serialize)]
pub struct BookStorage {
    pub id: u32,
    pub title: String,
    pub bytes: u64,
    pub chapters: Option<usize>,
    pub managed: bool,
}

#[derive(Serialize)]
pub struct ShelfBook {
    pub id: u32,
    pub title: String,
    pub kind: SourceKind,
}

#[derive(Default)]
pub struct ReadCache {
    books: HashMap<u32, CachedToc>,
}

struct CachedToc {
    stamp: String,
    kind: SourceKind,
    encoding: String,
    zip_entries: Vec<(usize, String, u64)>,
    epub_entries: Vec<reader_epub::EpubChapter>,
    txt_text: Option<String>,
    txt_spans: Vec<TxtChapterSpan>,
}

pub struct BookExportReader<'a> {
    path: PathBuf,
    cached: &'a CachedToc,
}

impl BookExportReader<'_> {
    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn chapter(&self, index: usize) -> Result<ChapterContent, CoreError> {
        let cached = self.cached;
        if cached.kind == SourceKind::Txt
            && index == 0
            && cached.txt_spans.is_empty()
            && let Some(text) = &cached.txt_text
        {
            return Ok(ChapterContent {
                index: 0,
                title: self
                    .path
                    .file_stem()
                    .unwrap_or_default()
                    .to_string_lossy()
                    .into_owned(),
                text: text.clone(),
                encoding: cached.encoding.clone(),
                total_chapters: 1,
                truncated: false,
                edited: false,
            });
        }
        Library::read_cached_chapter(&self.path, cached, index)
    }

    pub fn verify_source(&self) -> Result<(), CoreError> {
        let metadata = fs::symlink_metadata(&self.path)?;
        if !metadata.is_file() || file_stamp(&metadata)? != self.cached.stamp {
            return Err("Tệp gốc đã thay đổi trong lúc xuất. Hãy thử lại.".into());
        }
        Ok(())
    }
}

impl ReadCache {
    pub fn invalidate(&mut self, id: u32) {
        self.books.remove(&id);
    }

    fn insert(&mut self, id: u32, entry: CachedToc) {
        if self.books.len() >= 12 && !self.books.contains_key(&id) {
            self.books.clear();
        }
        self.books.insert(id, entry);
    }
}

#[derive(Serialize)]
pub struct ImportResult {
    entries: Vec<Item>,
    added: usize,
}

#[derive(Deserialize)]
pub struct ReviewedBook {
    pub path: PathBuf,
    pub title: String,
    pub profile: BookProfile,
    #[serde(default)]
    pub edit_on_open: bool,
}

#[derive(Serialize)]
pub struct ReviewedImport {
    pub entries: Vec<Item>,
    pub ids: Vec<u32>,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct Cursor {
    offset: u64,
    stamp: String,
}

#[derive(Serialize)]
pub struct Page {
    text: String,
    start_offset: u64,
    end_offset: u64,
    total_bytes: u64,
    next: Option<Cursor>,
}

impl Catalog {
    fn items(&self) -> Vec<Item> {
        self.items_with_sizes(true)
    }

    fn items_with_sizes(&self, read_sizes: bool) -> Vec<Item> {
        self.entries
            .iter()
            .rev()
            .map(|entry| {
                let path = entry.path.display().to_string();
                #[cfg(windows)]
                let path = if let Some(unc) = path.strip_prefix(r"\\?\UNC\") {
                    format!(r"\\{unc}")
                } else {
                    path.strip_prefix(r"\\?\").unwrap_or(&path).to_owned()
                };
                let kind = source_kind(&entry.path).unwrap_or(SourceKind::Txt);
                let size = if read_sizes {
                    fs::symlink_metadata(&entry.path)
                        .map(|m| m.len())
                        .unwrap_or(0)
                } else {
                    entry.source_size.unwrap_or(0)
                };
                let title = entry
                    .title
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToOwned::to_owned)
                    .unwrap_or_else(|| {
                        entry
                            .path
                            .file_stem()
                            .unwrap_or(entry.path.as_os_str())
                            .to_string_lossy()
                            .into_owned()
                    });
                Item {
                    id: entry.id,
                    title,
                    profile: entry.profile.clone(),
                    cover_url: entry.cover_url.clone(),
                    path,
                    kind,
                    size,
                    edit_on_open: entry.edit_on_open,
                    last_chapter: entry.last_chapter,
                    last_read_ratio: entry.last_read_ratio,
                    bookmark_count: entry.bookmarks.len(),
                    notes: entry.notes.clone(),
                }
            })
            .collect()
    }
}

impl Library {
    pub fn new(directory: PathBuf) -> Self {
        Self { directory }
    }

    fn lock(&self) -> Result<File, CoreError> {
        fs::create_dir_all(&self.directory)?;
        let lock = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(self.directory.join("library.lock"))?;
        lock.lock()?;
        Ok(lock)
    }

    fn load(&self) -> Result<Catalog, CoreError> {
        let file = match File::open(self.directory.join("library.json")) {
            Ok(file) => file,
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Catalog::default()),
            Err(error) => return Err(error.into()),
        };
        let catalog: Catalog = serde_json::from_reader(BufReader::new(file))
            .map_err(|error| format!("Không đọc được danh mục thư viện: {error}"))?;
        let mut ids = HashSet::new();
        if catalog.version != FORMAT_VERSION
            || catalog.next_id == 0
            || catalog.entries.iter().any(|entry| {
                entry.id == 0
                    || entry.id >= catalog.next_id
                    || !ids.insert(entry.id)
                    || !entry.path.is_absolute()
                    || source_kind(&entry.path).is_none()
            })
        {
            return Err("Danh mục thư viện không hợp lệ hoặc thuộc phiên bản khác.".into());
        }
        Ok(catalog)
    }

    fn save(&self, catalog: &Catalog) -> Result<(), CoreError> {
        let mut file = tempfile::NamedTempFile::new_in(&self.directory)?;
        serde_json::to_writer(&mut file, catalog)?;
        file.flush()?;
        file.as_file().sync_all()?;
        file.persist(self.directory.join("library.json"))?;
        Ok(())
    }

    pub fn list(&self) -> Result<Vec<Item>, CoreError> {
        let _lock = self.lock()?;
        Ok(self.load()?.items())
    }

    pub fn list_overview(&self) -> Result<Vec<Item>, CoreError> {
        let _lock = self.lock()?;
        Ok(self.load()?.items_with_sizes(false))
    }

    pub fn save_profile(
        &self,
        id: u32,
        title: String,
        mut profile: BookProfile,
    ) -> Result<Vec<Item>, CoreError> {
        let title: String = title.trim().chars().take(500).collect();
        if title.is_empty() {
            return Err("Tên truyện không được để trống.".into());
        }
        profile.normalize();
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let entry = catalog
            .entries
            .iter_mut()
            .find(|entry| entry.id == id)
            .ok_or("Truyện này đã được gỡ khỏi thư viện.")?;
        entry.title = Some(title);
        entry.profile = Some(profile);
        self.save(&catalog)?;
        Ok(catalog.items_with_sizes(false))
    }

    pub fn export_file(
        &self,
        id: u32,
        destination: &Path,
        zip_export: bool,
    ) -> Result<(), CoreError> {
        let source = self.lookup_path(id)?;
        if destination.canonicalize().is_ok_and(|path| path == source) {
            return Err("Hãy chọn vị trí khác với tệp gốc.".into());
        }
        let parent = destination.parent().ok_or("Thiếu thư mục đích.")?;
        let mut input = File::open(&source)?;
        let mut output = tempfile::NamedTempFile::new_in(parent)?;
        if zip_export && source_kind(&source) != Some(SourceKind::Zip) {
            let name = source
                .file_name()
                .and_then(|name| name.to_str())
                .unwrap_or("truyen.txt");
            let mut zip = zip::ZipWriter::new(output.as_file_mut());
            zip.start_file(
                name,
                zip::write::SimpleFileOptions::default()
                    .compression_method(zip::CompressionMethod::Deflated),
            )?;
            io::copy(&mut input, &mut zip)?;
            zip.finish()?;
        } else {
            io::copy(&mut input, &mut output)?;
        }
        output.flush()?;
        output.as_file().sync_all()?;
        output.persist(destination)?;
        Ok(())
    }

    pub fn reading_shelf(&self) -> Result<Vec<ShelfBook>, CoreError> {
        Ok(self
            .list_overview()?
            .into_iter()
            .map(|entry| ShelfBook {
                id: entry.id,
                title: entry.title,
                kind: entry.kind,
            })
            .collect())
    }

    pub fn import(&self, files: Vec<PathBuf>) -> Result<ImportResult, CoreError> {
        self.import_with_cover(files, None)
    }

    pub fn import_with_cover(
        &self,
        files: Vec<PathBuf>,
        cover_url: Option<String>,
    ) -> Result<ImportResult, CoreError> {
        let cover_url = cover_url.filter(|url| url.starts_with("https://") && url.len() <= 4096);
        let paths = files
            .into_iter()
            .map(|file| {
                if source_kind(&file).is_none() || !fs::symlink_metadata(&file)?.is_file() {
                    return Err(format!(
                        "Hãy chọn tệp TXT, ZIP, EPUB, DOCX, HTML hoặc Markdown: {}",
                        file.display()
                    )
                    .into());
                }
                Ok(file.canonicalize()?)
            })
            .collect::<Result<Vec<_>, CoreError>>()?;
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let mut known: HashSet<_> = catalog
            .entries
            .iter()
            .map(|entry| entry.path.clone())
            .collect();
        let mut added = 0;
        let mut changed = false;
        for path in paths {
            if known.insert(path.clone()) {
                let id = catalog.next_id;
                catalog.next_id = id
                    .checked_add(1)
                    .ok_or("Thư viện đã đạt giới hạn số tệp.")?;
                catalog.entries.push(Entry {
                    id,
                    source_size: fs::metadata(&path).ok().map(|meta| meta.len()),
                    path,
                    edit_on_open: false,
                    profile: None,
                    title: None,
                    cover_url: cover_url.clone(),
                    last_chapter: None,
                    last_read_ratio: None,
                    notes: None,
                    bookmarks: Vec::new(),
                    next_bookmark_id: 1,
                    metrics: None,
                });
                added += 1;
            } else if cover_url.is_some()
                && let Some(entry) = catalog.entries.iter_mut().find(|entry| entry.path == path)
                && entry.cover_url != cover_url
            {
                entry.cover_url.clone_from(&cover_url);
                changed = true;
            }
        }
        if added > 0 || changed {
            self.save(&catalog)?;
        }
        Ok(ImportResult {
            entries: catalog.items(),
            added,
        })
    }

    pub fn import_reviewed(
        &self,
        books: Vec<ReviewedBook>,
        copy_to: Option<&Path>,
    ) -> Result<ReviewedImport, CoreError> {
        self.import_with_rules(books, copy_to, None)
    }

    pub fn import_with_rules(
        &self,
        books: Vec<ReviewedBook>,
        copy_to: Option<&Path>,
        rules: Option<&crate::reader_txt::Rules>,
    ) -> Result<ReviewedImport, CoreError> {
        if books.is_empty() || books.len() > 500 {
            return Err("Hãy chọn từ 1 đến 500 tệp.".into());
        }
        let mut staged = Vec::new();
        let mut prepared = Vec::new();
        for ReviewedBook { path, title, mut profile, edit_on_open } in books {
            if !supports_book_path(&path) || !fs::symlink_metadata(&path)?.is_file() {
                return Err(format!("Tệp sách không hợp lệ: {}", path.display()).into());
            }
            let title: String = title.trim().chars().take(500).collect();
            if title.is_empty() {
                return Err("Tên truyện không được để trống.".into());
            }
            profile.normalize();
            let path = if let Some(directory) = copy_to {
                if let Some(rules) = rules && source_kind(&path) == Some(SourceKind::Txt) && !edit_on_open {
                    let session = crate::split::SplitSession::from_reader(&path, rules, "", false)?;
                    let copy = session.library_zip(directory, crate::split::PrefaceMode::Separate)?;
                    let path = copy.path().canonicalize()?;
                    staged.push(copy);
                    prepared.push((path, title, profile, false));
                    continue;
                }
                let extension = path.extension().and_then(|ext| ext.to_str())
                    .ok_or("Không xác định được định dạng sách.")?;
                let mut copy = tempfile::Builder::new().prefix("sach-")
                    .suffix(&format!(".{}", extension.to_ascii_lowercase()))
                    .tempfile_in(directory)?;
                let mut source = File::open(&path)?;
                io::copy(&mut source, copy.as_file_mut())?;
                copy.as_file().sync_all()?;
                let path = copy.path().canonicalize()?;
                staged.push(copy);
                path
            } else {
                path.canonicalize()?
            };
            prepared.push((path, title, profile, edit_on_open));
        }

        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let mut ids = Vec::with_capacity(prepared.len());
        for (path, title, profile, edit_on_open) in prepared {
            let id = catalog.next_id;
            catalog.next_id = id.checked_add(1).ok_or("Thư viện đã đạt giới hạn số tệp.")?;
            catalog.entries.push(Entry {
                id,
                source_size: fs::metadata(&path).ok().map(|meta| meta.len()),
                path,
                edit_on_open,
                profile: Some(profile),
                title: Some(title),
                cover_url: None,
                last_chapter: None,
                last_read_ratio: None,
                notes: None,
                bookmarks: Vec::new(),
                next_bookmark_id: 1,
                metrics: None,
            });
            ids.push(id);
        }
        self.save(&catalog)?;
        for copy in &mut staged {
            copy.disable_cleanup(true);
        }
        Ok(ReviewedImport { entries: catalog.items_with_sizes(false), ids })
    }

    pub fn replace_split_book(
        &self, id: u32, expected: &Path, path: &Path, title: String, mut profile: BookProfile,
    ) -> Result<PathBuf, CoreError> {
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let entry = catalog.entries.iter_mut().find(|entry| entry.id == id)
            .ok_or("Sách này đã được gỡ khỏi thư viện.")?;
        if entry.path.canonicalize()? != expected { return Err("Sách đã đổi. Hãy mở lại màn chia chương.".into()); }
        let previous = std::mem::replace(&mut entry.path, path.canonicalize()?);
        entry.title = Some(title.trim().chars().take(500).collect());
        profile.normalize();
        entry.profile = Some(profile);
        entry.source_size = Some(fs::metadata(path)?.len());
        entry.metrics = None;
        entry.edit_on_open = false;
        entry.last_chapter = None;
        entry.last_read_ratio = None;
        entry.bookmarks.clear();
        self.save(&catalog)?;
        Ok(previous)
    }

    pub fn remove(&self, id: u32) -> Result<Vec<Item>, CoreError> {
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        if let Some(index) = catalog.entries.iter().position(|entry| entry.id == id) {
            catalog.entries.remove(index);
            self.save(&catalog)?;
        }
        Ok(catalog.items())
    }

    pub fn storage_paths(&self) -> Result<Vec<PathBuf>, CoreError> {
        let _lock = self.lock()?;
        Ok(self
            .load()?
            .entries
            .into_iter()
            .map(|entry| entry.path.canonicalize().unwrap_or(entry.path))
            .collect())
    }

    pub fn storage_books(&self) -> Result<Vec<BookStorage>, CoreError> {
        let _lock = self.lock()?;
        let catalog = self.load()?;
        Ok(catalog
            .items()
            .into_iter()
            .zip(catalog.entries.into_iter().rev())
            .map(|(item, entry)| BookStorage {
                id: item.id,
                title: item.title,
                bytes: item.size,
                chapters: entry.metrics.map(|metrics| metrics.chapter_count),
                managed: self.managed_book(&entry.path),
            })
            .collect())
    }

    fn managed_book(&self, path: &Path) -> bool {
        let managed = self.directory.join("vbook-saved");
        let Ok(directory) = managed.canonicalize() else {
            return false;
        };
        let Ok(root) = self.directory.canonicalize() else {
            return false;
        };
        // Only direct, regular files in the app-owned download folder may be deleted.
        directory == root.join("vbook-saved")
            && path
                .parent()
                .and_then(|parent| parent.canonicalize().ok())
                .as_deref()
                == Some(directory.as_path())
            && fs::symlink_metadata(path).is_ok_and(|meta| meta.is_file())
    }

    pub fn remove_storage_book(&self, id: u32) -> Result<(), CoreError> {
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let index = catalog
            .entries
            .iter()
            .position(|entry| entry.id == id)
            .ok_or("Truyện này đã được gỡ khỏi thư viện.")?;
        let entry = catalog.entries.remove(index);
        if !self.managed_book(&entry.path) {
            return self.save(&catalog);
        }
        self.save(&catalog)?;
        if let Err(err) = fs::remove_file(&entry.path) {
            catalog.entries.insert(index, entry);
            self.save(&catalog)?;
            return Err(err.into());
        }
        Ok(())
    }

    pub fn language(&self, id: u32) -> Result<String, CoreError> {
        let (language, path) = {
            let _lock = self.lock()?;
            let stored = self.load()?.entries.into_iter().find(|entry| entry.id == id)
                .ok_or("Tệp này không còn trong thư viện.")?;
            (stored.profile.map(|profile| profile.language).unwrap_or_default(), stored.path)
        };
        if !language.is_empty() {
            return Ok(language);
        }
        Ok(import_metadata(&path).language)
    }

    pub fn lookup_path(&self, id: u32) -> Result<PathBuf, CoreError> {
        let _lock = self.lock()?;
        self.load()?
            .entries
            .into_iter()
            .find(|entry| entry.id == id)
            .map(|entry| entry.path)
            .ok_or_else(|| "Tệp này không còn trong thư viện.".into())
    }

    pub fn embedded_cover(&self, id: u32, limit: usize) -> Result<Option<Vec<u8>>, CoreError> {
        let path = self.lookup_path(id)?;
        match source_kind(&path) {
            Some(SourceKind::Zip | SourceKind::Epub) => crate::reader_epub::cover(&path, limit),
            _ => Ok(None),
        }
    }

    pub fn read(&self, id: u32, cursor: Option<Cursor>) -> Result<Page, CoreError> {
        let path = self.lookup_path(id)?;
        if !fs::symlink_metadata(&path).is_ok_and(|metadata| metadata.is_file()) {
            return Err("Không tìm thấy tệp TXT tại vị trí đã lưu.".into());
        }
        if source_kind(&path) == Some(SourceKind::Zip) {
            return Err("Tệp ZIP được đọc theo từng chương trong mục lục.".into());
        }
        if source_kind(&path) == Some(SourceKind::Epub) {
            return Err("Tệp EPUB được đọc theo từng chương trong mục lục.".into());
        }
        read_page(File::open(path)?, cursor)
    }

    fn save_last_chapter(&self, id: u32, chapter_index: usize) {
        let Ok(_lock) = self.lock() else {
            return;
        };
        let Ok(mut catalog) = self.load() else {
            return;
        };
        if let Some(entry) = catalog.entries.iter_mut().find(|entry| entry.id == id)
            && entry.last_chapter != Some(chapter_index)
        {
            entry.last_chapter = Some(chapter_index);
            entry.last_read_ratio = Some(0.0);
            let _ = self.save(&catalog);
        }
    }

    pub fn save_reading_progress(
        &self,
        id: u32,
        chapter_index: usize,
        ratio: f32,
    ) -> Result<(), CoreError> {
        let bounded = if ratio.is_finite() {
            ratio.clamp(0.0, 1.0)
        } else {
            0.0
        };
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let entry = catalog
            .entries
            .iter_mut()
            .find(|entry| entry.id == id)
            .ok_or("Tệp này không còn trong thư viện.")?;
        let changed = entry.last_chapter != Some(chapter_index)
            || entry
                .last_read_ratio
                .is_none_or(|prev| (prev - bounded).abs() >= 0.005);
        if changed {
            entry.last_chapter = Some(chapter_index);
            entry.last_read_ratio = Some(bounded);
            self.save(&catalog)?;
        }
        Ok(())
    }

    pub fn list_bookmarks(&self, id: u32) -> Result<Vec<Bookmark>, CoreError> {
        let _lock = self.lock()?;
        let catalog = self.load()?;
        let entry = catalog
            .entries
            .iter()
            .find(|entry| entry.id == id)
            .ok_or("Tệp này không còn trong thư viện.")?;
        Ok(entry.bookmarks.clone())
    }

    pub fn add_bookmark(
        &self,
        id: u32,
        chapter_index: usize,
        chapter_title: String,
        ratio: f32,
        note: String,
    ) -> Result<Vec<Bookmark>, CoreError> {
        let bounded = if ratio.is_finite() {
            ratio.clamp(0.0, 1.0)
        } else {
            0.0
        };
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let entry = catalog
            .entries
            .iter_mut()
            .find(|entry| entry.id == id)
            .ok_or("Tệp này không còn trong thư viện.")?;
        let next_id = entry.next_bookmark_id.max(1);
        entry.next_bookmark_id = next_id
            .checked_add(1)
            .ok_or("Đã đạt giới hạn số dấu trang cho truyện này.")?;
        let clean_title = chapter_title.trim();
        let bookmark = Bookmark {
            id: next_id,
            chapter_index,
            chapter_title: if clean_title.is_empty() {
                format!("Chương {}", chapter_index + 1)
            } else {
                clean_title.chars().take(160).collect()
            },
            ratio: bounded,
            note: note.trim().chars().take(300).collect(),
        };
        entry.bookmarks.push(bookmark);
        let result = entry.bookmarks.clone();
        self.save(&catalog)?;
        Ok(result)
    }

    pub fn remove_bookmark(&self, id: u32, bookmark_id: u32) -> Result<Vec<Bookmark>, CoreError> {
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let entry = catalog
            .entries
            .iter_mut()
            .find(|entry| entry.id == id)
            .ok_or("Tệp này không còn trong thư viện.")?;
        let before = entry.bookmarks.len();
        entry.bookmarks.retain(|bm| bm.id != bookmark_id);
        let result = entry.bookmarks.clone();
        if entry.bookmarks.len() != before {
            self.save(&catalog)?;
        }
        Ok(result)
    }

    pub fn update_notes(&self, id: u32, notes: String) -> Result<Option<String>, CoreError> {
        let trimmed = notes.trim();
        let normalized = (!trimmed.is_empty()).then(|| trimmed.chars().take(4000).collect());
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let entry = catalog
            .entries
            .iter_mut()
            .find(|entry| entry.id == id)
            .ok_or("Tệp này không còn trong thư viện.")?;
        if entry.notes != normalized {
            entry.notes = normalized.clone();
            self.save(&catalog)?;
        }
        Ok(normalized)
    }

    pub(crate) fn known_canonical_paths(&self) -> Result<HashSet<PathBuf>, CoreError> {
        let _lock = self.lock()?;
        Ok(self
            .load()?
            .entries
            .into_iter()
            .map(|entry| entry.path)
            .collect())
    }

    fn ensure_cached_toc<'a>(
        &self,
        id: u32,
        cache: &'a mut ReadCache,
    ) -> Result<(PathBuf, &'a CachedToc), CoreError> {
        let path = self.lookup_path(id)?;
        let metadata = fs::symlink_metadata(&path)
            .map_err(|_| "Không tìm thấy tệp nguồn tại vị trí đã lưu.")?;
        if !metadata.is_file() {
            return Err("Không tìm thấy tệp nguồn tại vị trí đã lưu.".into());
        }
        let stamp = file_stamp(&metadata)?;
        let cache_hit = cache
            .books
            .get(&id)
            .is_some_and(|cached| cached.stamp == stamp);
        if !cache_hit {
            let built = match source_kind(&path) {
                Some(SourceKind::Zip) => {
                    let mut entries = reader_zip::list(&path)?;
                    entries.sort_by(|a, b| natural_cmp(&a.name, &b.name));
                    let zip_entries = entries
                        .into_iter()
                        .map(|entry| {
                            (
                                entry.index,
                                clean_zip_chapter_title(&entry.name),
                                entry.size,
                            )
                        })
                        .collect();
                    CachedToc {
                        stamp,
                        kind: SourceKind::Zip,
                        encoding: "auto".to_owned(),
                        zip_entries,
                        epub_entries: Vec::new(),
                        txt_text: None,
                        txt_spans: Vec::new(),
                    }
                }
                Some(SourceKind::Epub) => {
                    let epub_entries = reader_epub::list(&path)?;
                    CachedToc {
                        stamp,
                        kind: SourceKind::Epub,
                        encoding: "auto".to_owned(),
                        zip_entries: Vec::new(),
                        epub_entries,
                        txt_text: None,
                        txt_spans: Vec::new(),
                    }
                }
                Some(SourceKind::Txt) => {
                    if metadata.len() > MAX_TXT_SCAN_BYTES {
                        CachedToc {
                            stamp,
                            kind: SourceKind::Txt,
                            encoding: "utf-8".to_owned(),
                            zip_entries: Vec::new(),
                            epub_entries: Vec::new(),
                            txt_text: None,
                            txt_spans: Vec::new(),
                        }
                    } else {
                        let raw = fs::read(&path)?;
                        let (text, encoding) = decode_txt_bytes(&raw)?;
                        let mut txt_spans = detect_txt_chapters(&text);
                        if txt_spans.is_empty()
                            && !text.is_empty()
                            && !encoding.starts_with("utf-8")
                        {
                            txt_spans.push(TxtChapterSpan {
                                title: path
                                    .file_stem()
                                    .unwrap_or_default()
                                    .to_string_lossy()
                                    .into_owned(),
                                start_byte: 0,
                                end_byte: text.len(),
                            });
                        }
                        CachedToc {
                            stamp,
                            kind: SourceKind::Txt,
                            encoding,
                            zip_entries: Vec::new(),
                            epub_entries: Vec::new(),
                            txt_text: Some(text),
                            txt_spans,
                        }
                    }
                }
                Some(kind @ (SourceKind::Docx | SourceKind::Html | SourceKind::Markdown)) => {
                    let (text, encoding, txt_spans) = document_content(&path, kind)?;
                    CachedToc {
                        stamp,
                        kind,
                        encoding,
                        zip_entries: Vec::new(),
                        epub_entries: Vec::new(),
                        txt_text: Some(text),
                        txt_spans,
                    }
                }
                None => return Err("Định dạng tệp không được hỗ trợ.".into()),
            };
            cache.insert(id, built);
        }
        Ok((path, cache.books.get(&id).expect("cached toc inserted")))
    }

    pub fn chapters(&self, id: u32, interpreter: Option<&Path>) -> Result<ChapterList, CoreError> {
        let mut cache = ReadCache::default();
        self.chapters_cached(id, &mut cache, interpreter)
    }

    pub fn chapters_cached(
        &self,
        id: u32,
        cache: &mut ReadCache,
        _interpreter: Option<&Path>,
    ) -> Result<ChapterList, CoreError> {
        let (_, cached) = self.ensure_cached_toc(id, cache)?;
        let chapters = match cached.kind {
            SourceKind::Zip => cached
                .zip_entries
                .iter()
                .enumerate()
                .map(|(idx, (_, title, size))| ChapterMeta {
                    index: idx,
                    title: title.clone(),
                    size: *size,
                })
                .collect(),
            SourceKind::Epub => cached
                .epub_entries
                .iter()
                .enumerate()
                .map(|(idx, ch)| ChapterMeta {
                    index: idx,
                    title: ch.title.clone(),
                    size: ch.size,
                })
                .collect(),
            SourceKind::Txt | SourceKind::Docx | SourceKind::Html | SourceKind::Markdown => cached
                .txt_spans
                .iter()
                .enumerate()
                .map(|(idx, span)| ChapterMeta {
                    index: idx,
                    title: span.title.clone(),
                    size: (span.end_byte - span.start_byte) as u64,
                })
                .collect(),
        };
        Ok(ChapterList {
            book_id: id,
            kind: cached.kind,
            encoding: cached.encoding.clone(),
            chapters,
        })
    }

    pub fn read_chapter(
        &self,
        id: u32,
        chapter_index: usize,
        interpreter: Option<&Path>,
    ) -> Result<ChapterContent, CoreError> {
        let mut cache = ReadCache::default();
        self.read_chapter_cached(id, chapter_index, &mut cache, interpreter)
    }

    pub fn read_chapter_cached(
        &self,
        id: u32,
        chapter_index: usize,
        cache: &mut ReadCache,
        _interpreter: Option<&Path>,
    ) -> Result<ChapterContent, CoreError> {
        let content = self.read_chapter_without_progress(id, chapter_index, cache)?;
        self.save_last_chapter(id, chapter_index);
        Ok(content)
    }

    pub fn read_chapter_without_progress(
        &self,
        id: u32,
        chapter_index: usize,
        cache: &mut ReadCache,
    ) -> Result<ChapterContent, CoreError> {
        let (path, cached) = self.ensure_cached_toc(id, cache)?;
        Self::read_cached_chapter(&path, cached, chapter_index)
    }

    fn read_cached_chapter(
        path: &Path,
        cached: &CachedToc,
        chapter_index: usize,
    ) -> Result<ChapterContent, CoreError> {
        let content = match cached.kind {
            SourceKind::Zip => {
                let total_chapters = cached.zip_entries.len();
                let (entry_index, title, _) = cached
                    .zip_entries
                    .get(chapter_index)
                    .ok_or("Chương yêu cầu không tồn tại trong tệp ZIP.")?;
                let (bytes, truncated) = reader_zip::read(path, *entry_index, MAX_CHAPTER_BYTES)?;
                let (text, encoding) = decode_zip_text(&bytes, truncated);
                ChapterContent {
                    edited: false,
                    index: chapter_index,
                    title: title.clone(),
                    text,
                    encoding,
                    total_chapters,
                    truncated,
                }
            }
            SourceKind::Epub => {
                let total_chapters = cached.epub_entries.len();
                let entry = cached
                    .epub_entries
                    .get(chapter_index)
                    .ok_or("Chương yêu cầu không tồn tại trong tệp EPUB.")?;
                let (text, encoding, truncated) =
                    reader_epub::read_chapter(path, entry.zip_index, MAX_CHAPTER_BYTES)?;
                ChapterContent {
                    edited: false,
                    index: chapter_index,
                    title: entry.title.clone(),
                    text,
                    encoding,
                    total_chapters,
                    truncated,
                }
            }
            SourceKind::Txt | SourceKind::Docx | SourceKind::Html | SourceKind::Markdown => {
                let text = cached
                    .txt_text
                    .as_deref()
                    .ok_or("Tệp TXT quá lớn để đọc theo chương; hãy dùng chế độ đọc theo trang.")?;
                let total_chapters = cached.txt_spans.len();
                let span = cached
                    .txt_spans
                    .get(chapter_index)
                    .ok_or("Chương yêu cầu không tồn tại trong tài liệu.")?;
                let slice = &text[span.start_byte..span.end_byte];
                let (body, truncated) = if slice.len() > MAX_CHAPTER_BYTES {
                    let mut cut = MAX_CHAPTER_BYTES;
                    while !slice.is_char_boundary(cut) {
                        cut -= 1;
                    }
                    (slice[..cut].to_owned(), true)
                } else {
                    (slice.to_owned(), false)
                };
                ChapterContent {
                    edited: false,
                    index: chapter_index,
                    title: span.title.clone(),
                    text: body,
                    encoding: cached.encoding.clone(),
                    total_chapters,
                    truncated,
                }
            }
        };
        Ok(content)
    }

    pub fn open_book_for_export<'a>(
        &self,
        id: u32,
        cache: &'a mut ReadCache,
    ) -> Result<BookExportReader<'a>, CoreError> {
        let (path, cached) = self.ensure_cached_toc(id, cache)?;
        Ok(BookExportReader { path, cached })
    }

    /// Trả về thống kê thư viện nhanh O(N_books) từ chỉ số cache; khi `refresh_stale = true`,
    /// chỉ đo lại những truyện chưa có chỉ số hoặc đã đổi size/mtime.
    pub fn stats(&self, refresh_stale: bool) -> Result<LibraryStats, CoreError> {
        self.stats_with_interpreter(refresh_stale, None)
    }

    pub fn stats_with_interpreter(
        &self,
        refresh_stale: bool,
        _interpreter: Option<&Path>,
    ) -> Result<LibraryStats, CoreError> {
        let started = Instant::now();
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let mut mutated = false;

        if refresh_stale {
            for entry in &mut catalog.entries {
                let Ok(metadata) = fs::symlink_metadata(&entry.path) else {
                    continue;
                };
                if !metadata.is_file() {
                    continue;
                }
                let Ok(stamp) = file_stamp(&metadata) else {
                    continue;
                };
                let fresh = entry
                    .metrics
                    .as_ref()
                    .is_some_and(|existing| existing.stamp == stamp);
                if !fresh && let Ok(metrics) = measure_book_metrics(&entry.path, stamp, &metadata) {
                    entry.metrics = Some(metrics);
                    mutated = true;
                }
            }
            if mutated {
                self.save(&catalog)?;
            }
        }

        let mut txt_count = 0usize;
        let mut zip_count = 0usize;
        let mut epub_count = 0usize;
        let mut document_count = 0usize;
        let mut measured_books = 0usize;
        let mut total_chapters = 0usize;
        let mut total_words = 0u64;
        let mut total_chars = 0u64;
        let mut total_source_bytes = 0u64;
        let mut total_compressed_bytes = 0u64;

        for entry in &catalog.entries {
            match source_kind(&entry.path).unwrap_or(SourceKind::Txt) {
                SourceKind::Txt => txt_count += 1,
                SourceKind::Zip => zip_count += 1,
                SourceKind::Epub => epub_count += 1,
                SourceKind::Docx | SourceKind::Html | SourceKind::Markdown => document_count += 1,
            }
            if let Some(m) = &entry.metrics {
                measured_books += 1;
                total_chapters = total_chapters.saturating_add(m.chapter_count);
                total_words = total_words.saturating_add(m.word_count);
                total_chars = total_chars.saturating_add(m.char_count);
                total_source_bytes = total_source_bytes.saturating_add(m.source_bytes);
                total_compressed_bytes = total_compressed_bytes.saturating_add(m.compressed_bytes);
            }
        }

        let compression_ratio_percent = if total_source_bytes > 0 {
            let saved = total_source_bytes.saturating_sub(total_compressed_bytes);
            ((saved.saturating_mul(100)) / total_source_bytes).min(99) as u8
        } else {
            0
        };

        Ok(LibraryStats {
            book_count: catalog.entries.len(),
            txt_count,
            zip_count,
            epub_count,
            document_count,
            measured_books,
            total_chapters,
            total_words,
            total_chars,
            total_source_bytes,
            total_compressed_bytes,
            compression_ratio_percent,
            elapsed_ms: started.elapsed().as_millis() as u64,
        })
    }

    /// Gộp danh sách truyện từ Reader Python cũ vào thư viện Rust (chống trùng theo path chuẩn hóa).
    pub fn merge_legacy_entries(
        &self,
        entries: Vec<LegacyReaderBookEntry>,
    ) -> Result<LegacyImportResult, CoreError> {
        let _lock = self.lock()?;
        let mut catalog = self.load()?;
        let mut known: HashSet<PathBuf> = catalog
            .entries
            .iter()
            .map(|entry| entry.path.clone())
            .collect();
        let mut imported = 0usize;
        let mut skipped_existing = 0usize;
        let mut skipped_missing = 0usize;

        for item in entries {
            let trimmed = item.source_path.trim();
            if trimmed.is_empty() {
                skipped_missing += 1;
                continue;
            }
            let raw_path = Path::new(trimmed);
            if source_kind(raw_path).is_none()
                || !fs::symlink_metadata(raw_path).is_ok_and(|meta| meta.is_file())
            {
                skipped_missing += 1;
                continue;
            }
            let Ok(canonical) = raw_path.canonicalize() else {
                skipped_missing += 1;
                continue;
            };
            if !known.insert(canonical.clone()) {
                skipped_existing += 1;
                continue;
            }
            let metrics = if item.chapter_count.is_some() || item.word_count.is_some() {
                fs::symlink_metadata(&canonical).ok().and_then(|meta| {
                    let stamp = file_stamp(&meta).ok()?;
                    let words = item.word_count.unwrap_or(0);
                    Some(BookMetrics {
                        chapter_count: item.chapter_count.unwrap_or(0),
                        word_count: words,
                        char_count: words.saturating_mul(5),
                        source_bytes: meta.len(),
                        compressed_bytes: meta.len(),
                        stamp,
                    })
                })
            } else {
                None
            };
            let title_clean = item.title.trim();
            let title = (!title_clean.is_empty()).then(|| title_clean.to_owned());
            let last_read_ratio = item
                .last_read_ratio
                .filter(|r| r.is_finite())
                .map(|r| r.clamp(0.0, 1.0));
            let notes = item
                .notes
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .map(|s| s.chars().take(4000).collect());
            let id = catalog.next_id;
            catalog.next_id = id
                .checked_add(1)
                .ok_or("Thư viện đã đạt giới hạn số tệp.")?;
            catalog.entries.push(Entry {
                id,
                source_size: fs::metadata(&canonical).ok().map(|meta| meta.len()),
                path: canonical,
                edit_on_open: false,
                profile: (!item.author.trim().is_empty()).then(|| BookProfile {
                    author: item.author,
                    ..BookProfile::default()
                }),
                title,
                cover_url: None,
                last_chapter: item.last_chapter,
                last_read_ratio,
                notes,
                bookmarks: Vec::new(),
                next_bookmark_id: 1,
                metrics,
            });
            imported += 1;
        }

        if imported > 0 {
            self.save(&catalog)?;
        }
        Ok(LegacyImportResult {
            imported,
            skipped_existing,
            skipped_missing,
        })
    }
}

pub fn compress_text_blob(text: &str) -> Vec<u8> {
    if text.is_empty() {
        return Vec::new();
    }
    let compressed = miniz_oxide::deflate::compress_to_vec_zlib(text.as_bytes(), 6);
    let mut out = Vec::with_capacity(BLOB_MAGIC.len() + compressed.len());
    out.extend_from_slice(BLOB_MAGIC);
    out.extend_from_slice(&compressed);
    out
}

pub fn decompress_text_blob(data: &[u8]) -> Result<String, CoreError> {
    if data.is_empty() {
        return Ok(String::new());
    }
    if let Some(rest) = data.strip_prefix(BLOB_MAGIC) {
        let decoded = miniz_oxide::inflate::decompress_to_vec_zlib(rest)
            .map_err(|err| format!("Không giải nén được dữ liệu chương Reader: {err:?}"))?;
        let text = String::from_utf8(decoded)?;
        return Ok(text);
    }
    Ok(std::str::from_utf8(data)?.to_owned())
}

fn measure_book_metrics(
    path: &Path,
    stamp: String,
    metadata: &Metadata,
) -> Result<BookMetrics, CoreError> {
    match source_kind(path) {
        Some(SourceKind::Txt) => {
            let source_bytes = metadata.len();
            if source_bytes > MAX_TXT_SCAN_BYTES {
                return Ok(BookMetrics {
                    chapter_count: 1,
                    word_count: source_bytes / 6,
                    char_count: source_bytes / 3,
                    source_bytes,
                    compressed_bytes: source_bytes / 2,
                    stamp,
                });
            }
            let raw = fs::read(path)?;
            let text = match decode_txt_bytes(&raw) {
                Ok((t, _)) => t,
                Err(_) => String::from_utf8_lossy(&raw).into_owned(),
            };
            let chapter_count = detect_txt_chapters(&text).len().max(1);
            let char_count = text.chars().count() as u64;
            let word_count = text.split_whitespace().count() as u64;
            let sample_end = if text.len() > MAX_COMPRESSION_SAMPLE_BYTES {
                let mut end = MAX_COMPRESSION_SAMPLE_BYTES;
                while !text.is_char_boundary(end) {
                    end -= 1;
                }
                end
            } else {
                text.len()
            };
            let compressed_bytes = if sample_end == 0 {
                0
            } else {
                let sample_blob_len = compress_text_blob(&text[..sample_end]).len() as u64;
                if sample_end == text.len() {
                    sample_blob_len
                } else {
                    (sample_blob_len.saturating_mul(source_bytes)) / (sample_end as u64).max(1)
                }
            };
            Ok(BookMetrics {
                chapter_count,
                word_count,
                char_count,
                source_bytes,
                compressed_bytes,
                stamp,
            })
        }
        Some(kind @ (SourceKind::Docx | SourceKind::Html | SourceKind::Markdown)) => {
            let (text, _, chapters) = document_content(path, kind)?;
            Ok(BookMetrics {
                stamp,
                chapter_count: chapters.len(),
                word_count: text.split_whitespace().count() as u64,
                char_count: text.chars().count() as u64,
                source_bytes: metadata.len(),
                compressed_bytes: if kind == SourceKind::Docx {
                    metadata.len()
                } else {
                    miniz_oxide::deflate::compress_to_vec_zlib(text.as_bytes(), 1).len() as u64
                },
            })
        }
        Some(SourceKind::Zip) => {
            let mut txt_entries = reader_zip::list(path)?;
            txt_entries.sort_by(|a, b| natural_cmp(&a.name, &b.name));
            let chapter_count = txt_entries.len();
            let raw_sum: u64 = txt_entries.iter().map(|e| e.size).sum();
            let source_bytes = raw_sum.max(metadata.len());
            let compressed_bytes = metadata.len();

            let sample_limit = txt_entries.len().min(8);
            let mut sampled_bytes = 0u64;
            let mut sampled_words = 0u64;
            let mut sampled_chars = 0u64;
            let step = if txt_entries.len() > sample_limit && sample_limit > 0 {
                txt_entries.len() / sample_limit
            } else {
                1
            };
            for idx in (0..txt_entries.len()).step_by(step).take(sample_limit) {
                let entry = &txt_entries[idx];
                if let Ok((bytes, truncated)) =
                    reader_zip::read(path, entry.index, MAX_CHAPTER_BYTES)
                {
                    let (text, _) = decode_zip_text(&bytes, truncated);
                    sampled_bytes = sampled_bytes.saturating_add(entry.size.max(1));
                    sampled_words =
                        sampled_words.saturating_add(text.split_whitespace().count() as u64);
                    sampled_chars = sampled_chars.saturating_add(text.chars().count() as u64);
                }
            }
            let (word_count, char_count) = if sampled_bytes > 0 && raw_sum > 0 {
                (
                    (sampled_words.saturating_mul(raw_sum)) / sampled_bytes,
                    (sampled_chars.saturating_mul(raw_sum)) / sampled_bytes,
                )
            } else {
                (raw_sum / 6, raw_sum / 2)
            };

            Ok(BookMetrics {
                chapter_count,
                word_count,
                char_count,
                source_bytes,
                compressed_bytes,
                stamp,
            })
        }
        Some(SourceKind::Epub) => {
            let epub_entries = reader_epub::list(path)?;
            let chapter_count = epub_entries.len();
            let raw_sum: u64 = epub_entries.iter().map(|e| e.size).sum();
            let source_bytes = raw_sum.max(metadata.len());
            let compressed_bytes = metadata.len();

            let sample_limit = epub_entries.len().min(8);
            let mut sampled_bytes = 0u64;
            let mut sampled_words = 0u64;
            let mut sampled_chars = 0u64;
            let step = if epub_entries.len() > sample_limit && sample_limit > 0 {
                epub_entries.len() / sample_limit
            } else {
                1
            };
            for idx in (0..epub_entries.len()).step_by(step).take(sample_limit) {
                let entry = &epub_entries[idx];
                if let Ok((text, _, _)) =
                    reader_epub::read_chapter(path, entry.zip_index, MAX_CHAPTER_BYTES)
                {
                    sampled_bytes = sampled_bytes.saturating_add(entry.size.max(1));
                    sampled_words =
                        sampled_words.saturating_add(text.split_whitespace().count() as u64);
                    sampled_chars = sampled_chars.saturating_add(text.chars().count() as u64);
                }
            }
            let (word_count, char_count) = if sampled_bytes > 0 && raw_sum > 0 {
                (
                    (sampled_words.saturating_mul(raw_sum)) / sampled_bytes,
                    (sampled_chars.saturating_mul(raw_sum)) / sampled_bytes,
                )
            } else {
                (raw_sum / 6, raw_sum / 2)
            };

            Ok(BookMetrics {
                chapter_count,
                word_count,
                char_count,
                source_bytes,
                compressed_bytes,
                stamp,
            })
        }
        None => Err("Định dạng tệp không được hỗ trợ.".into()),
    }
}

pub const BOOK_EXTENSIONS: &[&str] = &["txt", "zip", "epub", "docx", "html", "htm", "md", "markdown"];

pub fn supports_book_path(path: &Path) -> bool {
    source_kind(path).is_some()
}

pub fn import_metadata(path: &Path) -> BookMetadata {
    if !fs::symlink_metadata(path).is_ok_and(|metadata| metadata.is_file()) {
        return BookMetadata::default();
    }
    let mut data = match source_kind(path) {
        Some(SourceKind::Epub) => reader_epub::metadata(path).ok().flatten(),
        Some(kind @ (SourceKind::Zip | SourceKind::Docx)) => read_import_archive(path, kind).ok().flatten(),
        _ => None,
    }.unwrap_or_default();
    let mut profile = BookProfile {
        language: data.language, author: data.author, description: data.description, ..Default::default()
    };
    profile.normalize();
    data.title = data.title.trim().chars().take(500).collect();
    data.author = profile.author;
    data.description = profile.description;
    data.language = profile.language;
    data
}

fn read_import_archive(path: &Path, kind: SourceKind) -> Result<Option<BookMetadata>, CoreError> {
    use std::io::Read;
    const LIMIT: u64 = 512 * 1024;
    let name = if kind == SourceKind::Docx { "docProps/core.xml" } else { "book.json" };
    let mut archive = zip::ZipArchive::new(File::open(path)?)?;
    let Ok(member) = archive.by_name(name) else { return Ok(None); };
    if member.size() > LIMIT || reader_zip::safe_member_name(&member).is_err() {
        return Ok(None);
    }
    let mut bytes = Vec::new();
    member.take(LIMIT + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > LIMIT { return Ok(None); }
    if kind == SourceKind::Docx {
        let (xml, _) = decode_zip_text(&bytes, false);
        return Ok(Some(reader_epub::read_dc_metadata(&xml)));
    }
    let json: serde_json::Value = serde_json::from_slice(&bytes)?;
    if json["format"] != "novel-studio/chapters/v1" {
        return Ok(None);
    }
    Ok(Some(serde_json::from_value(json)?))
}

pub fn inspect_import(path: &Path, rules: &crate::reader_txt::Rules) -> Result<(BookMetadata, usize), CoreError> {
    if source_kind(path) == Some(SourceKind::Txt) {
        let text = read_txt_for_split(path)?;
        let (points, synthetic) = crate::reader_txt::points(&text, rules, "", false)?;
        let header = if synthetic { &text } else { &text[..points.first().copied().unwrap_or(text.len())] };
        let preface = points.first().is_some_and(|start| *start > 0 && !text[..*start].trim().is_empty());
        return Ok((crate::reader_txt::metadata(&path.file_stem().unwrap_or_default().to_string_lossy(), header), points.len() + usize::from(preface)));
    }
    let count = match source_kind(path) {
        Some(SourceKind::Zip) => reader_zip::list(path)?.len(),
        Some(SourceKind::Epub) => reader_epub::list(path)?.len(),
        Some(kind @ (SourceKind::Docx | SourceKind::Html | SourceKind::Markdown)) => document_content(path, kind)?.2.len(),
        _ => return Err("Định dạng tệp không được hỗ trợ.".into()),
    };
    Ok((import_metadata(path), count))
}

pub(crate) fn read_txt_for_split(path: &Path) -> Result<String, CoreError> {
    use std::io::Read;
    let mut raw = Vec::new();
    File::open(path)?.take(MAX_TXT_SCAN_BYTES + 1).read_to_end(&mut raw)?;
    if raw.len() as u64 > MAX_TXT_SCAN_BYTES { return Err("Tệp quá lớn để chia tự động.".into()); }
    Ok(crate::translate::text::normalize_newlines(&decode_txt_bytes(&raw)?.0))
}

pub(crate) fn split_document(path: &Path) -> Result<(String, Vec<usize>), CoreError> {
    let kind = source_kind(path).ok_or("Định dạng sách không được hỗ trợ.")?;
    if matches!(kind, SourceKind::Docx | SourceKind::Html | SourceKind::Markdown) {
        let (text, _, chapters) = document_content(path, kind)?;
        let points = character_points(&text, chapters.iter().map(|chapter| chapter.start_byte));
        return Ok((text, points));
    }
    if kind == SourceKind::Txt {
        use std::io::Read;
        let mut raw = Vec::new();
        File::open(path)?.take(MAX_TXT_SCAN_BYTES + 1).read_to_end(&mut raw)?;
        if raw.len() as u64 > MAX_TXT_SCAN_BYTES {
            return Err("Tệp quá lớn để chia tự động.".into());
        }
        let (text, _) = decode_txt_bytes(&raw)?;
        let text = crate::translate::text::normalize_newlines(&text);
        let points = character_points(&text, detect_txt_chapters(&text).iter().map(|chapter| chapter.start_byte));
        return Ok((text, points));
    }
    let mut content = String::new();
    let mut points = Vec::new();
    let mut chars = 0;
    let mut add = |title: &str, text: String, truncated: bool| {
        if truncated || content.len() + title.len() + text.len() > MAX_TXT_SCAN_BYTES as usize {
            return Err("Một chương hoặc toàn sách quá lớn để chia.".into());
        }
        points.push(chars);
        let text = crate::translate::text::normalize_newlines(&text);
        let text = text.trim();
        let first_line = text.lines().next().unwrap_or_default();
        if first_line != title {
            content.push_str(title);
            content.push_str("\n\n");
            chars += title.chars().count() + 2;
        }
        content.push_str(text);
        content.push_str("\n\n");
        chars += text.chars().count() + 2;
        Ok::<_, CoreError>(())
    };
    let mut archive = zip::ZipArchive::new(File::open(path)?)?;
    if kind == SourceKind::Zip {
        let mut entries = reader_zip::list(path)?;
        entries.sort_by(|a, b| natural_cmp(&a.name, &b.name));
        for entry in entries {
            let (bytes, truncated) = reader_zip::read_member(&mut archive, entry.index, MAX_CHAPTER_BYTES)?;
            add(&clean_zip_chapter_title(&entry.name), decode_zip_text(&bytes, truncated).0, truncated)?;
        }
    } else {
        for entry in reader_epub::list(path)? {
            let (text, _, truncated) = reader_epub::read_archived_chapter(&mut archive, entry.zip_index, MAX_CHAPTER_BYTES)?;
            add(&entry.title, text, truncated)?;
        }
    }
    Ok((content, points))
}

pub(crate) fn character_points(text: &str, offsets: impl IntoIterator<Item = usize>) -> Vec<usize> {
    let mut previous = 0;
    let mut count = 0;
    offsets.into_iter().map(|offset| {
        count += text[previous..offset].chars().count();
        previous = offset;
        count
    }).collect()
}

fn source_kind(file: &Path) -> Option<SourceKind> {
    let ext = file.extension()?.to_str()?;
    if ext.eq_ignore_ascii_case("txt") {
        Some(SourceKind::Txt)
    } else if ext.eq_ignore_ascii_case("zip") {
        Some(SourceKind::Zip)
    } else if ext.eq_ignore_ascii_case("epub") {
        Some(SourceKind::Epub)
    } else if ext.eq_ignore_ascii_case("docx") {
        Some(SourceKind::Docx)
    } else if ext.eq_ignore_ascii_case("html") || ext.eq_ignore_ascii_case("htm") {
        Some(SourceKind::Html)
    } else if ext.eq_ignore_ascii_case("md") || ext.eq_ignore_ascii_case("markdown") {
        Some(SourceKind::Markdown)
    } else {
        None
    }
}

fn document_content(
    path: &Path,
    kind: SourceKind,
) -> Result<(String, String, Vec<TxtChapterSpan>), CoreError> {
    let reader_document::Document {
        text,
        encoding,
        mut headings,
    } = reader_document::load(path, kind)?;
    let title = || {
        path.file_stem()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned()
    };
    if text.trim().is_empty() {
        return Ok((text, encoding, Vec::new()));
    }
    if headings.is_empty() {
        let chapters = detect_txt_chapters(&text);
        if !chapters.is_empty() {
            return Ok((text, encoding, chapters));
        }
        headings.push((0, title()));
    } else if headings[0].0 > 0 && !text[..headings[0].0].trim().is_empty() {
        headings.insert(0, (0, "Mở đầu".to_owned()));
    }
    let mut chapters = Vec::with_capacity(headings.len());
    for (start, title) in headings.into_iter().rev() {
        let end = chapters
            .last()
            .map_or(text.len(), |next: &TxtChapterSpan| next.start_byte);
        chapters.push(TxtChapterSpan {
            start_byte: start,
            end_byte: end,
            title,
        });
    }
    chapters.reverse();
    Ok((text, encoding, chapters))
}

fn clean_zip_chapter_title(display_name: &str) -> String {
    let leaf = display_name.rsplit('/').next().unwrap_or(display_name);
    let stem = leaf
        .strip_suffix(".txt")
        .or_else(|| leaf.strip_suffix(".TXT"))
        .unwrap_or(leaf)
        .trim();
    if stem.is_empty() {
        display_name.to_owned()
    } else {
        stem.to_owned()
    }
}

struct TxtChapterSpan {
    title: String,
    start_byte: usize,
    end_byte: usize,
}

fn detect_txt_chapters(text: &str) -> Vec<TxtChapterSpan> {
    let mut hits: Vec<(usize, String)> = Vec::new();
    let mut offset = 0usize;
    for raw_line in text.split_inclusive('\n') {
        let line = raw_line.strip_suffix('\n').unwrap_or(raw_line);
        if crate::reader_txt::heading(line) {
            hits.push((offset, line.trim().chars().take(100).collect()));
        }
        offset += raw_line.len();
    }
    if hits.is_empty() {
        return Vec::new();
    }
    let mut spans = Vec::with_capacity(hits.len() + 1);
    if hits[0].0 > 0 && !text[..hits[0].0].trim().is_empty() {
        spans.push(TxtChapterSpan {
            title: "Mở đầu".to_owned(),
            start_byte: 0,
            end_byte: hits[0].0,
        });
    }
    for i in 0..hits.len() {
        let start_byte = hits[i].0;
        let end_byte = hits.get(i + 1).map(|(b, _)| *b).unwrap_or(text.len());
        spans.push(TxtChapterSpan {
            title: hits[i].1.clone(),
            start_byte,
            end_byte,
        });
    }
    spans
}

pub(crate) fn natural_cmp(a: &str, b: &str) -> Ordering {
    let (mut ai, mut bi) = (a.as_bytes(), b.as_bytes());
    while !ai.is_empty() && !bi.is_empty() {
        if ai[0].is_ascii_digit() && bi[0].is_ascii_digit() {
            let a_len = ai.iter().take_while(|c| c.is_ascii_digit()).count();
            let b_len = bi.iter().take_while(|c| c.is_ascii_digit()).count();
            let a_num = std::str::from_utf8(&ai[..a_len])
                .unwrap_or("0")
                .trim_start_matches('0');
            let b_num = std::str::from_utf8(&bi[..b_len])
                .unwrap_or("0")
                .trim_start_matches('0');
            let ord = a_num
                .len()
                .cmp(&b_num.len())
                .then_with(|| a_num.cmp(b_num))
                .then_with(|| a_len.cmp(&b_len));
            if ord != Ordering::Equal {
                return ord;
            }
            ai = &ai[a_len..];
            bi = &bi[b_len..];
        } else {
            let ord = ai[0].to_ascii_lowercase().cmp(&bi[0].to_ascii_lowercase());
            if ord != Ordering::Equal {
                return ord;
            }
            ai = &ai[1..];
            bi = &bi[1..];
        }
    }
    ai.len().cmp(&bi.len())
}

fn file_stamp(metadata: &Metadata) -> io::Result<String> {
    Ok(format!("{}:{:?}", metadata.len(), metadata.modified()?))
}

fn read_page(mut file: File, cursor: Option<Cursor>) -> Result<Page, CoreError> {
    let metadata = file.metadata()?;
    if !metadata.is_file() {
        return Err("Nguồn đọc phải là tệp TXT thường.".into());
    }
    let stamp = file_stamp(&metadata)?;
    let offset = cursor.as_ref().map_or(0, |cursor| cursor.offset);
    if cursor.is_some_and(|cursor| cursor.stamp != stamp) || offset > metadata.len() {
        return Err("Tệp đã thay đổi. Hãy mở lại từ trang đầu.".into());
    }
    file.seek(SeekFrom::Start(offset))?;
    let mut bytes = Vec::with_capacity(PAGE_BYTES + 1);
    (&mut file)
        .take((PAGE_BYTES + 1) as u64)
        .read_to_end(&mut bytes)?;
    if file_stamp(&file.metadata()?)? != stamp {
        return Err("Tệp đã thay đổi trong lúc đọc. Hãy mở lại từ trang đầu.".into());
    }

    let more = bytes.len() > PAGE_BYTES;
    let from = if offset == 0 && bytes.starts_with(b"\xef\xbb\xbf") {
        3
    } else {
        0
    };
    let mut to = bytes.len().min(PAGE_BYTES);
    if let Err(error) = std::str::from_utf8(&bytes[from..to]) {
        if !more || error.error_len().is_some() {
            return Err("Trang này không dùng UTF-8. Thư viện hiện đọc TXT UTF-8.".into());
        }
        to = from + error.valid_up_to();
    }
    if more {
        // Prefer a nearby line break, otherwise keep the complete UTF-8 boundary.
        let tail = to.saturating_sub(2048).max(from);
        if let Some(pos) = bytes[tail..to].iter().rposition(|byte| *byte == b'\n') {
            to = tail + pos + 1;
        } else if bytes[to - 1] == b'\r' {
            to -= 1;
        }
    }
    let text = std::str::from_utf8(&bytes[from..to])?
        .replace("\r\n", "\n")
        .replace('\r', "\n");
    let next = more.then_some(Cursor {
        offset: offset + to as u64,
        stamp,
    });
    Ok(Page { text, next, start_offset: offset, end_offset: offset + to as u64, total_bytes: metadata.len() })
}

#[cfg(test)]
mod tests {
    #[test]
    fn storage_deletion_keeps_linked_originals_and_deletes_only_app_downloads() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("library");
        let own = root.join("vbook-saved");
        fs::create_dir_all(&own).unwrap();
        let linked = temp.path().join("linked.txt");
        let downloaded = own.join("downloaded.txt");
        fs::write(&linked, "keep").unwrap();
        fs::write(&downloaded, "remove").unwrap();
        let library = Library::new(root);
        library
            .import(vec![linked.clone(), downloaded.clone()])
            .unwrap();
        let statuses = library.storage_books().unwrap();
        assert_eq!(statuses.len(), 2);
        assert!(statuses[0].managed);
        assert!(!statuses[1].managed);
        for entry in statuses {
            library.remove_storage_book(entry.id).unwrap();
        }
        assert_eq!(fs::read_to_string(linked).unwrap(), "keep");
        assert!(!downloaded.exists());
        assert!(library.list().unwrap().is_empty());
    }

    use super::*;

    #[test]
    fn persists_imports_and_removes_only_the_catalog_entry() {
        let root = tempfile::tempdir().unwrap();
        let source = root.path().join("Một truyện.TXT");
        fs::write(&source, "Nội dung").unwrap();
        let data = root.path().join("data");
        let library = Library::new(data.clone());
        let imported = library
            .import(vec![source.clone(), source.clone()])
            .unwrap();
        assert_eq!(imported.added, 1);
        assert_eq!(imported.entries[0].title, "Một truyện");
        let id = imported.entries[0].id;

        let reopened = Library::new(data);
        assert_eq!(reopened.list().unwrap()[0].id, id);
        assert_eq!(reopened.read(id, None).unwrap().text, "Nội dung");
        assert!(reopened.remove(id).unwrap().is_empty());
        assert!(reopened.read(id, None).is_err());
        assert_eq!(fs::read_to_string(&source).unwrap(), "Nội dung");
        assert_ne!(reopened.import(vec![source]).unwrap().entries[0].id, id);
    }

    #[test]
    fn competing_imports_keep_both_entries() {
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("data");
        std::thread::scope(|scope| {
            for name in ["one.txt", "two.txt"] {
                let source = root.path().join(name);
                fs::write(&source, name).unwrap();
                let data = data.clone();
                scope.spawn(move || Library::new(data).import(vec![source]).unwrap());
            }
        });
        let items = Library::new(data).list().unwrap();
        assert_eq!(items.len(), 2);
        assert_ne!(items[0].id, items[1].id);
    }

    #[test]
    fn pages_keep_unicode_and_mixed_line_breaks_and_reject_stale_offsets() {
        let root = tempfile::tempdir().unwrap();
        let source = root.path().join("story.txt");
        // Force the first page to stop within an emoji in its raw byte window.
        let first = "a".repeat(PAGE_BYTES - 5);
        let text = format!("\u{feff}{first}📝\r\n{}\rCuối", "Chương mới\n".repeat(2000));
        fs::write(&source, &text).unwrap();
        let read = |cursor| read_page(File::open(&source).unwrap(), cursor).unwrap();
        let mut page = read(None);
        assert_eq!(page.text, first);
        let saved_cursor = page.next.clone();
        let mut reconstructed = page.text;
        while let Some(cursor) = page.next {
            page = read(Some(cursor));
            assert!(page.text.len() <= PAGE_BYTES);
            reconstructed.push_str(&page.text);
        }
        assert_eq!(
            reconstructed,
            text[3..].replace("\r\n", "\n").replace('\r', "\n")
        );
        fs::write(&source, "Đã thay đổi").unwrap();
        assert!(read_page(File::open(&source).unwrap(), saved_cursor).is_err());
    }

    #[test]
    fn malformed_catalog_is_not_replaced_on_import() {
        let root = tempfile::tempdir().unwrap();
        let source = root.path().join("story.txt");
        let catalog = root.path().join("library.json");
        fs::write(&source, "story").unwrap();
        fs::write(&catalog, "broken data").unwrap();
        assert!(
            Library::new(root.path().into())
                .import(vec![source])
                .is_err()
        );
        assert_eq!(fs::read_to_string(catalog).unwrap(), "broken data");
    }

    #[test]
    fn detects_txt_chapters_and_reads_utf16le_sources() {
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("data");
        let source = root.path().join("novel_utf16.txt");
        let text = "Lời mở đầu\n第1章 Khởi hành\nĐoạn 1\nChương 2: Biến cố\nĐoạn 2\n";
        let mut bytes = vec![0xffu8, 0xfeu8];
        for unit in text.encode_utf16() {
            bytes.extend_from_slice(&unit.to_le_bytes());
        }
        fs::write(&source, bytes).unwrap();

        let library = Library::new(data);
        let imported = library.import(vec![source]).unwrap();
        let id = imported.entries[0].id;
        assert_eq!(imported.entries[0].kind, SourceKind::Txt);

        let toc = library.chapters(id, None).unwrap();
        assert_eq!(toc.encoding, "utf-16le");
        assert_eq!(toc.chapters.len(), 3);
        assert_eq!(toc.chapters[0].title, "Mở đầu");
        assert_eq!(toc.chapters[1].title, "第1章 Khởi hành");
        assert_eq!(toc.chapters[2].title, "Chương 2: Biến cố");

        let ch2 = library.read_chapter(id, 2, None).unwrap();
        assert!(ch2.text.contains("Đoạn 2"));
        assert!(!ch2.truncated);
    }

    #[test]
    fn reviewed_txt_uses_reader_patterns_and_can_replace_in_place() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path();
        let source = root.join("Story.txt");
        fs::write(&source, "十二
作者：某人
简介：介绍
Chương1: Mở cửa
Một đoạn.
002｜2. Trời mưa
Một câu.
第三章 结束
末尾").unwrap();
        let managed = root.join("managed");
        fs::create_dir(&managed).unwrap();
        let library = Library::new(root.to_path_buf());
        let rules = crate::reader_txt::Rules::default();
        let (metadata, count) = inspect_import(&source, &rules).unwrap();
        assert_eq!((metadata.title.as_str(), metadata.author.as_str()), ("十二", "某人"));
        let result = library.import_with_rules(vec![ReviewedBook {
            path: source.clone(), title: metadata.title.clone(), profile: BookProfile::default(), edit_on_open: false,
        }], Some(&managed), Some(&rules)).unwrap();
        let id = result.ids[0];
        let prior = library.lookup_path(id).unwrap();
        assert_ne!(prior, source);
        let toc = library.chapters(id, None).unwrap();
        assert_eq!(toc.chapters.len(), count);
        assert!(toc.chapters[2].title.contains("Trời mưa"));
        assert!(library.read_chapter(id, 2, None).unwrap().text.contains("Một câu."));
        let revised = managed.join("revised.zip");
        fs::copy(&prior, &revised).unwrap();
        assert_eq!(library.replace_split_book(id, &prior, &revised, "Edited".to_owned(), BookProfile::default()).unwrap(), prior);
        assert_eq!(library.lookup_path(id).unwrap(), revised.canonicalize().unwrap());
        assert!(source.is_file());
    }

    #[test]
    fn imports_zip_archive_with_natural_chapter_order_and_ellipsis_names() {
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("data");
        let zip_path = root.path().join("truyen.zip");
        let script = r#"
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "w") as zf:
    zf.writestr("10-Chuong 10.txt", "Noi dung 10".encode("utf-8"))
    zf.writestr("2-第2章 教官...不.txt", "Noi dung 2".encode("utf-8"))
    zf.writestr("../evil.txt", "blocked".encode("utf-8"))
"#;
        let py = if cfg!(windows) { "python" } else { "python3" };
        assert!(
            std::process::Command::new(py)
                .args(["-I", "-B", "-c", script])
                .arg(&zip_path)
                .status()
                .unwrap()
                .success()
        );

        let library = Library::new(data);
        let imported = library.import(vec![zip_path]).unwrap();
        assert_eq!(imported.entries[0].kind, SourceKind::Zip);
        let id = imported.entries[0].id;

        let toc = library.chapters(id, None).unwrap();
        assert_eq!(toc.kind, SourceKind::Zip);
        assert_eq!(toc.chapters.len(), 2);
        // Natural sort puts 2 before 10
        assert!(toc.chapters[0].title.contains("..."));
        assert_eq!(toc.chapters[1].title, "10-Chuong 10");

        let first = library.read_chapter(id, 0, None).unwrap();
        assert_eq!(first.text, "Noi dung 2");
        assert_eq!(first.total_chapters, 2);
    }

    #[test]
    fn persists_reading_progress_and_invalidates_toc_cache_on_change() {
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("data");
        let source = root.path().join("series.txt");
        fs::write(
            &source,
            "Chương 1: Mở\nNội dung 1\nChương 2: Tiếp\nNội dung 2\n",
        )
        .unwrap();

        let library = Library::new(data.clone());
        let imported = library.import(vec![source.clone()]).unwrap();
        let id = imported.entries[0].id;
        assert_eq!(imported.entries[0].last_chapter, None);

        let mut cache = ReadCache::default();
        let ch1 = library
            .read_chapter_cached(id, 1, &mut cache, None)
            .unwrap();
        assert!(ch1.text.contains("Nội dung 2"));

        // Re-opening library restores last_chapter from library.json
        let reopened = Library::new(data);
        let items = reopened.list().unwrap();
        assert_eq!(items[0].last_chapter, Some(1));

        // Mutating file invalidates cached TOC automatically
        fs::write(
            &source,
            "Chương 1: Mở\nNội dung 1\nChương 2: Tiếp\nNội dung 2\nChương 3: Mới\nNội dung 3\n",
        )
        .unwrap();
        let updated_toc = reopened.chapters_cached(id, &mut cache, None).unwrap();
        assert_eq!(updated_toc.chapters.len(), 3);
    }

    #[test]
    fn decodes_gb18030_txt_chapters_directly_in_library() {
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("data");
        let source = root.path().join("raw_gbk.txt");
        let script = r#"
import sys
with open(sys.argv[1], "wb") as f:
    f.write("第1章 江湖夜雨\r\n正文第一段\r\n第2章 剑气长存\r\n正文第二段".encode("gb18030"))
"#;
        let py = if cfg!(windows) { "python" } else { "python3" };
        assert!(
            std::process::Command::new(py)
                .args(["-I", "-B", "-c", script])
                .arg(&source)
                .status()
                .unwrap()
                .success()
        );

        let library = Library::new(data);
        let id = library.import(vec![source]).unwrap().entries[0].id;
        let toc = library.chapters(id, None).unwrap();
        assert_eq!(toc.encoding, "gb18030");
        assert_eq!(toc.chapters.len(), 2);
        assert_eq!(toc.chapters[0].title, "第1章 江湖夜雨");
        let ch2 = library.read_chapter(id, 1, None).unwrap();
        assert!(ch2.text.contains("正文第二段"));
    }

    #[test]
    fn compress_blob_roundtrips_and_shrinks_repeated_chapters() {
        let sample = "Chương 1: Khởi đầu tu tiên.\n".repeat(120);
        let blob = compress_text_blob(&sample);
        assert!(blob.starts_with(BLOB_MAGIC));
        assert!(blob.len() < sample.len() / 2);
        assert_eq!(decompress_text_blob(&blob).unwrap(), sample);
        assert_eq!(
            decompress_text_blob(sample.as_bytes()).unwrap(),
            sample,
            "raw UTF-8 fallback must still decode transparently"
        );
    }

    #[test]
    fn stats_compute_cached_metrics_and_merge_legacy_books_without_duplicates() {
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("data");
        let b1 = root.path().join("truyen_1.txt");
        let b2 = root.path().join("truyen_2.txt");
        let missing = root.path().join("khong_ton_tai.txt");
        fs::write(
            &b1,
            "Chương 1: Mở đầu\nĐây là đoạn văn bản mẫu có nhiều từ tiếng Việt lặp lại.\n"
                .repeat(40),
        )
        .unwrap();
        fs::write(&b2, "Chương 1: Khác\nMột hai ba bốn năm sáu.\n").unwrap();

        let library = Library::new(data.clone());
        library.import(vec![b1.clone()]).unwrap();

        // Warm call before measuring -> 0 measured_books, fast return
        let cold_unmeasured = library.stats(false).unwrap();
        assert_eq!(cold_unmeasured.book_count, 1);
        assert_eq!(cold_unmeasured.measured_books, 0);

        // Refresh measures b1 and saves metrics in library.json
        let measured = library.stats(true).unwrap();
        assert_eq!(measured.book_count, 1);
        assert_eq!(measured.measured_books, 1);
        assert_eq!(measured.total_chapters, 40);
        assert!(measured.total_words > 100);
        assert!(measured.total_compressed_bytes < measured.total_source_bytes);
        assert!(measured.compression_ratio_percent > 20);

        // Warm read without refresh returns persisted totals in O(1)
        let warm = library.stats(false).unwrap();
        assert_eq!(warm.total_words, measured.total_words);
        assert_eq!(warm.total_chapters, measured.total_chapters);

        // Legacy merge deduplicates b1, imports b2, skips missing file
        let merged = library
            .merge_legacy_entries(vec![
                LegacyReaderBookEntry {
                    author: String::new(),
                    title: "Đã có".to_owned(),
                    source_path: b1.to_string_lossy().into_owned(),
                    last_chapter: Some(2),
                    last_read_ratio: None,
                    notes: None,
                    chapter_count: Some(99),
                    word_count: Some(999),
                },
                LegacyReaderBookEntry {
                    author: String::new(),
                    title: "Truyện 2".to_owned(),
                    source_path: b2.to_string_lossy().into_owned(),
                    last_chapter: Some(0),
                    last_read_ratio: Some(0.35),
                    notes: Some("Ghi chú cũ".to_owned()),
                    chapter_count: Some(1),
                    word_count: Some(8),
                },
                LegacyReaderBookEntry {
                    author: String::new(),
                    title: "Mất file".to_owned(),
                    source_path: missing.to_string_lossy().into_owned(),
                    last_chapter: None,
                    last_read_ratio: None,
                    notes: None,
                    chapter_count: None,
                    word_count: None,
                },
            ])
            .unwrap();
        assert_eq!(merged.imported, 1);
        assert_eq!(merged.skipped_existing, 1);
        assert_eq!(merged.skipped_missing, 1);

        let after_merge = library.stats(false).unwrap();
        assert_eq!(after_merge.book_count, 2);
        assert_eq!(after_merge.measured_books, 2);
        assert_eq!(after_merge.total_chapters, 41);

        let items = library.list().unwrap();
        let imported_b2 = items.iter().find(|item| item.title == "Truyện 2").unwrap();
        assert_eq!(imported_b2.last_chapter, Some(0));
        assert_eq!(imported_b2.last_read_ratio, Some(0.35));
        assert_eq!(imported_b2.notes.as_deref(), Some("Ghi chú cũ"));
    }

    #[test]
    fn saves_progress_bookmarks_notes_and_reads_v1_catalog() {
        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("data");
        fs::create_dir_all(&data).unwrap();
        let book_file = root.path().join("v1_book.txt");
        fs::write(&book_file, "Chương 1\nNội dung\n").unwrap();
        let canonical = book_file.canonicalize().unwrap();

        // Simulate an older v1 library.json without bookmark/notes/ratio/title fields
        let legacy_json = serde_json::json!({
            "version": 1,
            "next_id": 2,
            "entries": [{
                "id": 1,
                "path": canonical,
                "last_chapter": 0
            }]
        });
        fs::write(data.join("library.json"), legacy_json.to_string()).unwrap();

        let library = Library::new(data);
        let listed = library.list().unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].title, "v1_book");
        assert_eq!(listed[0].bookmark_count, 0);

        library.save_reading_progress(1, 0, 0.48).unwrap();
        let bms = library
            .add_bookmark(1, 0, "Chương 1".to_owned(), 0.48, "Đoạn hay".to_owned())
            .unwrap();
        assert_eq!(bms.len(), 1);
        assert_eq!(bms[0].id, 1);
        assert_eq!(bms[0].note, "Đoạn hay");

        let saved_note = library
            .update_notes(1, "  Nhớ đọc tiếp  ".to_owned())
            .unwrap();
        assert_eq!(saved_note.as_deref(), Some("Nhớ đọc tiếp"));

        let after = library.list().unwrap();
        assert_eq!(after[0].last_read_ratio, Some(0.48));
        assert_eq!(after[0].bookmark_count, 1);
        assert_eq!(after[0].notes.as_deref(), Some("Nhớ đọc tiếp"));

        let remaining = library.remove_bookmark(1, bms[0].id).unwrap();
        assert!(remaining.is_empty());
    }

    #[test]
    fn imports_epub_with_chapters_cache_and_stats() {
        use std::io::Write;
        use zip::write::SimpleFileOptions;

        let root = tempfile::tempdir().unwrap();
        let data = root.path().join("data");
        let epub_path = root.path().join("tien_hiep.epub");
        {
            let file = File::create(&epub_path).unwrap();
            let mut zw = zip::ZipWriter::new(file);
            let opts = SimpleFileOptions::default();
            for (name, body) in [
                ("mimetype", &b"application/epub+zip"[..]),
                (
                    "META-INF/container.xml",
                    &br#"<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>"#[..],
                ),
                (
                    "OEBPS/content.opf",
                    &br#"<package xmlns="http://www.idpf.org/2007/opf" version="2.0">
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/>
    <item id="c2" href="c2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine toc="ncx"><itemref idref="c1"/><itemref idref="c2"/></spine>
</package>"#[..],
                ),
                (
                    "OEBPS/toc.ncx",
                    r#"<ncx><navMap>
  <navPoint id="p1"><navLabel><text>Chương 1: Nhập môn</text></navLabel><content src="c1.xhtml"/></navPoint>
  <navPoint id="p2"><navLabel><text>Chương 2: Đột phá</text></navLabel><content src="c2.xhtml"/></navPoint>
</navMap></ncx>"#
                        .as_bytes(),
                ),
                (
                    "OEBPS/c1.xhtml",
                    &b"<html><body><p>Linh khi hoi tu.</p></body></html>"[..],
                ),
                (
                    "OEBPS/c2.xhtml",
                    &b"<html><body><p>Truc co thanh cong!</p></body></html>"[..],
                ),
            ] {
                zw.start_file(name, opts).unwrap();
                zw.write_all(body).unwrap();
            }
            zw.finish().unwrap();
        }

        let library = Library::new(data);
        let imported = library.import(vec![epub_path]).unwrap();
        assert_eq!(imported.added, 1);
        assert_eq!(imported.entries[0].kind, SourceKind::Epub);
        let id = imported.entries[0].id;

        assert!(library.read(id, None).is_err());

        let mut cache = ReadCache::default();
        let toc = library.chapters_cached(id, &mut cache, None).unwrap();
        assert_eq!(toc.kind, SourceKind::Epub);
        assert_eq!(toc.chapters.len(), 2);
        assert_eq!(toc.chapters[0].title, "Chương 1: Nhập môn");
        assert_eq!(toc.chapters[1].title, "Chương 2: Đột phá");

        let ch2 = library
            .read_chapter_cached(id, 1, &mut cache, None)
            .unwrap();
        assert_eq!(ch2.title, "Chương 2: Đột phá");
        assert_eq!(ch2.text, "Truc co thanh cong!");
        assert_eq!(ch2.total_chapters, 2);

        let stats = library.stats(true).unwrap();
        assert_eq!(stats.book_count, 1);
        assert_eq!(stats.epub_count, 1);
        assert_eq!(stats.total_chapters, 2);
        assert!(stats.total_words >= 4);
    }
}
