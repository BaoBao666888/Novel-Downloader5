use super::{
    PADDLE_PRESETS, PaddlePreset, folder, model, paddle_path, path, verified_bytes, verified_file,
};
use super::{paddle, tesseract};
use serde::Serialize;
use std::{
    fs,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, AtomicU32, Ordering},
        mpsc,
    },
    time::{Duration, SystemTime},
};
use tauri::{
    AppHandle,
    ipc::{Channel, InvokeBody, Request},
};

pub(super) const STOPPED: &str = "Đã dừng nhận chữ.";
const BUSY: &str = "Đang nhận chữ ở ảnh khác.";
static NEXT_JOB: AtomicU32 = AtomicU32::new(1);
static ACTIVE: Mutex<Option<Arc<Job>>> = Mutex::new(None);
static WORKER: Mutex<Option<mpsc::SyncSender<StripRequest>>> = Mutex::new(None);

struct Job {
    number: u32,
    model: &'static str,
    dir: PathBuf,
    runtime: Option<PathBuf>,
    comic: bool,
    cancelled: AtomicBool,
    progress: Channel<f64>,
}

impl Job {
    fn check(&self) -> Result<(), String> {
        if self.cancelled.load(Ordering::Relaxed) {
            Err(STOPPED.into())
        } else {
            Ok(())
        }
    }
}

#[derive(Clone, Copy)]
pub(super) struct Bounds {
    pub x: usize,
    pub y: usize,
    pub width: usize,
    pub height: usize,
}

pub(super) struct Image<'a> {
    pub pixels: &'a [u8],
    pub width: usize,
    pub height: usize,
}

impl Image<'_> {
    pub fn bounds(&self) -> Bounds {
        Bounds {
            x: 0,
            y: 0,
            width: self.width,
            height: self.height,
        }
    }

    pub fn background(&self, rect: Bounds, outside: bool) -> String {
        let x = rect.x as isize;
        let y = rect.y as isize;
        let right = (rect.x + rect.width) as isize;
        let bottom = (rect.y + rect.height) as isize;
        let inset = (rect.width.min(rect.height) / 4).min(3) as isize;
        let corners = if outside {
            [
                (x - 2, y - 2),
                (right + 1, y - 2),
                (x - 2, bottom + 1),
                (right + 1, bottom + 1),
            ]
        } else {
            [
                (x + inset, y + inset),
                (right - inset, y + inset),
                (x + inset, bottom - inset),
                (right - inset, bottom - inset),
            ]
        };
        let mut values = [[0; 4]; 3];
        for (index, (x, y)) in corners.into_iter().enumerate() {
            let x = x.clamp(0, self.width as isize - 1) as usize;
            let y = y.clamp(0, self.height as isize - 1) as usize;
            let offset = (y * self.width + x) * 4;
            for (channel, values) in values.iter_mut().enumerate() {
                values[index] = self.pixels[offset + channel];
            }
        }
        let [r, g, b] = values.map(|mut channel| {
            channel.sort_unstable();
            (u16::from(channel[1]) + u16::from(channel[2])).div_ceil(2)
        });
        format!("#{r:02x}{g:02x}{b:02x}")
    }
}

#[derive(Serialize)]
pub(super) struct Line {
    pub text: String,
    pub x: usize,
    pub y: usize,
    pub width: usize,
    pub height: usize,
    pub background: String,
    pub block: Option<String>,
}

impl Line {
    pub fn new(rect: Bounds, text: String, image: &Image<'_>, block: Option<String>) -> Self {
        Self {
            text,
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            background: image.background(rect, block.is_some()),
            block,
        }
    }
}

#[derive(Default, Serialize)]
pub struct StripResult {
    pub(super) text: String,
    pub(super) lines: Vec<Line>,
}

#[derive(PartialEq)]
struct Asset {
    file: PathBuf,
    size: usize,
    hash: &'static str,
    modified: Option<SystemTime>,
}

