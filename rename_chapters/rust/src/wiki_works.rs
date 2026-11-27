mod chapter_drafts;
mod chapter_edit;
mod title_compare;

pub use chapter_drafts::{StoredWikiChapterDraft, WikiDraftImport};
pub use chapter_edit::{
    WikiChapterBatchReport, WikiChapterCheckReport, WikiChapterDraft, WikiChapterEdit,
    WikiChapterSave,
};
pub use title_compare::ChapterTitleComparison;

use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::fs::{self, File};
use std::io::{BufReader, BufWriter, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::CoreError;
use crate::upload::html::{
    CountDetail, WIKI_BROWSER_VERIFICATION, WIKI_SESSION_EXPIRED, WikiChapterPage,
    WikiChapterPreview, parse_current_account, parse_detail_page, parse_wiki_book_detail,
    parse_works_catalog_page, parse_works_page, percent_encode_component, wiki_chapter_page,
    wiki_chapter_preview, wiki_chapter_url, wiki_detail_count, wiki_edit_volume_names,
};
use crate::upload::protocol::{BOOK_INDEX_PAGE_SIZE, DEFAULT_WIKI_HOST, canonical_wiki_book_path};
use crate::upload::verifier::{ReadCancellation, ReadHttp, wiki_index_url};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct WorkRow {
    pub id: String,
    pub title: String,
    pub url: Option<String>,
    pub chapter_count: Option<usize>,
    pub checked_chapters: Option<usize>,
    pub local_only: bool,
    pub author: String,
    pub status: String,
    pub updated_text: String,
    pub updated_ts: i64,
    pub views: Option<u64>,
    pub rating: Option<u64>,
    pub tags: Vec<String>,
    pub notes: String,
    pub extra_links: Vec<String>,
    pub cover_url: Option<String>,
    pub new_chapters: Option<usize>,
    pub summary: String,
    pub volumes: Vec<String>,
    pub volumes_checked: bool,
}

#[derive(Serialize)]
pub struct WorksView {
    pub account: String,
    pub server_count: Option<usize>,
    pub rows: Vec<WorkRow>,
    pub detail_batch: Option<DetailBatchProgress>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum WorksBatchKind {
    #[default]
    Detail,
    Count,
    Volumes,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DetailBatchProgress {
    pub account: String,
    pub kind: WorksBatchKind,
    pub total: usize,
    pub remaining: usize,
    pub failed: usize,
    pub current_title: Option<String>,
}

#[derive(Deserialize, Serialize)]
struct DetailBatch {
    #[serde(default)]
    kind: WorksBatchKind,
    total: usize,
    remaining: VecDeque<String>,
    failed: BTreeSet<String>,
}

impl DetailBatch {
    fn progress(&self, account: &str, current_title: Option<String>) -> DetailBatchProgress {
        DetailBatchProgress {
            account: account.to_owned(),
            kind: self.kind,
            total: self.total,
            remaining: self.remaining.len(),
            failed: self.failed.len(),
            current_title,
        }
    }
}

#[derive(Default, Deserialize, Serialize)]
struct Catalog {
    username: String,
    book_ids: Vec<String>,
    books: BTreeMap<String, Map<String, Value>>,
    #[serde(default)]
    full_works_ids: Option<BTreeSet<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    detail_batch: Option<DetailBatch>,
}

impl Catalog {
    fn view(&self) -> WorksView {
        let rows = self
            .book_ids
            .iter()
            .map(|id| {
                let entry = self.books.get(id);
                let field = |name| entry.and_then(|book| book.get(name));
                let str_field = |name| {
                    field(name)
                        .and_then(Value::as_str)
                        .map(str::trim)
                        .unwrap_or("")
                        .to_owned()
                };
                let url = field("url")
                    .and_then(Value::as_str)
                    .filter(|url| canonical_wiki_book_path(url, DEFAULT_WIKI_HOST).is_ok())
                    .map(str::to_owned);
                let stats_u64 = |name| {
                    field(name).and_then(Value::as_u64).or_else(|| {
                        field("stats")
                            .and_then(Value::as_object)
                            .and_then(|stats| stats.get(name))
                            .and_then(Value::as_u64)
                    })
                };
                let tags = field("tags")
                    .or_else(|| field("collections"))
                    .and_then(Value::as_array)
                    .map(|items| {
                        items
                            .iter()
                            .filter_map(Value::as_str)
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(str::to_owned)
                            .collect()
                    })
                    .unwrap_or_default();
                let mut extra_links: Vec<String> = field("extra_links")
                    .and_then(Value::as_array)
                    .map(|items| {
                        items
                            .iter()
                            .filter_map(|value| {
                                value
                                    .as_str()
                                    .or_else(|| value.get("url").and_then(Value::as_str))
                            })
                            .map(str::trim)
                            .filter(|s| !s.is_empty())
                            .map(str::to_owned)
                            .collect()
                    })
                    .unwrap_or_default();
                let legacy_raw_url = str_field("raw_url");
                if !legacy_raw_url.is_empty() && !extra_links.contains(&legacy_raw_url) {
                    extra_links.push(legacy_raw_url);
                }
                let updated_text = {
                    let direct = str_field("updated_text");
                    if direct.is_empty() {
                        str_field("updated")
                    } else {
                        direct
                    }
                };
                let cover_url = field("cover_url")
                    .and_then(Value::as_str)
                    .map(str::trim)
                    .filter(|s| s.starts_with("https://") || s.starts_with("http://"))
                    .map(str::to_owned);
                WorkRow {
                    id: id.clone(),
                    title: field("title")
                        .and_then(Value::as_str)
                        .filter(|v| !v.is_empty())
                        .unwrap_or(id)
                        .to_owned(),
                    url,
                    chapter_count: field("chapters")
                        .and_then(Value::as_u64)
                        .and_then(|n| usize::try_from(n).ok()),
                    checked_chapters: stats_u64("checked_chapters")
                        .and_then(|n| usize::try_from(n).ok()),
                    local_only: self
                        .full_works_ids
                        .as_ref()
                        .is_some_and(|server| !server.contains(id)),
                    author: str_field("author"),
                    status: str_field("status"),
                    updated_text,
                    updated_ts: field("updated_ts").and_then(Value::as_i64).unwrap_or(0),
                    views: stats_u64("views"),
                    rating: stats_u64("rating"),
                    tags,
                    notes: str_field("notes"),
                    extra_links,
                    cover_url,
                    summary: str_field("summary"),
                    volumes_checked: field("volumes_checked")
                        .and_then(Value::as_bool)
                        .unwrap_or(false),
                    volumes: field("volume_names")
                        .and_then(Value::as_array)
                        .into_iter()
                        .flatten()
                        .filter_map(Value::as_str)
                        .map(str::to_owned)
                        .collect(),
                    new_chapters: field("new_chapters")
                        .and_then(Value::as_u64)
                        .and_then(|n| usize::try_from(n).ok()),
                }
            })
            .collect();
        WorksView {
            account: self.username.clone(),
            server_count: self.full_works_ids.as_ref().map(BTreeSet::len),
            rows,
            detail_batch: self
                .detail_batch
                .as_ref()
                .map(|batch| batch.progress(&self.username, None)),
        }
    }
}

pub fn valid_account(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 240
        && value.trim() == value
        && !matches!(value, "." | "..")
        && !value
            .chars()
            .any(|c| c.is_control() || matches!(c, '/' | '\\' | '?' | '#'))
}

pub struct WorksStore(PathBuf);
impl WorksStore {
    pub fn new(root: PathBuf) -> Self {
        Self(root)
    }

    fn path(&self, account: &str) -> Result<PathBuf, CoreError> {
        if !valid_account(account) {
            return Err("ID tài khoản Wikidich không hợp lệ.".into());
        }
        let key = crate::text_tools::sha256(account.as_bytes());
        let key = key
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        Ok(self.0.join(format!("{key}.json")))
    }

    fn load(&self, account: &str) -> Result<Catalog, CoreError> {
        match File::open(self.path(account)?) {
            Ok(file) => {
                let catalog: Catalog = serde_json::from_reader(BufReader::new(file))?;
                if catalog.username != account {
                    return Err("Kho Works không khớp tài khoản.".into());
                }
                Ok(catalog)
            }
            Err(err) if err.kind() == ErrorKind::NotFound => Ok(Catalog {
                username: account.to_owned(),
                ..Catalog::default()
            }),
            Err(err) => Err(err.into()),
        }
    }

    fn save(&self, catalog: Catalog) -> Result<WorksView, CoreError> {
        self.persist(&catalog)?;
        Ok(catalog.view())
    }

    fn persist(&self, catalog: &Catalog) -> Result<(), CoreError> {
        let dest = self.path(&catalog.username)?;
        fs::create_dir_all(&self.0)?;
        let mut staged = tempfile::NamedTempFile::new_in(&self.0)?;
        {
            let mut writer = BufWriter::new(staged.as_file_mut());
            serde_json::to_writer(&mut writer, catalog)?;
            writer.flush()?;
        }
        staged.as_file().sync_all()?;
        staged.persist(dest)?;
        Ok(())
    }

    pub fn view(&self, account: &str) -> Result<WorksView, CoreError> {
        Ok(self.load(account)?.view())
    }

    fn read_legacy(path: &Path) -> Result<Catalog, CoreError> {
        let file = File::open(path)?;
        const MAX_LEGACY_BYTES: u64 = 128 * 1024 * 1024;
        if file.metadata()?.len() > MAX_LEGACY_BYTES {
            return Err("Cache Wikidich vượt 128 MiB.".into());
        }
        let data: Catalog = serde_json::from_reader(BufReader::new(file.take(MAX_LEGACY_BYTES)))?;
        if !valid_account(&data.username) {
            return Err("ID tài khoản Wikidich không hợp lệ.".into());
        }
        Ok(data)
    }

    pub fn inspect_legacy(path: &Path) -> Result<(String, usize), CoreError> {
        let data = Self::read_legacy(path)?;
        let count = data
            .book_ids
            .iter()
            .filter(|id| !id.trim().is_empty())
            .collect::<BTreeSet<_>>()
            .len();
        Ok((data.username, count))
    }

    pub fn import_legacy(&self, path: &Path) -> Result<WorksView, CoreError> {
        let mut data = Self::read_legacy(path)?;
        let mut catalog = self.load(&data.username)?;
        let mut seen: BTreeSet<_> = catalog.book_ids.iter().cloned().collect();
        let mut added = false;
        for id in data.book_ids {
            if id.trim().is_empty() {
                continue;
            }
            if seen.insert(id.clone()) {
                added = true;
                catalog.book_ids.push(id.clone());
            }
            let incoming = data.books.remove(&id).unwrap_or_default();
            let book = catalog.books.entry(id).or_default();
            for (key, value) in incoming {
                book.entry(key).or_insert(value);
            }
        }
        if added {
            catalog.full_works_ids = None;
        }
        self.save(catalog)
    }

    pub fn sync(
        &self,
        account: &str,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
        delay: Duration,
    ) -> Result<WorksView, CoreError> {
        let mut catalog = self.load(account)?;
        let path = format!(
            "https://{DEFAULT_WIKI_HOST}/user/{}/works",
            percent_encode_component(account)
        );
        let mut incoming = Vec::new();
        let mut ids = BTreeSet::new();
        let mut expected = None;
        for _ in 0..1_000 {
            cancel.check()?;
            let html = http.get_html(&format!("{path}?start={}", incoming.len()), cancel)?;
            if parse_current_account(&html, DEFAULT_WIKI_HOST) != account {
                return Err("Phiên Wikidich không khớp ID tài khoản đang chọn.".into());
            }
            let (total, page) = parse_works_catalog_page(&html, DEFAULT_WIKI_HOST)?;
            let count = match expected {
                Some(count) => count,
                None => *expected.insert(total.ok_or("Trang Works thiếu tổng số truyện.")?),
            };
            if total.is_some_and(|n| n != count)
                || incoming.len() + page.len() > count
                || (page.is_empty() && incoming.len() < count)
            {
                return Err("Danh sách Works chưa đầy đủ hoặc vừa thay đổi. Hãy tải lại.".into());
            }
            for row in page {
                if !ids.insert(row.id.clone()) {
                    return Err("Works có ID trùng giữa các trang. Hãy tải lại.".into());
                }
                incoming.push(row);
            }
            if incoming.len() == count {
                break;
            }
            wait_between_requests(delay, cancel)?;
        }
        if expected != Some(incoming.len()) {
            return Err("Works vượt giới hạn số trang của một lượt tải.".into());
        }
        cancel.check()?;
        let mut order: Vec<_> = incoming.iter().map(|row| row.id.clone()).collect();
        order.extend(catalog.book_ids.into_iter().filter(|id| !ids.contains(id)));
        catalog.book_ids = order;
        for row in incoming {
            let book = catalog.books.entry(row.id).or_default();
            book.insert("title".into(), Value::String(row.title));
            if let Some(url) = row.url {
                book.insert("url".into(), Value::String(url));
            }
            if let Some(count) = row.chapter_count {
                observe_chapters(book, count, true);
            }
            if !row.author.is_empty() {
                book.insert("author".into(), Value::String(row.author));
            }
            if !row.status.is_empty() {
                book.insert("status".into(), Value::String(row.status));
            }
            if !row.updated_text.is_empty() {
                book.insert("updated_text".into(), Value::String(row.updated_text));
            }
            if row.updated_ts > 0 {
                book.insert("updated_ts".into(), Value::from(row.updated_ts));
            }
            if let Some(views) = row.views {
                book.insert("views".into(), Value::from(views));
            }
            if let Some(rating) = row.rating {
                book.insert("rating".into(), Value::from(rating));
            }
            if !row.tags.is_empty() {
                book.insert(
                    "tags".into(),
                    Value::Array(row.tags.into_iter().map(Value::String).collect()),
                );
            }
            if let Some(cover_url) = row.cover_url {
                book.insert("cover_url".into(), Value::String(cover_url));
            }
        }
        catalog.full_works_ids = Some(ids);
        self.save(catalog)
    }

    pub fn update_book_meta(
        &self,
        account: &str,
        book_id: &str,
        notes: String,
        extra_links: Vec<String>,
    ) -> Result<WorksView, CoreError> {
        let mut catalog = self.load(account)?;
        let bid = book_id.trim();
        let Some(book) = catalog.books.get_mut(bid) else {
            return Err("Không tìm thấy truyện trong danh sách Wikidich.".into());
        };
        let cleaned_notes = notes.trim();
        if cleaned_notes.len() > 8000 {
            return Err("Ghi chú vượt quá 8.000 ký tự.".into());
        }
        let mut cleaned_links = Vec::new();
        for link in extra_links {
            let trimmed = link.trim();
            if trimmed.is_empty() {
                continue;
            }
            if !cleaned_links.iter().any(|existing| existing == trimmed) {
                cleaned_links.push(trimmed.to_owned());
            }
            if cleaned_links.len() >= 30 {
                break;
            }
        }
        book.insert("notes".into(), Value::String(cleaned_notes.to_owned()));
        let existing = book.get("extra_links").and_then(Value::as_array);
        let links = cleaned_links
            .into_iter()
            .map(|url| {
                existing
                    .into_iter()
                    .flatten()
                    .find(|entry| entry.get("url").and_then(Value::as_str) == Some(&url))
                    .cloned()
                    .unwrap_or(Value::String(url))
            })
            .collect();
        book.insert("extra_links".into(), Value::Array(links));
        self.save(catalog)
    }

    pub fn refresh_book_detail(
        &self,
        account: &str,
        book_id: &str,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
    ) -> Result<WorksView, CoreError> {
        let mut catalog = self.load(account)?;
        Self::refresh_detail(&mut catalog, book_id.trim(), http, cancel)?;
        self.save(catalog)
    }

    fn saved_book_path(&self, account: &str, book_id: &str) -> Result<String, CoreError> {
        let catalog = self.load(account)?;
        catalog
            .books
            .get(book_id)
            .and_then(Self::book_path)
            .ok_or_else(|| "Truyện chưa có liên kết Wikidich hợp lệ.".into())
    }

    pub fn chapter_page(
        &self,
        account: &str,
        book_id: &str,
        start: usize,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
    ) -> Result<WikiChapterPage, CoreError> {
        if start > 1_000_000 || !start.is_multiple_of(BOOK_INDEX_PAGE_SIZE) {
            return Err("Trang mục lục không hợp lệ.".into());
        }
        let (path, detail) = self.chapter_index(account, book_id, http, cancel)?;
        Self::read_chapter_index(&path, &detail, start, http, cancel)
    }

    fn chapter_index(
        &self,
        account: &str,
        book_id: &str,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
    ) -> Result<(String, CountDetail), CoreError> {
        let path = self.saved_book_path(account, book_id)?;
        let html = http.get_html(&format!("https://{DEFAULT_WIKI_HOST}{path}"), cancel)?;
        cancel.check()?;
        if parse_current_account(&html, DEFAULT_WIKI_HOST) != account {
            return Err(WIKI_SESSION_EXPIRED.into());
        }
        let detail = parse_detail_page(&html)?;
        if detail.id != book_id {
            return Err("Trang Wikidich trả về tác phẩm khác.".into());
        }
        if detail.key.is_empty() {
            return Err("Wikidich chưa mở mục lục của tác phẩm.".into());
        }
        Ok((path, detail))
    }

    fn read_chapter_index(
        path: &str,
        detail: &CountDetail,
        start: usize,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
    ) -> Result<WikiChapterPage, CoreError> {
        let base = format!("https://{DEFAULT_WIKI_HOST}");
        cancel.check()?;
        let html = http.get_html(&wiki_index_url(&base, detail, start), cancel)?;
        cancel.check()?;
        wiki_chapter_page(&html, start, path, DEFAULT_WIKI_HOST)
    }

    pub fn chapter_preview(
        &self,
        account: &str,
        book_id: &str,
        chapter_url: &str,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
    ) -> Result<WikiChapterPreview, CoreError> {
        let path = self.saved_book_path(account, book_id)?;
        let url = wiki_chapter_url(chapter_url, &path, DEFAULT_WIKI_HOST)?;
        let html = http.get_html(&url, cancel)?;
        cancel.check()?;
        if parse_current_account(&html, DEFAULT_WIKI_HOST) != account {
            return Err(WIKI_SESSION_EXPIRED.into());
        }
        wiki_chapter_preview(&html)
    }

    pub fn detail_batch(
        &self,
        account: &str,
        new_batch: Option<(WorksBatchKind, Vec<String>)>,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
        delay: Duration,
        mut on_progress: impl FnMut(DetailBatchProgress),
    ) -> Result<WorksView, CoreError> {
        let mut catalog = self.load(account)?;
        if let Some((kind, ids)) = new_batch {
            if catalog.detail_batch.is_some() {
                return Err("Hãy tiếp tục hoặc bỏ lượt đang dở.".into());
            }
            let mut ids: BTreeSet<_> = ids.into_iter().collect();
            let remaining: VecDeque<_> = catalog
                .book_ids
                .iter()
                .filter(|id| {
                    ids.remove(*id) && catalog.books.get(*id).and_then(Self::book_path).is_some()
                })
                .cloned()
                .collect();
            if remaining.is_empty() {
                return Err("Không có tác phẩm có liên kết để xử lý.".into());
            }
            catalog.detail_batch = Some(DetailBatch {
                kind,
                total: remaining.len(),
                remaining,
                failed: BTreeSet::new(),
            });
            self.persist(&catalog)?;
        }
        let batch = catalog
            .detail_batch
            .as_ref()
            .ok_or("Không có lượt tải chi tiết để tiếp tục.")?;
        let kind = batch.kind;
        let attempts = batch.remaining.len();
        on_progress(batch.progress(account, None));
        if cancel.is_canceled() {
            return Ok(catalog.view());
        }
        let works_url = format!(
            "https://{DEFAULT_WIKI_HOST}/user/{}/works?start=0",
            percent_encode_component(account)
        );
        let account_page = match http.get_html(&works_url, cancel) {
            Err(_) if cancel.is_canceled() => return Ok(catalog.view()),
            result => result?,
        };
        if parse_current_account(&account_page, DEFAULT_WIKI_HOST) != account {
            return Err("Phiên Wikidich không khớp ID tài khoản đang chọn.".into());
        }
        for _ in 0..attempts {
            if wait_between_requests(delay, cancel).is_err() {
                break;
            }
            let batch = catalog.detail_batch.as_ref().expect("detail batch exists");
            let Some(id) = batch.remaining.front().cloned() else {
                break;
            };
            let title = catalog
                .books
                .get(&id)
                .and_then(|book| book.get("title"))
                .and_then(Value::as_str)
                .unwrap_or(&id)
                .to_owned();
            on_progress(batch.progress(account, Some(title.clone())));
            let result = match kind {
                WorksBatchKind::Detail => Self::refresh_detail(&mut catalog, &id, http, cancel),
                WorksBatchKind::Count => {
                    Self::check_chapters(&mut catalog, &id, &title, &works_url, http, cancel, delay)
                }
                WorksBatchKind::Volumes => Self::scan_volumes(&mut catalog, &id, http, cancel),
            };
            if let Err(error) = &result {
                if cancel.is_canceled() {
                    break;
                }
                let reason = error.to_string();
                if matches!(
                    reason.as_str(),
                    WIKI_BROWSER_VERIFICATION | WIKI_SESSION_EXPIRED | "HTTP 429"
                ) {
                    return result.map(|()| catalog.view());
                }
            }
            let batch = catalog.detail_batch.as_mut().expect("detail batch exists");
            batch.remaining.pop_front();
            if result.is_ok() {
                batch.failed.remove(&id);
            } else {
                batch.failed.insert(id.clone());
                batch.remaining.push_back(id);
            }
            let progress = batch.progress(account, None);
            if progress.remaining == 0 {
                catalog.detail_batch = None;
            }
            self.persist(&catalog)?;
            on_progress(progress);
        }
        Ok(catalog.view())
    }

    pub fn discard_detail_batch(&self, account: &str) -> Result<WorksView, CoreError> {
        let mut catalog = self.load(account)?;
        catalog.detail_batch = None;
        self.save(catalog)
    }

    pub fn apply_checked_count(
        &self,
        account: &str,
        id: &str,
        expected_online: usize,
    ) -> Result<WorksView, CoreError> {
        let mut catalog = self.load(account)?;
        let book = catalog
            .books
            .get_mut(id)
            .ok_or("Không tìm thấy tác phẩm.")?;
        let checked = chapter_field(book, "checked_chapters")
            .filter(|n| *n == expected_online)
            .ok_or("Số chương đã kiểm tra vừa đổi. Hãy mở lại chi tiết.")?;
        save_chapter_count(book, checked);
        self.save(catalog)
    }

    fn check_chapters(
        catalog: &mut Catalog,
        id: &str,
        title: &str,
        works_url: &str,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
        delay: Duration,
    ) -> Result<(), CoreError> {
        let book = catalog
            .books
            .get_mut(id)
            .ok_or("Không tìm thấy tác phẩm.")?;
        let escaped = percent_encode_component(title);
        let works = http.get_html(&format!("{works_url}&q={escaped}"), cancel)?;
        cancel.check()?;
        if parse_current_account(&works, DEFAULT_WIKI_HOST) != catalog.username {
            return Err(WIKI_SESSION_EXPIRED.into());
        }
        let found = parse_works_page(&works, id, 0, DEFAULT_WIKI_HOST)?.matched;
        let count = if let Some(count) = found.as_ref().and_then(|item| item.count.as_ref()) {
            count.count
        } else {
            let path = found
                .as_ref()
                .and_then(|item| item.url.as_deref())
                .and_then(|url| canonical_wiki_book_path(url, DEFAULT_WIKI_HOST).ok())
                .or_else(|| Self::book_path(book))
                .ok_or("Tác phẩm chưa có liên kết trên Wikidich.")?;
            wait_between_requests(delay, cancel)?;
            let html = http.get_html(&format!("https://{DEFAULT_WIKI_HOST}{path}"), cancel)?;
            cancel.check()?;
            wiki_detail_count(&html, id)?
        };
        observe_chapters(book, count, false);
        Ok(())
    }

    fn scan_volumes(
        catalog: &mut Catalog,
        id: &str,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
    ) -> Result<(), CoreError> {
        let book = catalog
            .books
            .get_mut(id)
            .ok_or("Không tìm thấy tác phẩm.")?;
        let path = Self::book_path(book).ok_or("Tác phẩm chưa có liên kết trên Wikidich.")?;
        let html = http.get_html(
            &format!("https://{DEFAULT_WIKI_HOST}{path}/chinh-sua"),
            cancel,
        )?;
        cancel.check()?;
        let names = wiki_edit_volume_names(&html, id)?;
        book.insert("volume_names".into(), Value::from(names));
        book.insert("volumes_checked".into(), Value::Bool(true));
        Ok(())
    }

    fn book_path(book: &Map<String, Value>) -> Option<String> {
        canonical_wiki_book_path(book.get("url")?.as_str()?, DEFAULT_WIKI_HOST).ok()
    }

    fn refresh_detail(
        catalog: &mut Catalog,
        id: &str,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
    ) -> Result<(), CoreError> {
        let book = catalog
            .books
            .get_mut(id)
            .ok_or("Không tìm thấy truyện trong danh sách Wikidich.")?;
        let path = Self::book_path(book)
            .ok_or("Truyện chưa có liên kết Wikidich hợp lệ để tải chi tiết.")?;
        cancel.check()?;
        let html = http.get_html(&format!("https://{DEFAULT_WIKI_HOST}{path}"), cancel)?;
        cancel.check()?;
        let detail = parse_wiki_book_detail(&html, DEFAULT_WIKI_HOST)?;
        if detail.id != id || detail.title.trim().is_empty() {
            return Err("Trang Wikidich trả về nội dung khác tác phẩm đang chọn.".into());
        }
        if !detail.title.is_empty() {
            book.insert("title".into(), Value::String(detail.title));
        }
        if !detail.author.is_empty() {
            book.insert("author".into(), Value::String(detail.author));
        }
        if !detail.status.is_empty() {
            book.insert("status".into(), Value::String(detail.status));
        }
        if let Some(next_count) = detail.chapter_count {
            observe_chapters(book, next_count, true);
        }
        if let Some(views) = detail.views {
            book.insert("views".into(), Value::from(views));
        }
        if let Some(rating) = detail.rating {
            book.insert("rating".into(), Value::from(rating));
        }
        if !detail.updated_text.is_empty() {
            book.insert("updated_text".into(), Value::String(detail.updated_text));
        }
        if detail.updated_ts > 0 {
            book.insert("updated_ts".into(), Value::from(detail.updated_ts));
        }
        if !detail.tags.is_empty() {
            book.insert(
                "tags".into(),
                Value::Array(detail.tags.into_iter().map(Value::String).collect()),
            );
        }
        if let Some(cover_url) = detail.cover_url {
            book.insert("cover_url".into(), Value::String(cover_url));
        }
        if let Some(summary) = detail.summary {
            book.insert("summary".into(), Value::String(summary));
        }
        if !detail.volumes.is_empty()
            && book.get("volumes_checked").and_then(Value::as_bool) != Some(true)
        {
            book.insert("volume_names".into(), Value::from(detail.volumes));
        }
        Ok(())
    }

    pub fn remove_local(&self, account: &str, ids: Vec<String>) -> Result<WorksView, CoreError> {
        let mut catalog = self.load(account)?;
        let server = catalog
            .full_works_ids
            .as_ref()
            .ok_or("Cần tải toàn bộ Works trước khi xóa truyện local.")?;
        if ids.is_empty()
            || ids
                .iter()
                .any(|id| server.contains(id) || !catalog.book_ids.contains(id))
        {
            return Err("Lựa chọn đã thay đổi. Hãy mở lại danh sách truyện local.".into());
        }
        let ids: BTreeSet<_> = ids.into_iter().collect();
        catalog.book_ids.retain(|id| !ids.contains(id));
        catalog.books.retain(|id, _| !ids.contains(id));
        if let Some(batch) = catalog.detail_batch.as_mut() {
            let before = batch.remaining.len();
            batch.remaining.retain(|id| !ids.contains(id));
            batch.failed.retain(|id| !ids.contains(id));
            batch.total = batch.total.saturating_sub(before - batch.remaining.len());
            if batch.remaining.is_empty() {
                catalog.detail_batch = None;
            }
        }
        self.save(catalog)
    }
}

fn chapter_field(book: &Map<String, Value>, key: &str) -> Option<usize> {
    book.get(key)
        .and_then(Value::as_u64)
        .and_then(|n| usize::try_from(n).ok())
}

fn save_chapter_count(book: &mut Map<String, Value>, count: usize) {
    if let Some(previous) = chapter_field(book, "chapters").filter(|previous| *previous != count) {
        book.insert(
            "new_chapters".into(),
            Value::from(count.saturating_sub(previous)),
        );
    }
    book.insert("chapters".into(), Value::from(count));
    book.remove("checked_chapters");
}

fn observe_chapters(book: &mut Map<String, Value>, count: usize, update_if_higher: bool) {
    let previous = chapter_field(book, "chapters");
    if update_if_higher && previous.is_none_or(|prev| count >= prev) {
        save_chapter_count(book, count);
    } else {
        book.insert("checked_chapters".into(), Value::from(count));
    }
}

fn wait_between_requests(delay: Duration, cancel: &ReadCancellation) -> Result<(), CoreError> {
    let mut remaining = delay;
    while !remaining.is_zero() {
        cancel.check()?;
        let step = remaining.min(Duration::from_millis(100));
        std::thread::sleep(step);
        remaining -= step;
    }
    Ok(cancel.check()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::VecDeque;

    use crate::upload::verifier::VerifierError;

    struct MockPages(VecDeque<(usize, String)>);
    impl ReadHttp for MockPages {
        fn get_html(
            &mut self,
            url: &str,
            cancel: &ReadCancellation,
        ) -> Result<String, VerifierError> {
            cancel.check()?;
            let (offset, html) = self.0.pop_front().expect("unexpected page request");
            assert_eq!(
                url,
                format!("https://wikicv.org/user/beta/works?start={offset}")
            );
            Ok(html)
        }
    }

    fn page(account: &str, total: usize, ids: &[&str]) -> String {
        let books = ids.iter().map(|id| format!(
            "<div class='book-info'><input name='bookId' value='{id}'><a class='book-title' href='/truyen/test-{id}'>Truyện {id}</a></div>"
        )).collect::<Vec<_>>().join("");
        format!(
            "<nav><a href='/user/{account}'>Hồ sơ của tôi</a></nav><span class='book-count'>{total}</span><div class='book-list'>{books}</div>"
        )
    }

    #[test]
    fn identifies_exact_local_rows_after_complete_pagination_and_removes_only_selection() {
        let tmp = tempfile::tempdir().unwrap();
        let source = tmp.path().join("old.json");
        let legacy = r#"{"username":"beta","book_ids":["old","same","old2"],"books":{"old":{"title":"Truyện dư"},"old2":{"title":"Truyện giữ lại"},"same":{"notes":"ghi chú riêng","chapters":12}}}"#;
        fs::write(&source, legacy).unwrap();
        let store = WorksStore::new(tmp.path().join("rust"));
        let initial = store.import_legacy(&source).unwrap();
        assert!(initial.rows.iter().all(|row| !row.local_only));
        assert!(store.remove_local("beta", vec!["old".into()]).is_err());

        let mut http = MockPages(
            [
                (0, page("beta", 2, &["new"])),
                (1, page("beta", 2, &["same"])),
            ]
            .into(),
        );
        let view = store
            .sync("beta", &mut http, &ReadCancellation::new(), Duration::ZERO)
            .unwrap();
        assert_eq!(view.server_count, Some(2));
        assert_eq!(view.rows[1].chapter_count, Some(12));
        assert_eq!(
            view.rows
                .iter()
                .filter(|row| row.local_only)
                .map(|row| row.title.as_str())
                .collect::<Vec<_>>(),
            vec!["Truyện dư", "Truyện giữ lại"]
        );
        assert!(
            store
                .remove_local("beta", vec!["old".into(), "same".into()])
                .is_err()
        );
        assert_eq!(store.view("beta").unwrap().rows.len(), 4);
        let updated = store.remove_local("beta", vec!["old".into()]).unwrap();
        assert_eq!(
            updated
                .rows
                .iter()
                .map(|row| row.id.as_str())
                .collect::<Vec<_>>(),
            vec!["new", "same", "old2"]
        );
        assert_eq!(
            store.load("beta").unwrap().books["same"]["notes"],
            "ghi chú riêng"
        );
        assert_eq!(fs::read_to_string(source).unwrap(), legacy);
        assert!(store.view("another").unwrap().rows.is_empty());
    }

    #[test]
    fn incomplete_duplicate_wrong_account_and_cancelled_pages_leave_catalog_unchanged() {
        let tmp = tempfile::tempdir().unwrap();
        let store = WorksStore::new(tmp.path().join("rust"));
        for pages in [
            [(0, page("beta", 2, &["same"])), (1, page("beta", 2, &[]))],
            [
                (0, page("beta", 2, &["same"])),
                (1, page("beta", 2, &["same"])),
            ],
            [
                (0, page("beta", 2, &["same"])),
                (1, page("another", 2, &["other"])),
            ],
            [
                (0, page("beta", 2, &["same"])),
                (1, page("beta", 3, &["other"])),
            ],
        ] {
            let mut http = MockPages(pages.into());
            assert!(
                store
                    .sync("beta", &mut http, &ReadCancellation::new(), Duration::ZERO)
                    .is_err()
            );
            assert!(store.view("beta").unwrap().rows.is_empty());
            assert!(store.view("beta").unwrap().server_count.is_none());
        }
        let cancel = ReadCancellation::new();
        cancel.cancel();
        assert!(
            store
                .sync(
                    "beta",
                    &mut MockPages(VecDeque::new()),
                    &cancel,
                    Duration::ZERO
                )
                .is_err()
        );
        let empty = store
            .sync(
                "beta",
                &mut MockPages([(0, page("beta", 0, &[]))].into()),
                &ReadCancellation::new(),
                Duration::ZERO,
            )
            .unwrap();
        assert_eq!(empty.server_count, Some(0));
    }

    struct MockDetailHttp {
        works_html: String,
        detail_html: String,
        expected_detail_url: String,
    }
    impl ReadHttp for MockDetailHttp {
        fn get_html(
            &mut self,
            url: &str,
            cancel: &ReadCancellation,
        ) -> Result<String, VerifierError> {
            cancel.check()?;
            if url == self.expected_detail_url {
                Ok(self.detail_html.clone())
            } else {
                Ok(self.works_html.clone())
            }
        }
    }

    #[test]
    fn parses_rich_works_preserves_notes_and_refreshes_detail() {
        let tmp = tempfile::tempdir().unwrap();
        let store = WorksStore::new(tmp.path().join("rust"));
        let works_html = r#"
          <nav><a href='/user/alpha'>Hồ sơ của tôi</a></nav>
          <span class='book-count'>1</span>
          <div class='book-list'>
            <div class='book-info'>
              <input name='bookId' value='b1'>
              <a class='book-title' href='/truyen/tu-tien-b1'>Phàm Nhân</a>
              <p class='book-author'>Vong Ngữ</p>
              <p class='book-author'><a href='/truyen?status=1'>Còn tiếp</a></p>
              <p class='book-author'>Tiên Hiệp</p>
              <span class='book-stats'><i class='material-icons'>visibility</i><span data-ready='1'>1.5K</span></span>
              <span class='book-stats'><i class='material-icons'>star</i><span>42</span></span>
              <span class='book-chapter-count'>100 chương</span>
              <span class='book-last-update'>Cập nhật: 20/11/2026</span>
            </div>
          </div>
        "#.to_owned();
        let detail_html = r#"
          <div class='cover-info'>
            <input name='bookId' value='b1'>
            <h2>Phàm Nhân Tu Tiên</h2>
            <p class='book-author'>Vong Ngữ</p>
            <p class='book-author'><a href='/truyen?status=2'>Hoàn thành</a></p>
            <p class='book-author'>Cổ Điển</p>
            <span class='book-chapter-count'>125 chương</span>
            <span class='book-stats'><i class='material-icons'>visibility</i><span>2K</span></span>
            <span class='book-last-update'>Cập nhật: 24/11/2026</span>
          </div>
        "#
        .to_owned();

        let mut http = MockDetailHttp {
            works_html,
            detail_html,
            expected_detail_url: format!("https://{DEFAULT_WIKI_HOST}/truyen/tu-tien-b1"),
        };

        let synced = store
            .sync("alpha", &mut http, &ReadCancellation::new(), Duration::ZERO)
            .unwrap();
        assert_eq!(synced.rows.len(), 1);
        assert_eq!(synced.rows[0].author, "Vong Ngữ");
        assert_eq!(synced.rows[0].status, "Còn tiếp");
        assert_eq!(synced.rows[0].views, Some(1500));
        assert_eq!(synced.rows[0].rating, Some(42));
        assert_eq!(synced.rows[0].tags, vec!["Tiên Hiệp"]);
        assert_eq!(synced.rows[0].updated_text, "20/11/2026");
        assert!(synced.rows[0].updated_ts > 0);

        let noted = store
            .update_book_meta(
                "alpha",
                "b1",
                "Đọc đến chương 100".into(),
                vec!["https://example.org/raw1".into()],
            )
            .unwrap();
        assert_eq!(noted.rows[0].notes, "Đọc đến chương 100");
        assert_eq!(noted.rows[0].extra_links, vec!["https://example.org/raw1"]);

        // Re-sync keeps manual notes and extra links
        let resynced = store
            .sync("alpha", &mut http, &ReadCancellation::new(), Duration::ZERO)
            .unwrap();
        assert_eq!(resynced.rows[0].notes, "Đọc đến chương 100");
        assert_eq!(
            resynced.rows[0].extra_links,
            vec!["https://example.org/raw1"]
        );

        let refreshed = store
            .refresh_book_detail("alpha", "b1", &mut http, &ReadCancellation::new())
            .unwrap();
        assert_eq!(refreshed.rows[0].title, "Phàm Nhân Tu Tiên");
        assert_eq!(refreshed.rows[0].status, "Hoàn thành");
        assert_eq!(refreshed.rows[0].chapter_count, Some(125));
        assert_eq!(refreshed.rows[0].new_chapters, Some(25));
        assert_eq!(refreshed.rows[0].views, Some(2000));
    }

    fn book_detail(id: &str, summary: &str) -> String {
        format!(
            r#"
          <div class="cover-info"><input name="bookId" value="{id}"><h2>Mới {id}</h2>
          <p>Tác giả: Người viết</p><p>Tình trạng: Đang viết</p>
          <div class="book-chapter-count">10 chương</div></div>
          <div class="cover-wrapper"><img src="/book-cover.png"></div>
          <div class="book-desc"><p>Thể loại: <a>Tiên hiệp</a></p></div>
          <div class="book-desc-detail"><p>{summary} &amp; tên</p><p>Đoạn hai<br>Dòng tiếp.</p>
          <script>ignored()</script></div>
          <div class="volume-title">Quyển 1</div><div class="volume-title">Quyển 1</div>
          <script>function fuzzySign(text) {{return incompatible(text)}}</script>
        "#
        )
    }

    struct DetailSequence {
        responses: VecDeque<(String, Result<String, VerifierError>)>,
    }
    impl ReadHttp for DetailSequence {
        fn get_html(
            &mut self,
            url: &str,
            cancel: &ReadCancellation,
        ) -> Result<String, VerifierError> {
            cancel.check()?;
            let (path, response) = self
                .responses
                .pop_front()
                .expect("unexpected detail request");
            assert_eq!(url, format!("https://{DEFAULT_WIKI_HOST}{path}"));
            response
        }
    }

    #[test]
    fn detail_batch_resumes_after_pause_without_repeating_saved_books() {
        let dir = tempfile::tempdir().unwrap();
        let store = WorksStore::new(dir.path().join("wiki"));
        let mut pages = MockPages(VecDeque::from([(0, page("beta", 3, &["b1", "b2", "b3"]))]));
        store
            .sync("beta", &mut pages, &ReadCancellation::new(), Duration::ZERO)
            .unwrap();
        store
            .update_book_meta(
                "beta",
                "b1",
                "Ghi chú cũ".into(),
                vec!["https://example.org/raw".into()],
            )
            .unwrap();
        let mut first = DetailSequence {
            responses: VecDeque::from([
                ("/user/beta/works?start=0".into(), Ok(page("beta", 3, &[]))),
                (
                    "/truyen/test-b1".into(),
                    Ok(book_detail("b1", "Văn án mới")),
                ),
            ]),
        };
        let cancel = ReadCancellation::new();
        let view = store
            .detail_batch(
                "beta",
                Some((
                    WorksBatchKind::Detail,
                    vec!["b2".into(), "b1".into(), "b2".into(), "unknown".into()],
                )),
                &mut first,
                &cancel,
                Duration::ZERO,
                |progress| {
                    if progress.remaining == 1 {
                        cancel.cancel();
                    }
                },
            )
            .unwrap();
        assert!(first.responses.is_empty());
        assert_eq!(
            view.rows[0].summary,
            "Văn án mới & tên\nĐoạn hai\nDòng tiếp."
        );
        assert_eq!(view.rows[0].volumes, ["Quyển 1"]);
        assert_eq!(view.rows[0].author, "Người viết");
        assert_eq!(view.rows[0].status, "Đang viết");
        assert_eq!(view.rows[0].tags, ["Tiên hiệp"]);
        assert_eq!(
            view.rows[0].cover_url.as_deref(),
            Some("https://wikicv.org/book-cover.png")
        );
        assert_eq!(view.rows[0].notes, "Ghi chú cũ");
        assert_eq!(view.rows[0].extra_links, ["https://example.org/raw"]);
        assert!(view.rows[1].summary.is_empty());
        assert_eq!(view.detail_batch.unwrap().remaining, 1);

        let reopened = WorksStore::new(dir.path().join("wiki"));
        assert!(reopened.view("alpha").unwrap().detail_batch.is_none());
        let mut wrong = DetailSequence {
            responses: VecDeque::from([(
                "/user/beta/works?start=0".into(),
                Ok(page("alpha", 0, &[])),
            )]),
        };
        assert!(
            reopened
                .detail_batch(
                    "beta",
                    None,
                    &mut wrong,
                    &ReadCancellation::new(),
                    Duration::ZERO,
                    |_| {}
                )
                .is_err()
        );
        assert_eq!(
            reopened
                .view("beta")
                .unwrap()
                .detail_batch
                .unwrap()
                .remaining,
            1
        );

        let mut second = DetailSequence {
            responses: VecDeque::from([
                ("/user/beta/works?start=0".into(), Ok(page("beta", 3, &[]))),
                ("/truyen/test-b2".into(), Ok(book_detail("b2", "Văn án 2"))),
            ]),
        };
        let done = reopened
            .detail_batch(
                "beta",
                None,
                &mut second,
                &ReadCancellation::new(),
                Duration::ZERO,
                |_| {},
            )
            .unwrap();
        assert!(second.responses.is_empty());
        assert!(done.detail_batch.is_none());
        assert!(done.rows[1].summary.starts_with("Văn án 2"));
        assert!(done.rows[2].summary.is_empty());
    }

    #[test]
    fn detail_batch_keeps_failed_ids_and_rejects_mismatched_detail() {
        let dir = tempfile::tempdir().unwrap();
        let store = WorksStore::new(dir.path().join("wiki"));
        let mut pages = MockPages(VecDeque::from([(0, page("beta", 2, &["b1", "b2"]))]));
        store
            .sync("beta", &mut pages, &ReadCancellation::new(), Duration::ZERO)
            .unwrap();
        let mut http = DetailSequence {
            responses: VecDeque::from([
                ("/user/beta/works?start=0".into(), Ok(page("beta", 2, &[]))),
                (
                    "/truyen/test-b1".into(),
                    Ok(book_detail("different", "Không ghi vào truyện b1")),
                ),
                ("/truyen/test-b2".into(), Ok(book_detail("b2", "Văn án B"))),
            ]),
        };
        let view = store
            .detail_batch(
                "beta",
                Some((WorksBatchKind::Detail, vec!["b1".into(), "b2".into()])),
                &mut http,
                &ReadCancellation::new(),
                Duration::ZERO,
                |_| {},
            )
            .unwrap();
        assert!(view.rows[0].summary.is_empty());
        assert!(!view.rows[1].summary.is_empty());
        let batch = view.detail_batch.unwrap();
        assert_eq!((batch.total, batch.remaining, batch.failed), (2, 1, 1));

        let mut http = DetailSequence {
            responses: VecDeque::from([
                ("/user/beta/works?start=0".into(), Ok(page("beta", 2, &[]))),
                (
                    "/truyen/test-b1".into(),
                    Err(VerifierError::Failed(WIKI_BROWSER_VERIFICATION.into())),
                ),
            ]),
        };
        assert!(
            store
                .detail_batch(
                    "beta",
                    None,
                    &mut http,
                    &ReadCancellation::new(),
                    Duration::ZERO,
                    |_| {}
                )
                .is_err()
        );
        assert_eq!(
            store.view("beta").unwrap().detail_batch.unwrap().remaining,
            1
        );
        let discarded = store.discard_detail_batch("beta").unwrap();
        assert!(discarded.detail_batch.is_none());
        assert!(!discarded.rows[1].summary.is_empty());
    }

    #[test]
    fn checks_count_from_works_without_writing_a_lower_number() {
        let dir = tempfile::tempdir().unwrap();
        let store = WorksStore::new(dir.path().join("wiki"));
        let mk = |count: usize| {
            page("beta", 1, &["b1"]).replace(
                "</a></div>",
                &format!("</a><span class='book-chapter-count'>{count} chương</span></div>"),
            )
        };
        let mut initial = MockPages(VecDeque::from([(0, mk(12))]));
        store
            .sync(
                "beta",
                &mut initial,
                &ReadCancellation::new(),
                Duration::ZERO,
            )
            .unwrap();

        let mut http = DetailSequence {
            responses: VecDeque::from([
                ("/user/beta/works?start=0".into(), Ok(mk(12))),
                (
                    format!(
                        "/user/beta/works?start=0&q={}",
                        percent_encode_component("Truyện b1")
                    ),
                    Ok(mk(8)),
                ),
            ]),
        };
        let view = store
            .detail_batch(
                "beta",
                Some((WorksBatchKind::Count, vec!["b1".into()])),
                &mut http,
                &ReadCancellation::new(),
                Duration::ZERO,
                |_| {},
            )
            .unwrap();
        assert!(http.responses.is_empty());
        assert_eq!(view.rows[0].chapter_count, Some(12));
        assert_eq!(view.rows[0].checked_chapters, Some(8));
        assert!(store.apply_checked_count("beta", "b1", 9).is_err());

        let mut sync = MockPages(VecDeque::from([(0, mk(8))]));
        let view = store
            .sync("beta", &mut sync, &ReadCancellation::new(), Duration::ZERO)
            .unwrap();
        assert_eq!(view.rows[0].chapter_count, Some(12));
        let view = store.apply_checked_count("beta", "b1", 8).unwrap();
        assert_eq!(view.rows[0].chapter_count, Some(8));
        assert_eq!(view.rows[0].checked_chapters, None);
    }

    #[test]
    fn reads_wiki_chapters_in_server_order_and_scopes_preview_to_the_saved_book() {
        let dir = tempfile::tempdir().unwrap();
        let store = WorksStore::new(dir.path().join("wiki"));
        let works = page("beta", 1, &["b1"]);
        store
            .sync(
                "beta",
                &mut MockPages(VecDeque::from([(0, works.clone())])),
                &ReadCancellation::new(),
                Duration::ZERO,
            )
            .unwrap();
        // Reuse the verified account markup from the Works fixture.
        let detail = format!(
            "{works}<script>var signKey='abc';function fuzzySign(text){{return text.substring(1)+text.substring(0,1)}}</script>"
        );
        let index = r#"
            <ul id="chapters">
              <li class="chapter-name"><a href="/truyen/test-b1/chuong-502-z">Chương số 10 &amp; ngoại truyện</a></li>
              <li class="chapter-name"><a href="/truyen/test-b2/chuong-1">Truyện khác</a></li>
              <li class="chapter-name"><a href="/truyen/test-b1/chuong-503-a?src=listing">第二章</a></li>
              <li class="chapter-name"><a href="/truyen/test-b1/chuong-503-a">Trùng liên kết</a></li>
            </ul>
            <ul class="pagination"><li><a data-start="1002">3</a></li></ul>
        "#;
        let preview = format!(
            "{works}<div id='bookContentBody'><p>Đoạn 1</p><script>skip()</script><p>原文</p></div><a class='chapter-part'></a><a class='chapter-part'></a>"
        );
        let index_url = wiki_index_url("", &parse_detail_page(&detail).unwrap(), 501);
        let mut http = DetailSequence {
            responses: VecDeque::from([
                ("/truyen/test-b1".into(), Ok(detail)),
                (index_url, Ok(index.into())),
                ("/truyen/test-b1/chuong-503-a".into(), Ok(preview)),
            ]),
        };
        let cancel = ReadCancellation::new();
        let chapter_page = store
            .chapter_page("beta", "b1", 501, &mut http, &cancel)
            .unwrap();
        assert_eq!(chapter_page.last, 1002);
        assert_eq!(chapter_page.rows.len(), 2);
        assert_eq!(chapter_page.rows[0].number, 502);
        assert_eq!(chapter_page.rows[0].title, "Chương số 10 & ngoại truyện");
        assert_eq!(chapter_page.rows[1].title, "第二章");
        for outside in [
            "/truyen/test-b2/chuong-1",
            "https://example.com/truyen/test-b1/chuong-1",
            "/truyen/test-b1/chuong-1/../private",
        ] {
            assert!(
                store
                    .chapter_preview("beta", "b1", outside, &mut http, &cancel)
                    .is_err()
            );
        }
        let shown = store
            .chapter_preview("beta", "b1", &chapter_page.rows[1].url, &mut http, &cancel)
            .unwrap();
        assert!(shown.partial);
        assert!(shown.text.contains("Đoạn 1") && shown.text.contains("原文"));
        assert!(!shown.text.contains("skip()"));
        assert!(http.responses.is_empty());
    }

    #[test]
    fn volume_scan_reads_the_edit_page_and_keeps_its_order() {
        let dir = tempfile::tempdir().unwrap();
        let store = WorksStore::new(dir.path().join("wiki"));
        let mut initial = MockPages(VecDeque::from([(0, page("beta", 1, &["b1"]))]));
        store
            .sync(
                "beta",
                &mut initial,
                &ReadCancellation::new(),
                Duration::ZERO,
            )
            .unwrap();
        let edit = r#"
          <input name="bookId" value="b1">
          <div class="volume-info-wrapper"><input name="nameCn" value="Quyển II &amp; ngoại truyện"></div>
          <div class="volume-info-wrapper"><input name="nameCn" value="Quyển I"></div>
          <div class="volume-info-wrapper"><input name="nameCn" value="Quyển I"></div>
        "#;
        assert!(wiki_edit_volume_names(edit, "b2").is_err());
        let mut http = DetailSequence {
            responses: VecDeque::from([
                (
                    "/user/beta/works?start=0".into(),
                    Ok(page("beta", 1, &["b1"])),
                ),
                ("/truyen/test-b1/chinh-sua".into(), Ok(edit.into())),
            ]),
        };
        let view = store
            .detail_batch(
                "beta",
                Some((WorksBatchKind::Volumes, vec!["b1".into()])),
                &mut http,
                &ReadCancellation::new(),
                Duration::ZERO,
                |_| {},
            )
            .unwrap();
        assert!(http.responses.is_empty());
        assert!(view.rows[0].volumes_checked);
        assert_eq!(view.rows[0].volumes, ["Quyển II & ngoại truyện", "Quyển I"]);

        let old: DetailBatch =
            serde_json::from_str(r#"{"total":1,"remaining":["b1"],"failed":[]}"#).unwrap();
        assert_eq!(old.kind, WorksBatchKind::Detail);
    }
}
