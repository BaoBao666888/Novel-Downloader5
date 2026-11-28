use std::ffi::{CStr, CString, c_char, c_void};
use std::fs;
use std::io::{Read, Write};
use std::os::windows::ffi::OsStrExt;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use windows_sys::Win32::Foundation::{FreeLibrary, HMODULE};
use windows_sys::Win32::System::LibraryLoader::{
    GetProcAddress, LOAD_LIBRARY_SEARCH_DEFAULT_DIRS, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR,
    LoadLibraryExW,
};

use super::{
    DIRECTORY, OfflineTtsAudio, OfflineVoiceModel, OfflineVoiceStatus, SETTINGS, VoicePerformance,
};

#[path = "packs.rs"]
mod packs;

#[path = "windows_asr.rs"]
pub(crate) mod asr;

const LIBRARY: &str = "sherpa-onnx-c-api.dll";
const VERSION: &CStr = c"1.12.40";
const WORKER: &str = "--novel-studio-offline-voice";
const MAX_TEXT: usize = 2400;
const MAX_WAV: usize = 8 << 20;
static INFERENCE: Mutex<()> = Mutex::new(());

#[derive(Deserialize, Serialize)]
struct VoicePaths {
    engine: PathBuf,
    voice: PathBuf,
}

#[derive(Default, Deserialize, Serialize)]
struct VoiceSettings {
    #[serde(default)]
    model: Option<String>,
    #[serde(default)]
    performance: VoicePerformance,
    #[serde(default)]
    enabled: Option<bool>,
    #[serde(flatten)]
    legacy: Option<VoicePaths>,
}

impl VoicePaths {
    fn complete(&self) -> bool {
        self.engine.is_absolute()
            && self.voice.is_absolute()
            && self.engine.join(LIBRARY).is_file()
            && self.engine.join("onnxruntime.dll").is_file()
            && packs::voice_file(&self.voice).is_some()
    }
}

impl VoiceSettings {
    fn read(root: &Path) -> Result<Self, String> {
        match fs::read(root.join(SETTINGS)) {
            Ok(data) => serde_json::from_slice(&data).map_err(|err| err.to_string()),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(Self::default()),
            Err(err) => Err(err.to_string()),
        }
    }

    fn paths(&self, root: &Path) -> Option<VoicePaths> {
        if self.enabled == Some(false) {
            return None;
        }
        if let Some(model) = &self.model {
            if !packs::MODELS.iter().any(|pack| pack.id == model) {
                return None;
            }
            let managed = root.join(DIRECTORY);
            return Some(VoicePaths {
                engine: managed.join(packs::RUNTIME_DIR),
                voice: managed.join(model),
            });
        }
        self.legacy.as_ref().map(|paths| VoicePaths {
            engine: paths.engine.clone(),
            voice: paths.voice.clone(),
        })
    }
}

fn hardware() -> (usize, bool) {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let threads = std::thread::available_parallelism().map_or(1, std::num::NonZeroUsize::get);
    let mut memory = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..unsafe { std::mem::zeroed() }
    };
    let read = unsafe { GlobalMemoryStatusEx(&mut memory) } != 0;
    (
        threads,
        !read || threads <= 4 || memory.ullTotalPhys < 8_000_000_000,
    )
}

fn threads(performance: VoicePerformance) -> usize {
    let (logical, light) = hardware();
    match performance {
        VoicePerformance::Light => 1,
        VoicePerformance::Auto if light => 1,
        _ => (logical / 4).clamp(1, 2),
    }
}