impl Asset {
    fn new(file: PathBuf, size: usize, hash: &'static str) -> Result<Self, String> {
        if !verified_file(&file, size) {
            return Err("Hãy tải gói ngôn ngữ trước khi nhận chữ.".into());
        }
        let modified = fs::metadata(&file).and_then(|meta| meta.modified()).ok();
        Ok(Self {
            file,
            size,
            hash,
            modified,
        })
    }

    fn bytes(&self) -> Result<Vec<u8>, String> {
        verified_bytes(&self.file, self.size, self.hash)
    }
}

struct Cached<T> {
    assets: Vec<Asset>,
    engine: T,
}

enum Engine {
    Paddle(Cached<paddle::Engine>),
    Tesseract(Cached<tesseract::Engine>),
}

impl Engine {
    fn load_paddle(
        previous: &mut Option<Self>,
        preset: &PaddlePreset,
        dir: &Path,
        check: impl Fn() -> Result<(), String>,
    ) -> Result<(), String> {
        let [detector, recognizer] = preset.assets();
        let assets = vec![
            Asset::new(paddle_path(dir, detector.0), detector.1, detector.2)?,
            Asset::new(paddle_path(dir, recognizer.0), recognizer.1, recognizer.2)?,
        ];
        if !matches!(previous, Some(Self::Paddle(cached)) if cached.assets == assets) {
            *previous = None;
            let detector = assets[0].bytes()?;
            check()?;
            let engine = paddle::Engine::new(detector, assets[1].bytes()?, recognizer.0)?;
            *previous = Some(Self::Paddle(Cached { assets, engine }));
        }
        Ok(())
    }

    fn load_tesseract(previous: &mut Option<Self>, job: &Job) -> Result<(), String> {
        let spec = model(job.model)?;
        let assets = vec![Asset::new(path(&job.dir, spec), spec.size, spec.hash)?];
        if !matches!(previous, Some(Self::Tesseract(cached)) if cached.assets == assets) {
            *previous = None;
            let data = assets[0].bytes()?;
            job.check()?;
            let engine = tesseract::Engine::new(
                job.runtime.as_deref(),
                &data,
                spec.id.trim_start_matches("best-"),
            )?;
            *previous = Some(Self::Tesseract(Cached { assets, engine }));
        }
        Ok(())
    }
}

struct StripRequest {
    job: Arc<Job>,
    bytes: Vec<u8>,
    width: usize,
    height: usize,
    result: mpsc::Sender<Result<StripResult, String>>,
}

impl StripRequest {
    fn run(&self, state: &mut Option<Engine>) -> Result<StripResult, String> {
        let job = &self.job;
        job.check()?;
        if let Some(preset) = PADDLE_PRESETS.iter().find(|preset| preset.id == job.model) {
            Engine::load_paddle(state, preset, &job.dir, || job.check())?;
        } else {
            Engine::load_tesseract(state, job)?;
        }
        job.check()?;
        let image = Image {
            pixels: &self.bytes[8..],
            width: self.width,
            height: self.height,
        };
        let result = match state.as_mut().expect("engine loaded") {
            Engine::Paddle(cached) => {
                cached
                    .engine
                    .recognize(&image, &job.cancelled, &|progress| {
                        let _ = job.progress.send(progress);
                    })
            }
            Engine::Tesseract(cached) => cached.engine.recognize(&image, job.comic, &job.cancelled),
        }?;
        job.check()?;
        Ok(result)
    }
}

fn send(work: StripRequest) -> Result<(), String> {
    let mut worker = WORKER.lock().map_err(|_| BUSY)?;
    let work = if let Some(queue) = worker.as_ref() {
        match queue.try_send(work) {
            Ok(()) => return Ok(()),
            Err(mpsc::TrySendError::Full(_)) => return Err(BUSY.into()),
            Err(mpsc::TrySendError::Disconnected(work)) => work,
        }
    } else {
        work
    };
    start_worker(&mut worker, work)
}

