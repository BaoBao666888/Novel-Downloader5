use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use novel_studio_core::CoreError;
use novel_studio_core::library::Library;
use novel_studio_core::translate::storage::TranslationStore;
use novel_studio_core::vbook::offline;
use novel_studio_core::vbook::package::content_key;
use novel_studio_core::vbook::store::VBookExtensionStore;

use crate::app_storage::{MANAGED, regular, root};
use crate::reader_cache::{self, CHAPTERS, IMAGES, safe_id, safe_subdir};
use crate::vbook_queue::{HISTORY_FILE, Status as QueueJobStatus, VBookQueue};

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "kind", content = "id", rename_all = "snake_case")]
pub enum StorageItem {
    Book(u32),
    LibraryBookEdits(u32),
    Extension(String),
    ExtensionCache(String),
    Chapter(String),
    Image(String),
    Cover(u32),
    ChapterTranslation(String),
    ChapterTranslationEntry(String),
    TranslationMemory,
    OfflineVoice(String),
    CatalogCache,
    Download(String),
    OfflineBook(String),
    OfflineChapter(String),
    DownloadHistoryAll,
    DownloadHistoryItem(u64),
}

#[derive(Debug, Clone, Serialize)]
pub struct StorageNode {
    pub id: String,
    pub category: &'static str,
    pub kind: &'static str,
    pub name: String,
    pub detail: String,
    pub bytes: u64,
    pub count: usize,
    pub selection: Option<StorageItem>,
    pub children: Vec<StorageNode>,
}

#[derive(Serialize)]
pub struct StorageInventory {
    groups: Vec<StorageNode>,
    total_bytes: u64,
    folders: Vec<StorageFolder>,
}

#[derive(Serialize)]
struct StorageFolder {
    name: String,
    bytes: u64,
}

#[derive(Serialize)]
pub struct StorageDeleteResult {
    deleted: usize,
    errors: Vec<String>,
    inventory: StorageInventory,
}

fn bytes(path: &Path) -> u64 {
    let Ok(meta) = fs::symlink_metadata(path) else {
        return 0;
    };
    if !regular(&meta) {
        return 0;
    }
    if meta.is_file() {
        return meta.len();
    }
    directory_entries(path)
        .map(|entry| bytes(&entry.path()))
        .sum()
}

fn directory_entries(root: &Path) -> impl Iterator<Item = fs::DirEntry> {
    fs::symlink_metadata(root)
        .is_ok_and(|meta| regular(&meta) && meta.is_dir())
        .then(|| fs::read_dir(root).ok())
        .flatten()
        .into_iter()
        .flatten()
        .filter_map(Result::ok)
}

fn safe_file_name(name: &str) -> bool {
    let mut components = Path::new(name).components();
    matches!(components.next(), Some(std::path::Component::Normal(_)))
        && components.next().is_none()
        && !name.contains(['/', '\\', ':'])
}

