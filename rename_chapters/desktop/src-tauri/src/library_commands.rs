use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;

use novel_studio_core::{CoreError, library};
use tauri::{AppHandle, Emitter, Manager, Window};
use tauri_plugin_dialog::DialogExt;

use crate::translate_commands::library_workspace_dir;
use crate::workspace::Workspace;

pub(crate) async fn run<T: Send + 'static>(
    app: AppHandle,
    action: impl FnOnce(library::Library, Option<PathBuf>) -> Result<T, CoreError> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let directory = library_workspace_dir(&app)?;
        let interpreter = app
            .state::<Mutex<Workspace>>()
            .lock()
            .ok()
            .and_then(|ws| ws.interpreter());
        action(library::Library::new(directory), interpreter).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn list_library(app: AppHandle) -> Result<Vec<library::Item>, String> {
    run(app, |library, _| library.list()).await
}

#[tauri::command]
pub async fn library_overview(app: AppHandle) -> Result<Vec<library::Item>, String> {
    run(app, |library, _| library.list_overview()).await
}

#[tauri::command]
pub async fn library_save_profile(
    app: AppHandle,
    id: u32,
    title: String,
    profile: library::BookProfile,
) -> Result<Vec<library::Item>, String> {
    run(app, move |library, _| {
        library.save_profile(id, title, profile)
    })
    .await
}

