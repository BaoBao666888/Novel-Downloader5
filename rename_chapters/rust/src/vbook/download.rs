use std::fs;
use std::io::Write;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Mutex, mpsc};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tempfile::NamedTempFile;
use zip::CompressionMethod;
use zip::write::SimpleFileOptions;

use crate::CoreError;
use crate::vbook::runner::{VBookChapterContent, VBookRunnerService, VBookScriptExecutor};
use crate::vbook::store::is_bundled_fanqie;

#[derive(Debug, Clone, PartialEq, Eq, Deserialize, Serialize)]
pub struct VBookDownloadItem {
    pub index: usize,
    pub title: String,
    pub url: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum VBookExportFormat {
    Zip,
    Txt,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct VBookDownloadProgress {
    pub completed: usize,
    pub total: usize,
    pub succeeded: usize,
    pub failed: usize,
    pub current_title: String,
    pub cancelled: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct VBookChapterFailure {
    pub index: usize,
    pub title: String,
    pub url: String,
    pub error: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct VBookBatchDownloadResult {
    pub output_path: String,
    pub format: VBookExportFormat,
    pub total: usize,
    pub succeeded: usize,
    pub failed: usize,
    pub cancelled: bool,
    pub failures: Vec<VBookChapterFailure>,
}

pub fn write_single_chapter_zip(path: &Path, title: &str, body: &[u8]) -> Result<(), CoreError> {
    let parent = path.parent().ok_or("Thiếu thư mục lưu chương.")?;
    let mut temp = NamedTempFile::new_in(parent)?;
    let mut writer = zip::ZipWriter::new(temp.as_file_mut());
    writer.start_file(
        format!("0001-{}.txt", sanitize_entry_title(title, 1)),
        SimpleFileOptions::default().compression_method(CompressionMethod::Deflated),
    )?;
    writer.write_all(body)?;
    writer.finish()?;
    temp.as_file().sync_all()?;
    temp.persist(path)?;
    Ok(())
}

pub fn sanitize_entry_title(raw: &str, fallback_index: usize) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
                ' '
            } else {
                c
            }
        })
        .collect();
    let collapsed = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed = collapsed.trim_end_matches(['.', ' ']);
    let truncated: String = trimmed.chars().take(72).collect();
    let final_part = truncated.trim_end_matches(['.', ' ']);
    if final_part.is_empty() {
        format!("Chuong_{fallback_index}")
    } else {
        final_part.to_owned()
    }
}

#[derive(Debug, PartialEq, Eq)]
struct DownloadPolicy {
    workers: usize,
    delay_min: u64,
    delay_max: u64,
}

impl DownloadPolicy {
    fn new(
        installed_id: &str,
        config: &std::collections::BTreeMap<String, serde_json::Value>,
    ) -> Self {
        let numeric = |key: &str| config.get(key).and_then(serde_json::Value::as_u64);
        let standard = numeric("delay").unwrap_or(0);
        let first = numeric("delay_min")
            .or_else(|| numeric("delay_max"))
            .unwrap_or(standard);
        let last = numeric("delay_max").unwrap_or(first);
        Self {
            // Only the bundled bridge adapter is known to be stateless across chapter calls.
            workers: if is_bundled_fanqie(installed_id) {
                numeric("thread_num").unwrap_or(30).clamp(1, 30) as usize
            } else {
                1
            },
            delay_min: first.min(last).max(standard),
            delay_max: first.max(last).max(standard),
        }
    }

    fn delay(&self) -> Duration {
        if self.delay_min == self.delay_max {
            return Duration::from_millis(self.delay_min);
        }
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        let width = u128::from(self.delay_max - self.delay_min) + 1;
        Duration::from_millis(self.delay_min + (nanos % width) as u64)
    }
}

fn wait_until(when: Instant, cancel: &AtomicBool) -> bool {
    while !cancel.load(Ordering::Relaxed) {
        let remaining = when.saturating_duration_since(Instant::now());
        if remaining.is_zero() {
            return true;
        }
        std::thread::sleep(remaining.min(Duration::from_millis(50)));
    }
    false
}

type ChapterResult = Result<(String, String), VBookChapterFailure>;

