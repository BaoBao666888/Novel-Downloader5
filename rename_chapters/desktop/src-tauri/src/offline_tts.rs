use serde::{Deserialize, Serialize};
use tauri::AppHandle;

pub(crate) const SETTINGS: &str = "offline-tts.json";
pub(crate) const DIRECTORY: &str = "offline-voices";

#[derive(Clone, Copy, Default, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum VoicePerformance {
    #[default]
    Auto,
    Light,
    Balanced,
}

#[derive(Serialize)]
pub struct OfflineVoiceModel {
    id: &'static str,
    name: &'static str,
    language: &'static str,
    bytes: usize,
    installed: bool,
    runtime_bytes: usize,
    languages: &'static [&'static str],
    speakers: Vec<OfflineSpeakerVoice>,
    license: &'static str,
    license_url: &'static str,
}

#[derive(Serialize)]
pub struct OfflineSpeakerVoice {
    id: String,
    name: String,
    language: String,
}

#[derive(Serialize)]
pub struct OfflineVoiceStatus {
    supported: bool,
    configured: bool,
    selected: Option<String>,
    speaker: String,
    language: String,
    voices: Vec<OfflineSpeakerVoice>,
    recommended: &'static str,
    performance: VoicePerformance,
    threads: usize,
    models: Vec<OfflineVoiceModel>,
}

#[cfg(all(windows, target_arch = "x86_64"))]
mod windows_voice;
#[cfg(all(windows, target_arch = "x86_64"))]
pub(crate) use windows_voice::asr;
#[cfg(all(windows, target_arch = "x86_64"))]
pub(crate) use windows_voice::{list_storage, remove_model};

#[tauri::command]
pub fn offline_tts_status(app: AppHandle) -> Result<OfflineVoiceStatus, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        windows_voice::status(&app)
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = app;
        Ok(OfflineVoiceStatus {
            supported: false,
            configured: false,
            selected: None,
            speaker: String::new(),
            language: String::new(),
            voices: Vec::new(),
            recommended: "",
            performance: VoicePerformance::Auto,
            threads: 0,
            models: Vec::new(),
        })
    }
}

#[tauri::command]
pub async fn offline_tts_change(
    app: AppHandle,
    model: String,
    enabled: bool,
    performance: VoicePerformance,
    allow_download: bool,
    speaker: Option<String>,
    language: Option<String>,
) -> Result<OfflineVoiceStatus, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            windows_voice::change(
                &app,
                &model,
                enabled,
                performance,
                allow_download,
                speaker.as_deref(),
                language.as_deref(),
            )
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (
            app,
            model,
            enabled,
            performance,
            allow_download,
            speaker,
            language,
        );
        Err("Giọng AI tại máy hiện dùng trên Windows x64.".into())
    }
}

#[derive(Serialize)]
pub struct OfflineTtsAudio {
    pub base64_data: String,
    pub mime_type: &'static str,
    pub byte_len: usize,
}

#[tauri::command]
pub async fn offline_tts_synthesize(
    app: AppHandle,
    text: String,
    voice: Option<String>,
    language: Option<String>,
) -> Result<OfflineTtsAudio, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            windows_voice::synthesize(app, text, voice.as_deref(), language.as_deref())
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (app, text, voice, language);
        Err("Giọng AI tại máy hiện dùng trên Windows x64.".into())
    }
}

#[tauri::command]
pub async fn offline_tts_delete(
    app: AppHandle,
    model: String,
) -> Result<OfflineVoiceStatus, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            remove_model(&app, &model)?;
            offline_tts_status(app)
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (app, model);
        Err("Giọng AI tại máy hiện dùng trên Windows x64.".into())
    }
}

#[cfg(all(windows, target_arch = "x86_64"))]
pub(crate) use windows_voice::run_worker;