pub(super) fn status(app: &AppHandle) -> Result<OfflineVoiceStatus, String> {
    let root = crate::app_storage::root(app)?;
    let settings = VoiceSettings::read(&root)?;
    let managed = root.join(DIRECTORY);
    Ok(OfflineVoiceStatus {
        supported: true,
        configured: settings.paths(&root).is_some_and(|paths| paths.complete()),
        runtime_ready: packs::runtime_ready(&managed.join(packs::RUNTIME_DIR)),
        runtime_bytes: packs::RUNTIME.bytes,
        selected: settings.model,
        recommended: if hardware().1 {
            packs::MODELS[0].id
        } else {
            packs::MODELS[1].id
        },
        performance: settings.performance,
        threads: threads(settings.performance),
        models: packs::MODELS
            .iter()
            .map(|pack| OfflineVoiceModel {
                id: pack.id,
                name: pack.name,
                language: pack.language,
                bytes: pack.bytes,
                installed: packs::model_ready(&managed.join(pack.id), pack.model_file),
            })
            .collect(),
    })
}

static CHANGE: Mutex<()> = Mutex::new(());

pub(super) fn change(
    app: &AppHandle,
    model: &str,
    enabled: bool,
    performance: VoicePerformance,
    allow_download: bool,
) -> Result<OfflineVoiceStatus, String> {
    let _change = CHANGE
        .try_lock()
        .map_err(|_| "Một thay đổi giọng AI đang chạy.")?;
    let root = crate::app_storage::root(app)?;
    let mut settings = VoiceSettings::read(&root)?;
    settings.performance = performance;
    if enabled {
        let pack = packs::MODELS
            .iter()
            .find(|pack| pack.id == model)
            .ok_or("Không tìm thấy giọng đọc này.")?;
        let managed = root.join(DIRECTORY);
        let runtime = managed.join(packs::RUNTIME_DIR);
        let voice = managed.join(pack.id);
        if !packs::runtime_ready(&runtime) || !packs::model_ready(&voice, pack.model_file) {
            if !allow_download {
                return Err("Cần tải bộ giọng đã chọn.".into());
            }
            packs::install(app, &managed, &packs::RUNTIME).map_err(|err| err.to_string())?;
            packs::install(app, &managed, pack).map_err(|err| err.to_string())?;
        }
        if settings.model.as_deref() != Some(model) || settings.enabled != Some(true) {
            let paths = VoicePaths {
                engine: runtime,
                voice,
            };
            let _guard = INFERENCE.lock().map_err(|err| err.to_string())?;
            worker_audio(&paths, "Chào bạn.", threads(performance))?;
        }
        settings.model = Some(model.to_owned());
    }
    settings.enabled = Some(enabled);
    crate::app_storage::write_json(&root.join(SETTINGS), &settings)
        .map_err(|err| err.to_string())?;
    status(app)
}

pub(super) fn synthesize(app: AppHandle, text: String) -> Result<OfflineTtsAudio, String> {
    let text = text.trim();
    if text.is_empty() || text.len() > MAX_TEXT || text.contains('\0') {
        return Err("Đoạn đọc trống hoặc quá dài.".into());
    }
    let _guard = INFERENCE.lock().map_err(|err| err.to_string())?;
    let root = crate::app_storage::root(&app)?;
    let settings = VoiceSettings::read(&root)?;
    let paths = settings
        .paths(&root)
        .filter(VoicePaths::complete)
        .ok_or("Hãy bật Giọng AI trong Cài đặt.")?;
    let bytes = worker_audio(&paths, text, threads(settings.performance))?;
    Ok(OfflineTtsAudio {
        base64_data: novel_studio_core::vbook::package::encode_base64(&bytes),
        mime_type: "audio/wav",
        byte_len: bytes.len(),
    })
}

