use std::fs::{self, File, OpenOptions};
use std::io::{self, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Window};
use tauri_plugin_dialog::DialogExt;

use novel_studio_core::CoreError;

const SETTINGS: &str = "storage-location.json";
const RECEIPT: &str = ".novel-studio-migration.json";
pub(crate) const MANAGED: &[&str] = &[
    "library.json",
    "library.lock",
    crate::offline_tts::SETTINGS,
    crate::offline_tts::DIRECTORY,
    crate::ocr::DIRECTORY,
    "library-covers",
    "legacy-reader-books",
    crate::reader_edits::DIRECTORY,
    crate::reader_cleanup::DIRECTORY,
    "vbook-saved",
    "vbook-reading.json",
    "reader-visits.sqlite3",
    crate::reader_ai::PERMISSIONS_FILE,
    "vbook-reading-books",
    "vbook-reading.lock",
    "vbook-images",
    "vbook-chapters",
    "vbook-offline",
    "vbook-download-history.json",
    "vbook-extensions",
    "translate-workspace",
    "upload-workspace",
    "wiki-works",
    "wiki-browser",
    "shared-browser",
    "ffmpeg-runtime.json",
    crate::ffmpeg_download::DIRECTORY,
    "text-ops",
    "private",
    "EBWebView",
    "webkitgtk",
];
const PATH_DOCUMENTS: &[&str] = &[
    "library.json",
    "upload-workspace/upload-state.json",
    "upload-workspace/upload-verification.json",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageLocation {
    pub root: PathBuf,
    #[serde(default)]
    pub pending: Option<PathBuf>,
    #[serde(default)]
    pub notice: Option<String>,
}

pub struct AppStorage {
    settings: PathBuf,
    location: Mutex<StorageLocation>,
    _instance: File,
}

impl AppStorage {
    pub fn open(app: &AppHandle) -> Result<Self, CoreError> {
        let paths = app.path();
        let legacy = paths.app_local_data_dir()?;
        let config = match std::env::var_os("NOVEL_STUDIO_CONFIG_DIR") {
            Some(dir) => PathBuf::from(dir),
            None => paths.app_config_dir()?,
        };
        let default = paths
            .document_dir()
            .or_else(|_| paths.home_dir())?
            .join("Novel Studio");
        Self::open_paths(&config, &legacy, &default)
    }

    fn open_paths(config: &Path, legacy: &Path, default: &Path) -> Result<Self, CoreError> {
        fs::create_dir_all(config)?;
        let instance = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(false)
            .open(config.join("studio-instance.lock"))?;
        for attempt in 0..=40 {
            match instance.try_lock() {
                Ok(()) => break,
                Err(std::fs::TryLockError::WouldBlock) if attempt < 40 => {
                    std::thread::sleep(Duration::from_millis(100));
                }
                Err(_) => return Err("Một phiên Novel Studio khác đang sử dụng dữ liệu.".into()),
            }
        }
        let settings = config.join(SETTINGS);
        let mut state = match fs::read(&settings) {
            Ok(bytes) => serde_json::from_slice::<StorageLocation>(&bytes)?,
            Err(err) if err.kind() == io::ErrorKind::NotFound => StorageLocation {
                root: if MANAGED.iter().any(|p| legacy.join(p).exists()) {
                    legacy.to_path_buf()
                } else {
                    default.to_path_buf()
                },
                pending: None,
                notice: None,
            },
            Err(err) => return Err(err.into()),
        };
        fs::create_dir_all(&state.root)?;
        state.root = state.root.canonicalize()?;
        if let Some(next) = state.pending.take() {
            let current = state.root.clone();
            match move_at_startup(&current, &next) {
                Ok(()) => {
                    state.root = next.canonicalize()?;
                    state.notice = None;
                    write_json(&settings, &state)?;
                    let _ = fs::remove_file(state.root.join(RECEIPT));
                    // Publish the new location before touching any original.
                    let mut leftover = Vec::new();
                    for name in MANAGED {
                        let old = current.join(name);
                        if old.exists() && remove_managed(&old).is_err() {
                            leftover.push(*name);
                        }
                    }
                    if !leftover.is_empty() {
                        state.notice = Some(format!(
                            "Đã chuyển dữ liệu. Một số tệp cũ còn ở {}.",
                            current.display()
                        ));
                    }
                }
                Err(err) => {
                    state.notice = Some(format!(
                        "Chưa chuyển được dữ liệu. Vẫn dùng thư mục cũ. {err}"
                    ))
                }
            }
        }
        write_json(&settings, &state)?;
        Ok(Self {
            settings,
            location: Mutex::new(state),
            _instance: instance,
        })
    }

    fn snapshot(&self) -> Result<StorageLocation, String> {
        self.location
            .lock()
            .map(|state| state.clone())
            .map_err(|_| "Không đọc được nơi lưu trữ.".to_owned())
    }
}

pub fn root(app: &AppHandle) -> Result<PathBuf, String> {
    app.state::<AppStorage>().snapshot().map(|state| state.root)
}

pub(crate) fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.state::<AppStorage>().settings.parent().map(Path::to_path_buf)
        .ok_or_else(|| "Không tìm thấy cấu hình ứng dụng.".to_owned())
}

