use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::{AppHandle, Manager};

#[cfg(all(windows, target_arch = "x86_64"))]
use crate::offline_tts::asr;
use crate::vbook_commands::SubtitleBookContext;

#[derive(Default)]
pub struct CaptionSessions(Mutex<HashMap<String, Arc<AtomicBool>>>);

#[tauri::command]
pub fn offline_asr_start(app: AppHandle) -> Result<String, String> {
    let state = app.state::<CaptionSessions>();
    let mut sessions = state.0.lock().map_err(|err| err.to_string())?;
    if sessions.len() >= 12 {
        return Err("Có quá nhiều lượt nhận dạng đang mở.".into());
    }
    let mut bytes = [0u8; 24];
    getrandom::fill(&mut bytes).map_err(|err| err.to_string())?;
    let id = novel_studio_core::vbook::package::content_key(&bytes);
    sessions.insert(id.clone(), Arc::new(AtomicBool::new(false)));
    Ok(id)
}

pub(crate) fn get_session(app: &AppHandle, session: &str) -> Result<Arc<AtomicBool>, String> {
    app.state::<CaptionSessions>()
        .0
        .lock()
        .map_err(|err| err.to_string())?
        .get(session)
        .cloned()
        .ok_or("Lượt làm phụ đề đã dừng.".into())
}

#[tauri::command]
pub fn offline_asr_stop(app: AppHandle, session: String) {
    if let Ok(mut sessions) = app.state::<CaptionSessions>().0.lock()
        && let Some(cancelled) = sessions.remove(&session)
    {
        cancelled.store(true, Ordering::Release);
    }
}

#[tauri::command]
pub async fn offline_asr_window(
    app: AppHandle,
    book: SubtitleBookContext,
    clip: Clip,
    url: String,
    session: String,
    generation: u64,
    headers: Option<std::collections::BTreeMap<String, String>>,
    conversion_key: Option<String>,
) -> Result<Vec<Cue>, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        let token = get_session(&app, &session)?;
        tauri::async_runtime::spawn_blocking(move || {
            if generation != crate::reader_cache::generation() {
                return Err("Bộ nhớ đệm phụ đề vừa thay đổi.".into());
            }
            let (slot, label) = cache_slot(&app, &book, &clip)?;
            if let Some(cues) = crate::reader_cache::load(Some(&slot)) {
                return Ok(cues);
            }
            let data = if let Some(key) = conversion_key.as_deref() {
                // Hold the conversion so its temporary file remains available until this window ends.
                let conversion =
                    crate::media_compat::lookup(&app, key).ok_or("Phiên phát video đã đóng.")?;
                let path = conversion.output().ok_or("Video chưa chuẩn bị xong.")?;
                crate::caption_audio::read_local_window(&path, clip.window, &token)?
            } else {
                let url = crate::shared_browser::parse_web_url(&url)?;
                crate::caption_audio::read_window(
                    url.as_str(),
                    headers.unwrap_or_default(),
                    clip.window,
                    &token,
                )?
            };
            if token.load(Ordering::Acquire) {
                return Err("Lượt nhận dạng đã dừng.".into());
            }
            let cues = if data.is_empty() {
                Vec::new()
            } else {
                asr::decode(&app, &data, &clip.language, &token)?
            };
            if token.load(Ordering::Acquire) {
                return Err("Lượt nhận dạng đã dừng.".into());
            }
            crate::reader_cache::save_checked(&slot, &label, &cues, generation)?;
            Ok(cues)
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (
            app,
            book,
            clip,
            url,
            session,
            generation,
            headers,
            conversion_key,
        );
        Err("Tạo phụ đề theo đoạn hiện dùng trên Windows x64.".into())
    }
}

#[derive(Serialize)]
pub struct AsrStatus {
    supported: bool,
    ready: bool,
    bytes: usize,
}

#[derive(Deserialize, Serialize)]
pub struct Cue {
    pub start: f64,
    pub end: f64,
    pub text: String,
}

#[derive(Deserialize)]
pub struct Clip {
    track: String,
    language: String,
    window: u16,
}

#[derive(Serialize)]
pub struct CachedClip {
    generation: u64,
    cues: Option<Vec<Cue>>,
}