fn worker_audio(paths: &VoicePaths, text: &str, threads: usize) -> Result<Vec<u8>, String> {
    let stage = tempfile::tempdir().map_err(|err| err.to_string())?;
    let wav = stage.path().join("speech.wav");
    let mut child = Command::new(std::env::current_exe().map_err(|err| err.to_string())?)
        .arg(WORKER)
        .arg(&paths.engine)
        .arg(&paths.voice)
        .arg(&wav)
        .arg(threads.to_string())
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|err| err.to_string())?;
    let sent = child
        .stdin
        .take()
        .expect("piped worker stdin")
        .write_all(text.as_bytes());
    let until = Instant::now() + Duration::from_secs(30);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if sent.is_ok() && status.success() => break,
            Ok(Some(_)) => return Err("Không đọc được bằng bộ giọng AI. Kiểm tra Sherpa-ONNX 1.12.40 x64 và model tiếng Việt.".into()),
            Ok(None) if Instant::now() < until => std::thread::sleep(Duration::from_millis(20)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Giọng AI mất quá nhiều thời gian để chuẩn bị đoạn này.".into());
            }
        }
    }
    let bytes = fs::read(wav).map_err(|err| err.to_string())?;
    if bytes.len() <= 44
        || bytes.len() > MAX_WAV
        || !bytes.starts_with(b"RIFF")
        || &bytes[8..12] != b"WAVE"
    {
        return Err("Giọng AI không trả âm thanh hợp lệ.".into());
    }
    Ok(bytes)
}

pub(crate) fn run_worker() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    if args.next()?.as_os_str() != WORKER {
        return None;
    }
    let code = (|| {
        let paths = VoicePaths {
            engine: args.next()?.into(),
            voice: args.next()?.into(),
        };
        let output = PathBuf::from(args.next()?);
        let threads: i32 = args.next()?.to_str()?.parse().ok()?;
        if !(1..=2).contains(&threads) {
            return None;
        }
        if args.next().is_some() || !paths.complete() {
            return None;
        }
        let mut text = String::new();
        std::io::stdin()
            .take(MAX_TEXT as u64 + 1)
            .read_to_string(&mut text)
            .ok()?;
        if text.trim().is_empty() || text.len() > MAX_TEXT {
            return None;
        }
        let wav = generate(&paths, &text, threads)?;
        fs::write(output, wav).ok()?;
        Some(0)
    })();
    Some(code.unwrap_or(1))
}

// The layouts come from sherpa-onnx v1.12.40's c-api.h on x64. The version is
// verified before passing any structure to the library. Unused model fields
// remain zero, using aligned slots sized to their respective C structures.
#[repr(C)]
struct Vits {
    model: *const c_char,
    lexicon: *const c_char,
    tokens: *const c_char,
    data_dir: *const c_char,
    noise_scale: f32,
    noise_scale_w: f32,
    length_scale: f32,
    dict_dir: *const c_char,
}

#[repr(C)]
struct Model {
    vits: Vits,
    num_threads: i32,
    debug: i32,
    provider: *const c_char,
    matcha: [u64; 7],
    kokoro: [u64; 8],
    kitten: [u64; 5],
    zipvoice: [u64; 8],
    pocket: [u64; 8],
    supertonic: [u64; 7],
}

#[repr(C)]
struct Config {
    model: Model,
    rule_fsts: *const c_char,
    max_num_sentences: i32,
    rule_fars: *const c_char,
    silence_scale: f32,
}

#[repr(C)]
struct Audio {
    samples: *const f32,
    count: i32,
    sample_rate: i32,
}

struct Library(HMODULE);
impl Drop for Library {
    fn drop(&mut self) {
        unsafe { FreeLibrary(self.0) };
    }
}

fn load_library(path: &Path) -> Option<Library> {
    let wide: Vec<_> = path.as_os_str().encode_wide().chain([0]).collect();
    let module = unsafe {
        LoadLibraryExW(
            wide.as_ptr(),
            std::ptr::null_mut(),
            LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_DEFAULT_DIRS,
        )
    };
    (!module.is_null()).then_some(Library(module))
}

