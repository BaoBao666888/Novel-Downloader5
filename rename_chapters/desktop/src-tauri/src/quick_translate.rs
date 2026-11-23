use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use novel_studio_core::translate::quick::QuickDictionary;
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
pub struct QuickTranslation(Mutex<Option<(PathBuf, Arc<QuickDictionary>)>>);

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(crate::app_storage::root(app)?.join("translate-workspace/quick-dictionary.json"))
}

fn selected_directory(path: &Path) -> Result<Option<PathBuf>, String> {
    match std::fs::read(path) {
        Ok(bytes) => serde_json::from_slice(&bytes).map_err(|err| err.to_string()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.to_string()),
    }
}

#[tauri::command]
pub fn quick_translate_config(app: AppHandle) -> Result<Option<PathBuf>, String> {
    selected_directory(&settings_path(&app)?)
}

#[tauri::command]
pub async fn choose_quick_translate_directory(
    window: WebviewWindow,
) -> Result<Option<PathBuf>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn thư mục từ điển QT")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let folder = folder.into_path().map_err(|err| err.to_string())?;
        let dictionary = QuickDictionary::load(&folder).map_err(|err| err.to_string())?;
        let app = window.app_handle();
        let path = settings_path(app)?;
        std::fs::create_dir_all(path.parent().ok_or("Thiếu thư mục dữ liệu.")?)
            .map_err(|err| err.to_string())?;
        let state = app.state::<QuickTranslation>();
        let mut cache = state.0.lock().map_err(|err| err.to_string())?;
        crate::app_storage::write_json(&path, &folder).map_err(|err| err.to_string())?;
        *cache = Some((folder.clone(), Arc::new(dictionary)));
        Ok(Some(folder))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn quick_translate_text(app: AppHandle, text: String) -> Result<String, String> {
    if text.len() > 8 * 1024 * 1024 {
        return Err("Chương quá dài để dịch một lần.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<QuickTranslation>();
        let dictionary = {
            let mut cache = state.0.lock().map_err(|err| err.to_string())?;
            let directory = selected_directory(&settings_path(&app)?)?
                .ok_or("Chọn thư mục từ điển QT trong Cài đặt → Đọc truyện.")?;
            match cache.as_ref() {
                Some((folder, dictionary)) if *folder == directory => Arc::clone(dictionary),
                _ => {
                    let dictionary =
                        Arc::new(QuickDictionary::load(&directory).map_err(|err| err.to_string())?);
                    *cache = Some((directory, Arc::clone(&dictionary)));
                    dictionary
                }
            }
        };
        Ok(dictionary.translate(&text))
    })
    .await
    .map_err(|err| err.to_string())?
}
