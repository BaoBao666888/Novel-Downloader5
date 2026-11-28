use serde::{Deserialize, Serialize};
use tauri::AppHandle;

#[cfg(all(windows, target_arch = "x86_64"))]
use crate::offline_tts::asr;
use crate::vbook_commands::SubtitleBookContext;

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
) -> Result<Vec<Cue>, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        use base64::{Engine, engine::general_purpose::STANDARD};
        if pcm.len() > 860_000 {
            return Err("Đoạn âm thanh vượt giới hạn.".into());
        }
        tauri::async_runtime::spawn_blocking(move || {
            if generation != crate::reader_cache::generation() {
                return Err("Bộ nhớ đệm vừa thay đổi. Hãy bật lại tạo phụ đề.".into());
            }
            let (slot, label) = cache_slot(&app, &book, &clip)?;
            let pcm = STANDARD.decode(pcm).map_err(|err| err.to_string())?;
            let cues = asr::decode(&app, &pcm, &clip.language)?;
            crate::reader_cache::save(Some(&slot), &label, &cues, generation);
            Ok(cues)
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (app, book, clip, generation, pcm);
        Err("Tạo phụ đề tại máy hiện dùng trên Windows x64.".into())
    }
}