fn generate(paths: &VoicePaths, text: &str, threads: i32) -> Option<Vec<u8>> {
    let library = load_library(&paths.engine.join(LIBRARY))?;
    macro_rules! symbol {
        ($name:literal, $signature:ty) => {
            unsafe {
                std::mem::transmute::<unsafe extern "system" fn() -> isize, $signature>(
                    GetProcAddress(library.0, $name.as_ptr().cast())?,
                )
            }
        };
    }
    let version = symbol!(
        c"SherpaOnnxGetVersionStr",
        unsafe extern "C" fn() -> *const c_char
    );
    let version = unsafe { version() };
    if version.is_null() || unsafe { CStr::from_ptr(version) } != VERSION {
        return None;
    }
    let create = symbol!(
        c"SherpaOnnxCreateOfflineTts",
        unsafe extern "C" fn(*const Config) -> *const c_void
    );
    let destroy = symbol!(
        c"SherpaOnnxDestroyOfflineTts",
        unsafe extern "C" fn(*const c_void)
    );
    let generate = symbol!(
        c"SherpaOnnxOfflineTtsGenerate",
        unsafe extern "C" fn(*const c_void, *const c_char, i32, f32) -> *const Audio
    );
    let free = symbol!(
        c"SherpaOnnxDestroyOfflineTtsGeneratedAudio",
        unsafe extern "C" fn(*const Audio)
    );

    // eSpeak appends its own "/" separator, which the verbatim Windows prefix rejects.
    let voice = dunce::simplified(&paths.voice);
    let model = CString::new(voice.join(packs::voice_file(voice)?).to_str()?).ok()?;
    let tokens = CString::new(voice.join("tokens.txt").to_str()?).ok()?;
    let data_dir = CString::new(voice.join("espeak-ng-data").to_str()?).ok()?;
    let text = CString::new(text).ok()?;
    // All fields are numbers, arrays of numbers or nullable C pointers.
    let mut config: Config = unsafe { std::mem::zeroed() };
    config.model.vits = Vits {
        model: model.as_ptr(),
        lexicon: std::ptr::null(),
        tokens: tokens.as_ptr(),
        data_dir: data_dir.as_ptr(),
        noise_scale: 0.5,
        noise_scale_w: 0.333,
        length_scale: 1.0,
        dict_dir: std::ptr::null(),
    };
    config.model.num_threads = threads;
    config.model.provider = c"cpu".as_ptr();
    config.max_num_sentences = 2;
    config.silence_scale = 0.2;

    let engine = unsafe { create(&config) };
    if engine.is_null() {
        return None;
    }
    let audio = unsafe { generate(engine, text.as_ptr(), 0, 1.0) };
    let wave = unsafe { audio.as_ref() }.and_then(encode_wave);
    if !audio.is_null() {
        unsafe { free(audio) };
    }
    unsafe { destroy(engine) };
    wave
}

fn encode_wave(audio: &Audio) -> Option<Vec<u8>> {
    if !(8_000..=96_000).contains(&audio.sample_rate)
        || audio.count <= 0
        || audio.count as usize > (MAX_WAV - 44) / 2
        || audio.samples.is_null()
    {
        return None;
    }
    let sample_rate = audio.sample_rate as u32;
    let len = audio.count as u32 * 2;
    let mut wav = Vec::with_capacity(44 + len as usize);
    wav.extend_from_slice(b"RIFF");
    wav.extend_from_slice(&(36 + len).to_le_bytes());
    wav.extend_from_slice(b"WAVEfmt \x10\0\0\0\x01\0\x01\0");
    wav.extend_from_slice(&sample_rate.to_le_bytes());
    wav.extend_from_slice(&(sample_rate * 2).to_le_bytes());
    wav.extend_from_slice(b"\x02\0\x10\0data");
    wav.extend_from_slice(&len.to_le_bytes());
    let samples = unsafe { std::slice::from_raw_parts(audio.samples, audio.count as usize) };
    for value in samples {
        let sample = (value.clamp(-1.0, 1.0) * i16::MAX as f32).round() as i16;
        wav.extend_from_slice(&sample.to_le_bytes());
    }
    Some(wav)
}