fn download_chapter(
    service: &VBookRunnerService<'_>,
    installed_id: &str,
    content_type_hint: Option<&str>,
    item: &VBookDownloadItem,
    executor: &mut dyn VBookScriptExecutor,
) -> ChapterResult {
    let fallback_title = || format!("Chương {}", item.index + 1);
    let chosen_title = || {
        if item.title.trim().is_empty() {
            fallback_title()
        } else {
            item.title.trim().to_owned()
        }
    };
    let failure = |error: String| VBookChapterFailure {
        index: item.index,
        title: chosen_title(),
        url: item.url.clone(),
        error,
    };
    match service.chap(installed_id, &item.url, content_type_hint, executor) {
        Ok(VBookChapterContent::Novel { title, text, .. }) if !text.trim().is_empty() => {
            let title = if item.title.trim().is_empty() && !title.trim().is_empty() {
                title.trim().to_owned()
            } else {
                chosen_title()
            };
            Ok((title, text.trim().to_owned()))
        }
        Ok(VBookChapterContent::Novel { .. }) => Err(failure("Nội dung chương trống.".into())),
        Ok(_) => Err(failure(
            "Nguồn không trả nội dung văn bản cho chương này.".into(),
        )),
        Err(err) => Err(failure(err.to_string())),
    }
}

pub struct ChapterDownload<T> {
    pub downloaded: Vec<T>,
    pub failures: Vec<VBookChapterFailure>,
    pub cancelled: bool,
}

#[allow(clippy::too_many_arguments)]
pub fn collect_chapters<E: VBookScriptExecutor, T>(
    service: &VBookRunnerService<'_>,
    installed_id: &str,
    content_type_hint: Option<&str>,
    items: &[VBookDownloadItem],
    make_executor: impl Fn() -> E + Sync,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(&VBookDownloadProgress),
    cached: impl Fn(&VBookDownloadItem) -> Option<(String, String)> + Sync,
    mut save: impl FnMut(&VBookDownloadItem, &str, String) -> Result<T, CoreError>,
) -> Result<ChapterDownload<T>, CoreError> {
    if items.is_empty() {
        return Err("Chưa chọn chương nào để tải.".into());
    }

    let total = items.len();
    let policy = DownloadPolicy::new(
        installed_id,
        &service.extension(installed_id)?.config_schema,
    );
    let mut completed = 0;
    let mut successes = Vec::with_capacity(total);
    let mut failures = Vec::new();
    let failure = |pos: usize, title: String, error: CoreError| VBookChapterFailure {
        index: items[pos].index,
        url: items[pos].url.clone(),
        title,
        error: error.to_string(),
    };
    let mut record = |pos: usize, result: ChapterResult| {
        let result = result.and_then(|(title, text)| {
            let value = save(&items[pos], &title, text)
                .map_err(|error| failure(pos, title.clone(), error))?;
            Ok((title, value))
        });
        completed += 1;
        let current_title = match result {
            Ok((title, data)) => {
                successes.push((pos, data));
                title
            }
            Err(failure) => {
                let title = failure.title.clone();
                failures.push((pos, failure));
                title
            }
        };
        on_progress(&VBookDownloadProgress {
            completed,
            total,
            succeeded: successes.len(),
            failed: failures.len(),
            current_title,
            cancelled: false,
        });
    };

    let fetch = |item: &VBookDownloadItem, executor: &mut dyn VBookScriptExecutor| {
        if let Some(value) = cached(item) {
            Ok(value)
        } else {
            download_chapter(service, installed_id, content_type_hint, item, executor)
        }
    };

    if policy.workers == 1 || total == 1 {
        let mut executor = make_executor();
        let mut next_start = Instant::now();
        for (pos, item) in items.iter().enumerate() {
            if !wait_until(next_start, cancel) {
                break;
            }
            next_start = Instant::now()
                .checked_add(policy.delay())
                .unwrap_or_else(Instant::now);
            record(pos, fetch(item, &mut executor));
        }
    } else {
        let next_start = Mutex::new(Instant::now());
        let next_index = AtomicUsize::new(0);
        std::thread::scope(|scope| {
            let (sender, results) = mpsc::channel();
            for _ in 0..policy.workers.min(total) {
                let sender = sender.clone();
                let next_index = &next_index;
                let next_start = &next_start;
                let policy = &policy;
                let make_executor = &make_executor;
                let fetch = &fetch;
                scope.spawn(move || {
                    let mut executor = make_executor();
                    loop {
                        let pos = next_index.fetch_add(1, Ordering::Relaxed);
                        let Some(item) = items.get(pos) else { break };
                        {
                            let mut start = next_start.lock().expect("download timing");
                            if !wait_until(*start, cancel) {
                                break;
                            };
                            *start = Instant::now()
                                .checked_add(policy.delay())
                                .unwrap_or_else(Instant::now);
                        }
                        let result = fetch(item, &mut executor);
                        if sender.send((pos, result)).is_err() {
                            break;
                        };
                    }
                });
            }
            drop(sender);
            for (pos, result) in results {
                record(pos, result);
            }
        });
    }
    let cancelled = completed < total && cancel.load(Ordering::Relaxed);
    if cancelled {
        on_progress(&VBookDownloadProgress {
            completed,
            total,
            succeeded: successes.len(),
            failed: failures.len(),
            current_title: String::new(),
            cancelled: true,
        });
    }
    successes.sort_unstable_by_key(|(pos, _)| *pos);
    failures.sort_unstable_by_key(|(pos, _)| *pos);
    let downloaded: Vec<_> = successes.into_iter().map(|(_, value)| value).collect();
    let failures: Vec<_> = failures.into_iter().map(|(_, value)| value).collect();
    if downloaded.is_empty() {
        if cancelled {
            return Err("Đã hủy tải trước khi lưu được chương nào.".into());
        }
        let first = failures
            .first()
            .map(|item| item.error.as_str())
            .unwrap_or("Nguồn không trả chương.");
        return Err(format!("Không tải được chương nào: {first}").into());
    }
    Ok(ChapterDownload {
        downloaded,
        failures,
        cancelled,
    })
}