fn is_hash(value: &str) -> bool {
    value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn cache_path(root: &Path, folder: &str, id: &str) -> Option<PathBuf> {
    let (source, key) = id.split_once('/')?;
    if !safe_id(source) || !is_hash(key) {
        return None;
    }
    let path = root.join(folder).join(source).join(key);
    safe_subdir(root, &path).then_some(path)
}

fn natural_cmp(left: &str, right: &str) -> std::cmp::Ordering {
    let mut a = left.chars().peekable();
    let mut b = right.chars().peekable();
    while let (Some(&ca), Some(&cb)) = (a.peek(), b.peek()) {
        if ca.is_ascii_digit() && cb.is_ascii_digit() {
            let mut na = 0u64;
            while let Some(&d) = a.peek()
                && d.is_ascii_digit()
            {
                na = na
                    .saturating_mul(10)
                    .saturating_add((d as u8 - b'0') as u64);
                a.next();
            }
            let mut nb = 0u64;
            while let Some(&d) = b.peek()
                && d.is_ascii_digit()
            {
                nb = nb
                    .saturating_mul(10)
                    .saturating_add((d as u8 - b'0') as u64);
                b.next();
            }
            match na.cmp(&nb) {
                std::cmp::Ordering::Equal => continue,
                ord => return ord,
            }
        }
        let cmp = ca.to_lowercase().cmp(cb.to_lowercase());
        if cmp != std::cmp::Ordering::Equal {
            return cmp;
        }
        a.next();
        b.next();
    }
    left.len().cmp(&right.len())
}

fn build_books_nodes(
    active: &Path,
    library_dir: &Path,
    library: &Library,
    groups: &mut Vec<StorageNode>,
    names: &HashMap<String, String>,
) -> Result<(), CoreError> {
    let books = library.storage_books()?;
    for book in books {
        let mut children = Vec::new();
        let edits_dir = crate::reader_edits::local_folder(library_dir, book.id);
        let edits_bytes = bytes(&edits_dir);
        let edits_count = directory_entries(&edits_dir).count();
        if edits_bytes > 0 {
            children.push(StorageNode {
                id: format!("book-{}-edits", book.id),
                category: "books",
                kind: "item",
                name: "Bản sửa chương".into(),
                detail: format!("{edits_count} chương đã chỉnh sửa"),
                bytes: edits_bytes,
                count: edits_count,
                selection: Some(StorageItem::LibraryBookEdits(book.id)),
                children: Vec::new(),
            });
        }
        let cover_path = crate::library_commands::custom_cover_path(library_dir, book.id);
        let cover_bytes = bytes(&cover_path);
        if cover_bytes > 0 {
            children.push(StorageNode {
                id: format!("book-{}-cover", book.id),
                category: "books",
                kind: "image",
                name: "Ảnh bìa tùy chọn".into(),
                detail: "Ảnh bìa đã gắn".into(),
                bytes: cover_bytes,
                count: 1,
                selection: Some(StorageItem::Cover(book.id)),
                children: Vec::new(),
            });
        }
        let detail = match (book.managed, book.chapters) {
            (true, Some(count)) => format!("{count} chương · Tệp quản lý"),
            (false, Some(count)) => format!("{count} chương · Tệp liên kết"),
            (true, None) => "Tệp quản lý".into(),
            (false, None) => "Tệp liên kết · giữ tệp gốc khi gỡ".into(),
        };
        groups.push(StorageNode {
            id: format!("lib-book-{}", book.id),
            category: "books",
            kind: "book",
            name: book.title,
            detail,
            bytes: book.bytes.saturating_add(edits_bytes),
            count: children.len().max(1),
            selection: Some(StorageItem::Book(book.id)),
            children,
        });
    }

    let linked: HashSet<PathBuf> = library.storage_paths()?.into_iter().collect();
    let downloads = library_dir.join("vbook-saved");
    let mut unlinked = Vec::new();
    for entry in directory_entries(&downloads) {
        let path = entry.path();
        if fs::symlink_metadata(&path).is_ok_and(|meta| regular(&meta) && meta.is_file())
            && !path.canonicalize().is_ok_and(|p| linked.contains(&p))
            && let Some(name) = path.file_name().and_then(|n| n.to_str())
            && safe_file_name(name)
        {
            unlinked.push(StorageNode {
                id: format!("unlinked-{name}"),
                category: "books",
                kind: "item",
                name: name.to_owned(),
                detail: "Tệp tải rời chưa nằm trên kệ".into(),
                bytes: bytes(&path),
                count: 1,
                selection: Some(StorageItem::Download(name.to_owned())),
                children: Vec::new(),
            });
        }
    }
    if !unlinked.is_empty() {
        unlinked.sort_by(|a, b| natural_cmp(&a.name, &b.name));
        let total: u64 = unlinked.iter().map(|n| n.bytes).sum();
        let count = unlinked.len();
        groups.push(StorageNode {
            id: "books-unlinked".into(),
            category: "books",
            kind: "folder",
            name: "Tệp tải rời (ngoài thư viện)".into(),
            detail: format!("{count} tệp chưa gắn kệ"),
            bytes: total,
            count,
            selection: None,
            children: unlinked,
        });
    }

    for entry in directory_entries(&active.join("vbook-offline")) {
        let path = entry.path();
        let Some(key) = path
            .file_name()
            .and_then(|name| name.to_str())
            .filter(|k| is_hash(k))
        else {
            continue;
        };
        if !safe_subdir(active, &path) {
            continue;
        }
        let total = bytes(&path);
        let book = offline::load(&path);
        let mut children = Vec::new();
        let chapters_dir = path.join("chapters");
        if let Some(info) = &book {
            for chap in &info.chapters {
                let hash = content_key(chap.url.as_bytes());
                let file_z = chapters_dir.join(format!("{hash}.z"));
                let file_cbz = chapters_dir.join(format!("{hash}.cbz"));
                let (cpath, kind_label) = if file_cbz.is_file() {
                    (file_cbz, "Truyện tranh nén")
                } else {
                    (file_z, "Chương nén")
                };
                let csize = bytes(&cpath);
                if csize > 0 {
                    children.push(StorageNode {
                        id: format!("offline-{key}-{hash}"),
                        category: "books",
                        kind: "chapter",
                        name: chap.title.clone(),
                        detail: kind_label.into(),
                        bytes: csize,
                        count: 1,
                        selection: Some(StorageItem::OfflineChapter(format!("{key}/{hash}"))),
                        children: Vec::new(),
                    });
                }
            }
        }
        let child_count = children.len();
        groups.push(StorageNode {
            id: format!("offline-book-{key}"),
            category: "books",
            kind: "book",
            name: book
                .as_ref()
                .map_or_else(|| "Bản tải đang dở".into(), |info| info.book.title.clone()),
            detail: book.as_ref().map_or_else(
                || "Dữ liệu tải ngoại tuyến".into(),
                |info| {
                    format!(
                        "{} chương ngoại tuyến · {}",
                        info.chapters.len(),
                        info.book.source
                    )
                },
            ),
            bytes: total,
            count: child_count.max(1),
            selection: Some(StorageItem::OfflineBook(key.to_owned())),
            children,
        });
    }

    let _ = names;
    Ok(())
}

fn build_images_nodes(
    active: &Path,
    library_dir: &Path,
    names: &HashMap<String, String>,
    source_names: &HashMap<String, String>,
    groups: &mut Vec<StorageNode>,
) {
    // 1) Custom covers grouped under one collapsible parent
    let mut cover_children = Vec::new();
    let covers = library_dir.join("library-covers");
    for entry in directory_entries(&covers) {
        let path = entry.path();
        let Some(id) = path
            .file_stem()
            .and_then(|name| name.to_str())
            .and_then(|name| name.parse::<u32>().ok())
        else {
            continue;
        };
        let sz = bytes(&path);
        if path != crate::library_commands::custom_cover_path(library_dir, id) || sz == 0 {
            continue;
        }
        cover_children.push(StorageNode {
            id: format!("cover-{id}"),
            category: "images",
            kind: "image",
            name: names
                .get(&format!("lib_{id}"))
                .cloned()
                .unwrap_or_else(|| format!("Truyện đã gỡ #{id}")),
            detail: "Ảnh bìa tùy chọn".into(),
            bytes: sz,
            count: 1,
            selection: Some(StorageItem::Cover(id)),
            children: Vec::new(),
        });
    }
    if !cover_children.is_empty() {
        cover_children.sort_by(|a, b| natural_cmp(&a.name, &b.name));
        let total = cover_children.iter().map(|n| n.bytes).sum();
        let count = cover_children.len();
        groups.push(StorageNode {
            id: "images-covers".into(),
            category: "images",
            kind: "folder",
            name: "Ảnh bìa thư viện".into(),
            detail: format!("{count} ảnh bìa đã chọn"),
            bytes: total,
            count,
            selection: None,
            children: cover_children,
        });
    }

    // 2) Comic cached images grouped hierarchically: Book -> Chapter -> Page Image
    type BookKey = (String, String); // (ext_id, book_label_key)
    type ChapKey = String;
    struct PageLeaf {
        page: usize,
        node: StorageNode,
    }
    struct ChapBucket {
        title: String,
        pages: Vec<PageLeaf>,
    }
    struct BookBucket {
        title: String,
        source_name: String,
        chapters: BTreeMap<ChapKey, ChapBucket>,
    }

    // Older page labels can contain only the book or chapter URL.
    let reading_path = active.join("vbook-reading.json");
    let reading: Option<novel_studio_core::vbook::reading::ReadingState> = fs::symlink_metadata(&reading_path)
        .ok().filter(|m| regular(m) && m.is_file())
        .and_then(|_| fs::File::open(reading_path).ok())
        .and_then(|f| serde_json::from_reader(f).ok());
    let mut by_url = HashMap::new();
    let mut by_chapter = HashMap::new();
    if let Some(state) = &reading {
        for book in state.history.iter().chain(&state.saved) {
            by_url.insert((book.extension.as_str(), book.url.as_str()), book);
            if !book.chapter_url.is_empty() {
                by_chapter.insert((book.extension.as_str(), book.chapter_url.as_str()), book);
            }
        }
    }
    let mut books_map: BTreeMap<BookKey, BookBucket> = BTreeMap::new();
    for source in directory_entries(&active.join(IMAGES)) {
        let Some(ext_id) = source.file_name().to_str().map(ToOwned::to_owned) else {
            continue;
        };
        for slot in directory_entries(&source.path()) {
            let key = format!("{ext_id}/{}", slot.file_name().to_string_lossy());
            let Some(path) = cache_path(active, IMAGES, &key) else {
                continue;
            };
            if !path.join("value.json").is_file() {
                continue;
            }
            let sz = bytes(&path);
            let label_path = path.join("label.json");
            let label: Option<reader_cache::CacheLabel> = fs::symlink_metadata(&label_path)
                .ok()
                .filter(|meta| regular(meta) && meta.is_file() && meta.len() <= (64 << 10))
                .and_then(|_| fs::File::open(label_path).ok())
                .and_then(|f| serde_json::from_reader(f).ok());

            let source_title = label
                .as_ref()
                .map(|v| v.source.clone())
                .filter(|s| !s.is_empty())
                .or_else(|| source_names.get(&ext_id).cloned())
                .unwrap_or_else(|| ext_id.clone());
            let known = label.as_ref().and_then(|label|
                by_url.get(&(ext_id.as_str(), label.book_url.as_str())).or_else(||
                    by_chapter.get(&(ext_id.as_str(), label.chapter_url.as_str()))));
            let book_title = label
                .as_ref()
                .map(|v| v.book.trim())
                .filter(|s| !s.is_empty())
                .or_else(|| known.map(|book| book.title.as_str()))
                .unwrap_or("Truyện tranh chưa rõ tên")
                .to_owned();
            let book_url = label
                .as_ref()
                .map(|v| v.book_url.trim())
                .filter(|s| !s.is_empty())
                .or_else(|| known.map(|book| book.url.as_str()))
                .unwrap_or(&book_title)
                .to_owned();
            let chap_title = label
                .as_ref()
                .map(|v| v.chapter.trim())
                .filter(|s| !s.is_empty())
                .or_else(|| known.filter(|book| label.as_ref().is_some_and(|l| l.chapter_url == book.chapter_url)).map(|book| book.chapter.as_str()))
                .unwrap_or("Chương chưa rõ")
                .to_owned();
            let chap_key = label
                .as_ref()
                .map(|v| v.chapter_url.trim())
                .filter(|s| !s.is_empty())
                .unwrap_or(&chap_title)
                .to_owned();
            let page_no = label.as_ref().and_then(|v| v.page).unwrap_or(0);

            let book_bucket = books_map
                .entry((ext_id.clone(), book_url))
                .or_insert_with(|| BookBucket {
                    title: book_title,
                    source_name: source_title.clone(),
                    chapters: BTreeMap::new(),
                });
            let chap_bucket = book_bucket
                .chapters
                .entry(chap_key)
                .or_insert_with(|| ChapBucket {
                    title: chap_title,
                    pages: Vec::new(),
                });
            let leaf_name = if page_no > 0 {
                format!("Trang {page_no}")
            } else {
                "Trang ảnh".to_owned()
            };
            chap_bucket.pages.push(PageLeaf {
                page: page_no,
                node: StorageNode {
                    id: format!("img-{key}"),
                    category: "images",
                    kind: "image",
                    name: leaf_name,
                    detail: source_title,
                    bytes: sz,
                    count: 1,
                    selection: Some(StorageItem::Image(key)),
                    children: Vec::new(),
                },
            });
        }
    }

    for ((ext_id, book_url_key), bucket) in books_map {
        let mut chap_nodes = Vec::with_capacity(bucket.chapters.len());
        let mut total_pages = 0usize;
        for (chap_key, mut ch) in bucket.chapters {
            ch.pages.sort_by(|a, b| {
                a.page
                    .cmp(&b.page)
                    .then_with(|| a.node.name.cmp(&b.node.name))
            });
            let ch_bytes: u64 = ch.pages.iter().map(|p| p.node.bytes).sum();
            let ch_count = ch.pages.len();
            total_pages += ch_count;
            chap_nodes.push(StorageNode {
                id: format!("img-chap-{}-{}", ext_id, content_key(chap_key.as_bytes())),
                category: "images",
                kind: "chapter",
                name: ch.title,
                detail: format!("{ch_count} trang ảnh"),
                bytes: ch_bytes,
                count: ch_count,
                selection: None,
                children: ch.pages.into_iter().map(|p| p.node).collect(),
            });
        }
        chap_nodes.sort_by(|a, b| natural_cmp(&a.name, &b.name));
        let book_bytes: u64 = chap_nodes.iter().map(|c| c.bytes).sum();
        let chap_count = chap_nodes.len();
        groups.push(StorageNode {
            id: format!(
                "img-book-{}-{}",
                ext_id,
                content_key(book_url_key.as_bytes())
            ),
            category: "images",
            kind: "book",
            name: bucket.title,
            detail: format!(
                "{} · {} chương · {} ảnh",
                bucket.source_name, chap_count, total_pages
            ),
            bytes: book_bytes,
            count: total_pages,
            selection: None,
            children: chap_nodes,
        });
    }
}

fn format_translation_entry_label(chapter_id: &str, key: &str) -> (String, String) {
    let chap_label = chapter_id
        .strip_prefix("lib_")
        .and_then(|s| s.split_once("_ch_"))
        .and_then(|(_, idx)| idx.parse::<usize>().ok())
        .map(|idx| format!("Chương {}", idx + 1))
        .unwrap_or_else(|| chapter_id.to_owned());
    let mode = key.split('|').nth(1).unwrap_or("");
    let mode_label = match mode {
        "server" => "Dịch Ngay",
        "tm_translate_beta" => "TM Beta",
        other if !other.is_empty() => other,
        _ => "Bản dịch",
    };
    (chap_label, mode_label.to_owned())
}

fn build_cache_nodes(
    active: &Path,
    vbook_dir: &Path,
    translation_dir: &Path,
    names: &HashMap<String, String>,
    source_names: &HashMap<String, String>,
    groups: &mut Vec<StorageNode>,
) -> Result<(), CoreError> {
    // 1) Extension dynamic storage cache & catalog cache grouped cleanly
    let mut ext_cache_nodes = Vec::new();
    for entry in directory_entries(&vbook_dir.join("storage")) {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let Some(id) = name.strip_suffix(".json.cache").filter(|v| safe_id(v)) else {
            continue;
        };
        if !fs::symlink_metadata(&path).is_ok_and(|meta| regular(&meta) && meta.is_file()) {
            continue;
        }
        ext_cache_nodes.push(StorageNode {
            id: format!("ext-cache-{id}"),
            category: "cache",
            kind: "cache",
            name: source_names
                .get(id)
                .cloned()
                .unwrap_or_else(|| "Nguồn đã gỡ".into()),
            detail: "Bộ nhớ tạm của nguồn".into(),
            bytes: bytes(&path),
            count: 1,
            selection: Some(StorageItem::ExtensionCache(id.to_owned())),
            children: Vec::new(),
        });
    }
    if vbook_dir.join("catalog-cache.json").is_file() {
        ext_cache_nodes.push(StorageNode {
            id: "catalog-cache".into(),
            category: "cache",
            kind: "cache",
            name: "Danh mục kho vBook".into(),
            detail: "Có thể tải lại từ kho".into(),
            bytes: bytes(&vbook_dir.join("catalog-cache.json")),
            count: 1,
            selection: Some(StorageItem::CatalogCache),
            children: Vec::new(),
        });
    }
    if !ext_cache_nodes.is_empty() {
        ext_cache_nodes.sort_by(|a, b| natural_cmp(&a.name, &b.name));
        let total = ext_cache_nodes.iter().map(|n| n.bytes).sum();
        let count = ext_cache_nodes.len();
        groups.push(StorageNode {
            id: "cache-vbook-meta".into(),
            category: "cache",
            kind: "folder",
            name: "Bộ nhớ tạm kho & nguồn vBook".into(),
            detail: format!("{count} mục"),
            bytes: total,
            count,
            selection: None,
            children: ext_cache_nodes,
        });
    }

    // 2) Translation chapter cache grouped by book
    let translation = TranslationStore::new(translation_dir.to_path_buf());
    let mut tr_groups: BTreeMap<String, Vec<StorageNode>> = BTreeMap::new();
    for (group, entry_key, chapter_id, sz) in translation.chapter_cache_entries()? {
        let (chap_label, mode_label) = format_translation_entry_label(&chapter_id, &entry_key);
        tr_groups.entry(group).or_default().push(StorageNode {
            id: format!("tr-entry-{}", content_key(entry_key.as_bytes())),
            category: "cache",
            kind: "chapter",
            name: chap_label,
            detail: format!("Bản dịch · {mode_label}"),
            bytes: sz,
            count: 1,
            selection: Some(StorageItem::ChapterTranslationEntry(entry_key)),
            children: Vec::new(),
        });
    }
    for (group, mut children) in tr_groups {
        children.sort_by(|a, b| natural_cmp(&a.name, &b.name));
        let sz: u64 = children.iter().map(|n| n.bytes).sum();
        let cnt = children.len();
        groups.push(StorageNode {
            id: format!("tr-group-{group}"),
            category: "cache",
            kind: "book",
            name: names
                .get(&group)
                .cloned()
                .unwrap_or_else(|| "Bản dịch chương khác".into()),
            detail: format!("{cnt} bản dịch chương (dung lượng ước tính)"),
            bytes: sz,
            count: cnt,
            selection: Some(StorageItem::ChapterTranslation(group)),
            children,
        });
    }

    if translation_dir.join("translation-memory.json").is_file() {
        groups.push(StorageNode {
            id: "translation-memory".into(),
            category: "cache",
            kind: "cache",
            name: "Bộ nhớ dịch dùng chung".into(),
            detail: "Kho câu đã dịch toàn cục".into(),
            bytes: bytes(&translation_dir.join("translation-memory.json")),
            count: 1,
            selection: Some(StorageItem::TranslationMemory),
            children: Vec::new(),
        });
    }

    // 3) Online vBook chapter text cache grouped by book
    struct OnlineBookCache {
        title: String,
        source_name: String,
        chapters: Vec<StorageNode>,
    }
    let mut online_books: BTreeMap<(String, String), OnlineBookCache> = BTreeMap::new();
    for source in directory_entries(&active.join(CHAPTERS)) {
        let Some(ext_id) = source.file_name().to_str().map(ToOwned::to_owned) else {
            continue;
        };
        for slot in directory_entries(&source.path()) {
            let key = format!("{ext_id}/{}", slot.file_name().to_string_lossy());
            let Some(path) = cache_path(active, CHAPTERS, &key) else {
                continue;
            };
            if !path.join("value.json").is_file() {
                continue;
            }
            let sz = bytes(&path);
            let label_path = path.join("label.json");
            let label: Option<reader_cache::CacheLabel> = fs::symlink_metadata(&label_path)
                .ok()
                .filter(|meta| regular(meta) && meta.is_file() && meta.len() <= (64 << 10))
                .and_then(|_| fs::File::open(label_path).ok())
                .and_then(|f| serde_json::from_reader(f).ok());
            let source_title = label
                .as_ref()
                .map(|v| v.source.clone())
                .filter(|s| !s.is_empty())
                .or_else(|| source_names.get(&ext_id).cloned())
                .unwrap_or_else(|| ext_id.clone());
            let book_title = label
                .as_ref()
                .map(|v| v.book.trim())
                .filter(|s| !s.is_empty())
                .unwrap_or("Truyện online đọc tạm")
                .to_owned();
            let book_url = label
                .as_ref()
                .map(|v| v.book_url.trim())
                .filter(|s| !s.is_empty())
                .unwrap_or(&book_title)
                .to_owned();
            let chap_title = label
                .as_ref()
                .map(|v| v.chapter.trim())
                .filter(|s| !s.is_empty())
                .unwrap_or("Chương đã đọc")
                .to_owned();
            let bucket = online_books
                .entry((ext_id.clone(), book_url))
                .or_insert_with(|| OnlineBookCache {
                    title: book_title,
                    source_name: source_title.clone(),
                    chapters: Vec::new(),
                });
            bucket.chapters.push(StorageNode {
                id: format!("chap-cache-{key}"),
                category: "cache",
                kind: "chapter",
                name: chap_title,
                detail: source_title,
                bytes: sz,
                count: 1,
                selection: Some(StorageItem::Chapter(key)),
                children: Vec::new(),
            });
        }
    }
    for ((ext_id, book_url_key), mut bucket) in online_books {
        bucket
            .chapters
            .sort_by(|a, b| natural_cmp(&a.name, &b.name));
        let total: u64 = bucket.chapters.iter().map(|c| c.bytes).sum();
        let count = bucket.chapters.len();
        groups.push(StorageNode {
            id: format!(
                "chap-book-{}-{}",
                ext_id,
                content_key(book_url_key.as_bytes())
            ),
            category: "cache",
            kind: "book",
            name: bucket.title,
            detail: format!("{} · {} chương đọc tạm", bucket.source_name, count),
            bytes: total,
            count,
            selection: None,
            children: bucket.chapters,
        });
    }

    Ok(())
}

fn queue_status_label(status: QueueJobStatus) -> &'static str {
    match status {
        QueueJobStatus::Waiting => "Đang chờ",
        QueueJobStatus::Running => "Đang tải",
        QueueJobStatus::Finished => "Đã xong",
        QueueJobStatus::Failed => "Lỗi",
        QueueJobStatus::Cancelled => "Đã hủy",
    }
}

