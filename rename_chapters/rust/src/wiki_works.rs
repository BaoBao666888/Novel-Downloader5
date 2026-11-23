use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File};
use std::io::{BufReader, ErrorKind, Read};
use std::path::{Path, PathBuf};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::CoreError;
use crate::upload::html::{
    parse_current_account, parse_wiki_book_detail, parse_works_catalog_page,
    percent_encode_component,
};
use crate::upload::protocol::{DEFAULT_WIKI_HOST, canonical_wiki_book_path};
use crate::upload::verifier::{ReadCancellation, ReadHttp};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct WorkRow {
    pub id: String,
    pub title: String,
    pub url: Option<String>,
    pub chapter_count: Option<usize>,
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
}

#[derive(Serialize)]
pub struct WorksView {
    pub account: String,
    pub server_count: Option<usize>,
    pub rows: Vec<WorkRow>,
}

#[derive(Default, Deserialize, Serialize)]
struct Catalog {
    username: String,
    book_ids: Vec<String>,
    books: BTreeMap<String, Map<String, Value>>,
    #[serde(default)]
    full_works_ids: Option<BTreeSet<String>>,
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
                            .filter_map(Value::as_str)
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
        let dest = self.path(&catalog.username)?;
        fs::create_dir_all(&self.0)?;
        let mut staged = tempfile::NamedTempFile::new_in(&self.0)?;
        serde_json::to_writer(staged.as_file_mut(), &catalog)?;
        staged.as_file().sync_all()?;
        staged.persist(dest)?;
        Ok(catalog.view())
    }

    pub fn view(&self, account: &str) -> Result<WorksView, CoreError> {
        Ok(self.load(account)?.view())
    }

    pub fn import_legacy(&self, path: &Path) -> Result<WorksView, CoreError> {
        let file = File::open(path)?;
        const MAX_LEGACY_BYTES: u64 = 128 * 1024 * 1024;
        if file.metadata()?.len() > MAX_LEGACY_BYTES {
            return Err("Cache Wikidich vượt 128 MiB.".into());
        }
        let mut data: Catalog =
            serde_json::from_reader(BufReader::new(file.take(MAX_LEGACY_BYTES)))?;
        let mut catalog = self.load(&data.username)?;
        let mut seen: BTreeSet<_> = catalog.book_ids.iter().cloned().collect();
        for id in data.book_ids {
            if id.trim().is_empty() {
                continue;
            }
            if seen.insert(id.clone()) {
                catalog.book_ids.push(id.clone());
            }
            let incoming = data.books.remove(&id).unwrap_or_default();
            let book = catalog.books.entry(id).or_default();
            for (key, value) in incoming {
                book.entry(key).or_insert(value);
            }
        }
        catalog.full_works_ids = None;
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
            let mut remaining = delay;
            while !remaining.is_zero() {
                cancel.check()?;
                let step = remaining.min(Duration::from_millis(100));
                std::thread::sleep(step);
                remaining -= step;
            }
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
                let prev = book
                    .get("chapters")
                    .and_then(Value::as_u64)
                    .and_then(|n| usize::try_from(n).ok());
                if let Some(prev_count) = prev
                    && count > prev_count
                {
                    book.insert("new_chapters".into(), Value::from(count - prev_count));
                }
                book.insert("chapters".into(), Value::from(count));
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
        book.insert(
            "extra_links".into(),
            Value::Array(cleaned_links.into_iter().map(Value::String).collect()),
        );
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
        let bid = book_id.trim();
        let book_url = catalog
            .books
            .get(bid)
            .and_then(|b| b.get("url"))
            .and_then(Value::as_str)
            .filter(|url| canonical_wiki_book_path(url, DEFAULT_WIKI_HOST).is_ok())
            .map(str::to_owned)
            .ok_or("Truyện chưa có liên kết Wikidich hợp lệ để tải chi tiết.")?;
        cancel.check()?;
        let html = http.get_html(&book_url, cancel)?;
        let detail = parse_wiki_book_detail(&html, DEFAULT_WIKI_HOST)?;
        let book = catalog
            .books
            .get_mut(bid)
            .ok_or("Không tìm thấy truyện trong danh sách Wikidich.")?;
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
            let prev = book
                .get("chapters")
                .and_then(Value::as_u64)
                .and_then(|n| usize::try_from(n).ok());
            let new_count = match prev {
                Some(prev_count) if next_count > prev_count => next_count - prev_count,
                _ => 0,
            };
            book.insert("new_chapters".into(), Value::from(new_count));
            book.insert("chapters".into(), Value::from(next_count));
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
        self.save(catalog)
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
        self.save(catalog)
    }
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
}
