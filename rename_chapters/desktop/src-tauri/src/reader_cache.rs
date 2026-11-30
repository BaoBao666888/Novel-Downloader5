use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use base64::{Engine, engine::general_purpose::STANDARD};
use novel_studio_core::vbook::offline::Codec;
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use sha2::{Digest, Sha256};
use tauri::AppHandle;

use novel_studio_core::vbook::model::InstalledExtension;
use novel_studio_core::vbook::package::content_key;

use crate::app_storage::{regular, root, write_json};

pub const CHAPTERS: &str = "vbook-chapters";
pub const IMAGES: &str = "vbook-images";

#[derive(Debug, Serialize, Deserialize)]
pub struct CacheLabel {
    pub source: String,
    #[serde(default)]
    pub book: String,
    #[serde(default)]
    pub book_url: String,
    #[serde(default)]
    pub chapter_url: String,
    pub chapter: String,
    pub page: Option<usize>,
}

pub fn safe_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

pub fn cache_slot(
    app: &AppHandle,
    folder: &str,
    ext: &InstalledExtension,
    data: &impl Serialize,
) -> Option<PathBuf> {
    cache_slot_at(&root(app).ok()?, folder, ext, data)
}

pub(crate) fn cache_slot_at(
    root: &Path,
    folder: &str,
    ext: &InstalledExtension,
    data: &impl Serialize,
) -> Option<PathBuf> {
    if !safe_id(&ext.id)
        || ext.config_schema.get("ignore").and_then(|v| v.as_bool()) == Some(true)
        || ext
            .user_config
            .get("ignore")
            .is_some_and(|v| v.as_bool() == Some(true) || v.as_str() == Some("true"))
    {
        return None;
    }
    let bytes = serde_json::to_vec(&(ext.version, ext.updated_at, data)).ok()?;
    let path = root.join(folder).join(&ext.id).join(content_key(&bytes));
    safe_subdir(root, &path).then_some(path)
}

// Refuse symlinks and junctions in any cache path component.
pub fn safe_subdir(root: &Path, path: &Path) -> bool {
    let Ok(relative) = path.strip_prefix(root) else {
        return false;
    };
    let mut current = root.to_path_buf();
    for component in relative.components() {
        if !matches!(component, std::path::Component::Normal(_)) {
            return false;
        }
        current.push(component);
        match fs::symlink_metadata(&current) {
            Ok(meta) if regular(&meta) && meta.is_dir() => {}
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
            _ => return false,
        }
    }
    true
}

pub fn load<T: DeserializeOwned>(slot: Option<&Path>) -> Option<T> {
    let file = slot?.join("value.json");
    let metadata = fs::symlink_metadata(&file).ok()?;
    if !regular(&metadata) || !metadata.is_file() {
        return None;
    }
    serde_json::from_reader(fs::File::open(file).ok()?).ok()
}

static CACHE_GENERATION: Mutex<u64> = Mutex::new(0);

pub fn generation() -> u64 {
    *CACHE_GENERATION
        .lock()
        .unwrap_or_else(|err| err.into_inner())
}

pub fn purge_book(
    root: &Path,
    extension: &str,
    book_url: &str,
    chapter_urls: &std::collections::HashSet<String>,
    unique_legacy_titles: &std::collections::HashSet<String>,
) -> Result<(), novel_studio_core::CoreError> {
    if !safe_id(extension) || book_url.trim().is_empty() {
        return Err("Địa chỉ hoặc nguồn của truyện không hợp lệ.".into());
    }
    let mut generation = CACHE_GENERATION
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    *generation = generation.wrapping_add(1);
    for folder in [CHAPTERS, IMAGES] {
        let source = root.join(folder).join(extension);
        if !safe_subdir(root, &source) || !source.is_dir() {
            continue;
        }
        for item in fs::read_dir(&source)? {
            let item = item?;
            let path = item.path();
            if !safe_subdir(root, &path) || !path.is_dir() {
                continue;
            }
            let label = path.join("label.json");
            let Ok(metadata) = fs::symlink_metadata(&label) else {
                continue;
            };
            if !regular(&metadata) || !metadata.is_file() || metadata.len() > 64 << 10 {
                continue;
            }
            let Ok(label) = serde_json::from_reader::<_, CacheLabel>(fs::File::open(label)?) else {
                continue;
            };
            if label.book_url == book_url
                || (label.book_url.is_empty()
                    && (chapter_urls.contains(&label.chapter_url)
                        || unique_legacy_titles.contains(&label.book)))
            {
                fs::remove_dir_all(&path)?;
            }
        }
        if fs::read_dir(&source)?.next().is_none() {
            fs::remove_dir(&source)?;
        }
    }
    Ok(())
}