fn build_history_nodes(app: &AppHandle, active: &Path, groups: &mut Vec<StorageNode>) {
    let jobs = app
        .try_state::<VBookQueue>()
        .map(|q| q.snapshot_jobs())
        .unwrap_or_default();
    let history_bytes = bytes(&active.join(HISTORY_FILE));
    if jobs.is_empty() && history_bytes == 0 {
        return;
    }
    let deletable_count = jobs.iter().filter(|j| !j.is_active()).count();
    let per_item_bytes = if jobs.is_empty() {
        0
    } else {
        (history_bytes / jobs.len() as u64).max(1)
    };
    let children: Vec<StorageNode> = jobs
        .iter()
        .map(|job| StorageNode {
            id: format!("dl-hist-{}", job.id),
            category: "history",
            kind: "history",
            name: job.title.clone(),
            detail: format!(
                "{} · {}/{} chương · {}",
                job.source,
                job.succeeded,
                job.total,
                queue_status_label(job.status)
            ),
            bytes: per_item_bytes,
            count: 1,
            selection: (!job.is_active()).then_some(StorageItem::DownloadHistoryItem(job.id)),
            children: Vec::new(),
        })
        .collect();

    groups.push(StorageNode {
        id: "download-history-all".into(),
        category: "history",
        kind: "history",
        name: "Lịch sử hàng đợi tải vBook".into(),
        detail: format!(
            "{} truyện · chỉ xóa nhật ký tải, giữ nguyên truyện",
            jobs.len()
        ),
        bytes: history_bytes,
        count: jobs.len(),
        selection: (deletable_count > 0 || history_bytes > 0)
            .then_some(StorageItem::DownloadHistoryAll),
        children,
    });
}

