use std::io::Write;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Mutex, mpsc};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use std::{collections::BTreeMap, fs};

use serde::{Deserialize, Serialize};
use tempfile::NamedTempFile;
use zip::CompressionMethod;
use zip::write::SimpleFileOptions;

use crate::CoreError;
use crate::vbook::runner::{VBookChapterContent, VBookRunnerService, VBookScriptExecutor};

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

#[derive(Debug, Clone, Copy, Deserialize, Serialize)]
#[serde(default, rename_all = "camelCase")]
pub struct DownloadPreferences {
    pub workers: usize,
    pub delay_min_ms: u64,
    pub delay_max_ms: u64,
    #[serde(alias = "reuseReadCache")]
    pub use_read_cache: bool,
}

impl Default for DownloadPreferences {
    fn default() -> Self {
        Self {
            workers: 1,
            delay_min_ms: 2000,
            delay_max_ms: 3000,
            use_read_cache: false,
        }
    }
}

fn setting<'a>(
    schema: &'a BTreeMap<String, serde_json::Value>,
    values: &'a BTreeMap<String, serde_json::Value>,
    key: &str,
) -> Option<&'a serde_json::Value> {
    values.get(key).or_else(|| {
        schema
            .get(key)
            .map(|value| value.get("default").unwrap_or(value))
    })
}

fn numeric_setting(
    schema: &BTreeMap<String, serde_json::Value>,
    values: &BTreeMap<String, serde_json::Value>,
    key: &str,
) -> Option<u64> {
    let parsed = |value: &serde_json::Value| {
        value
            .as_u64()
            .or_else(|| value.as_str()?.trim().parse().ok())
    };
    values.get(key).and_then(parsed).or_else(|| {
        schema
            .get(key)
            .and_then(|v| parsed(v.get("default").unwrap_or(v)))
    })
}

pub fn reuse_read_cache(
    schema: &BTreeMap<String, serde_json::Value>,
    values: &BTreeMap<String, serde_json::Value>,
    prefs: DownloadPreferences,
) -> bool {
    setting(schema, values, "use_read_cache")
        .and_then(|value| {
            value
                .as_bool()
                .or_else(|| value.as_str()?.trim().parse().ok())
        })
        .unwrap_or(prefs.use_read_cache)
}

#[derive(Debug, PartialEq, Eq)]
struct DownloadPolicy {
    workers: usize,
    batch_size: usize,
    delay_min: u64,
    delay_max: u64,
}

