use super::{CHANGE, DIRECTORY, VERSION, VoicePerformance, load_library, packs, threads};
use std::ffi::{CStr, CString, c_char, c_void};
use std::fs;
use std::io::{Read, Write};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use windows_sys::Win32::System::LibraryLoader::GetProcAddress;

use serde::Deserialize;
use tauri::AppHandle;

const WORKER: &str = "--novel-studio-offline-captions";
const MAX_BYTES: usize = 20 * 16_000 * 2;
static DECODING: Mutex<()> = Mutex::new(());

pub(super) fn try_pause() -> Result<std::sync::MutexGuard<'static, ()>, String> {
    DECODING
        .try_lock()
        .map_err(|_| "Hãy dừng nhận dạng phụ đề trước khi gỡ model.".into())
}

pub(crate) fn status(root: &Path) -> (bool, usize) {
    let folder = root.join(DIRECTORY);
    let runtime_ready = packs::runtime_ready(&folder.join(packs::RUNTIME_DIR));
    let model_ready = packs::asr_ready(&folder.join(packs::ASR.id));
    let bytes = if runtime_ready {
        0
    } else {
        packs::RUNTIME.bytes
    } + if model_ready { 0 } else { packs::ASR.bytes };
    (runtime_ready && model_ready, bytes)
}

pub(crate) fn install(app: &AppHandle) -> Result<(), String> {
    let _change = CHANGE
        .try_lock()
        .map_err(|_| "Một lượt cài giọng hoặc phụ đề đang chạy.")?;
    let folder = crate::app_storage::root(app)?.join(DIRECTORY);
    for pack in [&packs::RUNTIME, &packs::ASR] {
        packs::install(app, &folder, pack).map_err(|err| err.to_string())?;
    }
    Ok(())
}

pub(crate) fn decode(
    app: &AppHandle,
    pcm: &[u8],
    language: &str,
    cancelled: &std::sync::atomic::AtomicBool,
) -> Result<Vec<crate::offline_asr::Cue>, String> {
    let _busy = DECODING.lock().map_err(|err| err.to_string())?;
    let stopped = || cancelled.load(std::sync::atomic::Ordering::Acquire);
    if stopped() {
        return Err("Đã dừng tạo phụ đề.".into());
    }
    if pcm.is_empty() || pcm.len() > MAX_BYTES || !pcm.len().is_multiple_of(2) {
        return Err("Đoạn âm thanh vượt giới hạn.".into());
    }
    let root = crate::app_storage::root(app)?;
    if !status(&root).0 {
        return Err("Hãy cài bộ tạo phụ đề tại máy.".into());
    }
    // Skip silence before touching the model. Whisper can hallucinate on silence.
    if pcm
        .chunks_exact(2)
        .all(|s| i16::from_le_bytes([s[0], s[1]]).unsigned_abs() < 80)
    {
        return Ok(Vec::new());
    }
    let folder = root.join(DIRECTORY);
    let stage = tempfile::tempdir().map_err(|err| err.to_string())?;
    let output = stage.path().join("result.json");
    let mut child = Command::new(std::env::current_exe().map_err(|err| err.to_string())?)
        .arg(WORKER)
        .arg(folder.join(packs::RUNTIME_DIR))
        .arg(folder.join(packs::ASR.id))
        .arg(&output)
        .arg(language)
        .arg(threads(VoicePerformance::Auto).to_string())
        .creation_flags(0x0800_0000)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|err| err.to_string())?;
    let sent = child
        .stdin
        .take()
        .expect("piped worker stdin")
        .write_all(pcm);
    let until = Instant::now() + Duration::from_secs(50);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() && sent.is_ok() => break,
            Ok(Some(_)) => return Err("Không nhận dạng được âm thanh bằng Whisper.".into()),
            Ok(None) if !stopped() && Instant::now() < until => {
                std::thread::sleep(Duration::from_millis(30))
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(if stopped() {
                    "Đã dừng tạo phụ đề."
                } else {
                    "Nhận dạng âm thanh quá thời gian."
                }
                .into());
            }
        }
    }
    let result: WhisperResult =
        serde_json::from_reader(fs::File::open(output).map_err(|e| e.to_string())?)
            .map_err(|err| err.to_string())?;
    let duration = pcm.len() as f64 / 32_000.0;
    Ok(result
        .segment_texts
        .into_iter()
        .zip(result.segment_timestamps)
        .zip(result.segment_durations)
        .filter_map(|((text, start), length)| {
            let start = start.clamp(0.0, duration);
            let end = (start + length).clamp(0.0, duration);
            let text = text.trim();
            (start < end && !text.is_empty()).then(|| crate::offline_asr::Cue {
                start,
                end,
                text: text.to_owned(),
            })
        })
        .collect())
}

#[derive(Deserialize)]
struct WhisperResult {
    #[serde(default)]
    segment_texts: Vec<String>,
    #[serde(default)]
    segment_timestamps: Vec<f64>,
    #[serde(default)]
    segment_durations: Vec<f64>,
}

