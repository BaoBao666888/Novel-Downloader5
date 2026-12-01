use super::{CHANGE, DIRECTORY, VERSION, hardware_details, load_library, packs};
use crate::offline_asr::{AsrModel, AsrOption, AsrStatus};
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
const SETTINGS: &str = "recognition-model.json";
const MAX_BYTES: usize = 20 * 16_000 * 2;
static DECODING: Mutex<()> = Mutex::new(());

pub(super) fn try_pause() -> Result<std::sync::MutexGuard<'static, ()>, String> {
    DECODING
        .try_lock()
        .map_err(|_| "Hãy dừng nhận dạng phụ đề trước khi gỡ model.".into())
}

pub(crate) fn status(root: &Path) -> Result<AsrStatus, String> {
    let folder = root.join(DIRECTORY);
    let runtime_ready = packs::runtime_ready(&folder.join(packs::RUNTIME_DIR));
    let (cores, memory) = hardware_details();
    let models: Vec<_> = packs::ASR_MODELS.iter().map(|item| {
        let installed = item.ready(&folder.join(item.pack.id));
        AsrOption {
            id: item.model,
            name: item.pack.name,
            installed,
            ready: runtime_ready && installed,
            bytes: if runtime_ready { 0 } else { packs::RUNTIME.bytes }
                + if installed { 0 } else { item.pack.bytes },
            ram_gb: item.ram_gb,
            logical_cores: item.logical_cores,
            disk_mb: item.disk_mb,
            fits: cores >= item.logical_cores
                && memory >= u64::from(item.ram_gb) * 950_000_000,
        }
    }).collect();
    let recommended = models.iter().rev().find(|model| model.fits && model.id != AsrModel::SenseVoice).map_or(AsrModel::Tiny, |model| model.id);
    let selected = match fs::File::open(folder.join(SETTINGS)) {
        Ok(file) => serde_json::from_reader(file).map_err(|err| err.to_string())?,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            models.iter().find(|model| model.installed).map_or(recommended, |model| model.id)
        }
        Err(err) => return Err(err.to_string()),
    };
    Ok(AsrStatus { supported: true, selected, recommended, models })
}

pub(crate) fn install(app: &AppHandle, model: AsrModel) -> Result<(), String> {
    let _change = CHANGE
        .try_lock()
        .map_err(|_| "Một lượt cài giọng hoặc phụ đề đang chạy.")?;
    let folder = crate::app_storage::root(app)?.join(DIRECTORY);
    for pack in [&packs::RUNTIME, &packs::asr(model).pack] {
        packs::install(app, &folder, pack).map_err(|err| err.to_string())?;
    }
    crate::app_storage::write_json(&folder.join(SETTINGS), &model).map_err(|err| err.to_string())
}

