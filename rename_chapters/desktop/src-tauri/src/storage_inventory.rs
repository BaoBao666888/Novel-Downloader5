use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use novel_studio_core::CoreError;
use novel_studio_core::library::{Library, ReadCache};
use novel_studio_core::translate::storage::TranslationStore;
use novel_studio_core::vbook::store::VBookExtensionStore;

use crate::app_storage::{MANAGED, regular, root};
use crate::reader_cache::{self, CHAPTERS, IMAGES, safe_id, safe_subdir};

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(tag = "kind", content = "id", rename_all = "snake_case")]
pub enum StorageItem {
    Book(u32),
    Extension(String),
    ExtensionCache(String),
    Chapter(String),
    Image(String),
    Cover(u32),
    ChapterTranslation(String),
    TranslationMemory,
    CatalogCache,
    Download(String),
    OfflineBook(String),
}

#[derive(Serialize)]
pub struct StorageRow {
    selection: Option<StorageItem>,
    category: &'static str,
    name: String,
    detail: String,
    bytes: u64,
}

#[derive(Serialize)]
pub struct StorageInventory {
    rows: Vec<StorageRow>,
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

fn build_inventory(app: &AppHandle) -> Result<StorageInventory, CoreError> {
    let active = root(app)?;
    let library_dir = crate::translate_commands::library_workspace_dir(app)?;
    let translation_dir = crate::translate_commands::translate_workspace_dir(app)?;
    let vbook_dir = crate::vbook_commands::resolve_vbook_dir(app)?;
    let library = Library::new(library_dir.clone());
    let books = library.storage_books()?;
    let names: HashMap<_, _> = books
        .iter()
        .map(|book| (format!("lib_{}", book.id), book.title.clone()))
        .collect();
    let mut rows: Vec<_> = books
        .into_iter()
        .map(|book| StorageRow {
            selection: Some(StorageItem::Book(book.id)),
            category: "books",
            name: book.title,
            detail: match (book.managed, book.chapters) {
                (true, Some(count)) => format!("{count} chương · Tệp tải về"),
                (false, Some(count)) => format!("{count} chương · Tệp liên kết"),
                (true, None) => "Tệp tải về".into(),
                (false, None) => "Tệp liên kết · giữ tệp gốc khi gỡ".into(),
            },
            bytes: book.bytes,
        })
        .collect();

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
        if path != crate::library_commands::custom_cover_path(&library_dir, id) || bytes(&path) == 0
        {
            continue;
        }
        rows.push(StorageRow {
            selection: Some(StorageItem::Cover(id)),
            category: "images",
            name: names
                .get(&format!("lib_{id}"))
                .cloned()
                .unwrap_or_else(|| format!("Truyện đã gỡ #{id}")),
            detail: "Ảnh bìa đã chọn".into(),
            bytes: bytes(&path),
        });
    }

    // List downloaded files which are no longer attached to the shelf.
    let linked: HashSet<PathBuf> = library.storage_paths()?.into_iter().collect();
    let downloads = library_dir.join("vbook-saved");
    for entry in directory_entries(&downloads) {
        let path = entry.path();
        if fs::symlink_metadata(&path).is_ok_and(|meta| regular(&meta) && meta.is_file())
            && !path.canonicalize().is_ok_and(|path| linked.contains(&path))
            && let Some(name) = path.file_name().and_then(|name| name.to_str())
            && safe_file_name(name)
        {
            rows.push(StorageRow {
                selection: Some(StorageItem::Download(name.to_owned())),
                category: "books",
                name: name.to_owned(),
                detail: "Tệp tải chưa nằm trong thư viện".into(),
                bytes: bytes(&path),
            });
        }
    }

