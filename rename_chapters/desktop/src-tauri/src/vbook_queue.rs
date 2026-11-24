use std::collections::{HashMap, HashSet};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
    mpsc,
};
use std::time::{Duration, Instant};

use novel_studio_core::vbook::{
    download::{DownloadPreferences, VBookDownloadItem, download_turn_size, next_request_delay},
    model::InstalledExtension,
    offline,
    reading::OnlineVisit,
};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::vbook_commands::{VBookDownloadState, download_turn, offline_folder, open_store};

#[derive(Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum Status {
    Waiting,
    Running,
    Finished,
    Failed,
    Cancelled,
}

#[derive(Clone, Serialize)]
pub struct JobStatus {
    id: u64,
    title: String,
    source: String,
    total: usize,
    completed: usize,
    succeeded: usize,
    failed: usize,
    status: Status,
    error: Option<String>,
}

struct Job {
    view: JobStatus,
    book: OnlineVisit,
    extension: Arc<InstalledExtension>,
    items: Vec<VBookDownloadItem>,
    completed: Vec<VBookDownloadItem>,
    prefs: DownloadPreferences,
    cancel: Arc<AtomicBool>,
    last_turn: u64,
    in_flight: bool,
}

#[derive(Default)]
struct Queue {
    running: bool,
    next_id: u64,
    turn: u64,
    limit: usize,
    jobs: Vec<Job>,
    cooldown: HashMap<String, Instant>,
}

#[derive(Default)]
pub struct VBookQueue(Mutex<Queue>);

impl Queue {
    fn next_job(
        &self,
        active: &HashSet<String>,
        cooldown: &HashMap<String, Instant>,
        now: Instant,
    ) -> Option<usize> {
        let has_space = self
            .jobs
            .iter()
            .filter(|j| j.view.status == Status::Running)
            .count()
            < self.limit;
        self.jobs
            .iter()
            .enumerate()
            .filter(|(_, job)| {
                if job.in_flight || job.cancel.load(Ordering::Relaxed) {
                    return false;
                }
                match job.view.status {
                    Status::Running => {}
                    Status::Waiting if has_space => {}
                    _ => return false,
                }
                !active.contains(&job.book.extension)
                    && cooldown
                        .get(&job.book.extension)
                        .is_none_or(|after| *after <= now)
            })
            .min_by_key(|(_, job)| (job.last_turn, job.view.id))
            .map(|(index, _)| index)
    }

    fn publish(&self, app: &AppHandle) {
        let _ = app.emit(
            "vbook-queue-changed",
            self.jobs.iter().map(|job| &job.view).collect::<Vec<_>>(),
        );
    }
}

#[tauri::command]
pub fn vbook_queue_list(app: AppHandle) -> Result<Vec<JobStatus>, String> {
    let state = app.state::<VBookQueue>();
    let queue = state.0.lock().map_err(|_| "Hàng đợi đang bận.")?;
    Ok(queue.jobs.iter().map(|job| job.view.clone()).collect())
}

#[tauri::command]
pub fn vbook_queue_cancel(app: AppHandle, id: u64) -> Result<(), String> {
    let state = app.state::<VBookQueue>();
    let queue = state.0.lock().map_err(|_| "Hàng đợi đang bận.")?;
    if let Some(job) = queue.jobs.iter().find(|job| job.view.id == id) {
        job.cancel.store(true, Ordering::Relaxed);
    }
    Ok(())
}

#[tauri::command]
pub fn vbook_queue_limit(app: AppHandle, limit: usize) -> Result<(), String> {
    let state = app.state::<VBookQueue>();
    state.0.lock().map_err(|_| "Hàng đợi đang bận.")?.limit = limit.clamp(1, 6);
    Ok(())
}

#[tauri::command]
pub async fn vbook_queue_add(
    app: AppHandle,
    book: OnlineVisit,
    items: Vec<VBookDownloadItem>,
    preferences: DownloadPreferences,
    parallel_books: usize,
) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut seen = HashSet::new();
        let mut items: Vec<_> = items
            .into_iter()
            .filter(|item| !item.url.trim().is_empty() && seen.insert(item.url.clone()))
            .collect();
        items.sort_by_key(|item| item.index);
        if !book.valid()
            || items.is_empty()
            || items.len() > 30_000
            || matches!(book.content_type.as_str(), "audio" | "video")
        {
            return Err("Hãy chọn các chương truyện chữ hoặc truyện tranh để tải.".into());
        }
        offline_folder(&app, &book.extension, &book.url)?;
        let extension = Arc::new(
            open_store(&app)?
                .get_installed(&book.extension)
                .map_err(|err| err.to_string())?,
        );
        let state = app.state::<VBookQueue>();
        let downloads = app.state::<VBookDownloadState>();
        let mut queue = state.0.lock().map_err(|_| "Hàng đợi đang bận.")?;
        if queue.jobs.iter().any(|j| {
            matches!(j.view.status, Status::Waiting | Status::Running)
                && j.book.extension == book.extension
                && j.book.url == book.url
        }) {
            return Err("Truyện này đã có trong hàng đợi.".into());
        }
        if queue
            .jobs
            .iter()
            .filter(|j| matches!(j.view.status, Status::Waiting | Status::Running))
            .count()
            >= 64
        {
            return Err("Hàng đợi đã đủ 64 truyện.".into());
        }
        let start = !queue.running;
        if start && downloads.active.swap(true, Ordering::SeqCst) {
            return Err("Hãy chờ tác vụ xuất hoặc dọn dữ liệu hoàn tất.".into());
        }
        while queue.jobs.len() >= 64 {
            if let Some(index) = queue
                .jobs
                .iter()
                .position(|job| !matches!(job.view.status, Status::Waiting | Status::Running))
            {
                queue.jobs.remove(index);
            } else {
                break;
            }
        }
        queue.running = true;
        queue.limit = parallel_books.clamp(1, 6);
        queue.next_id += 1;
        let id = queue.next_id;
        queue.jobs.push(Job {
            view: JobStatus {
                id,
                title: book.title.clone(),
                source: extension.name.clone(),
                total: items.len(),
                completed: 0,
                succeeded: 0,
                failed: 0,
                status: Status::Waiting,
                error: None,
            },
            book,
            extension,
            items,
            completed: Vec::new(),
            prefs: preferences,
            cancel: Arc::new(AtomicBool::new(false)),
            last_turn: 0,
            in_flight: false,
        });
        queue.publish(&app);
        drop(queue);
        if start {
            tauri::async_runtime::spawn_blocking(move || run_queue(app));
        }
        Ok(id)
    })
    .await
    .map_err(|err| err.to_string())?
}

