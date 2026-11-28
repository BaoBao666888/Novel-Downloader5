// Disk-backed compatibility playback for clear fragmented MP4 returned by a source.
use std::{
    collections::HashMap,
    fs::{self, File},
    io::Write,
    path::PathBuf,
    process::{Command, Stdio},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    time::{Duration, Instant},
};

use serde::Serialize;
use tauri::{AppHandle, Manager, Window, ipc};
use tauri_plugin_dialog::DialogExt;

const INPUT_LIMIT: usize = 96 * 1024 * 1024;
const OUTPUT_LIMIT: u64 = 256 * 1024 * 1024;
const MISSING_DECODER: &str =
    "Cần FFmpeg 7.1 trở lên có libx264. Chọn FFmpeg trong Cài đặt → Môi trường chạy.";
const CONFIG: &str = "ffmpeg-runtime.json";

#[derive(Default)]
pub struct MediaCompatibility(Mutex<HashMap<String, Arc<Conversion>>>);

pub(crate) struct Conversion {
    dir: tempfile::TempDir,
    ffmpeg: PathBuf,
    input: Mutex<Option<(File, usize)>>,
    cancelled: AtomicBool,
    ready: AtomicBool,
}

impl Conversion {
    pub(crate) fn output(&self) -> Option<PathBuf> {
        self.ready
            .load(Ordering::Acquire)
            .then(|| self.dir.path().join("video.mp4"))
    }

    fn stop(&self) -> bool {
        self.cancelled.load(Ordering::Acquire)
    }
}

pub(crate) fn lookup(app: &AppHandle, key: &str) -> Option<Arc<Conversion>> {
    app.state::<MediaCompatibility>()
        .0
        .lock()
        .ok()?
        .get(key)
        .cloned()
}

fn path_ffmpeg() -> Option<PathBuf> {
    let path = std::env::var_os("PATH")?;
    let exe = if cfg!(windows) {
        "ffmpeg.exe"
    } else {
        "ffmpeg"
    };
    std::env::split_paths(&path)
        .filter(|directory| directory.is_absolute())
        .map(|directory| directory.join(exe))
        .find(|candidate| candidate.is_file())
}

#[derive(Serialize)]
pub struct MediaRuntimeStatus {
    path: Option<PathBuf>,
    source: &'static str,
    ready: bool,
}

fn selected_runtime(app: &AppHandle) -> Result<MediaRuntimeStatus, String> {
    let config = crate::app_storage::root(app)?.join(CONFIG);
    let (path, source) = match fs::read(config) {
        Ok(bytes) => (
            Some(serde_json::from_slice::<PathBuf>(&bytes).map_err(|err| err.to_string())?),
            "custom",
        ),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            if let Some(file) = crate::release_trust::resource(app, crate::release_trust::FFMPEG)
                .filter(|path| path.is_file())
            {
                (Some(file), "bundled")
            } else {
                (path_ffmpeg(), "path")
            }
        }
        Err(err) => return Err(err.to_string()),
    };
    let ready = path.as_ref().is_some_and(|file| file.is_file());
    Ok(MediaRuntimeStatus {
        path,
        source,
        ready,
    })
}

#[tauri::command]
pub fn media_runtime_status(app: AppHandle) -> Result<MediaRuntimeStatus, String> {
    selected_runtime(&app)
}

#[tauri::command]
pub async fn media_runtime_choose(window: Window) -> Result<MediaRuntimeStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn FFmpeg")
            .add_filter("FFmpeg", &["exe"])
            .blocking_pick_file()
        {
            let file = file.into_path().map_err(|err| err.to_string())?;
            if !file.is_file()
                || !file
                    .file_name()
                    .and_then(|name| name.to_str())
                    .is_some_and(|name| name.eq_ignore_ascii_case("ffmpeg.exe"))
            {
                return Err("Hãy chọn tệp ffmpeg.exe.".into());
            }
            let path = crate::app_storage::root(window.app_handle())?.join(CONFIG);
            crate::app_storage::write_json(&path, &file).map_err(|err| err.to_string())?;
        }
        selected_runtime(window.app_handle())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub fn media_runtime_reset(app: AppHandle) -> Result<MediaRuntimeStatus, String> {
    match fs::remove_file(crate::app_storage::root(&app)?.join(CONFIG)) {
        Ok(()) => {}
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {}
        Err(err) => return Err(err.to_string()),
    }
    selected_runtime(&app)
}