fn build_extension_nodes(
    vbook_dir: &Path,
    store: &VBookExtensionStore,
    bundled_id: Option<&String>,
    source_names: &HashMap<String, String>,
    groups: &mut Vec<StorageNode>,
) {
    for (id, title) in source_names.iter().filter(|(id, _)| safe_id(id)) {
        let is_bundled_removed = bundled_id == Some(id);
        let pkg_bytes = bytes(&store.package_dir(id));
        let cache_file = vbook_dir.join("storage").join(format!("{id}.json.cache"));
        let cache_bytes = bytes(&cache_file);
        let storage_file = vbook_dir.join("storage").join(format!("{id}.json"));
        let storage_bytes = bytes(&storage_file);
        let mut children = Vec::new();
        if pkg_bytes > 0 {
            children.push(StorageNode {
                id: format!("ext-{id}-pkg"),
                category: "extensions",
                kind: "folder",
                name: "Mã nguồn & biểu tượng".into(),
                detail: "Tệp gói mở rộng".into(),
                bytes: pkg_bytes,
                count: 1,
                selection: None,
                children: Vec::new(),
            });
        }
        if storage_bytes > 0 {
            children.push(StorageNode {
                id: format!("ext-{id}-store"),
                category: "extensions",
                kind: "item",
                name: "Cấu hình & bộ nhớ cục bộ".into(),
                detail: format!("{id}.json"),
                bytes: storage_bytes,
                count: 1,
                selection: None,
                children: Vec::new(),
            });
        }
        if cache_bytes > 0 {
            children.push(StorageNode {
                id: format!("ext-{id}-cache"),
                category: "extensions",
                kind: "cache",
                name: "Bộ nhớ tạm của nguồn".into(),
                detail: "Xóa chỉ dọn bộ nhớ tạm".into(),
                bytes: cache_bytes,
                count: 1,
                selection: Some(StorageItem::ExtensionCache(id.clone())),
                children: Vec::new(),
            });
        }
        groups.push(StorageNode {
            id: format!("ext-{id}"),
            category: "extensions",
            kind: "extension",
            name: title.clone(),
            detail: if is_bundled_removed {
                "Gói nguồn đi kèm đã gỡ, có thể thêm lại"
            } else {
                "Gói nguồn đã cài"
            }
            .into(),
            bytes: pkg_bytes + cache_bytes + storage_bytes,
            count: children.len().max(1),
            selection: (!is_bundled_removed).then(|| StorageItem::Extension(id.clone())),
            children,
        });
    }
}