pub(crate) fn decode(
    app: &AppHandle,
    model: AsrModel,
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
    let folder = crate::app_storage::root(app)?.join(DIRECTORY);
    let pack = packs::asr(model);
    let engine = folder.join(packs::RUNTIME_DIR);
    let model_dir = folder.join(pack.pack.id);
    if !packs::runtime_ready(&engine) || !pack.ready(&model_dir) {
        return Err("Hãy cài model tạo phụ đề đã chọn.".into());
    }
    // Skip silence before touching the model. Whisper can hallucinate on silence.
    if pcm
        .chunks_exact(2)
        .all(|s| i16::from_le_bytes([s[0], s[1]]).unsigned_abs() < 80)
    {
        return Ok(Vec::new());
    }
    let (cores, ram) = hardware_details();
    let threads = if ram < 7_600_000_000 { 1 } else { (cores / 3).clamp(1, 4) };
    let stage = tempfile::tempdir().map_err(|err| err.to_string())?;
    let output = stage.path().join("result.json");
    let mut child = Command::new(std::env::current_exe().map_err(|err| err.to_string())?)
        .arg(WORKER)
        .arg(engine)
        .arg(model_dir)
        .arg(&output)
        .arg(language)
        .arg(threads.to_string())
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
    let until = Instant::now() + Duration::from_secs(pack.timeout_secs);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() && sent.is_ok() => break,
            Ok(Some(_)) => return Err(format!("{} không nhận dạng được âm thanh.", pack.pack.name)),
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
    let result: RecognitionResult =
        serde_json::from_reader(fs::File::open(output).map_err(|e| e.to_string())?)
            .map_err(|err| err.to_string())?;
    let duration = pcm.len() as f64 / 32_000.0;
    if model == AsrModel::SenseVoice {
        return Ok(result.sense_cues(duration));
    }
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
struct RecognitionResult {
    #[serde(default)]
    text: String,
    #[serde(default)]
    tokens: Vec<String>,
    #[serde(default)]
    timestamps: Vec<f64>,
    #[serde(default)]
    segment_texts: Vec<String>,
    #[serde(default)]
    segment_timestamps: Vec<f64>,
    #[serde(default)]
    segment_durations: Vec<f64>,
}

impl RecognitionResult {
    fn sense_cues(&self, duration: f64) -> Vec<crate::offline_asr::Cue> {
        use crate::offline_asr::Cue;
        let mut cues: Vec<Cue> = Vec::new();
        let mut text = String::new();
        let mut start = 0.0;
        for (i, (token, time)) in self.tokens.iter().zip(&self.timestamps).enumerate() {
            if token.starts_with("<|") || !time.is_finite() || *time >= duration { continue; }
            if text.is_empty() { start = time.clamp(0.0, duration); }
            text.push_str(&token.replace('▁', " "));
            let next = self.timestamps.get(i + 1).copied().unwrap_or(duration);
            let last = i + 1 == self.tokens.len().min(self.timestamps.len());
            if last || text.ends_with(['。', '！', '？', '.', '?', '!']) || next - time > 0.75 || next - start > 4.5 {
                let end = next.min(time + 0.65).clamp(start, duration);
                let phrase = text.trim();
                if !phrase.is_empty() && !phrase.chars().any(char::is_alphanumeric) {
                    if let Some(previous) = cues.last_mut() {
                        previous.text.push_str(phrase);
                        previous.end = previous.end.max(end);
                    }
                } else if start < end && !phrase.is_empty() {
                    cues.push(Cue { start, end, text: phrase.to_owned() });
                }
                text.clear();
            }
        }
        if cues.is_empty() && !self.text.trim().is_empty() {
            cues.push(Cue { start: 0.0, end: duration, text: self.text.trim().to_owned() });
        }
        cues
    }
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
        let id = model.file_name()?.to_str()?;
        let pack = packs::ASR_MODELS.iter().find(|pack| pack.pack.id == id)?;
        if args.next().is_some()
            || !(1..=4).contains(&threads)
            || !packs::runtime_ready(&engine)
            || !pack.ready(&model)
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
            recognize(&engine, &model, pack, &lang, threads, &samples)?,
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
struct SenseVoice {
    model: *const c_char,
    language: *const c_char,
    use_itn: i32,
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
    family_options: [u64; 4],
    sense_voice: SenseVoice,
    other_models: [u64; 41],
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
    assert!(std::mem::offset_of!(Model, sense_voice) == 152);
    assert!(size_of::<Model>() == 504);
    assert!(std::mem::offset_of!(Model, tokens) == 96);
    assert!(size_of::<Config>() == 608);
    assert!(std::mem::offset_of!(Config, decoding_method) == 528);
};

fn recognize(
    engine: &Path,
    model: &Path,
    pack: &packs::AsrPack,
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
    let files = pack.files;
    let model_file = path(files[0])?;
    let tokens = path(files.last()?)?;
    let sense = pack.model == AsrModel::SenseVoice;
    let decoder = if sense { None } else { Some(path(files[1])?) };
    let language = CString::new(if sense && !matches!(lang, "zh" | "en" | "ja" | "ko" | "yue") { "auto" } else { lang }).ok()?;
    // C structures contain only numeric values and nullable pointers.
    let mut config: Config = unsafe { std::mem::zeroed() };
    config.sample_rate = 16_000;
    config.feature_dimension = 80;
    if let Some(ref decoder) = decoder {
        config.model.whisper = Whisper {
        encoder: model_file.as_ptr(),
        decoder: decoder.as_ptr(),
        language: language.as_ptr(),
        task: c"transcribe".as_ptr(),
        tail_paddings: -1,
        token_timestamps: 0,
        segment_timestamps: 1,
        };
    } else {
        config.model.sense_voice = SenseVoice { model: model_file.as_ptr(), language: language.as_ptr(), use_itn: 1 };
    }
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
