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
}

#[derive(Serialize)]
pub struct OfflineVoiceStatus {
    supported: bool,
    configured: bool,
    runtime_ready: bool,
    runtime_bytes: usize,
    selected: Option<String>,
    recommended: &'static str,
    performance: VoicePerformance,
    threads: usize,
    models: Vec<OfflineVoiceModel>,
}

#[cfg(all(windows, target_arch = "x86_64"))]
mod windows_voice;
#[cfg(all(windows, target_arch = "x86_64"))]
pub(crate) use windows_voice::asr;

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
            runtime_ready: false,
            runtime_bytes: 0,
            selected: None,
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
) -> Result<OfflineVoiceStatus, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            windows_voice::change(&app, &model, enabled, performance, allow_download)
        })
        .await
        .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (app, model, enabled, performance, allow_download);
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
) -> Result<OfflineTtsAudio, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || windows_voice::synthesize(app, text))
            .await
            .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = (app, text);
        Err("Giọng AI tại máy hiện dùng trên Windows x64.".into())
    }
}

#[cfg(all(windows, target_arch = "x86_64"))]
pub(crate) use windows_voice::run_worker;