fn build_other_nodes(
    app: &AppHandle,
    active: &Path,
    vbook_dir: &Path,
    source_names: &HashMap<String, String>,
    folders: &mut Vec<StorageFolder>,
    groups: &mut Vec<StorageNode>,
) {
    let make_leaf = |id: &str, name: &str, detail: &str, size: u64| {
        (size > 0).then(|| StorageNode {
            id: id.to_owned(),
            category: "other",
            kind: "item",
            name: name.to_owned(),
            detail: detail.to_owned(),
            bytes: size,
            count: 1,
            selection: None,
            children: Vec::new(),
        })
    };

    let push_group =
        |groups: &mut Vec<StorageNode>, id: &str, name: &str, children: Vec<StorageNode>| {
            if children.is_empty() {
                return;
            }
            let total: u64 = children.iter().map(|c| c.bytes).sum();
            let count = children.len();
            groups.push(StorageNode {
                id: id.to_owned(),
                category: "other",
                kind: "folder",
                name: name.to_owned(),
                detail: format!("{count} thành phần hệ thống"),
                bytes: total,
                count,
                selection: None,
                children,
            });
        };

    let browser_children: Vec<_> = [
        make_leaf(
            "sys-shared-browser",
            "Dấu trang, tab & lịch sử",
            "Trình duyệt dùng chung",
            bytes(&active.join("shared-browser").join("state.json")),
        ),
        make_leaf(
            "sys-shared-browser-webview",
            "Dữ liệu trang web & bộ nhớ tạm",
            "Hồ sơ trình duyệt dùng chung",
            bytes(&active.join("shared-browser").join("webview")),
        ),
        make_leaf(
            "sys-ebwebview",
            "Hồ sơ WebView2",
            "Cache trình duyệt nhúng",
            bytes(&active.join("EBWebView")),
        ),
        make_leaf(
            "sys-webkitgtk",
            "Hồ sơ WebKit",
            "Linux/Android",
            bytes(&active.join("webkitgtk")),
        ),
    ]
    .into_iter()
    .flatten()
    .collect();
    push_group(
        groups,
        "other-browser",
        "Trình duyệt & WebView",
        browser_children,
    );

    let wiki_children: Vec<_> = [
        make_leaf(
            "sys-wiki-works",
            "Dữ liệu Wikidich",
            "Danh sách & ghi chú tác phẩm",
            bytes(&active.join("wiki-works")),
        ),
        make_leaf(
            "sys-wiki-browser",
            "Hồ sơ Wikidich cũ",
            "wiki-browser",
            bytes(&active.join("wiki-browser")),
        ),
        make_leaf(
            "sys-upload",
            "Công việc đăng tải",
            "Hàng đợi, đối chiếu & đối tượng",
            bytes(&active.join("upload-workspace")),
        ),
    ]
    .into_iter()
    .flatten()
    .collect();
    push_group(
        groups,
        "other-wiki-upload",
        "Wikidich & Đăng tải",
        wiki_children,
    );

    let text_children: Vec<_> = [
        make_leaf(
            "sys-text-ops",
            "Xử lý văn bản",
            "Bản nháp, lịch sử & mẫu regex",
            bytes(&active.join("text-ops")),
        ),
        make_leaf(
            "sys-tr-ws",
            "Từ điển & cấu hình dịch",
            "translation-workspace.json",
            bytes(&active.join("translate-workspace/translation-workspace.json")),
        ),
        make_leaf(
            "sys-reader-edits",
            "Chương đã chỉnh sửa",
            crate::reader_edits::DIRECTORY,
            bytes(&active.join(crate::reader_edits::DIRECTORY)),
        ),
    ]
    .into_iter()
    .flatten()
    .collect();
    push_group(
        groups,
        "other-text-translate",
        "Soạn thảo & Từ điển dịch",
        text_children,
    );

    let mut data_children: Vec<StorageNode> = [
        make_leaf(
            "sys-lib-json",
            "Chỉ mục thư viện",
            "library.json",
            bytes(&active.join("library.json")),
        ),
        make_leaf(
            "sys-reading-json",
            "Lịch sử đọc online (30 ngày)",
            "vbook-reading.json",
            bytes(&active.join("vbook-reading.json")),
        ),
        make_leaf(
            "sys-reading-books",
            "Chi tiết & mục lục truyện đã lưu",
            "vbook-reading-books",
            bytes(&active.join("vbook-reading-books")),
        ),
        make_leaf("sys-reading-visits", "Tiến độ từng chương", "reader-visits.sqlite3", bytes(&active.join("reader-visits.sqlite3"))),
        make_leaf("sys-ocr", "Ngôn ngữ nhận chữ", crate::ocr::DIRECTORY, bytes(&active.join(crate::ocr::DIRECTORY))),
        make_leaf(
            "sys-private",
            "Thành phần riêng của ứng dụng",
            "private",
            bytes(&active.join("private")),
        ),
        make_leaf(
            "sys-locks",
            "Tệp khóa tiến trình",
            "library.lock / vbook-reading.lock",
            bytes(&active.join("library.lock")) + bytes(&active.join("vbook-reading.lock")),
        ),
    ]
    .into_iter()
    .flatten()
    .collect();

    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        let voice_path = active.join(crate::offline_tts::DIRECTORY);
        for (id, name, removable) in crate::offline_tts::list_storage() {
            if let Some(mut node) = make_leaf(
                &format!("sys-voice-{id}"), name, "Giọng và phụ đề tại máy", bytes(&voice_path.join(id)),
            ) {
                node.selection = removable.then(|| StorageItem::OfflineVoice(id.to_owned()));
                data_children.push(node);
            }
        }
    }

    for entry in directory_entries(vbook_dir) {
        let path = entry.path();
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if matches!(name.as_ref(), "packages" | "storage" | "catalog-cache.json") {
            continue;
        }
        if let Some(node) = make_leaf(
            &format!("sys-vb-{name}"),
            "Dữ liệu nguồn vBook",
            &name,
            bytes(&path),
        ) {
            data_children.push(node);
        }
    }
    for entry in directory_entries(&vbook_dir.join("packages")) {
        let fname = entry.file_name().to_string_lossy().into_owned();
        if !source_names.contains_key(&fname)
            && let Some(node) = make_leaf(
                &format!("sys-vb-pkg-{fname}"),
                "Gói nguồn cũ còn trên đĩa",
                &fname,
                bytes(&entry.path()),
            )
        {
            data_children.push(node);
        }
    }

    if let Ok(resources) = app.path().resource_dir() {
        for (name, file) in [
            ("vBook runner", "vbook_runner.jar"),
            ("Gói Fanqie đi kèm bộ cài", "extensions/fanqie-bridge.zip"),
            ("Môi trường chạy đi kèm", "runtime"),
        ] {
            let size = bytes(&resources.join(file));
            if size > 0 {
                folders.push(StorageFolder {
                    name: name.into(),
                    bytes: size,
                });
                if let Some(node) =
                    make_leaf(&format!("sys-res-{file}"), name, "Tài nguyên bộ cài", size)
                {
                    data_children.push(node);
                }
            }
        }
    }
    push_group(
        groups,
        "other-app-data",
        "Cấu hình, Chỉ mục & Tài nguyên",
        data_children,
    );
}