struct TurnResult {
    id: u64,
    attempted: usize,
    downloaded: Vec<VBookDownloadItem>,
    error: Option<String>,
    delay: Duration,
}

fn run_queue(app: AppHandle) {
    let state = app.state::<VBookQueue>();
    let downloads = app.state::<VBookDownloadState>();
    let (tx, rx) = mpsc::channel::<TurnResult>();
    let mut active = HashSet::new();
    loop {
        {
            let Ok(mut queue) = state.0.lock() else {
                downloads.active.store(false, Ordering::SeqCst);
                return;
            };
            let mut changed = false;
            while let Ok(turn) = rx.try_recv() {
                if let Some(job) = queue.jobs.iter_mut().find(|job| job.view.id == turn.id) {
                    active.remove(&job.book.extension);
                    let extension = job.book.extension.clone();
                    job.in_flight = false;
                    job.view.completed += turn.attempted;
                    job.view.succeeded += turn.downloaded.len();
                    job.view.failed += turn.attempted.saturating_sub(turn.downloaded.len());
                    if let Some(error) = turn.error {
                        job.view.error = Some(error);
                    }
                    job.completed.extend(turn.downloaded);
                    queue
                        .cooldown
                        .insert(extension, Instant::now() + turn.delay);
                    changed = true;
                }
            }
            for job in queue.jobs.iter_mut().filter(|j| {
                !j.in_flight && matches!(j.view.status, Status::Waiting | Status::Running)
            }) {
                let cancelled = job.cancel.load(Ordering::Relaxed);
                if !cancelled && job.view.completed < job.view.total {
                    continue;
                }
                job.view.status = if cancelled {
                    Status::Cancelled
                } else if job.completed.is_empty() {
                    Status::Failed
                } else {
                    Status::Finished
                };
                if !job.completed.is_empty() {
                    let result = offline_folder(&app, &job.book.extension, &job.book.url).and_then(
                        |folder| {
                            offline::merge_index(
                                &folder,
                                job.book.clone(),
                                std::mem::take(&mut job.completed),
                            )
                            .map_err(|err| err.to_string())
                        },
                    );
                    if let Err(error) = result {
                        job.view.status = Status::Failed;
                        job.view.error = Some(error);
                    }
                }
                job.items.clear();
                changed = true;
            }
            let now = Instant::now();
            while active.len() < queue.limit {
                let Some(index) = queue.next_job(&active, &queue.cooldown, now) else {
                    break;
                };
                queue.turn += 1;
                let ticket = queue.turn;
                let job = &mut queue.jobs[index];
                job.view.status = Status::Running;
                job.in_flight = true;
                job.last_turn = ticket;
                active.insert(job.book.extension.clone());
                let size = if job.book.content_type == "comic" {
                    1
                } else {
                    download_turn_size(&job.extension, job.prefs)
                };
                let end = (job.view.completed + size).min(job.items.len());
                let items = job.items[job.view.completed..end].to_vec();
                let app = app.clone();
                let tx = tx.clone();
                let (id, book, extension, prefs, cancel) = (
                    job.view.id,
                    job.book.clone(),
                    job.extension.clone(),
                    job.prefs,
                    job.cancel.clone(),
                );
                tauri::async_runtime::spawn_blocking(move || {
                    let attempted = items.len();
                    let delay = Duration::from_millis(next_request_delay(&extension, prefs));
                    let (downloaded, error) =
                        match std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
                            download_turn(&app, &book, &extension, &items, prefs, &cancel)
                        })) {
                            Ok(Ok((rows, error))) => (rows, error),
                            Ok(Err(error)) => (Vec::new(), Some(error)),
                            Err(_) => (Vec::new(), Some("Tác vụ tải bị gián đoạn.".into())),
                        };
                    let _ = tx.send(TurnResult {
                        id,
                        attempted,
                        downloaded,
                        error,
                        delay,
                    });
                });
                changed = true;
            }
            if changed {
                queue.publish(&app);
            }
            if !queue
                .jobs
                .iter()
                .any(|j| matches!(j.view.status, Status::Waiting | Status::Running))
            {
                queue.running = false;
                downloads.active.store(false, Ordering::SeqCst);
                return;
            }
        }
        std::thread::sleep(Duration::from_millis(60));
    }
}
