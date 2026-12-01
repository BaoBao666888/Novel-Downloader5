#![cfg_attr(all(windows, not(test)), windows_subsystem = "windows")]

use std::sync::{Mutex, MutexGuard};

use novel_studio_core::{
    archive, credit, first_line, merge, rename, rename_apply, split, text_tools,
};
use tauri::{Manager, Window};
use tauri_plugin_dialog::DialogExt;

use workspace::{
    ArchivePreview, CombinedRenameOutcome, CreditPreview, CreditResult, LinePreview, LineResult,
    MergePreview, Preview, SplitOptions, SplitPreview, SplitSelection, TextPreview, TextResult,
    Workspace,
};

mod ocr;
mod studio_fonts;
mod app_storage;
mod app_update;
#[cfg(windows)]
mod cover_image;
mod legacy_recovery;
mod library_commands;
mod offline_tts;
mod offline_asr;
mod offline_codec;
mod caption_edits;
mod caption_translation;
#[cfg(all(windows, target_arch = "x86_64"))]
mod caption_audio;
mod quick_translate;
mod reader_ai;
mod reader_cache;
mod reader_access;
mod reader_cleanup;
mod chapter_visits;
mod reader_edits;
mod reader_export;
mod reader_web;
mod release_trust;
#[cfg(all(windows, target_arch = "x86_64"))]
mod sealed_runner;
mod secret_store;
mod shared_browser;
mod storage_inventory;
mod text_ops_commands;
mod translate_commands;
mod upload_commands;
mod upload_runtime;
mod vbook_browser;
mod vbook_commands;
mod ffmpeg_download;
mod media_compat;
mod vbook_media;
mod vbook_queue;
mod wikidich;
mod windows_runtime;
mod winhttp_transport;
mod workspace;

fn state<'a>(
    app: &'a tauri::State<'_, Mutex<Workspace>>,
) -> Result<MutexGuard<'a, Workspace>, String> {
    app.lock()
        .map_err(|_| "Phiên làm việc đang lỗi. Hãy mở lại Novel Studio.".into())
}

#[tauri::command]
async fn choose_folder(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn thư mục chứa các chương")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let folder = folder.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select(folder).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_python(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let picker = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn chương trình Python 3");
        #[cfg(windows)]
        let picker = picker.add_filter("Python executable", &["exe"]);
        let Some(executable) = picker.blocking_pick_file() else {
            return Ok(None);
        };
        let executable = executable.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_interpreter(executable).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn preview_rename(
    app: tauri::AppHandle,
    options: rename::Options,
) -> Result<Preview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.preview(options)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn apply_rename(
    app: tauri::AppHandle,
    revision: u32,
    selection: Vec<String>,
) -> Result<rename_apply::Outcome, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.apply(revision, selection)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn apply_rename_with_first_line(
    app: tauri::AppHandle,
    scan_revision: u32,
    rename_selection: Vec<String>,
    line_revision: Option<u32>,
) -> Result<CombinedRenameOutcome, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.apply_rename_with_first_line(
            scan_revision,
            rename_selection,
            line_revision,
        )
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn preview_first_line(
    app: tauri::AppHandle,
    scan_revision: u32,
    edits: Vec<first_line::Edit>,
) -> Result<LinePreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.preview_lines(scan_revision, edits)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn apply_first_line(app: tauri::AppHandle, revision: u32) -> Result<LineResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.apply_lines(revision)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn undo_first_line(app: tauri::AppHandle, revision: u32) -> Result<LineResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.undo_lines(revision)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_split_file(window: Window) -> Result<Option<SplitSelection>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn sách để chia chương")
            .add_filter("Sách và tài liệu", novel_studio_core::library::BOOK_EXTENSIONS)
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let file = file.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_split_file(file).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn split_library_source(app: tauri::AppHandle, id: u32) -> Result<SplitSelection, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = translate_commands::library_workspace_dir(&app)?;
        let source = novel_studio_core::library::Library::new(root).lookup_path(id).map_err(|err| err.to_string())?;
        state(&app.state::<Mutex<Workspace>>())?.select_split_file(source)
    }).await.map_err(|err| err.to_string())?
}