pub(crate) fn write_json(path: &Path, value: &impl Serialize) -> Result<(), CoreError> {
    let mut file = tempfile::NamedTempFile::new_in(path.parent().ok_or("Thiếu thư mục dữ liệu.")?)?;
    serde_json::to_writer(&mut file, value)?;
    file.flush()?;
    file.as_file().sync_all()?;
    file.persist(path)?;
    Ok(())
}

pub(crate) fn regular(metadata: &fs::Metadata) -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes() & 0x400 != 0 {
            return false;
        }
    }
    !metadata.file_type().is_symlink() && (metadata.is_file() || metadata.is_dir())
}

fn validate_destination(current: &Path, chosen: &Path) -> Result<PathBuf, CoreError> {
    let chosen = chosen.canonicalize()?;
    if chosen.starts_with(current) || current.starts_with(&chosen) {
        return Err("Hãy chọn một thư mục riêng bên ngoài vị trí hiện tại.".into());
    }
    if !chosen.is_dir() {
        return Err("Nơi lưu trữ cần là thư mục.".into());
    }
    if fs::read_dir(&chosen)?.next().is_none() {
        return Ok(chosen);
    }
    let destination = chosen.join("Novel Studio");
    if destination.exists() {
        return Err("Thư mục Novel Studio tại vị trí này đã tồn tại. Hãy chọn thư mục khác hoặc tạo thư mục trống.".into());
    }
    Ok(destination)
}

fn move_at_startup(current: &Path, next: &Path) -> Result<(), CoreError> {
    if !next.is_absolute() || next.starts_with(current) || current.starts_with(next) {
        return Err("Nơi chuyển dữ liệu không hợp lệ.".into());
    }
    let receipt = next.join(RECEIPT);
    match fs::read(&receipt) {
        Ok(bytes) if serde_json::from_slice::<PathBuf>(&bytes).ok().as_deref() == Some(current) => {
            // The copy was promoted just before the prior process stopped.
            return Ok(());
        }
        Ok(_) => return Err("Thư mục đích thuộc lần chuyển dữ liệu khác.".into()),
        Err(err) if err.kind() == io::ErrorKind::NotFound => (),
        Err(err) => return Err(err.into()),
    }
    if next.exists() && (!next.is_dir() || fs::read_dir(next)?.next().is_some()) {
        return Err("Thư mục đích đã có tệp. Chọn một vị trí khác.".into());
    }
    let parent = next
        .parent()
        .ok_or("Nơi chuyển dữ liệu không có thư mục cha.")?;
    let stage = tempfile::Builder::new()
        .prefix(".novel-studio-move-")
        .tempdir_in(parent)?;
    for name in MANAGED
        .iter()
        .copied()
        .filter(|name| !matches!(*name, "library.lock" | "vbook-reading.lock"))
    {
        let from = current.join(name);
        if from.exists() {
            copy_checked(&from, &stage.path().join(name))?;
        }
    }
    for name in PATH_DOCUMENTS {
        let file = stage.path().join(name);
        if file.is_file() {
            let mut data: serde_json::Value = serde_json::from_reader(File::open(&file)?)?;
            rewrite_paths(&mut data, current, next);
            write_json(&file, &data)?;
        }
    }
    write_json(&stage.path().join(RECEIPT), &current)?;
    if next.exists() {
        fs::remove_dir(next)?;
    }
    fs::rename(stage.path(), next)?;
    Ok(())
}