fn start_worker(
    worker: &mut Option<mpsc::SyncSender<StripRequest>>,
    first: StripRequest,
) -> Result<(), String> {
    let (queue, input) = mpsc::sync_channel::<StripRequest>(1);
    std::thread::Builder::new()
        .name("studio-ocr".into())
        .spawn(move || {
            let mut engine = None;
            let _ = first.result.send(first.run(&mut engine));
            drop(first);
            while let Ok(work) = input.recv_timeout(Duration::from_secs(25)) {
                let _ = work.result.send(work.run(&mut engine));
            }
        })
        .map_err(|err| err.to_string())?;
    *worker = Some(queue);
    Ok(())
}

#[cfg(windows)]
fn tesseract_library(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    use crate::release_trust::{RESOURCE_TESSERACT, ReleaseTrust, resource};
    use tauri::Manager;
    let file = resource(app, RESOURCE_TESSERACT)
        .filter(|file| file.is_file())
        .ok_or("Thiếu bộ nhận chữ Tesseract. Hãy cài lại Novel Studio.")?;
    if !app
        .state::<ReleaseTrust>()
        .verify_file(RESOURCE_TESSERACT, &file)
    {
        return Err("Bộ nhận chữ Tesseract không khớp chữ ký. Hãy cài lại Novel Studio.".into());
    }
    Ok(Some(file))
}

#[cfg(not(windows))]
fn tesseract_library(_app: &AppHandle) -> Result<Option<PathBuf>, String> {
    Ok(None)
}

#[tauri::command]
pub fn ocr_job_start(
    app: AppHandle,
    id: String,
    comic: bool,
    progress: Channel<f64>,
) -> Result<u32, String> {
    let selected = PADDLE_PRESETS
        .iter()
        .find(|preset| preset.id == id)
        .map(|preset| preset.id);
    let (model, runtime) = match selected {
        Some(id) => (id, None),
        None => (model(&id)?.id, tesseract_library(&app)?),
    };
    let dir = folder(&app)?;
    let mut active = ACTIVE.lock().map_err(|_| BUSY)?;
    if let Some(previous) = active.take() {
        previous.cancelled.store(true, Ordering::Relaxed);
    }
    let number = NEXT_JOB.fetch_add(1, Ordering::Relaxed);
    *active = Some(Arc::new(Job {
        number,
        model,
        dir,
        runtime,
        comic,
        cancelled: AtomicBool::new(false),
        progress,
    }));
    Ok(number)
}

#[tauri::command]
pub fn ocr_job_stop(number: u32) {
    if let Ok(mut active) = ACTIVE.lock() {
        if active.as_ref().is_some_and(|job| job.number == number) {
            active
                .take()
                .unwrap()
                .cancelled
                .store(true, Ordering::Relaxed);
        }
    }
}

#[tauri::command]
pub async fn ocr_recognize_strip(request: Request<'_>) -> Result<StripResult, String> {
    let number: u32 = request
        .headers()
        .get("x-studio-ocr-job")
        .and_then(|header| header.to_str().ok())
        .and_then(|value| value.parse().ok())
        .ok_or(STOPPED)?;
    let job = ACTIVE
        .lock()
        .map_err(|_| BUSY)?
        .as_ref()
        .filter(|job| job.number == number)
        .cloned()
        .ok_or(STOPPED)?;
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Ảnh không hợp lệ.".into());
    };
    let size = bytes.get(..8).ok_or("Ảnh không hợp lệ.")?;
    let width = u32::from_le_bytes(size[..4].try_into().unwrap()) as usize;
    let height = u32::from_le_bytes(size[4..8].try_into().unwrap()) as usize;
    if !(1..=1800).contains(&width)
        || !(1..=2080).contains(&height)
        || width * height > 2_500_000
        || bytes.len() != 8 + 4 * width * height
    {
        return Err("Kích thước ảnh không hợp lệ.".into());
    }
    let (result, reply) = mpsc::channel();
    send(StripRequest {
        job,
        bytes: bytes.clone(),
        width,
        height,
        result,
    })?;
    tauri::async_runtime::spawn_blocking(move || {
        reply
            .recv()
            .map_err(|_| "Bộ nhận chữ đã dừng.".to_owned())?
    })
    .await
    .map_err(|err| err.to_string())?
}
