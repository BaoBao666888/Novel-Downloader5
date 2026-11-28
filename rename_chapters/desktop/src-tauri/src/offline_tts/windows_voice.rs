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
use tauri::{AppHandle, Manager, Window};
use tauri_plugin_dialog::DialogExt;
use windows_sys::Win32::Foundation::{FreeLibrary, HMODULE};
use windows_sys::Win32::System::LibraryLoader::{
    GetProcAddress, LOAD_LIBRARY_SEARCH_DEFAULT_DIRS, LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR,
    LoadLibraryExW,
};

use super::{OfflineTtsAudio, SETTINGS};

const MODEL: &str = "vi_VN-vais1000-medium.onnx";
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

impl VoicePaths {
    fn complete(&self) -> bool {
        self.engine.is_absolute()
            && self.voice.is_absolute()
            && self.engine.join(LIBRARY).is_file()
            && self.engine.join("onnxruntime.dll").is_file()
            && self.voice.join(MODEL).is_file()
            && self.voice.join("tokens.txt").is_file()
            && self.voice.join("espeak-ng-data").is_dir()
    }
}

fn read_paths(app: &AppHandle) -> Result<Option<VoicePaths>, String> {
    let path = crate::app_storage::root(app)?.join(SETTINGS);
    match fs::read(path) {
        Ok(data) => serde_json::from_slice(&data)
            .map(Some)
            .map_err(|err| err.to_string()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.to_string()),
    }
}

pub(super) fn installed(app: &AppHandle) -> Result<bool, String> {
    Ok(read_paths(app)?.is_some_and(|paths| paths.complete()))
}

pub(super) fn configure(window: Window) -> Result<bool, String> {
    let pick = |title| {
        window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title(title)
            .blocking_pick_folder()
            .map(|path| path.into_path().map_err(|err| err.to_string()))
            .transpose()
    };
    let Some(engine) = pick("Chọn thư mục lib của Sherpa-ONNX 1.12.40 x64")? else {
        return Ok(false);
    };
    let Some(voice) = pick("Chọn thư mục model tiếng Việt vais1000-medium")? else {
        return Ok(false);
    };
    let paths = VoicePaths { engine, voice };
    if !paths.complete() {
        return Err("Thiếu DLL, model hoặc dữ liệu phát âm trong thư mục đã chọn.".into());
    }
    let _guard = INFERENCE.lock().map_err(|err| err.to_string())?;
    // Verify the actual runtime and files before replacing a previously selected voice.
    worker_audio(&paths, "Chào bạn.")?;
    crate::app_storage::write_json(
        &crate::app_storage::root(window.app_handle())?.join(SETTINGS),
        &paths,
    )
    .map_err(|err| err.to_string())?;
    Ok(true)
}

pub(super) fn synthesize(app: AppHandle, text: String) -> Result<OfflineTtsAudio, String> {
    let text = text.trim();
    if text.is_empty() || text.len() > MAX_TEXT || text.contains('\0') {
        return Err("Đoạn đọc trống hoặc quá dài.".into());
    }
    let _guard = INFERENCE.lock().map_err(|err| err.to_string())?;
    let paths = read_paths(&app)?
        .filter(VoicePaths::complete)
        .ok_or("Hãy chọn bộ giọng AI trong cài đặt trình nghe.")?;
    let bytes = worker_audio(&paths, text)?;
    Ok(OfflineTtsAudio {
        base64_data: novel_studio_core::vbook::package::encode_base64(&bytes),
        mime_type: "audio/wav",
        byte_len: bytes.len(),
    })
}

fn worker_audio(paths: &VoicePaths, text: &str) -> Result<Vec<u8>, String> {
    let stage = tempfile::tempdir().map_err(|err| err.to_string())?;
    let wav = stage.path().join("speech.wav");
    let mut child = Command::new(std::env::current_exe().map_err(|err| err.to_string())?)
        .arg(WORKER)
        .arg(&paths.engine)
        .arg(&paths.voice)
        .arg(&wav)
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
        let wav = generate(&paths, &text)?;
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

fn generate(paths: &VoicePaths, text: &str) -> Option<Vec<u8>> {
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

    let model = CString::new(paths.voice.join(MODEL).to_str()?).ok()?;
    let tokens = CString::new(paths.voice.join("tokens.txt").to_str()?).ok()?;
    let data_dir = CString::new(paths.voice.join("espeak-ng-data").to_str()?).ok()?;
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
    config.model.num_threads = 2;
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