pub fn save(slot: Option<&Path>, label: &CacheLabel, value: &impl Serialize, token: u64) {
    if let Some(slot) = slot {
        let _ = save_checked(slot, label, value, token);
    }
}

pub fn save_checked(
    slot: &Path,
    label: &CacheLabel,
    value: &impl Serialize,
    token: u64,
) -> Result<(), String> {
    let generation = CACHE_GENERATION
        .lock()
        .unwrap_or_else(|err| err.into_inner());
    if *generation != token {
        return Err("Bộ nhớ đệm đã thay đổi. Mở lại video để lưu phụ đề.".into());
    }
    fs::create_dir_all(slot).map_err(|err| err.to_string())?;
    write_json(&slot.join("label.json"), label).map_err(|err| err.to_string())?;
    write_json(&slot.join("value.json"), value).map_err(|err| err.to_string())
}

#[derive(Serialize, Deserialize)]
struct ProtectedCaption {
    subtitle_protected: String,
}

fn caption_identity(slot: &Path) -> Result<[u8; 32], String> {
    let name = slot
        .file_name()
        .and_then(|part| part.to_str())
        .ok_or("Đường dẫn phụ đề không hợp lệ.")?;
    let mut digest = Sha256::new();
    digest.update(b"Novel Studio caption cache v1\0");
    digest.update(name.as_bytes());
    Ok(digest.finalize().into())
}

pub fn save_caption(
    app: &AppHandle,
    slot: &Path,
    label: &CacheLabel,
    value: &impl Serialize,
    token: u64,
) -> Result<(), String> {
    let bytes = serde_json::to_vec(value).map_err(|err| err.to_string())?;
    let codec = crate::offline_codec::RunnerCodec(app);
    let sealed = codec
        .transform(true, &caption_identity(slot)?, &bytes)
        .map_err(|err| err.to_string())?;
    save_checked(
        slot,
        label,
        &ProtectedCaption {
            subtitle_protected: STANDARD.encode(sealed),
        },
        token,
    )
}

pub fn load_caption<T: DeserializeOwned + Serialize>(
    app: &AppHandle,
    slot: &Path,
    token: u64,
) -> Result<Option<T>, String> {
    let file = slot.join("value.json");
    let Some(data) = crate::release_trust::read_small(&file, 32 << 20) else {
        return Ok(None);
    };
    let value: serde_json::Value = serde_json::from_slice(&data).map_err(|err| err.to_string())?;
    if value.get("subtitle_protected").is_some() {
        let value: ProtectedCaption =
            serde_json::from_value(value).map_err(|err| err.to_string())?;
        let bytes = STANDARD
            .decode(value.subtitle_protected)
            .map_err(|err| err.to_string())?;
        let codec = crate::offline_codec::RunnerCodec(app);
        let plain = codec
            .transform(false, &caption_identity(slot)?, &bytes)
            .map_err(|err| err.to_string())?;
        return serde_json::from_slice(&plain)
            .map(Some)
            .map_err(|err| err.to_string());
    }
    let Ok(value) = serde_json::from_value::<T>(value) else {
        return Ok(None);
    };
    let label_path = slot.join("label.json");
    let meta = fs::symlink_metadata(&label_path).map_err(|err| err.to_string())?;
    if !regular(&meta) || !meta.is_file() || meta.len() > 64 << 10 {
        return Err("Nhãn bộ nhớ đệm phụ đề không hợp lệ.".into());
    }
    let label: CacheLabel =
        serde_json::from_reader(fs::File::open(label_path).map_err(|err| err.to_string())?)
            .map_err(|err| err.to_string())?;
    save_caption(app, slot, &label, &value, token)?;
    Ok(Some(value))
}
