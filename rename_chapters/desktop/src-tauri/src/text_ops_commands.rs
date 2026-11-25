use std::path::{Path, PathBuf};
use std::sync::Mutex;

use novel_studio_core::text_encoding::{
    EncodingOption, READ_ENCODINGS, SAVE_ENCODINGS, decode_with_encoding, preview_file_encoding,
    read_text_file_scored,
};
use novel_studio_core::text_ops_state::{
    AutosaveDoc, TextOpsFont, TextOpsState, TextOpsStateStore, autosave_id_for_path,
};
use novel_studio_core::text_tools::{
    self, ChunkSearchResult, ContentTransformResult, EditorSplitResult, FindMatch, FindOptions,
    ReplaceOptions, TocMode,
};
use serde::Serialize;
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;

use crate::app_storage;
use crate::workspace::Workspace;

#[derive(Default)]
pub struct TextOpsLock(Mutex<()>);

#[derive(Serialize)]
pub struct TextOpsStateSnapshot {
    pub state: TextOpsState,
    pub autosave_docs: Vec<AutosaveDoc>,
    pub read_encodings: Vec<EncodingOption>,
    pub save_encodings: Vec<EncodingOption>,
}

#[derive(Serialize)]
pub struct OpenedTextFile {
    pub path: String,
    pub title: String,
    pub content: String,
    pub baseline_content: String,
    pub encoding: String,
    pub save_encoding: String,
    pub score: f64,
    pub needs_picker: bool,
    pub restored_autosave: bool,
    pub autosave_id: String,
    pub state: TextOpsState,
}

#[derive(Serialize)]
pub struct EncodingPreviewResult {
    pub encoding: String,
    pub preview: String,
    pub error: Option<String>,
}

#[derive(Serialize)]
pub struct SaveTextFileResult {
    pub path: String,
    pub title: String,
    pub encoding: String,
    pub backup: Option<String>,
    pub state: TextOpsState,
}

#[derive(Serialize)]
pub struct SplitChunksSaveResult {
    pub output_dir: String,
    pub count: usize,
}

const MAX_EDITOR_FILE_BYTES: u64 = 64 * 1024 * 1024;

fn store_for_app(app: &AppHandle) -> Result<TextOpsStateStore, String> {
    let root = app_storage::root(app)?;
    Ok(TextOpsStateStore::new(root.join("text-ops")))
}

fn current_interpreter(app: &AppHandle) -> Option<PathBuf> {
    let state = app.state::<Mutex<Workspace>>();
    let guard = state.lock().ok()?;
    guard.interpreter()
}

fn path_autosave_id(path: &Path) -> String {
    autosave_id_for_path(path)
}

fn file_title(path: &Path) -> String {
    path.file_name()
        .and_then(|s| s.to_str())
        .map(ToOwned::to_owned)
        .unwrap_or_else(|| path.display().to_string())
}