fn build_inventory(app: &AppHandle) -> Result<StorageInventory, CoreError> {
    let active = root(app)?;
    let library_dir = crate::translate_commands::library_workspace_dir(app)?;
    let translation_dir = crate::translate_commands::translate_workspace_dir(app)?;
    let vbook_dir = crate::vbook_commands::resolve_vbook_dir(app)?;
    let library = Library::new(library_dir.clone());
    let books = library.storage_books()?;
    let names: HashMap<_, _> = books
        .into_iter()
        .map(|book| (format!("lib_{}", book.id), book.title))
        .collect();

    let store = VBookExtensionStore::new(&vbook_dir)?;
    let snapshot = store.snapshot()?;
    let bundled_id = snapshot
        .bundled_available
        .as_ref()
        .map(|item| item.id.clone());
    let source_names: HashMap<_, _> = snapshot
        .installed
        .into_iter()
        .chain(snapshot.bundled_available)
        .map(|ext| (ext.id, ext.name))
        .collect();

    let mut groups = Vec::new();
    build_books_nodes(&active, &library_dir, &library, &mut groups, &names)?;
    build_images_nodes(&active, &library_dir, &names, &source_names, &mut groups);
    build_cache_nodes(
        &active,
        &vbook_dir,
        &translation_dir,
        &names,
        &source_names,
        &mut groups,
    )?;
    build_history_nodes(app, &active, &mut groups);
    build_extension_nodes(
        &vbook_dir,
        &store,
        bundled_id.as_ref(),
        &source_names,
        &mut groups,
    );

    let mut folders = Vec::new();
    for &folder in MANAGED {
        let size = bytes(&active.join(folder));
        if size > 0 {
            folders.push(StorageFolder {
                name: folder.into(),
                bytes: size,
            });
        }
    }
    build_other_nodes(
        app,
        &active,
        &vbook_dir,
        &source_names,
        &mut folders,
        &mut groups,
    );

    groups.sort_by(|left, right| {
        left.category
            .cmp(right.category)
            .then_with(|| right.bytes.cmp(&left.bytes))
            .then_with(|| natural_cmp(&left.name, &right.name))
    });
    let total_bytes = folders.iter().map(|folder| folder.bytes).sum();
    Ok(StorageInventory {
        groups,
        total_bytes,
        folders,
    })
}