    let store = VBookExtensionStore::new(&vbook_dir)?;
    let snapshot = store.snapshot()?;
    let bundled_id = snapshot
        .bundled_available
        .as_ref()
        .map(|item| item.id.clone());
    let extensions = snapshot
        .installed
        .into_iter()
        .chain(snapshot.bundled_available);
    let source_names: HashMap<_, _> = extensions
        .into_iter()
        .map(|ext| (ext.id, ext.name))
        .collect();
    for (id, title) in source_names.iter().filter(|(id, _)| safe_id(id)) {
        rows.push(StorageRow {
            selection: (bundled_id.as_ref() != Some(id))
                .then(|| StorageItem::Extension(id.clone())),
            category: "extensions",
            name: title.clone(),
            detail: if bundled_id.as_ref() == Some(id) {
                "Gói nguồn đã gỡ, có thể thêm lại"
            } else {
                "Gói nguồn đã cài và biểu tượng"
            }
            .into(),
            bytes: bytes(&store.package_dir(id)),
        });
    }
    for entry in directory_entries(&active.join("vbook-offline")) {
        let path = entry.path();
        let Some(key) = path
            .file_name()
            .and_then(|name| name.to_str())
            .filter(|key| is_hash(key))
        else {
            continue;
        };
        if !safe_subdir(&active, &path) {
            continue;
        }
        let book = novel_studio_core::vbook::offline::load(&path);
        rows.push(StorageRow {
            selection: Some(StorageItem::OfflineBook(key.to_owned())),
            category: "books",
            name: book
                .as_ref()
                .map_or_else(|| "Bản tải đang dở".into(), |info| info.book.title.clone()),
            detail: book.as_ref().map_or_else(
                || "Dữ liệu tải ngoại tuyến".into(),
                |info| format!("{} chương nén · {}", info.chapters.len(), info.book.source),
            ),
            bytes: bytes(&path),
        });
    }

    for entry in directory_entries(&vbook_dir.join("storage")) {
        let path = entry.path();
        let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };
        let Some(id) = name
            .strip_suffix(".json.cache")
            .filter(|value| safe_id(value))
        else {
            continue;
        };
        if !fs::symlink_metadata(&path).is_ok_and(|meta| regular(&meta) && meta.is_file()) {
            continue;
        }
        rows.push(StorageRow {
            selection: Some(StorageItem::ExtensionCache(id.to_owned())),
            category: "cache",
            name: source_names
                .get(id)
                .cloned()
                .unwrap_or_else(|| "Nguồn đã gỡ".into()),
            detail: "Bộ nhớ tạm của nguồn".into(),
            bytes: bytes(&path),
        });
    }
    if vbook_dir.join("catalog-cache.json").is_file() {
        rows.push(StorageRow {
            selection: Some(StorageItem::CatalogCache),
            category: "cache",
            name: "Danh mục kho vBook".into(),
            detail: "Có thể tải lại từ kho".into(),
            bytes: bytes(&vbook_dir.join("catalog-cache.json")),
        });
    }

    let translation = TranslationStore::new(translation_dir.clone());
    for (group, (count, size)) in translation.chapter_cache_storage()? {
        rows.push(StorageRow {
            selection: Some(StorageItem::ChapterTranslation(group.clone())),
            category: "cache",
            name: names
                .get(&group)
                .cloned()
                .unwrap_or_else(|| "Truyện khác".into()),
            detail: format!("{count} bản dịch chương · dung lượng ước tính"),
            bytes: size,
        });
    }
    if translation_dir.join("translation-memory.json").is_file() {
        rows.push(StorageRow {
            selection: Some(StorageItem::TranslationMemory),
            category: "cache",
            name: "Bộ nhớ dịch dùng chung".into(),
            detail: "Các câu đã dịch".into(),
            bytes: bytes(&translation_dir.join("translation-memory.json")),
        });
    }

    for (folder, is_image) in [(CHAPTERS, false), (IMAGES, true)] {
        for source in directory_entries(&active.join(folder)) {
            let Some(id) = source.file_name().to_str().map(ToOwned::to_owned) else {
                continue;
            };
            for slot in directory_entries(&source.path()) {
                let key = format!("{id}/{}", slot.file_name().to_string_lossy());
                let Some(path) = cache_path(&active, folder, &key) else {
                    continue;
                };
                if !path.join("value.json").is_file() {
                    continue;
                }
                let label_path = path.join("label.json");
                let label: Option<reader_cache::CacheLabel> = fs::symlink_metadata(&label_path)
                    .ok()
                    .filter(|meta| regular(meta) && meta.is_file() && meta.len() <= (64 << 10))
                    .and_then(|_| fs::File::open(label_path).ok())
                    .and_then(|f| serde_json::from_reader(f).ok());
                let title = label
                    .as_ref()
                    .map(|v| v.chapter.as_str())
                    .filter(|v| !v.is_empty())
                    .unwrap_or(if is_image {
                        "Trang ảnh"
                    } else {
                        "Chương đã đọc"
                    });
                let source = label
                    .as_ref()
                    .map(|v| v.source.clone())
                    .or_else(|| source_names.get(&id).cloned())
                    .unwrap_or_default();
                let book = label.as_ref().map_or("", |v| v.book.as_str());
                let page = label
                    .as_ref()
                    .and_then(|v| v.page)
                    .map(|page| format!("Trang {page}"));
                let detail = [Some(book), Some(source.as_str()), page.as_deref()]
                    .into_iter()
                    .flatten()
                    .filter(|part| !part.is_empty())
                    .collect::<Vec<_>>()
                    .join(" · ");
                rows.push(StorageRow {
                    selection: Some(if is_image {
                        StorageItem::Image(key)
                    } else {
                        StorageItem::Chapter(key)
                    }),
                    category: if is_image { "images" } else { "cache" },
                    name: title.to_owned(),
                    detail,
                    bytes: bytes(&path),
                });
            }
        }
    }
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
    for (label, folder) in [
        ("Hồ sơ trình duyệt", "EBWebView"),
        ("Trình duyệt chung (vBook & Wikidich)", "shared-browser"),
        ("Hồ sơ Wikidich", "wiki-browser"),
        ("Công việc đăng tải", "upload-workspace"),
        ("Dữ liệu Wikidich", "wiki-works"),
        ("Dữ liệu và cấu hình nguồn", "vbook-extensions/storage"),
        ("Dữ liệu thư viện", "library.json"),
        ("Lịch sử vBook và truyện online", "vbook-reading.json"),
        (
            "Từ điển và cấu hình dịch",
            "translate-workspace/translation-workspace.json",
        ),
    ] {
        let size = bytes(&active.join(folder));
        if size > 0 {
            rows.push(StorageRow {
                selection: None,
                category: "other",
                name: label.into(),
                detail: String::new(),
                bytes: size,
            });
        }
    }
    for entry in directory_entries(&vbook_dir) {
        let path = entry.path();
        let name = entry.file_name();
        let name = name.to_string_lossy();
        if matches!(name.as_ref(), "packages" | "storage" | "catalog-cache.json") {
            continue;
        }
        add_usage(&mut rows, "Dữ liệu nguồn vBook", &name, bytes(&path));
    }
    for entry in directory_entries(&vbook_dir.join("packages")) {
        if !source_names.contains_key(&entry.file_name().to_string_lossy().into_owned()) {
            add_usage(
                &mut rows,
                "Gói nguồn còn trên máy",
                &entry.file_name().to_string_lossy(),
                bytes(&entry.path()),
            );
        }
    }
    for (name, folder) in [
        ("Dữ liệu riêng của ứng dụng", "private"),
        ("Hồ sơ trình duyệt Linux", "webkitgtk"),
        ("Khóa thư viện", "library.lock"),
        ("Khóa lịch sử vBook", "vbook-reading.lock"),
    ] {
        add_usage(&mut rows, name, "", bytes(&active.join(folder)));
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
            }
            add_usage(&mut rows, name, "Tài nguyên bộ cài", size);
        }
    }
    rows.sort_by(|left, right| {
        left.category
            .cmp(right.category)
            .then_with(|| left.name.cmp(&right.name))
    });
    let total_bytes = folders.iter().map(|folder| folder.bytes).sum();
    Ok(StorageInventory {
        rows,
        total_bytes,
        folders,
    })
}

