use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{
    Arc, Mutex,
    atomic::{AtomicBool, Ordering},
    mpsc,
};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use novel_studio_core::CoreError;
use novel_studio_core::vbook::{
    download::{DownloadPreferences, VBookDownloadItem, download_turn_size, next_request_delay},
    model::InstalledExtension,
    offline,
    reading::OnlineVisit,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::vbook_commands::{VBookDownloadState, download_turn, offline_folder, open_store};

pub const HISTORY_FILE: &str = "vbook-download-history.json";
const MAX_ACTIVE_JOBS: usize = 64;

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Waiting,
    Running,
    Finished,
    Failed,
    Cancelled,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct JobStatus {
    pub id: u64,
    #[serde(default)]
    pub extension: String,
    #[serde(default)]
    pub url: String,
    pub title: String,
    pub source: String,
    #[serde(default)]
    pub cover: String,
    #[serde(default)]
    pub content_type: String,
    pub total: usize,
    pub completed: usize,
    pub succeeded: usize,
    #[serde(default)]
    pub downloaded: Option<usize>,
    pub failed: usize,
    pub status: Status,
    pub error: Option<String>,
    #[serde(default)]
    pub updated_at: u64,
}

impl JobStatus {
    pub fn is_active(&self) -> bool {
        matches!(self.status, Status::Waiting | Status::Running)
    }

    pub fn same_book(&self, extension: &str, url: &str) -> bool {
        !extension.is_empty() && !url.is_empty() && self.extension == extension && self.url == url
    }
}

#[derive(Serialize, Deserialize)]
struct PersistedQueueHistory {
    version: u32,
    jobs: Vec<JobStatus>,
}

struct Job {
    view: JobStatus,
    book: OnlineVisit,
    extension: Option<Arc<InstalledExtension>>,
    items: Vec<VBookDownloadItem>,
    completed: Vec<VBookDownloadItem>,
    prefs: DownloadPreferences,
    cancel: Arc<AtomicBool>,
    last_turn: u64,
    in_flight: bool,
}

#[derive(Default)]
struct Queue {
    storage_root: Option<PathBuf>,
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
    fn reuse_book_history_id(&mut self, extension: &str, url: &str) -> u64 {
        if let Some(pos) = self
            .jobs
            .iter()
            .position(|job| !job.view.is_active() && job.view.same_book(extension, url))
        {
            return self.jobs.remove(pos).view.id;
        }
        self.next_id += 1;
        self.next_id
    }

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
                if job.extension.is_none() {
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

    fn persist(&self) {
        let Some(root) = &self.storage_root else {
            return;
        };
        let path = root.join(HISTORY_FILE);
        let payload = PersistedQueueHistory {
            version: 1,
            jobs: self.jobs.iter().map(|job| job.view.clone()).collect(),
        };
        let _ = crate::app_storage::write_json(&path, &payload);
    }

    fn publish(&self, app: &AppHandle) {
        let _ = app.emit(
            "vbook-queue-changed",
            self.jobs.iter().map(|job| &job.view).collect::<Vec<_>>(),
        );
    }
}

fn load_persisted_jobs(path: &Path) -> Vec<JobStatus> {
    let Ok(bytes) = fs::read(path) else {
        return Vec::new();
    };
    if let Ok(wrapped) = serde_json::from_slice::<PersistedQueueHistory>(&bytes) {
        return wrapped.jobs;
    }
    serde_json::from_slice::<Vec<JobStatus>>(&bytes).unwrap_or_default()
}

fn inactive_job_from_view(view: JobStatus) -> Job {
    let visit = OnlineVisit {
        extension: view.extension.clone(),
        source: view.source.clone(),
        url: view.url.clone(),
        title: view.title.clone(),
        cover: view.cover.clone(),
        content_type: view.content_type.clone(),
        source_language: String::new(),
        chapter_url: String::new(),
        chapter: String::new(),
        time: view.updated_at,
        scroll_permille: None,
        profile: None,
    };
    Job {
        view,
        book: visit,
        extension: None,
        items: Vec::new(),
        completed: Vec::new(),
        prefs: DownloadPreferences::default(),
        cancel: Arc::new(AtomicBool::new(false)),
        last_turn: 0,
        in_flight: false,
    }
}

impl VBookQueue {
    pub(crate) fn next_source_download(&self, extension: &str) -> Result<Option<Instant>, String> {
        let queue = self.0.lock().map_err(|err| err.to_string())?;
        Ok(queue.cooldown.get(extension).copied())
    }

    pub(crate) fn set_source_cooldown(&self, extension: &str, delay: Duration) {
        if let Ok(mut queue) = self.0.lock() {
            let now = Instant::now();
            queue.cooldown.retain(|_, until| *until > now);
            queue.cooldown.insert(extension.to_owned(), now + delay);
        }
    }

    pub fn init_at(&self, root: &Path) -> Result<(), CoreError> {
        let Ok(mut queue) = self.0.lock() else {
            return Err("Hàng đợi đang bận.".into());
        };
        queue.storage_root = Some(root.to_path_buf());
        let path = root.join(HISTORY_FILE);
        let loaded = load_persisted_jobs(&path);
        let mut normalized_any = false;
        let mut seen_books = HashSet::<(String, String)>::new();
        let mut jobs = Vec::with_capacity(loaded.len());
        let mut max_id = 0u64;

        for mut view in loaded {
            max_id = max_id.max(view.id);
            if view.is_active() {
                view.status = Status::Cancelled;
                if view.error.is_none() {
                    view.error = Some("Đã dừng khi đóng ứng dụng.".into());
                }
                normalized_any = true;
            }
            if !view.extension.is_empty()
                && !view.url.is_empty()
                && !seen_books.insert((view.extension.clone(), view.url.clone()))
            {
                normalized_any = true;
                continue;
            }
            jobs.push(inactive_job_from_view(view));
        }

        queue.next_id = queue.next_id.max(max_id);
        queue.jobs = jobs;
        if normalized_any {
            queue.persist();
        }
        Ok(())
    }

    pub fn load_from_app(&self, app: &AppHandle) -> Result<(), String> {
        let root = crate::app_storage::root(app)?;
        self.init_at(&root).map_err(|err| err.to_string())
    }

    pub fn snapshot_jobs(&self) -> Vec<JobStatus> {
        let Ok(queue) = self.0.lock() else {
            return Vec::new();
        };
        queue.jobs.iter().map(|job| job.view.clone()).collect()
    }

    pub fn remove_history_entry(
        &self,
        id: u64,
        app: Option<&AppHandle>,
    ) -> Result<Vec<JobStatus>, String> {
        let mut queue = self.0.lock().map_err(|_| "Hàng đợi đang bận.")?;
        let Some(pos) = queue.jobs.iter().position(|job| job.view.id == id) else {
            return Err("Mục lịch sử tải không còn tồn tại.".into());
        };
        if queue.jobs[pos].view.is_active() {
            return Err("Hãy hủy tải truyện này trước khi xóa khỏi lịch sử.".into());
        }
        queue.jobs.remove(pos);
        queue.persist();
        if let Some(handle) = app {
            queue.publish(handle);
        }
        Ok(queue.jobs.iter().map(|job| job.view.clone()).collect())
    }

    pub fn remove_book_history(
        &self,
        extension: &str,
        url: &str,
        app: Option<&AppHandle>,
    ) -> Result<(), String> {
        let mut queue = self.0.lock().map_err(|_| "Hàng đợi đang bận.")?;
        let count = queue.jobs.len();
        queue
            .jobs
            .retain(|job| job.view.is_active() || !job.view.same_book(extension, url));
        if queue.jobs.len() != count {
            queue.persist();
            if let Some(app) = app {
                queue.publish(app);
            }
        }
        Ok(())
    }

    pub fn clear_finished_history(
        &self,
        app: Option<&AppHandle>,
    ) -> Result<Vec<JobStatus>, String> {
        let mut queue = self.0.lock().map_err(|_| "Hàng đợi đang bận.")?;
        queue.jobs.retain(|job| job.view.is_active());
        queue.persist();
        if let Some(handle) = app {
            queue.publish(handle);
        }
        Ok(queue.jobs.iter().map(|job| job.view.clone()).collect())
    }

    #[cfg(test)]
    fn record_for_test(&self, book: OnlineVisit, total: usize, status: Status) -> u64 {
        let mut queue = self.0.lock().expect("queue lock");
        let target_url = book.url.trim().to_owned();
        let id = queue.reuse_book_history_id(&book.extension, &target_url);
        let view = JobStatus {
            id,
            extension: book.extension.clone(),
            url: target_url.clone(),
            title: book.title.clone(),
            source: book.source.clone(),
            cover: book.cover.clone(),
            content_type: book.content_type.clone(),
            total,
            completed: if status == Status::Finished { total } else { 0 },
            succeeded: if status == Status::Finished { total } else { 0 },
            downloaded: Some(total),
            failed: 0,
            status,
            error: None,
            updated_at: now_ms(),
        };
        queue.jobs.insert(0, inactive_job_from_view(view));
        queue.persist();
        id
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
pub fn vbook_queue_remove(app: AppHandle, id: u64) -> Result<Vec<JobStatus>, String> {
    app.state::<VBookQueue>()
        .remove_history_entry(id, Some(&app))
}

#[tauri::command]
pub fn vbook_queue_clear_history(app: AppHandle) -> Result<Vec<JobStatus>, String> {
    app.state::<VBookQueue>().clear_finished_history(Some(&app))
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
    mut book: OnlineVisit,
    items: Vec<VBookDownloadItem>,
    preferences: DownloadPreferences,
    parallel_books: usize,
) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        book.url = book.url.trim().to_owned();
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
        let folder = offline_folder(&app, &book.extension, &book.url)?;
        let extension = Arc::new(
            open_store(&app)?
                .get_installed(&book.extension)
                .map_err(|err| err.to_string())?,
        );
        let vip = crate::reader_access::is_vip(&app);
        let state = app.state::<VBookQueue>();
        let downloads = app.state::<VBookDownloadState>();
        let mut queue = state.0.lock().map_err(|_| "Hàng đợi đang bận.")?;
        if queue.storage_root.is_none()
            && let Ok(root) = crate::app_storage::root(&app)
        {
            queue.storage_root = Some(root);
        }
        if queue
            .jobs
            .iter()
            .any(|j| j.view.is_active() && j.view.same_book(&book.extension, &book.url))
        {
            return Err("Truyện này đang được tải trong hàng đợi.".into());
        }
        if queue.jobs.iter().filter(|j| j.view.is_active()).count() >= MAX_ACTIVE_JOBS {
            return Err("Hàng đợi đang tải đủ 64 truyện.".into());
        }
        let start = !queue.running;
        if start && downloads.active.swap(true, Ordering::SeqCst) {
            return Err("Hãy chờ tác vụ xuất hoặc dọn dữ liệu hoàn tất.".into());
        }
        if let Err(error) = crate::reader_access::record(
            &app, crate::reader_access::Allowance::Download, &book.extension, &book.url, vip,
        ) {
            if start {
                downloads.active.store(false, Ordering::SeqCst);
            }
            return Err(error);
        }
        let id = queue.reuse_book_history_id(&book.extension, &book.url);
        let downloaded = offline::load(&folder).map_or(0, |book| book.chapters.len());
        queue.running = true;
        queue.limit = parallel_books.clamp(1, 6);
        queue.jobs.insert(
            0,
            Job {
                view: JobStatus {
                    id,
                    extension: book.extension.clone(),
                    url: book.url.clone(),
                    title: book.title.clone(),
                    source: extension.name.clone(),
                    cover: book.cover.clone(),
                    content_type: book.content_type.clone(),
                    total: items.len(),
                    completed: 0,
                    succeeded: 0,
                    downloaded: Some(downloaded),
                    failed: 0,
                    status: Status::Waiting,
                    error: None,
                    updated_at: now_ms(),
                },
                book,
                extension: Some(extension),
                items,
                completed: Vec::new(),
                prefs: preferences,
                cancel: Arc::new(AtomicBool::new(false)),
                last_turn: 0,
                in_flight: false,
            },
        );
        queue.persist();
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
    extension: String,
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
            let mut persist_needed = false;
            while let Ok(turn) = rx.try_recv() {
                active.remove(&turn.extension);
                if let Some(job) = queue.jobs.iter_mut().find(|job| job.view.id == turn.id) {
                    job.in_flight = false;
                    job.view.completed += turn.attempted;
                    job.view.succeeded += turn.downloaded.len();
                    job.view.failed += turn.attempted.saturating_sub(turn.downloaded.len());
                    job.view.updated_at = now_ms();
                    if let Some(error) = turn.error {
                        job.view.error = Some(error);
                    }
                    job.completed.extend(turn.downloaded);
                    queue
                        .cooldown
                        .insert(turn.extension, Instant::now() + turn.delay);
                    changed = true;
                    persist_needed = true;
                }
            }
            for job in queue
                .jobs
                .iter_mut()
                .filter(|j| !j.in_flight && j.view.is_active())
            {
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
                job.view.updated_at = now_ms();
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
                    match result {
                        Ok(count) => job.view.downloaded = Some(count),
                        Err(error) => {
                            job.view.status = Status::Failed;
                            job.view.error = Some(error);
                        }
                    }
                }
                job.items.clear();
                changed = true;
                persist_needed = true;
            }
            let now = Instant::now();
            queue.cooldown.retain(|_, until| *until > now);
            while active.len() < queue.limit {
                let Some(index) = queue.next_job(&active, &queue.cooldown, now) else {
                    break;
                };
                queue.turn += 1;
                let ticket = queue.turn;
                let job = &mut queue.jobs[index];
                let Some(extension) = job.extension.clone() else {
                    job.view.status = Status::Failed;
                    persist_needed = true;
                    changed = true;
                    continue;
                };
                job.view.status = Status::Running;
                job.view.updated_at = now_ms();
                job.in_flight = true;
                job.last_turn = ticket;
                active.insert(job.book.extension.clone());
                let size = if job.book.content_type == "comic" {
                    1
                } else {
                    download_turn_size(&extension, job.prefs)
                };
                let end = (job.view.completed + size).min(job.items.len());
                let items = job.items[job.view.completed..end].to_vec();
                let app = app.clone();
                let tx = tx.clone();
                let (id, book, prefs, cancel) =
                    (job.view.id, job.book.clone(), job.prefs, job.cancel.clone());
                tauri::async_runtime::spawn_blocking(move || {
                    let attempted = items.len();
                    let ext_id = book.extension.clone();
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
                        extension: ext_id,
                        attempted,
                        downloaded,
                        error,
                        delay,
                    });
                });
                changed = true;
            }
            if persist_needed {
                queue.persist();
            }
            if changed {
                queue.publish(&app);
            }
            if !queue.jobs.iter().any(|j| j.view.is_active()) {
                queue.running = false;
                downloads.active.store(false, Ordering::SeqCst);
                return;
            }
        }
        std::thread::sleep(Duration::from_millis(60));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn visit(ext: &str, url: &str, title: &str) -> OnlineVisit {
        OnlineVisit {
            extension: ext.into(),
            source: "Demo".into(),
            url: url.into(),
            title: title.into(),
            cover: String::new(),
            content_type: "novel".into(),
            source_language: String::new(),
            chapter_url: String::new(),
            chapter: String::new(),
            time: 0,
            scroll_permille: None,
            profile: None,
        }
    }

    #[test]
    fn persists_one_history_row_per_library_identity() {
        let dir = tempfile::tempdir().unwrap();
        let queue = VBookQueue::default();
        queue.init_at(dir.path()).unwrap();

        let offline_file = dir.path().join("vbook-offline").join("book.json");
        fs::create_dir_all(offline_file.parent().unwrap()).unwrap();
        fs::write(&offline_file, b"keep-book").unwrap();

        let id1 = queue.record_for_test(
            visit("ext-a", "https://book.test/1", "Truyện A"),
            10,
            Status::Finished,
        );
        let id2 = queue.record_for_test(
            visit("ext-a", "https://book.test/2", "Truyện A"),
            20,
            Status::Cancelled,
        );
        assert_eq!(queue.snapshot_jobs().len(), 2);

        // Downloading another range keeps the history ID for the same shelf entry.
        let id1_retry = queue.record_for_test(
            visit("ext-a", "https://book.test/1", "Truyện A (mới)"),
            35,
            Status::Finished,
        );
        assert_eq!(id1_retry, id1);
        let snap = queue.snapshot_jobs();
        assert_eq!(snap.len(), 2);
        assert_eq!(snap[0].id, id1_retry);
        assert_eq!(snap[0].total, 35);
        assert_eq!(snap[1].id, id2);

        // Simulate app restart with a stale "Running" job on disk.
        let raw_path = dir.path().join(HISTORY_FILE);
        let mut persisted: PersistedQueueHistory =
            serde_json::from_slice(&fs::read(&raw_path).unwrap()).unwrap();
        persisted.jobs[0].status = Status::Running;
        crate::app_storage::write_json(&raw_path, &persisted).unwrap();

        let restarted = VBookQueue::default();
        restarted.init_at(dir.path()).unwrap();
        let restored = restarted.snapshot_jobs();
        assert_eq!(restored.len(), 2);
        assert_eq!(restored[0].status, Status::Cancelled);

        // Delete one history entry: only history is removed, offline book data remains untouched.
        restarted
            .remove_book_history("ext-a", "https://book.test/1", None)
            .unwrap();
        assert_eq!(restarted.snapshot_jobs().len(), 1);
        assert_eq!(restarted.snapshot_jobs()[0].id, id2);
        assert_eq!(fs::read(&offline_file).unwrap(), b"keep-book");

        restarted.clear_finished_history(None).unwrap();
        assert!(restarted.snapshot_jobs().is_empty());
        assert_eq!(fs::read(&offline_file).unwrap(), b"keep-book");
    }
}
