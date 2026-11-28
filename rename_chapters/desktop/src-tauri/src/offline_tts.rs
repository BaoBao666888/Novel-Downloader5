use serde::Serialize;
use tauri::{AppHandle, Window};

pub(crate) const SETTINGS: &str = "offline-tts.json";
const SUPPORTED: bool = cfg!(all(windows, target_arch = "x86_64"));

#[derive(Serialize)]
pub struct OfflineVoiceStatus {
    supported: bool,
    configured: bool,
}

#[cfg(all(windows, target_arch = "x86_64"))]
mod windows_voice;

#[tauri::command]
pub fn offline_tts_status(app: AppHandle) -> Result<OfflineVoiceStatus, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    let configured = windows_voice::installed(&app)?;
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    let configured = {
        let _ = app;
        false
    };
    Ok(OfflineVoiceStatus {
        supported: SUPPORTED,
        configured,
    })
}

#[tauri::command]
pub async fn offline_tts_configure(window: Window) -> Result<bool, String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || windows_voice::configure(window))
            .await
            .map_err(|err| err.to_string())?
    }
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = window;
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