fn copy_checked(from: &Path, to: &Path) -> Result<(), CoreError> {
    let before = fs::symlink_metadata(from)?;
    if !regular(&before) {
        return Err("Dữ liệu chứa liên kết hoặc tệp đặc biệt. Tệp gốc vẫn được giữ.".into());
    }
    if before.is_dir() {
        fs::create_dir(to)?;
        for entry in fs::read_dir(from)? {
            let entry = entry?;
            let name = entry.file_name();
            // Locks and ephemeral WebView process markers are recreated at launch.
            if matches!(
                name.to_str(),
                Some("lockfile" | "LOCK" | "SingletonLock" | "SingletonCookie" | "SingletonSocket")
            ) {
                continue;
            }
            copy_checked(&entry.path(), &to.join(name))?;
        }
    } else {
        let mut staged = File::create(to)?;
        io::copy(&mut File::open(from)?, &mut staged)?;
        staged.sync_all()?;
        let mut a = BufReader::new(File::open(from)?);
        let mut b = BufReader::new(File::open(to)?);
        let mut left = [0; 32 * 1024];
        let mut right = [0; 32 * 1024];
        let mut remaining = before.len();
        while remaining > 0 {
            let size = remaining.min(left.len() as u64) as usize;
            a.read_exact(&mut left[..size])?;
            b.read_exact(&mut right[..size])?;
            if left[..size] != right[..size] {
                return Err("Không xác minh được bản sao dữ liệu.".into());
            }
            remaining -= size as u64;
        }
        if a.read(&mut left[..1])? != 0 || b.read(&mut right[..1])? != 0 {
            return Err("Tệp thay đổi trong lúc chuyển.".into());
        }
    }
    Ok(())
}

fn relative_data_path(original: &Path, current: &Path) -> Option<PathBuf> {
    if let Ok(path) = original.strip_prefix(current) {
        return Some(path.to_path_buf());
    }
    #[cfg(windows)]
    {
        fn plain(path: &Path) -> String {
            let path = path.to_string_lossy();
            if let Some(unc) = path.strip_prefix(r"\\?\UNC\") {
                format!(r"\\{unc}")
            } else {
                path.strip_prefix(r"\\?\").unwrap_or(&path).to_owned()
            }
        }
        let source = plain(original);
        let base = plain(current);
        let mut source = Path::new(&source).components();
        for component in Path::new(&base).components() {
            if !source
                .next()?
                .as_os_str()
                .to_string_lossy()
                .eq_ignore_ascii_case(&component.as_os_str().to_string_lossy())
            {
                return None;
            }
        }
        Some(source.collect())
    }
    #[cfg(not(windows))]
    None
}

fn rewrite_paths(value: &mut serde_json::Value, current: &Path, next: &Path) {
    if let Some(object) = value.as_object_mut() {
        for (key, value) in object.iter_mut() {
            if matches!(
                key.as_str(),
                "path" | "source_path" | "source_folder" | "output_path" | "folder" | "folder_path"
            ) && let Some(original) = value.as_str()
                && let Some(relative) = relative_data_path(Path::new(original), current)
                && relative
                    .components()
                    .next()
                    .is_some_and(|part| MANAGED.iter().any(|name| part.as_os_str() == *name))
            {
                *value =
                    serde_json::Value::String(next.join(relative).to_string_lossy().into_owned());
                continue;
            }
            rewrite_paths(value, current, next);
        }
    } else if let Some(items) = value.as_array_mut() {
        for value in items {
            rewrite_paths(value, current, next);
        }
    }
}

fn remove_managed(path: &Path) -> io::Result<()> {
    let meta = fs::symlink_metadata(path)?;
    if !regular(&meta) {
        return Err(io::ErrorKind::InvalidData.into());
    }
    if meta.is_dir() {
        fs::remove_dir_all(path)
    } else {
        fs::remove_file(path)
    }
}

#[tauri::command]
pub fn storage_location(app: AppHandle) -> Result<StorageLocation, String> {
    app.state::<AppStorage>().snapshot()
}

#[tauri::command]
pub async fn choose_storage_location(window: Window) -> Result<Option<StorageLocation>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn nơi lưu dữ liệu Novel Studio")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let path = folder.into_path().map_err(|err| err.to_string())?;
        let state = window.state::<AppStorage>();
        let mut current = state
            .location
            .lock()
            .map_err(|_| "Không đọc được nơi lưu trữ.")?;
        let destination =
            validate_destination(&current.root, &path).map_err(|err| err.to_string())?;
        let mut next = current.clone();
        next.pending = Some(destination);
        next.notice = None;
        write_json(&state.settings, &next).map_err(|err| err.to_string())?;
        *current = next.clone();
        Ok(Some(next))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub fn cancel_storage_move(app: AppHandle) -> Result<StorageLocation, String> {
    let state = app.state::<AppStorage>();
    let mut current = state
        .location
        .lock()
        .map_err(|_| "Không đọc được nơi lưu trữ.")?;
    let mut next = current.clone();
    next.pending = None;
    write_json(&state.settings, &next).map_err(|err| err.to_string())?;
    *current = next.clone();
    Ok(next)
}

#[tauri::command]
pub async fn restart_for_storage(app: AppHandle) -> Result<(), String> {
    if storage_location(app.clone())?.pending.is_none() {
        return Err("Chưa chọn nơi lưu trữ mới.".into());
    }
    if crate::vbook_commands::download_active(&app) || crate::upload_runtime::upload_active(&app) {
        return Err("Hãy chờ lượt tải hoặc đăng hiện tại hoàn tất trước khi mở lại.".into());
    }
    #[cfg(windows)]
    {
        let handle = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            crate::shared_browser::save_session_cookies(&handle)
        })
        .await
        .map_err(|err| err.to_string())??;
    }
    app.restart();
}

