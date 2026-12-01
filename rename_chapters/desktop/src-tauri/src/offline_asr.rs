use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{BufWriter, Write};
use std::path::Path;
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
};
use tauri::{AppHandle, Manager, Window};
use tauri_plugin_dialog::DialogExt;

#[cfg(all(windows, target_arch = "x86_64"))]
use crate::offline_tts::asr;
use crate::reader_cache;
use crate::vbook_commands::SubtitleBookContext;

const WINDOW_SECONDS: u32 = 18;
const LIVE_WINDOW_SECONDS: u32 = 6;
const MAX_WINDOWS: u32 = u16::MAX as u32 + 1;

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
            if let Some(cues) = reader_cache::load_caption(&app, &slot, generation)? {
                return Ok(cues);
            }
            let data = if let Some(key) = conversion_key.as_deref() {
                // Hold the conversion so its temporary file remains available until this window ends.
                let conversion =
                    crate::media_compat::lookup(&app, key).ok_or("Phiên phát video đã đóng.")?;
                let path = conversion.output().ok_or("Video chưa chuẩn bị xong.")?;
                crate::caption_audio::read_local_window(&path, clip.offset_ms(), &token)?
            } else {
                let url = crate::shared_browser::parse_web_url(&url)?;
                crate::caption_audio::read_window(
                    url.as_str(),
                    headers.unwrap_or_default(),
                    clip.offset_ms(),
                    &token,
                )?
            };
            if token.load(Ordering::Acquire) {
                return Err("Lượt nhận dạng đã dừng.".into());
            }
            let cues = if data.is_empty() {
                Vec::new()
            } else {
                asr::decode(&app, clip.model, &data, &clip.language, &token)?
            };
            if token.load(Ordering::Acquire) {
                return Err("Lượt nhận dạng đã dừng.".into());
            }
            reader_cache::save_caption(&app, &slot, &label, &cues, generation)?;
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

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum AsrModel {
    #[default]
    Tiny,
    Base,
    Small,
    SenseVoice,
}

impl AsrModel {
    fn cache_version(self) -> &'static str {
        match self {
            Self::SenseVoice => "sensevoice-int8-1-18s",
            Self::Tiny => "whisper-tiny-int8-1-18s",
            Self::Base => "whisper-base-int8-1-18s",
            Self::Small => "whisper-small-int8-1-18s",
        }
    }
}

#[derive(Serialize)]
pub struct AsrOption {
    pub(crate) id: AsrModel,
    pub(crate) name: &'static str,
    pub(crate) installed: bool,
    pub(crate) ready: bool,
    pub(crate) bytes: usize,
    pub(crate) ram_gb: u8,
    pub(crate) logical_cores: usize,
    pub(crate) disk_mb: u16,
    pub(crate) fits: bool,
}

#[derive(Serialize)]
pub struct AsrStatus {
    pub(crate) supported: bool,
    pub(crate) selected: AsrModel,
    pub(crate) recommended: AsrModel,
    pub(crate) models: Vec<AsrOption>,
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
    #[serde(default)]
    origin_ms: u32,
    #[serde(default)]
    live: bool,
    #[serde(default)]
    model: AsrModel,
}

impl Clip {
    fn span_seconds(&self) -> u32 {
        if self.live {
            LIVE_WINDOW_SECONDS
        } else {
            WINDOW_SECONDS
        }
    }

    #[cfg(all(windows, target_arch = "x86_64"))]
    fn offset_ms(&self) -> u64 {
        u64::from(self.origin_ms) + u64::from(self.window) * u64::from(self.span_seconds()) * 1000
    }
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
        asr::status(&crate::app_storage::root(&app)?)
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = app;
        Ok(AsrStatus {
            supported: false,
            selected: AsrModel::Tiny,
            recommended: AsrModel::Tiny,
            models: Vec::new(),
        })
    }
}

#[tauri::command]
pub async fn offline_asr_install(app: AppHandle, model: AsrModel) -> Result<AsrStatus, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            asr::install(&app, model)?;
            use tauri::Emitter;
            let _ = app.emit("offline-asr-changed", ());
            offline_asr_status(app)
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (app, model);
        Err("Tạo phụ đề tại máy hiện dùng trên Windows x64.".into())
    }
}