fn add_usage(rows: &mut Vec<StorageRow>, name: &str, detail: &str, size: u64) {
    if size > 0 {
        rows.push(StorageRow {
            selection: None,
            category: "other",
            name: name.into(),
            detail: detail.into(),
            bytes: size,
        });
    }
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
        StorageItem::Book(id) => {
            Library::new(library_dir).remove_storage_book(*id)?;
            if let Ok(mut cache) = app.state::<Mutex<ReadCache>>().lock() {
                cache.invalidate(*id);
            }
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
        }
        StorageItem::ChapterTranslation(group) => translation.clear_chapter_cache_group(group)?,
        StorageItem::TranslationMemory => translation.clear_translation_memory()?,
        StorageItem::CatalogCache => remove_file(&vbook_dir.join("catalog-cache.json"))?,
        _ => return Err("Mục lưu trữ không hợp lệ.".into()),
    }
    Ok(())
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
        if crate::vbook_commands::download_active(&app) {
            return Err("Hãy chờ lượt tải truyện hoàn tất trước khi xóa.".into());
        }
        let selected: HashSet<_> = items.into_iter().collect();
        let before = build_inventory(&app).map_err(|err| err.to_string())?;
        let mut result = StorageDeleteResult {
            deleted: 0,
            errors: Vec::new(),
            inventory: before,
        };
        for row in &result.inventory.rows {
            let Some(item) = &row.selection else { continue };
            if selected.contains(item) {
                match remove_item(&app, item) {
                    Ok(()) => result.deleted += 1,
                    Err(err) => result.errors.push(format!("{} · {err}", row.name)),
                }
            }
        }
        result.inventory = build_inventory(&app).map_err(|err| err.to_string())?;
        Ok(result)
    })
    .await
    .map_err(|err| err.to_string())?
}