#[tauri::command]
pub async fn text_ops_get_state(app: AppHandle) -> Result<TextOpsStateSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lock = app.state::<TextOpsLock>();
        let _guard = lock
            .0
            .lock()
            .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
        let store = store_for_app(&app)?;
        Ok(TextOpsStateSnapshot {
            state: store.load(),
            autosave_docs: store.list_autosave_docs(),
            read_encodings: READ_ENCODINGS.to_vec(),
            save_encodings: SAVE_ENCODINGS.to_vec(),
        })
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_choose_files(window: WebviewWindow) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(files) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Mở tệp văn bản")
            .add_filter("Tệp văn bản", &["txt", "md", "log", "csv"])
            .blocking_pick_files()
        else {
            return Ok(Vec::new());
        };
        files
            .into_iter()
            .map(|item| {
                item.into_path()
                    .map(|p| p.display().to_string())
                    .map_err(|err| err.to_string())
            })
            .collect()
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_choose_single_text_file(
    window: WebviewWindow,
    title: Option<String>,
) -> Result<Option<(String, String)>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title(title.as_deref().unwrap_or("Chọn tệp văn bản"))
            .add_filter("Tệp văn bản", &["txt", "md"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|err| err.to_string())?;
        let decoded =
            read_text_file_scored(&path, MAX_EDITOR_FILE_BYTES).map_err(|err| err.to_string())?;
        Ok(Some((path.display().to_string(), decoded.text)))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_open_file(
    app: AppHandle,
    path: String,
    encoding: Option<String>,
) -> Result<OpenedTextFile, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let target = PathBuf::from(path.trim());
        let canonical = target
            .canonicalize()
            .map_err(|err| format!("Không tìm thấy tệp {}: {err}", target.display()))?;
        if !canonical.is_file() {
            return Err("Đường dẫn được chọn không phải tệp thường.".into());
        }
        let path_str = canonical.display().to_string();
        let title = file_title(&canonical);

        let (decoded_text, detected_encoding, score, needs_picker) =
            if let Some(ref forced_enc) = encoding {
                let raw = std::fs::read(&canonical).map_err(|err| err.to_string())?;
                if raw.len() as u64 > MAX_EDITOR_FILE_BYTES {
                    return Err("Tệp vượt quá giới hạn 64 MB.".into());
                }
                let text = decode_with_encoding(&raw, forced_enc).map_err(|err| err.to_string())?;
                (text, forced_enc.clone(), 100.0, false)
            } else {
                let res = read_text_file_scored(&canonical, MAX_EDITOR_FILE_BYTES)
                    .map_err(|err| err.to_string())?;
                (res.text, res.encoding, res.score, res.needs_picker)
            };

        let lock = app.state::<TextOpsLock>();
        let _guard = lock
            .0
            .lock()
            .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
        let store = store_for_app(&app)?;

        let existing_autosave = if encoding.is_none() {
            store.find_autosave_for_path(&path_str)
        } else {
            None
        };

        let updated_state = store
            .record_file(&path_str)
            .map_err(|err| err.to_string())?;

        if let Some(saved) = existing_autosave {
            Ok(OpenedTextFile {
                path: path_str,
                title,
                content: saved.content,
                baseline_content: decoded_text,
                encoding: saved.meta.encoding,
                save_encoding: saved.meta.save_encoding,
                score,
                needs_picker: false,
                restored_autosave: true,
                autosave_id: saved.meta.id,
                state: updated_state,
            })
        } else {
            Ok(OpenedTextFile {
                path: path_str,
                title,
                content: decoded_text.clone(),
                baseline_content: decoded_text,
                encoding: detected_encoding,
                save_encoding: "utf-8".to_owned(),
                score,
                needs_picker,
                restored_autosave: false,
                autosave_id: path_autosave_id(&canonical),
                state: updated_state,
            })
        }
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_preview_encoding(
    path: String,
    encoding: String,
) -> Result<EncodingPreviewResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let target = PathBuf::from(path.trim());
        match preview_file_encoding(&target, &encoding, 20_000) {
            Ok(preview) => Ok(EncodingPreviewResult {
                encoding,
                preview,
                error: None,
            }),
            Err(err) => Ok(EncodingPreviewResult {
                encoding,
                preview: String::new(),
                error: Some(err.to_string()),
            }),
        }
    })
    .await
    .map_err(|err| err.to_string())?
}

fn save_to_path(
    app: &AppHandle,
    target: &Path,
    content: &str,
    encoding: &str,
    create_backup: bool,
    old_autosave_id: Option<&str>,
) -> Result<SaveTextFileResult, String> {
    let backup = text_tools::save_text_atomic(target, content, encoding, create_backup)
        .map_err(|err| err.to_string())?;
    let canonical = target
        .canonicalize()
        .unwrap_or_else(|_| target.to_path_buf());
    let path_str = canonical.display().to_string();
    let title = file_title(&canonical);

    let lock = app.state::<TextOpsLock>();
    let _guard = lock
        .0
        .lock()
        .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
    let store = store_for_app(app)?;
    if let Some(old_id) = old_autosave_id {
        let _ = store.remove_autosave(old_id);
    }
    let _ = store.remove_autosave(&path_autosave_id(&canonical));
    let state = store
        .record_file(&path_str)
        .map_err(|err| err.to_string())?;
    Ok(SaveTextFileResult {
        path: path_str,
        title,
        encoding: encoding.to_owned(),
        backup: backup.map(|p| p.display().to_string()),
        state,
    })
}