impl DownloadPolicy {
    fn new(
        schema: &BTreeMap<String, serde_json::Value>,
        values: &BTreeMap<String, serde_json::Value>,
        prefs: DownloadPreferences,
    ) -> Self {
        let numeric = |key: &str| numeric_setting(schema, values, key);
        let empty = BTreeMap::new();
        let declared = |key: &str| numeric_setting(schema, &empty, key);
        let delays = |numeric: &dyn Fn(&str) -> Option<u64>| {
            let minimum = numeric("delay");
            match (numeric("delay_min"), numeric("delay_max")) {
                (Some(first), Some(last)) => Some((
                    first.min(last).max(minimum.unwrap_or(0)),
                    first.max(last).max(minimum.unwrap_or(0)),
                )),
                (Some(value), None) | (None, Some(value)) => {
                    let value = value.max(minimum.unwrap_or(0));
                    Some((value, value))
                }
                (None, None) => minimum.map(|value| (value, value)),
            }
        };
        let extension_delay = delays(&declared);
        let minimum = extension_delay.map_or(0, |(minimum, _)| minimum.min(60_000));
        let override_value = |key: &str| {
            let value = numeric_setting(&empty, values, key)?;
            if value >= minimum {
                return Some(value);
            }
            let (start, end) = extension_delay?;
            Some(if key == "delay_max" { end } else { start })
        };
        let (first, last) = delays(&override_value)
            .or(extension_delay)
            .unwrap_or((prefs.delay_min_ms, prefs.delay_max_ms));
        let max_workers = declared("thread_num").unwrap_or(30).clamp(1, 30);
        Self {
            workers: numeric("thread_num")
                .unwrap_or(prefs.workers as u64)
                .clamp(1, max_workers) as usize,
            batch_size: numeric("chapter_batch_size").unwrap_or(1).clamp(1, 30) as usize,
            delay_min: first.min(last).clamp(minimum, 60_000),
            delay_max: first.max(last).clamp(minimum, 60_000),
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

pub fn download_turn_size(
    extension: &super::model::InstalledExtension,
    preferences: DownloadPreferences,
) -> usize {
    let policy = DownloadPolicy::new(
        &extension.config_schema,
        &extension.user_config,
        preferences,
    );
    let workers = if super::store::is_bundled_fanqie(&extension.id) && policy.batch_size > 1 {
        1
    } else {
        policy.workers.min((30 / policy.batch_size).max(1))
    };
    workers * policy.batch_size
}

pub fn next_request_delay(
    extension: &super::model::InstalledExtension,
    preferences: DownloadPreferences,
) -> u64 {
    DownloadPolicy::new(
        &extension.config_schema,
        &extension.user_config,
        preferences,
    )
    .delay()
    .as_millis() as u64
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
    on_progress: impl FnMut(&VBookDownloadProgress),
    cached: impl Fn(&VBookDownloadItem) -> Option<(String, String)> + Sync,
    save: impl FnMut(&VBookDownloadItem, &str, String) -> Result<T, CoreError>,
) -> Result<ChapterDownload<T>, CoreError> {
    collect_chapters_configured(
        service,
        installed_id,
        content_type_hint,
        items,
        make_executor,
        cancel,
        on_progress,
        cached,
        DownloadPreferences::default(),
        save,
    )
}

#[allow(clippy::too_many_arguments)]
pub fn collect_chapters_configured<E: VBookScriptExecutor, T>(
    service: &VBookRunnerService<'_>,
    installed_id: &str,
    content_type_hint: Option<&str>,
    items: &[VBookDownloadItem],
    make_executor: impl Fn() -> E + Sync,
    cancel: &AtomicBool,
    mut on_progress: impl FnMut(&VBookDownloadProgress),
    cached: impl Fn(&VBookDownloadItem) -> Option<(String, String)> + Sync,
    prefs: DownloadPreferences,
    mut save: impl FnMut(&VBookDownloadItem, &str, String) -> Result<T, CoreError>,
) -> Result<ChapterDownload<T>, CoreError> {
    if items.is_empty() {
        return Err("Chưa chọn chương nào để tải.".into());
    }

    let total = items.len();
    let ext = service.extension(installed_id)?;
    let mut policy = DownloadPolicy::new(&ext.config_schema, &ext.user_config, prefs);
    if super::store::is_bundled_fanqie(installed_id) && policy.batch_size > 1 {
        policy.workers = 1;
    }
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

    let fetch = |start: usize, executor: &mut dyn VBookScriptExecutor| {
        let end = (start + policy.batch_size).min(total);
        let chunk = &items[start..end];
        let mut results = Vec::with_capacity(chunk.len());
        let mut missing = Vec::new();
        for (offset, item) in chunk.iter().enumerate() {
            let position = start + offset;
            if let Some(value) = cached(item) {
                results.push((position, Ok(value)));
            } else {
                missing.push((position, item));
            }
        }
        if policy.batch_size == 1 {
            for (pos, item) in missing {
                results.push((
                    pos,
                    download_chapter(service, installed_id, content_type_hint, item, executor),
                ));
            }
        } else if !missing.is_empty() {
            let request: Vec<_> = missing
                .iter()
                .map(|(pos, item)| {
                    serde_json::json!({
                        "id": pos, "url": item.url
                    })
                })
                .collect();
            let mut reply = service.chap_batch(installed_id, &request, executor);
            for (pos, item) in missing {
                let title = if item.title.trim().is_empty() {
                    format!("Chương {}", item.index + 1)
                } else {
                    item.title.clone()
                };
                let result = match &mut reply {
                    Ok(rows) => rows
                        .remove(&pos)
                        .unwrap_or_else(|| Err("Nguồn thiếu nội dung chương này.".into())),
                    Err(error) => Err(error.to_string()),
                };
                let result = result
                    .map(|text| (title.clone(), text))
                    .map_err(|error| failure(pos, title, error.into()));
                results.push((pos, result));
            }
        }
        results
    };

    if policy.workers == 1 || total <= policy.batch_size {
        let mut executor = make_executor();
        let mut next_start = Instant::now();
        for start in (0..total).step_by(policy.batch_size) {
            if !wait_until(next_start, cancel) {
                break;
            }
            next_start = Instant::now()
                .checked_add(policy.delay())
                .unwrap_or_else(Instant::now);
            for (pos, result) in fetch(start, &mut executor) {
                record(pos, result);
            }
        }
    } else {
        let next_start = Mutex::new(Instant::now());
        let next_index = AtomicUsize::new(0);
        std::thread::scope(|scope| {
            let (sender, results) = mpsc::sync_channel(policy.workers);
            for _ in 0..policy.workers.min(total.div_ceil(policy.batch_size)) {
                let sender = sender.clone();
                let next_index = &next_index;
                let next_start = &next_start;
                let policy = &policy;
                let make_executor = &make_executor;
                let fetch = &fetch;
                scope.spawn(move || {
                    let mut executor = make_executor();
                    loop {
                        let pos = next_index.fetch_add(policy.batch_size, Ordering::Relaxed);
                        if pos >= total {
                            break;
                        }
                        {
                            let mut start = next_start.lock().expect("download timing");
                            if !wait_until(*start, cancel) {
                                break;
                            }
                            *start = Instant::now()
                                .checked_add(policy.delay())
                                .unwrap_or_else(Instant::now);
                        }
                        if sender.send(fetch(pos, &mut executor)).is_err() {
                            break;
                        }
                    }
                });
            }
            drop(sender);
            for batch in results {
                for (pos, result) in batch {
                    record(pos, result);
                }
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
    download_chapters_to_file_configured(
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
        cached,
        DownloadPreferences::default(),
    )
}

#[allow(clippy::too_many_arguments)]
pub fn download_chapters_to_file_configured<E: VBookScriptExecutor>(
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
    prefs: DownloadPreferences,
) -> Result<VBookBatchDownloadResult, CoreError> {
    let total = items.len();
    let ChapterDownload {
        downloaded,
        failures,
        cancelled,
    } = collect_chapters_configured(
        service,
        installed_id,
        content_type_hint,
        items,
        make_executor,
        cancel,
        on_progress,
        cached,
        prefs,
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
            DownloadPolicy::new(&config, &BTreeMap::new(), DownloadPreferences::default())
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
            Duration::from_millis(2800)
        );
    }

    #[test]
    fn user_overrides_cannot_exceed_source_workers_or_wait_less_than_the_source() {
        let schema = serde_json::from_value(serde_json::json!({
            "thread_num": {"default":"4"}, "delay_min": 2000, "delay_max": 3000
        }))
        .unwrap();
        let values = serde_json::from_value(serde_json::json!({
            "thread_num": 20, "delay_min": 100, "delay_max": 2500
        }))
        .unwrap();
        let policy = DownloadPolicy::new(&schema, &values, DownloadPreferences::default());
        assert_eq!(policy.workers, 4);
        assert_eq!((policy.delay_min, policy.delay_max), (2000, 2500));
        let too_short = serde_json::from_value(serde_json::json!({
            "delay_min": 100, "delay_max": 500
        }))
        .unwrap();
        let policy = DownloadPolicy::new(&schema, &too_short, DownloadPreferences::default());
        assert_eq!((policy.delay_min, policy.delay_max), (2000, 3000));
    }

    #[test]
    fn uses_source_values_and_falls_back_to_app_settings() {
        let prefs = DownloadPreferences {
            workers: 4,
            delay_min_ms: 1050,
            delay_max_ms: 1400,
            use_read_cache: true,
        };
        let schema = BTreeMap::from([
            ("thread_num".into(), serde_json::json!({"default": 6})),
            ("use_read_cache".into(), serde_json::json!(false)),
        ]);
        let overrides = BTreeMap::from([
            ("thread_num".into(), serde_json::json!("2")),
            ("delay_max".into(), serde_json::json!(2200)),
        ]);
        let policy = DownloadPolicy::new(&schema, &overrides, prefs);
        assert_eq!(policy.workers, 2);
        assert_eq!(policy.delay(), Duration::from_millis(2200));
        assert!(!reuse_read_cache(&schema, &overrides, prefs));
        let empty = BTreeMap::new();
        let fallback = DownloadPolicy::new(&empty, &empty, prefs);
        assert_eq!(fallback.workers, 4);
        assert_eq!((fallback.delay_min, fallback.delay_max), (1050, 1400));
        assert!(reuse_read_cache(&empty, &empty, prefs));
        assert!(!reuse_read_cache(
            &empty,
            &empty,
            DownloadPreferences::default()
        ));
    }

    #[test]
    fn batches_uncached_chapters_and_joins_reordered_responses_by_id() {
        use crate::vbook::runner::RunnerExecConfig;
        use std::sync::Mutex;

        struct BatchMock<'a>(&'a Mutex<Vec<Vec<serde_json::Value>>>);
        impl VBookScriptExecutor for BatchMock<'_> {
            fn run_script(
                &mut self,
                _: &Path,
                key: &str,
                args: &[serde_json::Value],
                _: &RunnerExecConfig,
            ) -> Result<serde_json::Value, CoreError> {
                assert_eq!(key, "chap");
                let inputs: Vec<serde_json::Value> =
                    serde_json::from_str(args[0].as_str().unwrap())?;
                self.0.lock().unwrap().push(inputs.clone());
                let rows: Vec<_> = inputs
                    .iter()
                    .rev()
                    .filter_map(|row| {
                        let id = row["id"].as_u64().unwrap();
                        (id != 7).then(|| {
                            serde_json::json!({
                                "id": id.to_string(), "content": format!("<p>Nội dung {id}</p>")
                            })
                        })
                    })
                    .collect();
                Ok(serde_json::json!({"code": 0, "data": serde_json::to_string(&rows)?}))
            }
        }

        let dir = tempfile::tempdir().unwrap();
        let store = VBookExtensionStore::new(dir.path()).unwrap();
        let plugin = br#"{"metadata":{"name":"Batch Mock","author":"Tester","version":1,
            "source":"https://mock.novel","type":"novel"},"script":{"chap":"chap.js"},
            "config":{"thread_num":30,"chapter_batch_size":30,"delay":0}}"#;
        let zip = build_test_zip(
            &[
                ("plugin.json", plugin),
                ("src/chap.js", b"function execute() {}"),
            ],
            false,
        );
        store.ensure_bundled_fanqie(&zip).unwrap();
        let selected: Vec<_> = (0..35)
            .map(|index| VBookDownloadItem {
                index,
                title: format!("Chương {index}"),
                url: format!("https://mock.novel/ch/{index}"),
            })
            .collect();
        let calls = Mutex::new(Vec::new());
        let result = collect_chapters_configured(
            &VBookRunnerService::new(&store),
            "studio-fanqie-bridge",
            Some("novel"),
            &selected,
            || BatchMock(&calls),
            &AtomicBool::new(false),
            |_| {},
            |item| (item.index == 2).then(|| (item.title.clone(), "Bản lưu".into())),
            DownloadPreferences::default(),
            |item, _, text| Ok((item.index, text)),
        )
        .unwrap();
        let calls = calls.into_inner().unwrap();
        assert_eq!(calls.iter().map(Vec::len).collect::<Vec<_>>(), vec![29, 5]);
        assert_eq!(result.failures[0].index, 7);
        assert_eq!(result.downloaded.len(), 34);
        assert_eq!(result.downloaded[2], (2, "Bản lưu".into()));
        assert_eq!(result.downloaded[7], (8, "Nội dung 8".into()));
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
            },
            "config": {"delay": 0}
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