#[allow(clippy::too_many_arguments)]
pub fn download_chapters_to_file<E: VBookScriptExecutor>(
    service: &VBookRunnerService<'_>,
    installed_id: &str,
    book_title: &str,
    content_type_hint: Option<&str>,
    items: &[VBookDownloadItem],
    output_path: &Path,
    format: VBookExportFormat,
    make_executor: impl Fn() -> E + Sync,
    cancel: &AtomicBool,
    on_progress: impl FnMut(&VBookDownloadProgress),
) -> Result<VBookBatchDownloadResult, CoreError> {
    download_chapters_to_file_cached(
        service,
        installed_id,
        book_title,
        content_type_hint,
        items,
        output_path,
        format,
        make_executor,
        cancel,
        on_progress,
        |_| None,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn download_chapters_to_file_cached<E: VBookScriptExecutor>(
    service: &VBookRunnerService<'_>,
    installed_id: &str,
    book_title: &str,
    content_type_hint: Option<&str>,
    items: &[VBookDownloadItem],
    output_path: &Path,
    format: VBookExportFormat,
    make_executor: impl Fn() -> E + Sync,
    cancel: &AtomicBool,
    on_progress: impl FnMut(&VBookDownloadProgress),
    cached: impl Fn(&VBookDownloadItem) -> Option<(String, String)> + Sync,
) -> Result<VBookBatchDownloadResult, CoreError> {
    let total = items.len();
    let ChapterDownload {
        downloaded,
        failures,
        cancelled,
    } = collect_chapters(
        service,
        installed_id,
        content_type_hint,
        items,
        make_executor,
        cancel,
        on_progress,
        cached,
        |_, title, text| Ok((title.to_owned(), text)),
    )?;
    let succeeded = downloaded.len();
    let failed = failures.len();
    let parent = output_path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    fs::create_dir_all(parent)?;
    let mut temp = NamedTempFile::new_in(parent)?;

    match format {
        VBookExportFormat::Zip => {
            let file = temp.as_file_mut();
            let mut writer = zip::ZipWriter::new(file);
            let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
            for (idx, (chap_title, body)) in downloaded.iter().enumerate() {
                let seq = idx + 1;
                let entry_name = format!("{seq:04}-{}.txt", sanitize_entry_title(chap_title, seq));
                writer.start_file(entry_name, opts)?;
                let content = format!("{chap_title}\n\n{body}\n");
                writer.write_all(content.as_bytes())?;
            }
            writer.finish()?;
        }
        VBookExportFormat::Txt => {
            let clean_book = book_title.trim();
            if !clean_book.is_empty() {
                writeln!(temp, "{clean_book}\n")?;
            }
            for (chap_title, body) in &downloaded {
                writeln!(temp, "{chap_title}\n\n{body}\n")?;
            }
        }
    }

    temp.flush()?;
    temp.as_file().sync_all()?;
    temp.persist(output_path).map_err(|err| err.error)?;

    Ok(VBookBatchDownloadResult {
        output_path: output_path.display().to_string(),
        format,
        total,
        succeeded,
        failed,
        cancelled,
        failures,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::library::Library;
    use crate::vbook::package::build_test_zip;
    use crate::vbook::runner::MockVBookRunnerExecutor;
    use crate::vbook::store::VBookExtensionStore;

    #[test]
    fn reads_vbook_minimum_and_fixed_or_random_delay_without_rounding() {
        let policy = |value: serde_json::Value| {
            let config = serde_json::from_value(value).unwrap();
            DownloadPolicy::new("studio-fanqie-bridge", &config)
        };
        let fixed = policy(serde_json::json!({"delay":2300,"thread_num":30}));
        assert_eq!(fixed.workers, 30);
        assert_eq!(fixed.delay(), Duration::from_millis(2300));
        let single = policy(serde_json::json!({"delay_max":2700}));
        assert_eq!(single.delay(), Duration::from_millis(2700));
        let range = policy(
            serde_json::json!({"thread_num":99,"delay":2200,"delay_min":2000,"delay_max":3000}),
        );
        assert_eq!(range.workers, 30);
        assert_eq!((range.delay_min, range.delay_max), (2200, 3000));
        for _ in 0..16 {
            assert!((2200..=3000).contains(&range.delay().as_millis()));
        }
        assert_eq!(
            policy(serde_json::json!({"delay":"2800"})).delay(),
            Duration::ZERO
        );
    }

    fn seed_mock_novel_extension(store: &VBookExtensionStore) -> String {
        let plugin = r#"{
            "metadata": {
                "name": "Novel Mock",
                "author": "Tester",
                "version": 1,
                "source": "https://mock.novel",
                "type": "novel",
                "locale": "vi_VN"
            },
            "script": {
                "chap": "chap.js"
            }
        }"#;
        let zip = build_test_zip(
            &[
                ("plugin.json", plugin.as_bytes()),
                ("src/chap.js", b"function execute() {}"),
            ],
            false,
        );
        let installed = store.install_from_local_zip("novel.zip", &zip).unwrap();
        installed.id
    }

    #[test]
    fn downloads_chapters_to_zip_and_opens_cleanly_in_library_reader() {
        let dir = tempfile::tempdir().unwrap();
        let store = VBookExtensionStore::new(dir.path().join("vbook")).unwrap();
        let ext_id = seed_mock_novel_extension(&store);
        let svc = VBookRunnerService::new(&store);
        let cancel = AtomicBool::new(false);

        let items = vec![
            VBookDownloadItem {
                index: 0,
                title: "Chương 1: Mở đầu".to_owned(),
                url: "https://mock.novel/ch/1".to_owned(),
            },
            VBookDownloadItem {
                index: 1,
                title: "Chương 2: Tiếp nối".to_owned(),
                url: "https://mock.novel/ch/2".to_owned(),
            },
        ];

        let zip_path = dir.path().join("out/Novel Mock.zip");
        let mut progress_events = Vec::new();
        let res = download_chapters_to_file(
            &svc,
            &ext_id,
            "Novel Mock",
            Some("novel"),
            &items,
            &zip_path,
            VBookExportFormat::Zip,
            || MockVBookRunnerExecutor,
            &cancel,
            |p| progress_events.push(p.clone()),
        )
        .unwrap();

        assert_eq!(res.succeeded, 2);
        assert_eq!(res.failed, 0);
        assert!(!res.cancelled);
        assert_eq!(progress_events.len(), 2);
        assert_eq!(progress_events[1].completed, 2);

        let lib = Library::new(dir.path().join("library"));
        lib.import(vec![zip_path]).unwrap();
        let shelf = lib.reading_shelf().unwrap();
        let book_id = shelf[0].id;
        let toc = lib.chapters(book_id, None).unwrap();
        assert_eq!(toc.chapters.len(), 2);
        let ch1 = lib.read_chapter(book_id, 0, None).unwrap();
        assert!(ch1.text.contains("Novel Mock"));
    }

    #[test]
    fn exports_txt_and_respects_cancellation_mid_batch() {
        let dir = tempfile::tempdir().unwrap();
        let store = VBookExtensionStore::new(dir.path().join("vbook")).unwrap();
        let ext_id = seed_mock_novel_extension(&store);
        let svc = VBookRunnerService::new(&store);
        let cancel = AtomicBool::new(false);

        let items = vec![
            VBookDownloadItem {
                index: 0,
                title: "Chương 1".to_owned(),
                url: "https://mock.novel/ch/1".to_owned(),
            },
            VBookDownloadItem {
                index: 1,
                title: "Chương 2".to_owned(),
                url: "https://mock.novel/ch/2".to_owned(),
            },
        ];

        let txt_path = dir.path().join("export.txt");
        let res = download_chapters_to_file(
            &svc,
            &ext_id,
            "Truyện Xuất",
            Some("novel"),
            &items,
            &txt_path,
            VBookExportFormat::Txt,
            || MockVBookRunnerExecutor,
            &cancel,
            |p| {
                if p.completed == 1 && !p.cancelled {
                    cancel.store(true, Ordering::Relaxed);
                }
            },
        )
        .unwrap();

        assert!(res.cancelled);
        assert_eq!(res.succeeded, 1);
        let content = fs::read_to_string(&txt_path).unwrap();
        assert!(content.contains("Truyện Xuất"));
        assert!(content.contains("Chương 1"));
    }
}