#[tauri::command]
pub async fn text_ops_save_file(
    app: AppHandle,
    path: String,
    content: String,
    encoding: String,
    create_backup: bool,
    autosave_id: Option<String>,
) -> Result<SaveTextFileResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let target = PathBuf::from(path.trim());
        save_to_path(
            &app,
            &target,
            &content,
            &encoding,
            create_backup,
            autosave_id.as_deref(),
        )
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_save_file_as(
    window: WebviewWindow,
    default_name: String,
    content: String,
    encoding: String,
    autosave_id: Option<String>,
) -> Result<Option<SaveTextFileResult>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let file_name = if default_name.trim().is_empty() {
            "untitled.txt"
        } else {
            default_name.trim()
        };
        let Some(chosen) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Lưu tệp văn bản như")
            .set_file_name(file_name)
            .add_filter("Tệp văn bản", &["txt"])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let target = chosen.into_path().map_err(|err| err.to_string())?;
        save_to_path(
            window.app_handle(),
            &target,
            &content,
            &encoding,
            false,
            autosave_id.as_deref(),
        )
        .map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn text_ops_save_autosave(
    app: AppHandle,
    id: String,
    path: String,
    title: String,
    encoding: String,
    save_encoding: String,
    content: String,
    modified: bool,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lock = app.state::<TextOpsLock>();
        let _guard = lock
            .0
            .lock()
            .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
        let store = store_for_app(&app)?;
        store
            .save_autosave(
                &id,
                &path,
                &title,
                &encoding,
                &save_encoding,
                &content,
                modified,
            )
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_remove_autosave(app: AppHandle, id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lock = app.state::<TextOpsLock>();
        let _guard = lock
            .0
            .lock()
            .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
        let store = store_for_app(&app)?;
        store.remove_autosave(&id).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_remove_history_files(
    app: AppHandle,
    paths: Vec<String>,
) -> Result<TextOpsState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lock = app.state::<TextOpsLock>();
        let _guard = lock
            .0
            .lock()
            .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
        let store = store_for_app(&app)?;
        store.remove_files(&paths).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_add_history(
    app: AppHandle,
    key: String,
    value: String,
) -> Result<TextOpsState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lock = app.state::<TextOpsLock>();
        let _guard = lock
            .0
            .lock()
            .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
        let store = store_for_app(&app)?;
        store
            .add_history(&key, &value)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_toggle_pin(
    app: AppHandle,
    pin_key: String,
    value: String,
) -> Result<TextOpsState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lock = app.state::<TextOpsLock>();
        let _guard = lock
            .0
            .lock()
            .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
        let store = store_for_app(&app)?;
        store
            .toggle_pin(&pin_key, &value)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_update_prefs(
    app: AppHandle,
    font: Option<TextOpsFont>,
    toolbar_visible: Option<bool>,
    word_wrap: Option<bool>,
) -> Result<TextOpsState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let lock = app.state::<TextOpsLock>();
        let _guard = lock
            .0
            .lock()
            .map_err(|_| "Không thể truy cập trạng thái Xử lý văn bản.".to_owned())?;
        let store = store_for_app(&app)?;
        store
            .update_prefs(font, toolbar_visible, word_wrap)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_find_in_content(
    app: AppHandle,
    content: String,
    options: FindOptions,
) -> Result<FindMatch, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let interpreter = current_interpreter(&app);
        text_tools::find_in_content(&content, &options, interpreter.as_deref())
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_replace_in_content(
    app: AppHandle,
    content: String,
    options: ReplaceOptions,
    limit: Option<usize>,
) -> Result<ContentTransformResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let interpreter = current_interpreter(&app);
        text_tools::replace_in_content(&content, &options, limit, interpreter.as_deref())
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_renumber_in_content(
    app: AppHandle,
    content: String,
    find_regex: String,
    replace_format: String,
    start_num: i64,
) -> Result<ContentTransformResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let interpreter = current_interpreter(&app);
        text_tools::renumber_in_content(
            &content,
            &find_regex,
            &replace_format,
            start_num,
            interpreter.as_deref(),
        )
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_apply_toc_in_content(
    app: AppHandle,
    main_content: String,
    toc_content: String,
    toc_regex: String,
    main_regex: String,
    mode: TocMode,
) -> Result<ContentTransformResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let interpreter = current_interpreter(&app);
        text_tools::apply_toc_in_content(
            &main_content,
            &toc_content,
            &toc_regex,
            &main_regex,
            mode,
            interpreter.as_deref(),
        )
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_split_in_content(
    app: AppHandle,
    content: String,
    regex: String,
    position: String,
    name_format: String,
) -> Result<EditorSplitResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let interpreter = current_interpreter(&app);
        text_tools::split_in_content(
            &content,
            &regex,
            &position,
            &name_format,
            interpreter.as_deref(),
        )
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_search_split_chunks(
    app: AppHandle,
    chunks: Vec<String>,
    query: String,
    use_regex: bool,
) -> Result<ChunkSearchResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let interpreter = current_interpreter(&app);
        text_tools::search_split_chunks(&chunks, &query, use_regex, interpreter.as_deref())
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_choose_split_dir(window: WebviewWindow) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn thư mục lưu các phần chia")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let path = folder.into_path().map_err(|err| err.to_string())?;
        Ok(Some(path.display().to_string()))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn text_ops_execute_split_chunks(
    base_path: Option<String>,
    output_dir: Option<String>,
    chunks: Vec<(String, String)>,
    overwrite: bool,
) -> Result<SplitChunksSaveResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let resolved_dir = if let Some(dir) = output_dir.filter(|s| !s.trim().is_empty()) {
            PathBuf::from(dir.trim())
        } else if let Some(base) = base_path.filter(|s| !s.trim().is_empty()) {
            let p = PathBuf::from(base.trim());
            let parent = p.parent().unwrap_or_else(|| Path::new("."));
            let stem = p
                .file_stem()
                .and_then(|s| s.to_str())
                .filter(|s| !s.is_empty())
                .unwrap_or("split");
            parent.join(format!("{stem}_split"))
        } else {
            return Err("Hãy chọn thư mục lưu các phần chia.".into());
        };
        let count = text_tools::write_split_chunks(&resolved_dir, &chunks, overwrite)
            .map_err(|err| err.to_string())?;
        Ok(SplitChunksSaveResult {
            output_dir: resolved_dir.display().to_string(),
            count,
        })
    })
    .await
    .map_err(|err| err.to_string())?
}