fn cache_slot(
    app: &AppHandle,
    book: &SubtitleBookContext,
    clip: &Clip,
) -> Result<(std::path::PathBuf, crate::reader_cache::CacheLabel), String> {
    use crate::reader_cache::CacheLabel;
    validate_track(book, &clip.track, &clip.language)?;
    let ext = crate::vbook_commands::open_store(app)?
        .get_installed(&book.extension)
        .map_err(|err| err.to_string())?;
    let root = crate::app_storage::root(app)?;
    let slot =
        window_slot(&root, &ext, book, clip).ok_or("Nguồn này chưa cho phép lưu đệm phụ đề.")?;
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

fn validate_track(book: &SubtitleBookContext, track: &str, language: &str) -> Result<(), String> {
    if book.book_url.is_empty()
        || book.chapter_url.is_empty()
        || book.book_url.len() > 8192
        || book.chapter_url.len() > 8192
        || track.len() > 8192
        || language.len() > 3
        || !language.bytes().all(|c| c.is_ascii_lowercase())
    {
        return Err("Không xác định được tập hoặc ngôn ngữ phụ đề.".into());
    }
    Ok(())
}

fn window_slot(
    root: &Path,
    ext: &novel_studio_core::vbook::model::InstalledExtension,
    book: &SubtitleBookContext,
    clip: &Clip,
) -> Option<std::path::PathBuf> {
    let base = (
        clip.model.cache_version(),
        &book.book_url,
        &book.chapter_url,
        &clip.track,
        &clip.language,
        clip.window,
    );
    if clip.origin_ms == 0 && !clip.live {
        reader_cache::cache_slot_at(root, reader_cache::CHAPTERS, ext, &base)
    } else {
        reader_cache::cache_slot_at(
            root,
            reader_cache::CHAPTERS,
            ext,
            &(base, clip.origin_ms, clip.live),
        )
    }
}

fn vtt_timestamp(ms: u64) -> String {
    let hours = ms / 3_600_000;
    let minutes = ms / 60_000 % 60;
    let seconds = ms / 1000 % 60;
    let milliseconds = ms % 1000;
    format!("{hours:02}:{minutes:02}:{seconds:02}.{milliseconds:03}")
}

fn write_cached_vtt(
    writer: &mut impl Write,
    windows: u32,
    origin_ms: u32,
    span_seconds: u32,
    mut read: impl FnMut(u16) -> Result<Vec<Cue>, String>,
) -> Result<usize, String> {
    writer
        .write_all(b"WEBVTT\n")
        .map_err(|err| err.to_string())?;
    let mut count = 0;
    for index in 0..windows {
        let offset = f64::from(origin_ms) / 1000.0 + f64::from(index * span_seconds);
        let mut cues = read(index as u16)?;
        cues.sort_by(|a, b| a.start.total_cmp(&b.start));
        for cue in cues {
            let start = ((offset + cue.start) * 1000.0).round() as u64;
            let end = ((offset + cue.end) * 1000.0).round() as u64;
            if !cue.start.is_finite() || !cue.end.is_finite() || cue.start < 0.0 || end <= start {
                continue;
            }
            let text = cue
                .text
                .split(['\r', '\n'])
                .map(str::trim)
                .filter(|line| !line.is_empty())
                .collect::<Vec<_>>()
                .join("\n");
            if text.is_empty() {
                continue;
            }
            let safe = text
                .replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;");
            writeln!(
                writer,
                "\n{} --> {}\n{safe}",
                vtt_timestamp(start),
                vtt_timestamp(end)
            )
            .map_err(|err| err.to_string())?;
            count += 1;
        }
    }
    Ok(count)
}

#[derive(Deserialize)]
pub struct RecognizedTrack {
    track: String,
    language: String,
    windows: u32,
    #[serde(default)]
    origin_ms: u32,
    #[serde(default)]
    live: bool,
    #[serde(default)]
    model: AsrModel,
}

#[tauri::command]
pub async fn offline_asr_export(
    app: AppHandle,
    window: Window,
    book: SubtitleBookContext,
    track: RecognizedTrack,
) -> Result<Option<usize>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        validate_track(&book, &track.track, &track.language)?;
        if !(1..=MAX_WINDOWS).contains(&track.windows) {
            return Err("Không xác định được thời lượng video.".into());
        }
        let root = crate::app_storage::root(&app)?;
        let ext = crate::vbook_commands::open_store(&app)?
            .get_installed(&book.extension)
            .map_err(|err| err.to_string())?;
        let generation = reader_cache::generation();
        let Some(chosen) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Xuất lời nhận dạng đã lưu")
            .set_file_name("phu-de-nhan-dang.vtt")
            .add_filter("Phụ đề WebVTT", &["vtt"])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let path = chosen.into_path().map_err(|err| err.to_string())?;
        let parent = path.parent().ok_or("Không tìm được thư mục lưu phụ đề.")?;
        let mut tmp = tempfile::NamedTempFile::new_in(parent).map_err(|err| err.to_string())?;
        let mut writer = BufWriter::new(tmp.as_file_mut());
        let mut clip = Clip {
            track: track.track,
            language: track.language,
            window: 0,
            origin_ms: track.origin_ms,
            live: track.live,
            model: track.model,
        };
        let count = write_cached_vtt(
            &mut writer,
            track.windows,
            clip.origin_ms,
            clip.span_seconds(),
            |index| {
                if reader_cache::generation() != generation {
                    return Err("Bộ nhớ đệm phụ đề vừa thay đổi.".into());
                }
                clip.window = index;
                let slot = window_slot(&root, &ext, &book, &clip);
                match slot {
                    Some(slot) => Ok(
                        reader_cache::load_caption(&app, &slot, generation)?.unwrap_or_default()
                    ),
                    None => Ok(Vec::new()),
                }
            },
        )?;
        writer.flush().map_err(|err| err.to_string())?;
        drop(writer);
        if count == 0 {
            return Err("Chưa có lời nhận dạng đã lưu cho phụ đề này.".into());
        }
        tmp.as_file().sync_all().map_err(|err| err.to_string())?;
        if reader_cache::generation() != generation {
            return Err("Bộ nhớ đệm phụ đề vừa thay đổi.".into());
        }
        crate::reader_access::record(
            &app,
            crate::reader_access::Allowance::Subtitle,
            &book.extension,
            &book.chapter_url,
            crate::reader_access::is_vip(&app),
        )?;
        tmp.persist(&path).map_err(|err| err.error.to_string())?;
        Ok(Some(count))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn save_ocr_caption_window(
    app: AppHandle, book: SubtitleBookContext, clip: Clip, generation: u64, cues: Vec<Cue>, session: String,
) -> Result<(), String> {
    let token = get_session(&app, &session)?;
    if !clip.track.starts_with("frame-ocr-v1|") || cues.len() > 180 || cues.iter().any(|c|
        c.text.len() > 8192 || !c.start.is_finite() || !c.end.is_finite() ||
        c.start < 0.0 || c.end <= c.start || c.end > f64::from(clip.span_seconds())) {
        return Err("Mốc phụ đề nhận chữ không hợp lệ.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let (slot, label) = cache_slot(&app, &book, &clip)?;
        if token.load(Ordering::Acquire) { return Err("Đã dừng nhận chữ.".into()); }
        reader_cache::save_caption(&app, &slot, &label, &cues, generation)
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn offline_asr_cached(
    app: AppHandle,
    book: SubtitleBookContext,
    clip: Clip,
) -> Result<CachedClip, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let generation = reader_cache::generation();
        let (slot, _) = cache_slot(&app, &book, &clip)?;
        Ok(CachedClip {
            generation,
            cues: reader_cache::load_caption(&app, &slot, generation)?,
        })
    })
    .await
    .map_err(|err| err.to_string())?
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
            let cues = asr::decode(&app, clip.model, &pcm, &clip.language, &cancelled)?;
            if cancelled.load(Ordering::Acquire) {
                return Err("Lượt nhận dạng đã dừng.".into());
            }
            reader_cache::save_caption(&app, &slot, &label, &cues, generation)?;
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports_cached_windows_in_time_order_across_gaps() {
        let mut out = Vec::new();
        let count = write_cached_vtt(&mut out, 10, 0, WINDOW_SECONDS, |index| {
            Ok(match index {
                0 => vec![Cue {
                    start: 1.5,
                    end: 3.0,
                    text: "Câu <đầu> & thử".into(),
                }],
                9 => vec![
                    Cue {
                        start: 5.0,
                        end: 6.0,
                        text: "Câu cuối".into(),
                    },
                    Cue {
                        start: 2.0,
                        end: 4.25,
                        text: "Câu xa\r\n\r\nDòng hai".into(),
                    },
                ],
                _ => Vec::new(),
            })
        })
        .unwrap();
        assert_eq!(count, 3);
        assert_eq!(
            String::from_utf8(out).unwrap(),
            concat!(
                "WEBVTT\n\n00:00:01.500 --> 00:00:03.000\nCâu &lt;đầu&gt; &amp; thử\n",
                "\n00:02:44.000 --> 00:02:46.250\nCâu xa\nDòng hai\n",
                "\n00:02:47.000 --> 00:02:48.000\nCâu cuối\n",
            )
        );
    }
}