#[tauri::command]
pub async fn library_export_file(
    window: Window,
    id: u32,
    zip_export: bool,
) -> Result<bool, String> {
    let app = window.app_handle().clone();
    run(app.clone(), move |library, _| {
        crate::reader_access::require_vip(&app)?;
        let source = library.lookup_path(id)?;
        let mut name = PathBuf::from(source.file_name().unwrap_or_default());
        if zip_export {
            name.set_extension("zip");
        }
        let Some(destination) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title(if zip_export {
                "Xuất truyện thành ZIP"
            } else {
                "Tải tệp truyện"
            })
            .set_file_name(name.to_string_lossy())
            .blocking_save_file()
        else {
            return Ok(false);
        };
        library.export_file(id, &destination.into_path()?, zip_export)?;
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn import_library(window: Window) -> Result<Option<library::ImportResult>, String> {
    run(window.app_handle().clone(), move |library, _| {
        let Some(files) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Thêm tệp vào thư viện")
            .add_filter("Sách và tài liệu", &["txt", "zip", "epub", "docx", "html", "htm", "md", "markdown"])
            .blocking_pick_files()
        else {
            return Ok(None);
        };
        let paths = files
            .into_iter()
            .map(|file| file.into_path())
            .collect::<Result<Vec<PathBuf>, _>>()?;
        library.import(paths).map(Some)
    })
    .await
}

#[tauri::command]
pub async fn pick_library_import(window: Window) -> Result<Vec<PathBuf>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn sách để nhập")
            .add_filter("Sách và tài liệu", library::BOOK_EXTENSIONS)
            .blocking_pick_files()
            .unwrap_or_default()
            .into_iter()
            .map(|file| file.into_path().map_err(|err| err.to_string()))
            .collect()
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn library_import_metadata(
    paths: Vec<PathBuf>,
) -> Result<Vec<library::BookMetadata>, String> {
    if paths.len() > 500 { return Err("Mỗi lượt nhập tối đa 500 tệp.".into()); }
    tauri::async_runtime::spawn_blocking(move || paths.iter().map(|path| library::import_metadata(path)).collect())
        .await.map_err(|err| err.to_string())
}

#[derive(serde::Serialize)]
pub struct ImportInspection {
    metadata: library::BookMetadata,
    chapters: usize,
    error: Option<String>,
}

#[tauri::command]
pub async fn inspect_library_import(paths: Vec<PathBuf>, rules: novel_studio_core::reader_txt::Rules) -> Result<Vec<ImportInspection>, String> {
    if paths.len() > 500 { return Err("Mỗi lượt nhập tối đa 500 tệp.".into()); }
    tauri::async_runtime::spawn_blocking(move || paths.iter().map(|path| {
        if !fs::symlink_metadata(path).is_ok_and(|meta| meta.is_file()) {
            return ImportInspection { metadata: Default::default(), chapters: 0, error: Some("Tệp không hợp lệ.".into()) };
        }
        match library::inspect_import(path, &rules) {
            Ok((metadata, chapters)) => ImportInspection { metadata, chapters, error: (chapters == 0).then(|| "Tệp không có nội dung đọc được.".into()) },
            Err(error) => ImportInspection { metadata: Default::default(), chapters: 0, error: Some(error.to_string()) },
        }
    }).collect()).await.map_err(|err| err.to_string())
}

#[tauri::command]
pub async fn library_book_language(app: AppHandle, id: u32, embedded_only: Option<bool>) -> Result<String, String> {
    run(app, move |library, _| {
        if embedded_only.unwrap_or(false) {
            Ok(library::import_metadata(&library.lookup_path(id)?).language)
        } else {
            library.language(id)
        }
    }).await
}

#[tauri::command]
pub async fn import_library_review(
    app: AppHandle,
    books: Vec<library::ReviewedBook>,
    rules: Option<novel_studio_core::reader_txt::Rules>,
) -> Result<library::ReviewedImport, String> {
    run(app.clone(), move |library, _| {
        let root = library_workspace_dir(&app)?;
        let folder = root.join("vbook-saved");
        if !crate::reader_cache::safe_subdir(&root, &folder) {
            return Err("Thư mục lưu sách không hợp lệ.".into());
        }
        fs::create_dir_all(&folder)?;
        library.import_with_rules(books, Some(&folder), rules.as_ref())
    })
    .await
}

#[tauri::command]
pub async fn import_library_paths(
    app: AppHandle,
    paths: Vec<String>,
) -> Result<library::ImportResult, String> {
    run(app, move |library, _| {
        let buf_paths: Vec<PathBuf> = paths.into_iter().map(PathBuf::from).collect();
        library.import(buf_paths)
    })
    .await
}

pub(crate) fn purge_library_book(
    app: &AppHandle,
    id: u32,
) -> Result<(), novel_studio_core::CoreError> {
    let directory = crate::translate_commands::library_workspace_dir(app)?;
    let cover = custom_cover_path(&directory, id);
    if let Some(parent) = cover.parent()
        && crate::reader_cache::safe_subdir(&directory, parent)
        && fs::symlink_metadata(&cover)
            .is_ok_and(|meta| crate::app_storage::regular(&meta) && meta.is_file())
    {
        fs::remove_file(cover)?;
    }
    novel_studio_core::translate::storage::TranslationStore::new(
        crate::translate_commands::translate_workspace_dir(app)?,
    )
    .clear_chapter_cache_group(&format!("lib_{id}"))?;
    crate::reader_edits::purge(
        &directory,
        &crate::reader_edits::local_folder(&directory, id),
    )?;
    crate::quick_translate::purge_book(app, &format!("local:{id}"))?;
    crate::reader_cleanup::purge(app, &format!("local:{id}"))?;
    novel_studio_core::chapter_visits::purge(&crate::app_storage::root(app)?, &format!("local:{id}"))?;
    library::Library::new(directory).remove_storage_book(id)?;
    let _ = app.emit("novel-studio-book-purged", format!("local:{id}"));
    if let Ok(mut cache) = app.state::<Mutex<library::ReadCache>>().lock() {
        cache.invalidate(id);
    }
    Ok(())
}

#[tauri::command]
pub async fn library_delete_book(app: AppHandle, id: u32) -> Result<Vec<library::Item>, String> {
    let workspace = app.clone();
    run(app, move |library, _| {
        purge_library_book(&workspace, id)?;
        library.list_overview()
    })
    .await
}

#[tauri::command]
pub async fn remove_library(app: AppHandle, id: u32) -> Result<Vec<library::Item>, String> {
    if let Ok(mut cache) = app.state::<Mutex<library::ReadCache>>().lock() {
        cache.invalidate(id);
    }
    run(app, move |library, _| library.remove(id)).await
}

#[tauri::command]
pub async fn read_library(
    app: AppHandle,
    id: u32,
    cursor: Option<library::Cursor>,
) -> Result<library::Page, String> {
    run(app, move |library, _| library.read(id, cursor)).await
}

#[tauri::command]
pub async fn list_library_chapters(
    app: AppHandle,
    id: u32,
) -> Result<library::ChapterList, String> {
    let app_handle = app.clone();
    run(app, move |library, interpreter| {
        let cache_state = app_handle.state::<Mutex<library::ReadCache>>();
        let mut cache = cache_state
            .lock()
            .map_err(|_| "Bộ đệm thư viện đang bận.")?;
        library.chapters_cached(id, &mut cache, interpreter.as_deref())
    })
    .await
}

pub(crate) fn read_chapter_edited(
    app: &AppHandle,
    library: &library::Library,
    interpreter: Option<&std::path::Path>,
    id: u32,
    chapter_index: usize,
) -> Result<library::ChapterContent, CoreError> {
    let mut chapter = read_chapter_original(app, library, interpreter, id, chapter_index)?;
    let root = library_workspace_dir(app)?;
    let path = crate::reader_edits::local_path(&root, id, &chapter);
    if let Some(edit) = crate::reader_edits::load(&root, &path)? {
        chapter.title = edit.title;
        chapter.text = edit.text;
        chapter.truncated = false;
        chapter.edited = true;
    }
    Ok(chapter)
}

fn read_chapter_original(
    app: &AppHandle,
    library: &library::Library,
    interpreter: Option<&std::path::Path>,
    id: u32,
    chapter_index: usize,
) -> Result<library::ChapterContent, CoreError> {
    let cache_state = app.state::<Mutex<library::ReadCache>>();
    let mut cache = cache_state
        .lock()
        .map_err(|_| "Bộ đệm thư viện đang bận.")?;
    library.read_chapter_cached(id, chapter_index, &mut cache, interpreter)
}

#[derive(serde::Serialize)]
pub struct ReaderChapter {
    #[serde(flatten)]
    pub content: library::ChapterContent,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub unfiltered_text: Option<String>,
}

pub(crate) fn read_chapter_for_reader(
    app: &AppHandle,
    library: &library::Library,
    interpreter: Option<&std::path::Path>,
    id: u32,
    chapter_index: usize,
) -> Result<ReaderChapter, CoreError> {
    let mut content = read_chapter_edited(app, library, interpreter, id, chapter_index)?;
    let filtered =
        crate::reader_cleanup::for_book(app, &format!("local:{id}"), content.text.clone())?;
    let unfiltered_text =
        (filtered != content.text).then(|| std::mem::replace(&mut content.text, filtered));
    Ok(ReaderChapter {
        content,
        unfiltered_text,
    })
}

#[tauri::command]
pub async fn read_library_chapter(
    app: AppHandle,
    id: u32,
    chapter_index: usize,
) -> Result<ReaderChapter, String> {
    let handle = app.clone();
    run(app, move |library, interpreter| {
        read_chapter_for_reader(&handle, &library, interpreter.as_deref(), id, chapter_index)
    })
    .await
}

#[tauri::command]
pub async fn write_library_chapter_edit(
    app: AppHandle,
    id: u32,
    chapter_index: usize,
    edit: Option<crate::reader_edits::ChapterEdit>,
) -> Result<(), String> {
    let handle = app.clone();
    run(app, move |library, interpreter| {
        let chapter =
            read_chapter_original(&handle, &library, interpreter.as_deref(), id, chapter_index)?;
        if chapter.truncated && edit.is_some() {
            return Err("Chương quá dài để chỉnh sửa trong trình đọc.".into());
        }
        let root = library_workspace_dir(&handle)?;
        let path = crate::reader_edits::local_path(&root, id, &chapter);
        crate::reader_edits::write(&root, &path, edit)
    })
    .await
}

#[tauri::command]
pub async fn library_stats(
    app: AppHandle,
    refresh_stale: Option<bool>,
) -> Result<library::LibraryStats, String> {
    run(app, move |library, interpreter| {
        library.stats_with_interpreter(refresh_stale.unwrap_or(false), interpreter.as_deref())
    })
    .await
}

#[tauri::command]
pub async fn save_library_progress(
    app: AppHandle,
    id: u32,
    chapter_index: usize,
    ratio: f32,
) -> Result<(), String> {
    run(app, move |library, _| {
        library.save_reading_progress(id, chapter_index, ratio)
    })
    .await
}

#[tauri::command]
pub async fn list_library_bookmarks(
    app: AppHandle,
    id: u32,
) -> Result<Vec<library::Bookmark>, String> {
    run(app, move |library, _| library.list_bookmarks(id)).await
}

#[tauri::command]
pub async fn add_library_bookmark(
    app: AppHandle,
    id: u32,
    chapter_index: usize,
    chapter_title: String,
    ratio: f32,
    note: String,
) -> Result<Vec<library::Bookmark>, String> {
    run(app, move |library, _| {
        library.add_bookmark(id, chapter_index, chapter_title, ratio, note)
    })
    .await
}

#[tauri::command]
pub async fn remove_library_bookmark(
    app: AppHandle,
    id: u32,
    bookmark_id: u32,
) -> Result<Vec<library::Bookmark>, String> {
    run(app, move |library, _| {
        library.remove_bookmark(id, bookmark_id)
    })
    .await
}

#[tauri::command]
pub async fn update_library_notes(
    app: AppHandle,
    id: u32,
    notes: String,
) -> Result<Option<String>, String> {
    run(app, move |library, _| library.update_notes(id, notes)).await
}

const COVER_LIMIT: usize = 5 * 1024 * 1024;

fn cover_data(image: &[u8]) -> Option<String> {
    let mime = if image.starts_with(b"\x89PNG\r\n\x1a\n") {
        "png"
    } else if image.starts_with(b"\xff\xd8\xff") {
        "jpeg"
    } else if image.starts_with(b"RIFF") && image.get(8..12) == Some(b"WEBP") {
        "webp"
    } else {
        return None;
    };
    Some(format!(
        "data:image/{mime};base64,{}",
        novel_studio_core::vbook::package::encode_base64(image)
    ))
}

pub(crate) fn custom_cover_path(directory: &std::path::Path, id: u32) -> PathBuf {
    directory.join("library-covers").join(format!("{id}.img"))
}

#[tauri::command]
pub async fn library_cover(app: AppHandle, id: u32) -> Result<Option<String>, String> {
    let directory = library_workspace_dir(&app)?;
    run(app, move |library, _| {
        let local = custom_cover_path(&directory, id);
        if local
            .parent()
            .is_some_and(|folder| crate::reader_cache::safe_subdir(&directory, folder))
            && std::fs::symlink_metadata(&local).is_ok_and(|meta| {
                crate::app_storage::regular(&meta)
                    && meta.is_file()
                    && meta.len() <= COVER_LIMIT as u64
            })
        {
            library.lookup_path(id)?;
            return Ok(cover_data(&std::fs::read(local)?));
        }
        Ok(library
            .embedded_cover(id, COVER_LIMIT)?
            .as_deref()
            .and_then(cover_data))
    })
    .await
}

#[tauri::command]
pub async fn choose_library_cover(window: Window, id: u32) -> Result<bool, String> {
    let directory = library_workspace_dir(window.app_handle())?;
    run(window.app_handle().clone(), move |library, _| {
        let Some(image) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn ảnh bìa")
            .add_filter("Ảnh bìa", &["jpg", "jpeg", "png", "webp"])
            .blocking_pick_file()
        else {
            return Ok(false);
        };
        let image = image.into_path()?;
        use std::io::Read;
        let mut bytes = Vec::new();
        std::fs::File::open(&image)?
            .take(COVER_LIMIT as u64 + 1)
            .read_to_end(&mut bytes)?;
        if bytes.len() > COVER_LIMIT || cover_data(&bytes).is_none() {
            return Err("Hãy chọn ảnh JPEG, PNG hoặc WebP tối đa 5 MB.".into());
        }
        library.lookup_path(id)?;
        let destination = custom_cover_path(&directory, id);
        let folder = destination.parent().ok_or("Thiếu thư mục ảnh bìa.")?;
        if !crate::reader_cache::safe_subdir(&directory, folder) {
            return Err("Thư mục ảnh bìa không hợp lệ.".into());
        }
        std::fs::create_dir_all(folder)?;
        let mut temp = tempfile::NamedTempFile::new_in(folder)?;
        std::io::Write::write_all(&mut temp, &bytes)?;
        temp.persist(destination)?;
        Ok(true)
    })
    .await
}