#[cfg(test)]
mod tests {
    use super::*;
    use novel_studio_core::library::Library;

    #[test]
    fn moves_owned_data_and_rebases_books_but_preserves_original_links() {
        let temp = tempfile::tempdir().unwrap();
        let base = temp.path().canonicalize().unwrap();
        let config = base.join("locator");
        let old = base.join("legacy");
        let default = base.join("Documents").join("Novel Studio");
        let selected = base.join("chosen");
        fs::create_dir_all(old.join("vbook-saved")).unwrap();
        fs::create_dir_all(old.join("vbook-extensions")).unwrap();
        fs::create_dir_all(&selected).unwrap();
        let owned = old.join("vbook-saved").join("Truyện thử.zip");
        let external = base.join("Bản gốc.txt");
        fs::write(&owned, b"managed novel").unwrap();
        fs::write(&external, b"linked novel").unwrap();
        fs::write(old.join("vbook-extensions").join("installed.json"), b"[]").unwrap();
        fs::write(old.join("unrelated.txt"), b"not app data").unwrap();
        let lib = Library::new(old.clone());
        lib.import(vec![owned.clone(), external.clone()]).unwrap();

        let store = AppStorage::open_paths(&config, &old, &default).unwrap();
        let mut state = store.snapshot().unwrap();
        assert_eq!(state.root, old);
        state.pending = Some(validate_destination(&old, &selected).unwrap());
        write_json(&store.settings, &state).unwrap();
        drop(store);
        let moved = AppStorage::open_paths(&config, &old, &default).unwrap();
        let state = moved.snapshot().unwrap();
        assert_eq!(state.root, selected);
        assert_eq!(state.notice, None);
        assert!(state.pending.is_none());
        assert_eq!(
            fs::read(selected.join("vbook-saved").join("Truyện thử.zip")).unwrap(),
            b"managed novel"
        );
        assert!(!old.join("vbook-saved").exists());
        assert_eq!(
            fs::read(old.join("unrelated.txt")).unwrap(),
            b"not app data"
        );
        let entries = Library::new(selected.clone()).storage_paths().unwrap();
        assert!(entries.contains(&selected.join("vbook-saved").join("Truyện thử.zip")));
        assert!(entries.contains(&external));
        assert!(
            selected
                .join("vbook-extensions")
                .join("installed.json")
                .is_file()
        );
    }

    #[test]
    fn a_destination_changed_before_restart_leaves_the_old_data_in_place() {
        let temp = tempfile::tempdir().unwrap();
        let base = temp.path().canonicalize().unwrap();
        let config = base.join("locator");
        let old = base.join("legacy");
        let chosen = base.join("chosen");
        let default = base.join("Documents").join("Novel Studio");
        fs::create_dir_all(&old).unwrap();
        fs::create_dir_all(&chosen).unwrap();
        fs::write(old.join("library.json"), b"old data").unwrap();
        let first = AppStorage::open_paths(&config, &old, &default).unwrap();
        let mut state = first.snapshot().unwrap();
        state.pending = Some(validate_destination(&old, &chosen).unwrap());
        write_json(&first.settings, &state).unwrap();
        fs::write(chosen.join("library.json"), b"keep").unwrap();
        drop(first);
        let state = AppStorage::open_paths(&config, &old, &default)
            .unwrap()
            .snapshot()
            .unwrap();
        assert_eq!(state.root, old);
        assert!(state.notice.is_some());
        assert_eq!(fs::read(old.join("library.json")).unwrap(), b"old data");
        assert_eq!(fs::read(chosen.join("library.json")).unwrap(), b"keep");
    }
}