fn remove_file(path: &Path) -> Result<(), CoreError> {
    let meta = fs::symlink_metadata(path)?;
    if !regular(&meta) || !meta.is_file() {
        return Err("Tệp không hợp lệ.".into());
    }
    fs::remove_file(path)?;
    Ok(())
}

fn remove_item(app: &AppHandle, item: &StorageItem) -> Result<(), CoreError> {
    let active = root(app)?;
    let library_dir = crate::translate_commands::library_workspace_dir(app)?;
    let vbook_dir = crate::vbook_commands::resolve_vbook_dir(app)?;
    let translation =
        TranslationStore::new(crate::translate_commands::translate_workspace_dir(app)?);
    match item {
        StorageItem::Book(id) => crate::library_commands::purge_library_book(app, *id)?,
        #[cfg(all(windows, target_arch = "x86_64"))]
        StorageItem::OfflineVoice(id) => crate::offline_tts::remove_model(app, id)?,

        StorageItem::LibraryBookEdits(id) => {
            crate::reader_edits::purge(
                &library_dir,
                &crate::reader_edits::local_folder(&library_dir, *id),
            )?;
        }
        StorageItem::Download(name) if safe_file_name(name) => {
            let folder = library_dir.join("vbook-saved");
            if !safe_subdir(&library_dir, &folder) {
                return Err("Thư mục tải không hợp lệ.".into());
            }
            let file = folder.join(name);
            let canonical = file.canonicalize()?;
            if Library::new(library_dir)
                .storage_paths()?
                .contains(&canonical)
            {
                return Err("Tệp đã được thêm vào thư viện. Hãy chọn mục truyện để gỡ.".into());
            }
            remove_file(&file)?;
        }
        StorageItem::OfflineBook(id) if is_hash(id) => {
            let path = active.join("vbook-offline").join(id);
            if !safe_subdir(&active, &path) || !path.is_dir() {
                return Err("Thư mục tải truyện không hợp lệ.".into());
            }
            fs::remove_dir_all(path)?;
        }
        StorageItem::OfflineChapter(combined) => {
            let Some((book_hash, chap_hash)) = combined.split_once('/') else {
                return Err("Chương ngoại tuyến không hợp lệ.".into());
            };
            if !is_hash(book_hash) || !is_hash(chap_hash) {
                return Err("Chương ngoại tuyến không hợp lệ.".into());
            }
            let folder = active.join("vbook-offline").join(book_hash);
            if !safe_subdir(&active, &folder) || !folder.is_dir() {
                return Err("Thư mục truyện ngoại tuyến không hợp lệ.".into());
            }
            let chapters_dir = folder.join("chapters");
            let file_z = chapters_dir.join(format!("{chap_hash}.z"));
            let file_cbz = chapters_dir.join(format!("{chap_hash}.cbz"));
            if file_z.is_file() {
                remove_file(&file_z)?;
            }
            if file_cbz.is_file() {
                remove_file(&file_cbz)?;
            }
            if let Some(mut loaded) = offline::load(&folder) {
                loaded
                    .chapters
                    .retain(|ch| content_key(ch.url.as_bytes()) != chap_hash);
                let _ = crate::app_storage::write_json(&folder.join("book.json"), &loaded);
            }
        }
        StorageItem::Extension(id) if safe_id(id) => {
            VBookExtensionStore::new(vbook_dir)?.uninstall_extension(id)?;
        }
        StorageItem::ExtensionCache(id) if safe_id(id) => {
            let folder = vbook_dir.join("storage");
            if !safe_subdir(&vbook_dir, &folder) {
                return Err("Thư mục nguồn không hợp lệ.".into());
            }
            remove_file(&folder.join(format!("{id}.json.cache")))?;
        }
        StorageItem::Cover(id) => {
            let path = crate::library_commands::custom_cover_path(&library_dir, *id);
            if !path
                .parent()
                .is_some_and(|folder| safe_subdir(&library_dir, folder))
            {
                return Err("Thư mục ảnh bìa không hợp lệ.".into());
            }
            remove_file(&path)?;
        }
        StorageItem::Chapter(id) | StorageItem::Image(id) => {
            let folder = if matches!(item, StorageItem::Image(_)) {
                IMAGES
            } else {
                CHAPTERS
            };
            let path = cache_path(&active, folder, id).ok_or("Bộ nhớ tạm không hợp lệ.")?;
            if !fs::symlink_metadata(&path).is_ok_and(|meta| regular(&meta) && meta.is_dir()) {
                return Err("Bộ nhớ tạm đã thay đổi.".into());
            }
            fs::remove_dir_all(&path)?;
            if let Some(source_dir) = path.parent()
                && fs::read_dir(source_dir).is_ok_and(|mut it| it.next().is_none())
            {
                let _ = fs::remove_dir(source_dir);
            }
        }
        StorageItem::ChapterTranslation(group) => translation.clear_chapter_cache_group(group)?,
        StorageItem::ChapterTranslationEntry(entry_key) => {
            translation.remove_chapter_cache_entry(entry_key)?;
        }
        StorageItem::TranslationMemory => translation.clear_translation_memory()?,
        StorageItem::CatalogCache => remove_file(&vbook_dir.join("catalog-cache.json"))?,
        StorageItem::DownloadHistoryAll => {
            app.state::<VBookQueue>()
                .clear_finished_history(Some(app))
                .map_err(CoreError::from)?;
        }
        StorageItem::DownloadHistoryItem(id) => {
            app.state::<VBookQueue>()
                .remove_history_entry(*id, Some(app))
                .map_err(CoreError::from)?;
        }
        _ => return Err("Mục lưu trữ không hợp lệ.".into()),
    }
    Ok(())
}