#[tauri::command]
pub fn offline_asr_status(app: AppHandle) -> Result<AsrStatus, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        let (ready, bytes) = asr::status(&crate::app_storage::root(&app)?);
        Ok(AsrStatus {
            supported: true,
            ready,
            bytes,
        })
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = app;
        Ok(AsrStatus {
            supported: false,
            ready: false,
            bytes: 0,
        })
    }
}

#[tauri::command]
pub async fn offline_asr_install(app: AppHandle) -> Result<AsrStatus, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            asr::install(&app)?;
            offline_asr_status(app)
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = app;
        Err("Tạo phụ đề tại máy hiện dùng trên Windows x64.".into())
    }
}

fn cache_slot(
    app: &AppHandle,
    book: &SubtitleBookContext,
    clip: &Clip,
) -> Result<(std::path::PathBuf, crate::reader_cache::CacheLabel), String> {
    use crate::reader_cache::{self, CHAPTERS, CacheLabel};
    if book.book_url.is_empty()
        || book.chapter_url.is_empty()
        || book.book_url.len() > 8192
        || book.chapter_url.len() > 8192
        || clip.track.len() > 8192
        || clip.language.len() > 3
        || !clip.language.bytes().all(|c| c.is_ascii_lowercase())
    {
        return Err("Không xác định được tập hoặc ngôn ngữ phụ đề.".into());
    }
    let ext = crate::vbook_commands::open_store(app)?
        .get_installed(&book.extension)
        .map_err(|err| err.to_string())?;
    let slot = reader_cache::cache_slot(
        app,
        CHAPTERS,
        &ext,
        &(
            "whisper-tiny-int8-1-18s",
            &book.book_url,
            &book.chapter_url,
            &clip.track,
            &clip.language,
            clip.window,
        ),
    )
    .ok_or("Nguồn này chưa cho phép lưu đệm phụ đề.")?;
    Ok((
        slot,
        CacheLabel {
            source: ext.name,
            book: book.book_title.chars().take(200).collect(),
            book_url: book.book_url.clone(),
            chapter_url: book.chapter_url.clone(),
            chapter: format!(
                "Phụ đề nhận dạng · {}",
                book.title.chars().take(200).collect::<String>()
            ),
            page: None,
        },
    ))
}

#[tauri::command]
pub fn offline_asr_cached(
    app: AppHandle,
    book: SubtitleBookContext,
    clip: Clip,
) -> Result<CachedClip, String> {
    let generation = crate::reader_cache::generation();
    let (slot, _) = cache_slot(&app, &book, &clip)?;
    Ok(CachedClip {
        generation,
        cues: crate::reader_cache::load(Some(&slot)),
    })
}

#[tauri::command]
pub async fn offline_asr_decode(
    app: AppHandle,
    book: SubtitleBookContext,
    clip: Clip,
    generation: u64,
    pcm: String,
    session: Option<String>,
) -> Result<Vec<Cue>, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        use base64::{Engine, engine::general_purpose::STANDARD};
        let cancelled = session
            .as_deref()
            .map(|id| get_session(&app, id))
            .transpose()?
            .unwrap_or_else(|| Arc::new(AtomicBool::new(false)));
        if pcm.len() > 860_000 {
            return Err("Đoạn âm thanh vượt giới hạn.".into());
        }
        tauri::async_runtime::spawn_blocking(move || {
            if generation != crate::reader_cache::generation() {
                return Err("Bộ nhớ đệm vừa thay đổi. Hãy bật lại tạo phụ đề.".into());
            }
            let (slot, label) = cache_slot(&app, &book, &clip)?;
            let pcm = STANDARD.decode(pcm).map_err(|err| err.to_string())?;
            let cues = asr::decode(&app, &pcm, &clip.language, &cancelled)?;
            if cancelled.load(Ordering::Acquire) {
                return Err("Lượt nhận dạng đã dừng.".into());
            }
            crate::reader_cache::save_checked(&slot, &label, &cues, generation)?;
            Ok(cues)
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (app, book, clip, generation, pcm, session);
        Err("Tạo phụ đề tại máy hiện dùng trên Windows x64.".into())
    }
}
