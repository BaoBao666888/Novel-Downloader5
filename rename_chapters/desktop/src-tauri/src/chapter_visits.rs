use novel_studio_core::chapter_visits::{self, Visit};
use std::collections::HashMap;
use tauri::AppHandle;

#[tauri::command]
pub async fn video_position(
    app: AppHandle,
    book: String,
    chapter: String,
    permille: Option<u16>,
) -> Result<Option<u16>, String> {
    let root = crate::app_storage::root(&app)?;
    if let Some(value) = permille {
        chapter_visits::save_playback_position(&root, &book, &chapter, value)
            .map_err(|e| e.to_string())?;
        Ok(None)
    } else {
        chapter_visits::playback_position(&root, &book, &chapter).map_err(|e| e.to_string())
    }
}

#[tauri::command]
pub async fn record_chapter_visit(
    app: AppHandle,
    book: String,
    visit: Visit,
) -> Result<(), String> {
    chapter_visits::record(&crate::app_storage::root(&app)?, &book, visit)
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn chapter_visits(app: AppHandle, book: String) -> Result<Vec<Visit>, String> {
    chapter_visits::chapters(&crate::app_storage::root(&app)?, &book).map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn latest_chapter_visits(
    app: AppHandle,
    books: Vec<String>,
) -> Result<HashMap<String, Visit>, String> {
    chapter_visits::latest(&crate::app_storage::root(&app)?, books).map_err(|e| e.to_string())
}

// Read only content already on this machine. Opening the TOC must never start a download or advance a book.
#[tauri::command]
pub async fn toc_source_text(
    app: AppHandle,
    book: String,
    chapter: String,
    kind: Option<String>,
) -> Result<Option<String>, String> {
    use novel_studio_core::{
        library,
        vbook::{offline, runner::VBookChapterContent},
    };
    use std::sync::Mutex;
    use tauri::Manager;
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(id) = book.strip_prefix("local:") {
            let library =
                library::Library::new(crate::translate_commands::library_workspace_dir(&app)?);
            let state = app.state::<Mutex<library::ReadCache>>();
            let mut cache = state.lock().map_err(|_| "Bộ đệm thư viện đang bận.")?;
            let item = library
                .read_chapter_without_progress(
                    id.parse().map_err(|_| "Mã truyện không hợp lệ.")?,
                    chapter.parse().map_err(|_| "Số chương không hợp lệ.")?,
                    &mut cache,
                )
                .map_err(|e| e.to_string())?;
            return Ok((!item.truncated).then_some(item.text));
        }
        let (extension, url): (String, String) =
            serde_json::from_str(&book).map_err(|e| e.to_string())?;
        if let Ok(folder) = crate::vbook_commands::offline_folder(&app, &extension, &url)
            && let Some((_, text)) =
                offline::read(&crate::offline_codec::RunnerCodec(&app), &folder, &chapter)
        {
            return Ok(Some(text));
        }
        let ext = crate::vbook_commands::open_store(&app)?
            .get_installed(&extension)
            .map_err(|e| e.to_string())?;
        let slot = crate::reader_cache::cache_slot(
            &app,
            crate::reader_cache::CHAPTERS,
            &ext,
            &(&chapter, kind),
        );
        Ok(match crate::reader_cache::load(slot.as_deref()) {
            Some(VBookChapterContent::Novel { text, .. }) => Some(text),
            _ => None,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn touch_chapter_visit(
    app: AppHandle,
    book: String,
    chapter: String,
    time: i64,
) -> Result<(), String> {
    chapter_visits::touch(&crate::app_storage::root(&app)?, &book, &chapter, time)
        .map_err(|e| e.to_string())
}