fn delete_selected_in_tree(
    app: &AppHandle,
    nodes: &[StorageNode],
    selected: &HashSet<StorageItem>,
    deleted: &mut usize,
    errors: &mut Vec<String>,
) {
    for node in nodes {
        if let Some(item) = &node.selection
            && selected.contains(item)
        {
            match remove_item(app, item) {
                Ok(()) => *deleted += 1,
                Err(err) => errors.push(format!("{} · {err}", node.name)),
            }
            // Parent removal (e.g. Book, OfflineBook, DownloadHistoryAll, ChapterTranslation)
            // already removed or superseded its child items.
            continue;
        }
        if !node.children.is_empty() {
            delete_selected_in_tree(app, &node.children, selected, deleted, errors);
        }
    }
}

#[tauri::command]
pub async fn reader_storage_inventory(app: AppHandle) -> Result<StorageInventory, String> {
    tauri::async_runtime::spawn_blocking(move || {
        build_inventory(&app).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn delete_reader_storage(
    app: AppHandle,
    items: Vec<StorageItem>,
) -> Result<StorageDeleteResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let only_history = !items.is_empty()
            && items.iter().all(|item| {
                matches!(
                    item,
                    StorageItem::DownloadHistoryAll | StorageItem::DownloadHistoryItem(_)
                )
            });
        if !only_history && crate::vbook_commands::download_active(&app) {
            return Err("Hãy chờ lượt tải truyện hoàn tất trước khi xóa.".into());
        }
        let selected: HashSet<_> = items.into_iter().collect();
        let before = build_inventory(&app).map_err(|err| err.to_string())?;
        let mut deleted = 0usize;
        let mut errors = Vec::new();
        delete_selected_in_tree(&app, &before.groups, &selected, &mut deleted, &mut errors);
        let inventory = build_inventory(&app).map_err(|err| err.to_string())?;
        Ok(StorageDeleteResult {
            deleted,
            errors,
            inventory,
        })
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn groups_comic_images_into_book_chapter_and_page_hierarchy() {
        let dir = tempfile::tempdir().unwrap();
        let root = dir.path();
        let img_dir = root.join(IMAGES).join("comic_ext");
        for (slot_hash, chap_title, page) in [
            ("a".repeat(64), "Chương 2", 2usize),
            ("b".repeat(64), "Chương 2", 1usize),
            ("c".repeat(64), "Chương 1", 1usize),
        ] {
            let slot = img_dir.join(slot_hash);
            fs::create_dir_all(&slot).unwrap();
            fs::write(slot.join("value.json"), b"\"aGVsbG8=\"").unwrap();
            crate::app_storage::write_json(
                &slot.join("label.json"),
                &reader_cache::CacheLabel {
                    source: "NetTruyen".into(),
                    book: "Đấu Phá".into(),
                    book_url: "https://comic.test/dp".into(),
                    chapter_url: format!("https://comic.test/dp/{chap_title}"),
                    chapter: chap_title.into(),
                    page: Some(page),
                },
            )
            .unwrap();
        }

        let mut groups = Vec::new();
        build_images_nodes(root, root, &HashMap::new(), &HashMap::new(), &mut groups);
        assert_eq!(groups.len(), 1);
        let book = &groups[0];
        assert_eq!(book.name, "Đấu Phá");
        assert_eq!(book.count, 3);
        assert_eq!(book.children.len(), 2);
        assert_eq!(book.children[0].name, "Chương 1");
        assert_eq!(book.children[0].children.len(), 1);
        assert_eq!(book.children[1].name, "Chương 2");
        assert_eq!(book.children[1].children.len(), 2);
        assert_eq!(book.children[1].children[0].name, "Trang 1");
        assert_eq!(book.children[1].children[1].name, "Trang 2");
    }
}
