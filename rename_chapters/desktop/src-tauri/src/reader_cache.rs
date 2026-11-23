use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize, de::DeserializeOwned};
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
    let root = root(app).ok()?;
    let path = root.join(folder).join(&ext.id).join(content_key(&bytes));
    safe_subdir(&root, &path).then_some(path)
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

pub fn save(slot: Option<&Path>, label: &CacheLabel, value: &impl Serialize) {
    if let Some(slot) = slot
        && fs::create_dir_all(slot).is_ok()
        && write_json(&slot.join("label.json"), label).is_ok()
    {
        let _ = write_json(&slot.join("value.json"), value);
    }
}