#[tauri::command]
async fn select_split_source(app: tauri::AppHandle, path: std::path::PathBuf) -> Result<SplitSelection, String> {
    tauri::async_runtime::spawn_blocking(move || state(&app.state::<Mutex<Workspace>>())?.select_split_file(path))
        .await.map_err(|err| err.to_string())?
}

#[tauri::command]
async fn add_split_to_library(app: tauri::AppHandle, revision: u32, preface_mode: split::PrefaceMode, title: String,
    profile: novel_studio_core::library::BookProfile, replace_id: Option<u32>) -> Result<u32, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if title.trim().is_empty() {
            return Err("Tên sách không được để trống.".into());
        }
        let root = translate_commands::library_workspace_dir(&app)?;
        let managed = root.join("vbook-saved");
        if !reader_cache::safe_subdir(&root, &managed) {
            return Err("Thư mục lưu sách không hợp lệ.".into());
        }
        let (file, source) = state(&app.state::<Mutex<Workspace>>())?.split_library_zip(revision, &managed, preface_mode)?;
        let library = novel_studio_core::library::Library::new(root.clone());
        if let Some(id) = replace_id {
            let previous = match library.replace_split_book(id, &source, &file, title, profile) {
                Ok(path) => path,
                Err(error) => { let _ = std::fs::remove_file(file); return Err(error.to_string()); }
            };
            if std::fs::symlink_metadata(&previous).is_ok_and(|info| info.is_file() && app_storage::regular(&info))
                && let Ok(paths) = library.storage_paths()
                && !paths.iter().any(|path| path == &previous)
                && managed.canonicalize().ok().as_deref() == previous.parent()
            {
                let _ = std::fs::remove_file(previous);
            }
            let _ = reader_edits::purge(&root, &reader_edits::local_folder(&root, id));
            if let Ok(mut cache) = app.state::<Mutex<novel_studio_core::library::ReadCache>>().lock() { cache.invalidate(id); }
            return Ok(id);
        }
        let result = library
            .import_reviewed(vec![novel_studio_core::library::ReviewedBook { path: file.clone(), title, profile, edit_on_open: false }], None)
            .map_err(|err| err.to_string());
        match result {
            Ok(import) => import.ids.first().copied().ok_or("Không tìm thấy sách vừa lưu.".into()),
            Err(error) => { let _ = std::fs::remove_file(file); Err(error) }
        }
    }).await.map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_split_output_dir(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn thư mục xuất các chương đã chia")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let folder = folder.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_split_output_dir(folder).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
fn validate_split_patterns(patterns: String) -> Result<(), String> {
    novel_studio_core::reader_txt::validate_custom_headings(&patterns).map_err(|err| err.to_string())
}

#[tauri::command]
async fn preview_split(
    app: tauri::AppHandle,
    options: SplitOptions,
) -> Result<SplitPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.preview_split(options)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn refresh_split_view(
    app: tauri::AppHandle,
    revision: u32,
    preface_mode: split::PrefaceMode,
    name_format: String,
) -> Result<SplitPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.refresh_split_view(revision, preface_mode, name_format)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn nudge_split_boundary(
    app: tauri::AppHandle,
    revision: u32,
    boundary_index: usize,
    line_delta: isize,
    preface_mode: split::PrefaceMode,
    name_format: String,
) -> Result<SplitPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.nudge_split_boundary(
            revision,
            boundary_index,
            line_delta,
            preface_mode,
            name_format,
        )
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn merge_split_boundary(
    app: tauri::AppHandle,
    revision: u32,
    boundary_index: usize,
    preface_mode: split::PrefaceMode,
    name_format: String,
) -> Result<SplitPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.merge_split_boundary(revision, boundary_index, preface_mode, name_format)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn rename_split_boundary(
    app: tauri::AppHandle,
    revision: u32,
    boundary_index: usize,
    title: String,
    preface_mode: split::PrefaceMode,
    name_format: String,
) -> Result<SplitPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.rename_split_boundary(
            revision,
            boundary_index,
            title,
            preface_mode,
            name_format,
        )
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn add_split_boundary(
    app: tauri::AppHandle,
    revision: u32,
    start_byte: usize,
    title: Option<String>,
    preface_mode: split::PrefaceMode,
    name_format: String,
) -> Result<SplitPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.add_split_boundary(
            revision,
            start_byte,
            title,
            preface_mode,
            name_format,
        )
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn undo_split(
    app: tauri::AppHandle,
    revision: u32,
    preface_mode: split::PrefaceMode,
    name_format: String,
) -> Result<SplitPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.undo_split(revision, preface_mode, name_format)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn redo_split(
    app: tauri::AppHandle,
    revision: u32,
    preface_mode: split::PrefaceMode,
    name_format: String,
) -> Result<SplitPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.redo_split(revision, preface_mode, name_format)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn search_split_text(
    app: tauri::AppHandle,
    revision: u32,
    query: String,
) -> Result<Vec<split::SearchHit>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.search_split_text(revision, query)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn apply_split(
    app: tauri::AppHandle,
    revision: u32,
    preface_mode: split::PrefaceMode,
    name_format: String,
    overwrite: bool,
) -> Result<split::SplitOutcome, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.apply_split(revision, preface_mode, name_format, overwrite)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_text_file(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn tệp truyện chính (.txt)")
            .add_filter("Text file", &["txt"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let file = file.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_text_file(file).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_toc_file(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn tệp mục lục (.txt)")
            .add_filter("Text file", &["txt"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let file = file.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_toc_file(file).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn preview_renumber(
    app: tauri::AppHandle,
    find_regex: String,
    replace_format: String,
    start_num: i64,
) -> Result<TextPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.preview_renumber(find_regex, replace_format, start_num)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn preview_apply_toc(
    app: tauri::AppHandle,
    toc_regex: String,
    main_regex: String,
    mode: text_tools::TocMode,
    toc_content: Option<String>,
) -> Result<TextPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.preview_apply_toc(toc_regex, main_regex, mode, toc_content)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn preview_replace(
    app: tauri::AppHandle,
    options: text_tools::ReplaceOptions,
) -> Result<TextPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.preview_replace(options)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn apply_text_edit(
    app: tauri::AppHandle,
    revision: u32,
    selected_indices: Option<Vec<usize>>,
) -> Result<TextResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.apply_text_edit(revision, selected_indices)
    })
    .await
    .map_err(|err| err.to_string())?
}

async fn run_credit<T: Send + 'static>(
    app: tauri::AppHandle,
    action: impl FnOnce(&mut Workspace) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        let mut guard = state(&workspace)?;
        action(&mut guard)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_credit_folder(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn thư mục để thêm credit")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let folder = folder.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_credit_folder(folder).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn preview_credit(
    app: tauri::AppHandle,
    options: credit::Options,
) -> Result<CreditPreview, String> {
    run_credit(app, move |workspace| workspace.preview_credit(options)).await
}

#[tauri::command]
async fn sample_credit(
    app: tauri::AppHandle,
    revision: u32,
    name: String,
) -> Result<credit::Sample, String> {
    run_credit(app, move |workspace| {
        workspace.sample_credit(revision, &name)
    })
    .await
}

#[tauri::command]
async fn save_credit(
    app: tauri::AppHandle,
    revision: u32,
    selection: Vec<String>,
) -> Result<CreditResult, String> {
    run_credit(app, move |workspace| {
        workspace.save_credit(revision, selection)
    })
    .await
}

#[tauri::command]
async fn undo_credit(app: tauri::AppHandle) -> Result<CreditResult, String> {
    run_credit(app, Workspace::undo_credit).await
}

#[tauri::command]
async fn undo_text_edit(app: tauri::AppHandle, revision: u32) -> Result<TextResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.undo_text_edit(revision)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_archive_file(window: Window) -> Result<Option<SplitSelection>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn tệp nén .zip cần xem trước hoặc giải nén")
            .add_filter("ZIP archive", &["zip"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let file = file.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_archive_file(file).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_archive_output_dir(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn thư mục đích để giải nén")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let folder = folder.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?
            .select_archive_output_dir(folder)
            .map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn inspect_archive(app: tauri::AppHandle) -> Result<ArchivePreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.inspect_archive()
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn preview_archive_entry(
    app: tauri::AppHandle,
    revision: u32,
    entry_index: usize,
) -> Result<archive::EntryPreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.preview_archive_entry(revision, entry_index)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn extract_archive(
    app: tauri::AppHandle,
    revision: u32,
    indices: Vec<usize>,
    overwrite: bool,
) -> Result<archive::ExtractOutcome, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.extract_archive(revision, indices, overwrite)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_merge_folder(window: Window) -> Result<Option<MergePreview>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(folder) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn thư mục chứa các tệp .txt cần ghép")
            .blocking_pick_folder()
        else {
            return Ok(None);
        };
        let folder = folder.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_merge_folder(folder).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn choose_merge_output(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn tệp .txt đầu ra sau khi ghép")
            .add_filter("Text file", &["txt"])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let file = file.into_path().map_err(|err| err.to_string())?;
        let workspace = window.state::<Mutex<Workspace>>();
        state(&workspace)?.select_merge_output(file).map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn refresh_merge(app: tauri::AppHandle) -> Result<MergePreview, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.refresh_merge()
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
async fn apply_merge(
    app: tauri::AppHandle,
    revision: u32,
    options: merge::MergeOptions,
) -> Result<merge::MergeOutcome, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let workspace = app.state::<Mutex<Workspace>>();
        state(&workspace)?.apply_merge(revision, options)
    })
    .await
    .map_err(|err| err.to_string())?
}

fn main() {
    #[cfg(windows)]
    if let Some(code) = caption_translation::worker() {
        std::process::exit(code);
    }
    #[cfg(all(windows, target_arch = "x86_64"))]
    if let Some(code) = caption_audio::worker() {
        std::process::exit(code);
    }
    #[cfg(all(windows, target_arch = "x86_64"))]
    if let Some(code) = offline_tts::asr::run_worker() {
        std::process::exit(code);
    }
    #[cfg(all(windows, target_arch = "x86_64"))]
    if let Some(code) = offline_tts::run_worker() {
        std::process::exit(code);
    }
    #[cfg(windows)]
    if !windows_runtime::prepare_webview2() {
        return;
    }

    tauri::Builder::default()
        .on_window_event(|_window, _event| {
            #[cfg(windows)]
            if let tauri::WindowEvent::CloseRequested { api, .. } = _event {
                shared_browser::before_close(_window, api);
            }
        })
        .manage(reader_access::ReaderAccess::default())
        .manage(app_update::AppUpdate::default())
        .manage(vbook_browser::PlayerPages::default())
        .register_uri_scheme_protocol("studio-player", vbook_browser::serve_player_page)
        .manage(vbook_media::TrackMedia::default())
        .manage(media_compat::MediaCompatibility::default())
        .manage(offline_asr::CaptionSessions::default())
        .manage(offline_codec::OfflineCodecState::default())
        .register_asynchronous_uri_scheme_protocol("studio-media", vbook_media::handle)
        .setup(|app| {
            app.manage(
                app_storage::AppStorage::open(app.handle())
                    .map_err(|err| std::io::Error::other(err.to_string()))?,
            );
            app.manage(release_trust::ReleaseTrust::load(app.handle()));
            vbook_commands::install_bundled_extensions(app.handle())
                .map_err(std::io::Error::other)?;
            let bundled = app
                .path()
                .resolve(
                    "runtime/python/python.exe",
                    tauri::path::BaseDirectory::Resource,
                )
                .ok()
                .filter(|path| cfg!(windows) && path.is_file() && app.state::<release_trust::ReleaseTrust>().python(path));
            app.manage(Mutex::new(Workspace::with_interpreter(bundled)));
            app.manage(Mutex::new(novel_studio_core::library::ReadCache::default()));
            app.manage(upload_runtime::UploadRuntime::default());
            app.manage(reader_web::ReaderWeb::default());
            app.manage(wikidich::works::WikiWorksRuntime::default());
            app.manage(shared_browser::SharedBrowserState::default());
            app.manage(vbook_commands::VBookDownloadState::default());
            let vbook_queue = vbook_queue::VBookQueue::default();
            let _ = vbook_queue.load_from_app(app.handle());
            app.manage(vbook_queue);
            app.manage(quick_translate::QuickTranslation::default());
            app.manage(text_ops_commands::TextOpsLock::default());
            let bridge_state = vbook_browser::VBookBrowserBridgeState::default();
            let _ = bridge_state.init(app.handle().clone());
            app.manage(bridge_state);
            upload_runtime::spawn_scheduler_loop(
                app.handle().clone(),
                upload_commands::upload_workspace_dir,
            );
            if let Some(window) = app
                .config()
                .app
                .windows
                .iter()
                .find(|window| window.label == "main")
            {
                tauri::WebviewWindowBuilder::from_config(app, window)?
                    .data_directory(app_storage::root(app.handle()).map_err(std::io::Error::other)?)
                    .build()?;
            }
            Ok(())
        })
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            ocr::ocr_models,
            ocr::ocr_model_change,
            ocr::native::ocr_job_start,
            ocr::native::ocr_recognize_strip,
            ocr::native::ocr_job_stop,
            studio_fonts::studio_system_fonts,
            app_storage::storage_location,
            storage_inventory::reader_storage_inventory,
            storage_inventory::delete_reader_storage,
            app_storage::choose_storage_location,
            app_storage::cancel_storage_move,
            app_storage::restart_for_storage,
            choose_folder,
            choose_python,
            preview_rename,
            apply_rename,
            apply_rename_with_first_line,
            preview_first_line,
            apply_first_line,
            undo_first_line,
            choose_split_file,
            split_library_source,
            select_split_source,
            add_split_to_library,
            choose_split_output_dir,
            validate_split_patterns,
            preview_split,
            refresh_split_view,
            nudge_split_boundary,
            merge_split_boundary,
            rename_split_boundary,
            add_split_boundary,
            undo_split,
            redo_split,
            search_split_text,
            apply_split,
            choose_text_file,
            choose_toc_file,
            preview_renumber,
            preview_apply_toc,
            preview_replace,
            apply_text_edit,
            undo_text_edit,
            text_ops_commands::text_ops_get_state,
            text_ops_commands::text_ops_choose_files,
            text_ops_commands::text_ops_choose_single_text_file,
            text_ops_commands::text_ops_open_file,
            text_ops_commands::text_ops_preview_encoding,
            text_ops_commands::text_ops_save_file,
            text_ops_commands::text_ops_save_file_as,
            text_ops_commands::text_ops_save_autosave,
            text_ops_commands::text_ops_remove_autosave,
            text_ops_commands::text_ops_remove_history_files,
            text_ops_commands::text_ops_add_history,
            text_ops_commands::text_ops_toggle_pin,
            text_ops_commands::text_ops_update_prefs,
            text_ops_commands::text_ops_find_in_content,
            text_ops_commands::text_ops_replace_in_content,
            text_ops_commands::text_ops_renumber_in_content,
            text_ops_commands::text_ops_apply_toc_in_content,
            text_ops_commands::text_ops_split_in_content,
            text_ops_commands::text_ops_search_split_chunks,
            text_ops_commands::text_ops_choose_split_dir,
            text_ops_commands::text_ops_execute_split_chunks,
            choose_credit_folder,
            preview_credit,
            sample_credit,
            save_credit,
            undo_credit,
            choose_archive_file,
            choose_archive_output_dir,
            inspect_archive,
            preview_archive_entry,
            extract_archive,
            reader_web::reader_web_status,
            reader_web::start_reader_web,
            reader_web::stop_reader_web,
            library_commands::list_library,
            library_commands::library_overview,
            library_commands::library_save_profile,
            library_commands::library_export_file,
            library_commands::library_cover,
            library_commands::choose_library_cover,
            library_commands::import_library,
            library_commands::pick_library_import,
            library_commands::import_library_review,
            library_commands::library_import_metadata,
            library_commands::inspect_library_import,
            library_commands::library_book_language,
            library_commands::import_library_paths,
            library_commands::remove_library,
            library_commands::library_delete_book,
            library_commands::read_library,
            library_commands::list_library_chapters,
            library_commands::read_library_chapter,
            library_commands::write_library_chapter_edit,
            reader_edits::read_vbook_chapter_edit,
            reader_edits::write_vbook_chapter_edit,
            reader_cleanup::clean_reader_text,
            chapter_visits::video_position,
            chapter_visits::record_chapter_visit,
            chapter_visits::touch_chapter_visit,
            chapter_visits::chapter_visits,
            chapter_visits::toc_source_text,
            chapter_visits::latest_chapter_visits,
            reader_cleanup::get_reader_cleanup,
            reader_cleanup::update_reader_cleanup,
            library_commands::library_stats,
            library_commands::save_library_progress,
            library_commands::list_library_bookmarks,
            library_commands::add_library_bookmark,
            library_commands::remove_library_bookmark,
            library_commands::update_library_notes,
            wikidich::browser::list_wiki_profiles,
            wikidich::browser::open_wiki,
            wikidich::browser::import_wiki_cookie_from_browser,
            wikidich::works::load_wiki_works,
            legacy_recovery::pick_legacy_studio_folder,
            legacy_recovery::inspect_legacy_studio_folder,
            legacy_recovery::restore_legacy_studio_folder,
            wikidich::works::sync_wiki_works,
            wikidich::works::cancel_wiki_sync,
            wikidich::works::run_wiki_detail_batch,
            wikidich::works::apply_wiki_checked_count,
            wikidich::works::discard_wiki_detail_batch,
            wikidich::works::remove_local_wiki_works,
            wikidich::works::update_wiki_book_meta,
            wikidich::works::refresh_wiki_book_detail,
            wikidich::works::list_wiki_chapters,
            wikidich::works::preview_wiki_chapter,
            wikidich::works::compare_wiki_chapter_titles,
            wikidich::works::load_wiki_chapter_edit,
            wikidich::works::save_wiki_chapter_edit,
            wikidich::works::save_wiki_chapter_batch,
            wikidich::works::check_wiki_chapter_batch,
            wikidich::works::list_wiki_chapter_drafts,
            wikidich::works::store_wiki_chapter_draft,
            wikidich::works::remove_wiki_chapter_drafts,
            wikidich::works::export_wiki_chapter_drafts,
            wikidich::works::import_wiki_chapter_drafts,
            shared_browser::shared_browser_state,
            shared_browser::shared_browser_checkpoint,
            shared_browser::shared_browser_set_viewport,
            shared_browser::shared_browser_open,
            shared_browser::shared_browser_focus_tab,
            shared_browser::shared_browser_close_tab,
            shared_browser::shared_browser_navigate,
            shared_browser::shared_browser_action,
            shared_browser::shared_browser_set_zoom,
            shared_browser::shared_browser_find,
            shared_browser::shared_browser_set_mobile,
            shared_browser::shared_browser_translate_tab,
            shared_browser::shared_browser_translate_page,
            shared_browser::shared_browser_set_prefs,
            shared_browser::shared_browser_suggest,
            shared_browser::shared_browser_add_bookmark,
            shared_browser::shared_browser_remove_bookmark,
            shared_browser::shared_browser_delete_history_entry,
            shared_browser::shared_browser_clear_history,
            shared_browser::shared_browser_clear_cache,
            shared_browser::shared_browser_clear_searches,
            shared_browser::shared_search_history,
            shared_browser::shared_browser_clear_saved,
            shared_browser::shared_browser_restore_session,
            shared_browser::shared_browser_clear_browsing_data,
            quick_translate::quick_translate_config,
            quick_translate::choose_quick_translate_file,
            quick_translate::quick_translate_clear_file,
            quick_translate::quick_translate_restore_default,
            quick_translate::quick_translate_export,
            quick_translate::quick_translate_options,
            quick_translate::quick_translate_entries,
            quick_translate::quick_translate_edit,
            quick_translate::quick_translate_text,
            quick_translate::quick_translate_batch,
            quick_translate::quick_selection_match,
            quick_translate::quick_term_meanings,
            quick_translate::quick_translate_authors,
            translate_commands::get_translate_server_config,
            translate_commands::save_translate_server_config,
            translate_commands::get_reader_name_sets,
            translate_commands::save_reader_name_sets,
            translate_commands::update_reader_name_entry,
            translate_commands::import_reader_name_set_text,
            translate_commands::export_reader_name_set_text,
            translate_commands::list_reader_name_history,
            translate_commands::get_reader_book_vp_set,
            translate_commands::update_reader_book_vp_entry,
            translate_commands::get_reader_global_dicts,
            translate_commands::save_reader_global_dicts,
            translate_commands::translate_library_chapter,
            translate_commands::map_reader_selection_to_name,
            translate_commands::map_reader_selection_to_source,
            translate_commands::suggest_reader_name,
            translate_commands::get_reader_translation_cache_stats,
            translate_commands::reload_reader_chapter_translation,
            translate_commands::clear_reader_translation_cache,
            translate_commands::translate_free_text,
            translate_commands::edit_reader_dich_ngay_name,
            translate_commands::dich_ngay_selection_match,
            translate_commands::dich_ngay_name_suggestions,
            translate_commands::pick_and_read_translate_text_file,
            translate_commands::export_translated_text_file,
            upload_commands::list_upload_workspace,
            upload_commands::choose_upload_folder,
            upload_commands::scan_upload_folder,
            upload_commands::create_upload_job,
            upload_commands::schedule_upload_job,
            upload_commands::link_upload_job,
            upload_commands::cancel_upload_schedule,
            upload_commands::delete_upload_job,
            upload_commands::preview_upload_job_recovery,
            upload_commands::export_upload_job_recovery,
            upload_commands::pick_upload_backup_zip,
            upload_commands::restore_upload_backup_zip,
            upload_commands::cleanup_upload_storage,
            upload_commands::get_upload_session_status,
            upload_commands::save_upload_session_cookie,
            upload_commands::clear_upload_session_cookie,
            upload_commands::check_upload_session,
            upload_commands::get_upload_runtime_status,
            upload_commands::set_upload_auto_schedule,
            upload_commands::start_upload_job_now,
            upload_commands::stop_active_upload,
            upload_commands::verify_upload_job_now,
            upload_commands::run_due_upload_verifications,
            vbook_commands::vbook_get_reading,
            vbook_commands::vbook_record_reading,
            vbook_commands::vbook_save_reading,
            vbook_commands::vbook_read_saved_manifest,
            vbook_commands::vbook_refresh_saved_manifest,
            vbook_commands::vbook_save_reading_scroll,
            vbook_commands::vbook_edit_saved,
            vbook_commands::vbook_remove_reading,
            vbook_commands::vbook_import_reading,
            vbook_commands::vbook_get_snapshot,
            vbook_commands::vbook_add_repo,
            vbook_commands::vbook_remove_repo,
            vbook_commands::vbook_toggle_repo,
            vbook_commands::vbook_refresh_repos,
            vbook_commands::vbook_install_from_url,
            vbook_commands::vbook_update_extension,
            vbook_commands::vbook_update_all,
            vbook_commands::vbook_pick_and_install_local_zip,
            vbook_commands::vbook_uninstall_extension,
            vbook_commands::vbook_restore_bundled_fanqie,
            vbook_commands::vbook_toggle_pin_extension,
            vbook_commands::vbook_save_extension_config,
            vbook_commands::vbook_source_cookie,
            vbook_commands::vbook_extension_storage,
            vbook_commands::vbook_extension_database,
            vbook_commands::vbook_dynamic_settings,
            vbook_commands::vbook_extension_actions,
            vbook_commands::vbook_run_extension_action,
            vbook_commands::vbook_read_delay,
            vbook_commands::vbook_open_website,
            vbook_commands::vbook_fetch_subtitle,
            vbook_commands::vbook_fetch_cover,
            vbook_commands::vbook_save_cover,
            vbook_commands::vbook_fetch_danmaku,
            vbook_commands::vbook_fetch_media_resource,
            vbook_media::vbook_register_media,
            media_compat::media_runtime_status,
            media_compat::media_runtime_install,
            media_compat::media_runtime_choose,
            media_compat::media_runtime_reset,
            media_compat::media_compat_begin,
            media_compat::media_compat_append,
            media_compat::media_compat_play,
            media_compat::media_compat_close,
            vbook_media::vbook_release_media,
            vbook_commands::studio_webview_version,
            release_trust::release_integrity_status,
            app_update::app_update_check,
            app_update::app_update_install,
            vbook_commands::vbook_runner_status,
            vbook_commands::vbook_export_chapters,
            reader_export::choose_epub_cover,
            reader_export::reader_export_book,
            vbook_commands::vbook_download_offline,
            vbook_queue::vbook_queue_add,
            vbook_queue::vbook_queue_list,
            vbook_queue::vbook_queue_limit,
            vbook_queue::vbook_queue_cancel,
            vbook_queue::vbook_queue_remove,
            vbook_queue::vbook_queue_clear_history,
            vbook_commands::vbook_offline_book,
            vbook_commands::vbook_cancel_download,
            vbook_commands::vbook_source_screen,
            vbook_commands::comic_page_cache,
            vbook_commands::vbook_read_image,
            vbook_commands::vbook_search,
            vbook_commands::vbook_detail,
            vbook_commands::vbook_article,
            vbook_commands::vbook_forum_posts,
            vbook_commands::vbook_toc,
            vbook_commands::vbook_chap,
            vbook_commands::vbook_resolve_track,
            vbook_browser::vbook_auto_media,
            vbook_browser::vbook_webview_player,
            caption_edits::video_caption_edits,
            caption_edits::save_video_caption_edits,
            reader_access::reader_access_status,
            reader_access::reader_access_login,
            offline_asr::offline_asr_status,
            offline_asr::offline_asr_install,
            offline_asr::save_ocr_caption_window,
            offline_asr::offline_asr_cached,
            offline_asr::offline_asr_export,
            offline_asr::offline_asr_decode,
            offline_asr::offline_asr_start,
            offline_asr::offline_asr_stop,
            offline_asr::offline_asr_window,
            offline_tts::offline_tts_status,
            offline_tts::offline_tts_change,
            offline_tts::offline_tts_delete,
            offline_tts::offline_tts_synthesize,
            vbook_commands::vbook_tts_voices,
            vbook_commands::vbook_tts_synthesize,
            vbook_commands::vbook_translate_meta,
            vbook_commands::vbook_translate_text,
            vbook_commands::vbook_ai_chat,
            vbook_commands::vbook_ai_chat_stream,
            reader_ai::get_ai_tool_permissions,
            reader_ai::set_ai_tool_permission,
            choose_merge_folder,
            choose_merge_output,
            refresh_merge,
            apply_merge
        ])
        .build(tauri::generate_context!())
        .expect("failed to start Novel Studio")
        .run(|app, event| {
            if matches!(event, tauri::RunEvent::Exit) {
                media_compat::close_all(app);
            }
        });
}