pub(crate) fn run_worker() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    if args.next()?.as_os_str() != WORKER {
        return None;
    }
    let mut run = || {
        let engine = PathBuf::from(args.next()?);
        let model = PathBuf::from(args.next()?);
        let output = PathBuf::from(args.next()?);
        let lang = args.next()?.into_string().ok()?;
        let threads: i32 = args.next()?.to_str()?.parse().ok()?;
        if args.next().is_some()
            || !(1..=2).contains(&threads)
            || !packs::runtime_ready(&engine)
            || !packs::asr_ready(&model)
        {
            return None;
        }
        let mut pcm = Vec::new();
        std::io::stdin()
            .take((MAX_BYTES + 1) as u64)
            .read_to_end(&mut pcm)
            .ok()?;
        if pcm.len() < 2 || pcm.len() > MAX_BYTES || !pcm.len().is_multiple_of(2) {
            return None;
        }
        let samples: Vec<_> = pcm
            .chunks_exact(2)
            .map(|sample| f32::from(i16::from_le_bytes([sample[0], sample[1]])) / 32768.0)
            .collect();
        fs::write(
            output,
            recognize(&engine, &model, &lang, threads, &samples)?,
        )
        .ok()
    };
    Some(if run().is_some() { 0 } else { 1 })
}

// Field sizes and offsets are from the Sherpa-ONNX v1.12.40 x64 C header.
// Model families that are unused remain zero-initialized.
#[repr(C)]
struct Whisper {
    encoder: *const c_char,
    decoder: *const c_char,
    language: *const c_char,
    task: *const c_char,
    tail_paddings: i32,
    token_timestamps: i32,
    segment_timestamps: i32,
}

#[repr(C)]
struct Model {
    other_encoders: [u64; 5],
    whisper: Whisper,
    tdnn: u64,
    tokens: *const c_char,
    threads: i32,
    debug: i32,
    provider: *const c_char,
    other_models: [u64; 48],
}

#[repr(C)]
struct Config {
    sample_rate: i32,
    feature_dimension: i32,
    model: Model,
    language_model: [u64; 2],
    decoding_method: *const c_char,
    remaining: [u64; 9],
}

const _: () = {
    assert!(size_of::<Model>() == 504);
    assert!(std::mem::offset_of!(Model, tokens) == 96);
    assert!(size_of::<Config>() == 608);
    assert!(std::mem::offset_of!(Config, decoding_method) == 528);
};

fn recognize(
    engine: &Path,
    model: &Path,
    lang: &str,
    threads: i32,
    samples: &[f32],
) -> Option<Vec<u8>> {
    let library = load_library(&engine.join(super::LIBRARY))?;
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
    type Handle = *const c_void;
    let create = symbol!(
        c"SherpaOnnxCreateOfflineRecognizer",
        unsafe extern "C" fn(*const Config) -> Handle
    );
    let destroy = symbol!(
        c"SherpaOnnxDestroyOfflineRecognizer",
        unsafe extern "C" fn(Handle)
    );
    let stream = symbol!(
        c"SherpaOnnxCreateOfflineStream",
        unsafe extern "C" fn(Handle) -> Handle
    );
    let close = symbol!(
        c"SherpaOnnxDestroyOfflineStream",
        unsafe extern "C" fn(Handle)
    );
    let accept = symbol!(
        c"SherpaOnnxAcceptWaveformOffline",
        unsafe extern "C" fn(Handle, i32, *const f32, i32)
    );
    let decode = symbol!(
        c"SherpaOnnxDecodeOfflineStream",
        unsafe extern "C" fn(Handle, Handle)
    );
    let result = symbol!(
        c"SherpaOnnxGetOfflineStreamResultAsJson",
        unsafe extern "C" fn(Handle) -> *const c_char
    );
    let free = symbol!(
        c"SherpaOnnxDestroyOfflineStreamResultJson",
        unsafe extern "C" fn(*const c_char)
    );
    let model = dunce::simplified(model);
    let path = |name| CString::new(model.join(name).to_str()?).ok();
    let encoder = path(packs::ASR_FILES[0])?;
    let decoder = path(packs::ASR_FILES[1])?;
    let tokens = path(packs::ASR_FILES[2])?;
    let language = CString::new(lang).ok()?;
    // C structures contain only numeric values and nullable pointers.
    let mut config: Config = unsafe { std::mem::zeroed() };
    config.sample_rate = 16_000;
    config.feature_dimension = 80;
    config.model.whisper = Whisper {
        encoder: encoder.as_ptr(),
        decoder: decoder.as_ptr(),
        language: language.as_ptr(),
        task: c"transcribe".as_ptr(),
        tail_paddings: -1,
        token_timestamps: 0,
        segment_timestamps: 1,
    };
    config.model.tokens = tokens.as_ptr();
    config.model.threads = threads;
    config.model.provider = c"cpu".as_ptr();
    config.decoding_method = c"greedy_search".as_ptr();

    let recognizer = unsafe { create(&config) };
    if recognizer.is_null() {
        return None;
    }
    let input = unsafe { stream(recognizer) };
    let mut json = None;
    if !input.is_null() {
        unsafe {
            accept(input, 16_000, samples.as_ptr(), samples.len() as i32);
            decode(recognizer, input);
            let output = result(input);
            if !output.is_null() {
                json = Some(CStr::from_ptr(output).to_bytes().to_vec());
                free(output);
            }
            close(input);
        }
    }
    unsafe { destroy(recognizer) };
    json
}