#[tauri::command]
pub fn media_compat_begin(app: AppHandle) -> Result<String, String> {
    let runtime = selected_runtime(&app)?;
    let ffmpeg = runtime
        .path
        .filter(|file| file.is_file())
        .ok_or(MISSING_DECODER)?;
    if runtime.source == "bundled"
        && !app
            .state::<crate::release_trust::ReleaseTrust>()
            .verify_file(crate::release_trust::FFMPEG, &ffmpeg)
    {
        return Err("FFmpeg đi kèm không khớp chữ ký bộ cài.".into());
    }
    let state = app.state::<MediaCompatibility>();
    let mut jobs = state.0.lock().map_err(|_| "Trình phát đang bận.")?;
    if jobs.len() >= 2 {
        return Err("Trình phát đang chuẩn bị luồng khác.".into());
    }
    let mut bytes = [0u8; 24];
    getrandom::fill(&mut bytes).map_err(|_| "Không mở được phiên phát.")?;
    let key = novel_studio_core::vbook::package::content_key(&bytes);
    let dir = tempfile::Builder::new()
        .prefix("novel-studio-playback-")
        .tempdir()
        .map_err(|e| e.to_string())?;
    let input = File::create(dir.path().join("input.mp4")).map_err(|e| e.to_string())?;
    jobs.insert(
        key.clone(),
        Arc::new(Conversion {
            dir,
            ffmpeg,
            input: Mutex::new(Some((input, 0))),
            cancelled: AtomicBool::new(false),
            ready: AtomicBool::new(false),
        }),
    );
    Ok(key)
}

#[tauri::command]
pub fn media_compat_append(app: AppHandle, request: ipc::Request<'_>) -> Result<(), String> {
    let key = request
        .headers()
        .get("x-studio-transfer")
        .and_then(|value| value.to_str().ok())
        .ok_or("Phiên phát không hợp lệ.")?;
    let job = lookup(&app, key)
        .filter(|job| !job.stop())
        .ok_or("Phiên phát đã đóng.")?;
    let ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("Đoạn video không hợp lệ.".into());
    };
    let mut input = job.input.lock().map_err(|_| "Trình phát đang bận.")?;
    let (file, size) = input.as_mut().ok_or("Phiên phát đã nhận đủ dữ liệu.")?;
    if bytes.is_empty() || bytes.len() > 24 * 1024 * 1024 || *size + bytes.len() > INPUT_LIMIT {
        return Err("Luồng phát vượt dung lượng xử lý.".into());
    }
    file.write_all(bytes).map_err(|e| e.to_string())?;
    *size += bytes.len();
    Ok(())
}

fn convert(job: &Conversion) -> Result<(), String> {
    let (input, size) = job
        .input
        .lock()
        .map_err(|_| "Trình phát đang bận.")?
        .take()
        .ok_or("Phiên phát đã bắt đầu.")?;
    drop(input);
    if job.stop() || size == 0 {
        return Err("Phiên phát đã đóng.".into());
    }
    let output = job.dir.path().join("video.mp4");
    let mut command = Command::new(&job.ffmpeg);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    // The adapter accepts MP4 only. FFmpeg opens local files rather than source URLs.
    command.current_dir(job.dir.path()).args([
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-protocol_whitelist",
        "file,pipe",
        "-enable_drefs",
        "0",
        "-f",
        "mov",
        "-threads",
        "2",
        "-i",
        "input.mp4",
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-map_metadata",
        "-1",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-crf",
        "23",
        "-pix_fmt",
        "yuv420p",
        "-threads",
        "2",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-fs",
        "268435456",
        "video.mp4",
    ]);
    let mut child = command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| MISSING_DECODER)?;
    let start = Instant::now();
    let exit = loop {
        if job.stop() || start.elapsed() > Duration::from_secs(280) {
            let _ = child.kill();
            let _ = child.wait();
            return Err("Đã dừng chuẩn bị video.".into());
        }
        match child.try_wait() {
            Ok(Some(exit)) => break exit,
            Ok(None) => std::thread::sleep(Duration::from_millis(65)),
            Err(err) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(err.to_string());
            }
        }
    };
    let _ = fs::remove_file(job.dir.path().join("input.mp4"));
    let bytes = output.metadata().map(|meta| meta.len()).unwrap_or_default();
    if bytes >= OUTPUT_LIMIT {
        return Err("Video sau xử lý vượt dung lượng cho phép.".into());
    }
    if !exit.success() || bytes < 1024 {
        return Err(
            "Không giải mã được luồng ByteVC2 bằng FFmpeg. Cần bản 7.1 trở lên có libx264.".into(),
        );
    }
    job.ready.store(true, Ordering::Release);
    Ok(())
}

#[tauri::command]
pub async fn media_compat_play(app: AppHandle, key: String) -> Result<String, String> {
    let job = lookup(&app, &key).ok_or("Phiên phát đã đóng.")?;
    tauri::async_runtime::spawn_blocking(move || convert(&job))
        .await
        .map_err(|err| err.to_string())??;
    Ok(crate::vbook_media::endpoint(&key))
}

#[tauri::command]
pub fn media_compat_close(app: AppHandle, key: String) {
    if let Ok(mut jobs) = app.state::<MediaCompatibility>().0.lock()
        && let Some(job) = jobs.remove(&key)
    {
        job.cancelled.store(true, Ordering::Release);
    }
}

pub fn close_all(app: &AppHandle) {
    if let Ok(mut jobs) = app.state::<MediaCompatibility>().0.lock() {
        for (_, job) in jobs.drain() {
            job.cancelled.store(true, Ordering::Release);
        }
    }
}
