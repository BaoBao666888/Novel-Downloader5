use std::collections::{HashMap, HashSet};
use std::time::Duration;

use serde::Serialize;

use crate::CoreError;
use crate::upload::protocol::BOOK_INDEX_PAGE_SIZE;
use crate::upload::verifier::{ReadCancellation, ReadHttp};

use super::{WorksStore, wait_between_requests};

const TITLE_LIMIT: usize = 50_000;
const TITLE_BYTES_LIMIT: usize = 16 * 1024 * 1024;

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct ChapterTitle {
    pub number: usize,
    pub title: String,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct ChapterTitleDifference {
    pub wiki: Option<ChapterTitle>,
    pub source: Option<ChapterTitle>,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct ChapterTitleComparison {
    pub wiki_count: usize,
    pub source_count: usize,
    pub matched: usize,
    pub differences: Vec<ChapterTitleDifference>,
}

impl WorksStore {
    pub fn compare_chapter_titles(
        &self,
        account: &str,
        book_id: &str,
        source: Vec<String>,
        http: &mut impl ReadHttp,
        cancel: &ReadCancellation,
        delay: Duration,
    ) -> Result<ChapterTitleComparison, CoreError> {
        if source.is_empty()
            || source.len() > TITLE_LIMIT
            || source.iter().map(String::len).sum::<usize>() > TITLE_BYTES_LIMIT
        {
            return Err("Mục lục nguồn trống hoặc quá lớn để đối chiếu.".into());
        }
        let (path, detail) = self.chapter_index(account, book_id, http, cancel)?;
        let mut wiki = Vec::new();
        let mut urls = HashSet::new();
        let mut bytes = 0;
        let mut start = 0;
        let mut last = 0;
        loop {
            wait_between_requests(delay, cancel)?;
            let page = Self::read_chapter_index(&path, &detail, start, http, cancel)?;
            last = last.max(page.last);
            if last >= TITLE_LIMIT || wiki.len() + page.rows.len() > TITLE_LIMIT {
                return Err("Mục lục Wikidich quá lớn để đối chiếu.".into());
            }
            if page.link_count != page.rows.len()
                || start < last && page.rows.len() != BOOK_INDEX_PAGE_SIZE
            {
                return Err("Mục lục Wikidich chưa tải đủ. Hãy thử lại.".into());
            }
            for row in page.rows {
                if !urls.insert(row.url) {
                    return Err("Wikidich trả lại chương đã có ở trang trước. Hãy thử lại.".into());
                }
                bytes += row.title.len();
                if bytes > TITLE_BYTES_LIMIT {
                    return Err("Mục lục Wikidich quá lớn để đối chiếu.".into());
                }
                wiki.push(row.title);
            }
            if start >= last {
                break;
            }
            start += BOOK_INDEX_PAGE_SIZE;
        }
        cancel.check()?;
        Ok(compare(&wiki, &source))
    }
}

fn title_key(title: &str) -> String {
    title
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn unique_positions(keys: &[String]) -> HashMap<&str, Option<usize>> {
    let mut positions = HashMap::new();
    for (index, key) in keys.iter().enumerate().filter(|(_, key)| !key.is_empty()) {
        positions
            .entry(key.as_str())
            .and_modify(|entry| *entry = None)
            .or_insert(Some(index));
    }
    positions
}

/// Keep exact, unique title matches in order. A missing chapter between two matches
/// should leave one unpaired row instead of making every remaining title look different.
fn ordered_anchors(wiki: &[String], source: &[String]) -> Vec<(usize, usize)> {
    let wiki_positions = unique_positions(wiki);
    let source_positions = unique_positions(source);
    let candidates: Vec<_> = wiki
        .iter()
        .enumerate()
        .filter_map(|(index, key)| {
            if wiki_positions.get(key.as_str())?.as_ref() != Some(&index) {
                return None;
            }
            Some((index, *source_positions.get(key.as_str())?.as_ref()?))
        })
        .collect();

    let mut ends: Vec<usize> = Vec::new();
    let mut previous = vec![None; candidates.len()];
    for (index, &(_, position)) in candidates.iter().enumerate() {
        let i = ends.partition_point(|&end| candidates[end].1 < position);
        if i > 0 {
            previous[index] = Some(ends[i - 1]);
        }
        if i == ends.len() {
            ends.push(index);
        } else {
            ends[i] = index;
        }
    }
    let mut chain = Vec::new();
    let mut next = ends.last().copied();
    while let Some(index) = next {
        chain.push(candidates[index]);
        next = previous[index];
    }
    chain.reverse();
    chain
}

fn compare(wiki: &[String], source: &[String]) -> ChapterTitleComparison {
    let wiki_keys: Vec<_> = wiki.iter().map(|title| title_key(title)).collect();
    let source_keys: Vec<_> = source.iter().map(|title| title_key(title)).collect();
    let anchors = ordered_anchors(&wiki_keys, &source_keys);
    let mut result = ChapterTitleComparison {
        wiki_count: wiki.len(),
        source_count: source.len(),
        matched: anchors.len(),
        differences: Vec::new(),
    };
    let mut starts = (0, 0);
    let title = |rows: &[String], index: usize| ChapterTitle {
        number: index + 1,
        title: rows[index].clone(),
    };
    for (wi, si) in anchors.into_iter().chain([(wiki.len(), source.len())]) {
        let (w0, s0) = starts;
        for offset in 0..(wi - w0).max(si - s0) {
            let (w, s) = (w0 + offset, s0 + offset);
            if w < wi && s < si && !wiki_keys[w].is_empty() && wiki_keys[w] == source_keys[s] {
                result.matched += 1;
            } else {
                result.differences.push(ChapterTitleDifference {
                    wiki: (w < wi).then(|| title(wiki, w)),
                    source: (s < si).then(|| title(source, s)),
                });
            }
        }
        starts = (wi + 1, si + 1);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    use std::collections::VecDeque;

    use crate::upload::html::parse_detail_page;
    use crate::upload::protocol::DEFAULT_WIKI_HOST;
    use crate::upload::verifier::{VerifierError, wiki_index_url};

    struct Fixture(VecDeque<(String, String)>);

    impl ReadHttp for Fixture {
        fn get_html(&mut self, url: &str, _: &ReadCancellation) -> Result<String, VerifierError> {
            let (expected, page) = self.0.pop_front().expect("expected a GET");
            assert_eq!(url, expected);
            Ok(page)
        }
    }

    #[test]
    fn compares_across_pages_with_one_book_lookup_and_rejects_incomplete_pages() {
        let tmp = tempfile::tempdir().unwrap();
        let cache = tmp.path().join("legacy.json");
        std::fs::write(&cache, r#"{"username":"beta","book_ids":["b1"],"books":{"b1":{"title":"Mẫu","url":"https://wikicv.org/truyen/truyen-mau"}}}"#).unwrap();
        let store = WorksStore::new(tmp.path().join("works"));
        store.import_legacy(&cache).unwrap();
        let detail = r#"<nav><a href="/user/beta">Hồ sơ của tôi</a></nav><input name="bookId" value="b1">
            <script>var signKey='abc';function fuzzySign(text){return text.substring(1)+text.substring(0,1)}</script>"#;
        let base = format!("https://{DEFAULT_WIKI_HOST}");
        let index_url = |start| wiki_index_url(&base, &parse_detail_page(detail).unwrap(), start);
        let row = |n| {
            format!(
                r#"<li class="chapter-name"><a href="/truyen/truyen-mau/chuong-{n}">Chương {n}</a></li>"#
            )
        };
        let page = |rows: String| {
            format!(
                r#"<ul id="chapters">{rows}</ul><ul class="pagination"><li><a data-start="501">2</a></li></ul>"#
            )
        };
        let first = page((1..=501).map(row).collect());
        let last = page(row(502));
        let feed = || (1..=503).map(|n| format!("Chương {n}")).collect();
        let entry = || (format!("{base}/truyen/truyen-mau"), detail.into());
        let cancel = ReadCancellation::new();
        let mut http = Fixture(VecDeque::from([
            entry(),
            (index_url(0), first),
            (index_url(501), last),
        ]));
        let compared = store
            .compare_chapter_titles("beta", "b1", feed(), &mut http, &cancel, Duration::ZERO)
            .unwrap();
        assert!(http.0.is_empty());
        assert_eq!(compared.wiki_count, 502);
        assert_eq!(compared.matched, 502);
        assert_eq!(compared.differences[0].source.as_ref().unwrap().number, 503);
        let mut incomplete = Fixture(VecDeque::from([entry(), (index_url(0), page(row(1)))]));
        assert!(
            store
                .compare_chapter_titles(
                    "beta",
                    "b1",
                    feed(),
                    &mut incomplete,
                    &cancel,
                    Duration::ZERO
                )
                .is_err()
        );
    }

    #[test]
    fn aligns_titles_after_an_insert_and_reports_renames() {
        let wiki = [
            "Chương 1 Mây",
            "Chương 3 Gió",
            "TG chú thích",
            "Ngoại truyện",
        ];
        let source = [
            "chương 1   Mây",
            "Chương 2 Biển",
            "Chương 3 Gió",
            "TG ghi chú",
            "Ngoại truyện",
        ];
        let strings = |values: &[&str]| {
            values
                .iter()
                .map(|value| (*value).to_owned())
                .collect::<Vec<_>>()
        };
        let compared = compare(&strings(&wiki), &strings(&source));
        assert_eq!(compared.matched, 3);
        assert_eq!(compared.differences.len(), 2);
        assert_eq!(compared.differences[0].wiki, None);
        assert_eq!(compared.differences[0].source.as_ref().unwrap().number, 2);
        assert_eq!(compared.differences[1].wiki.as_ref().unwrap().number, 3);
        assert_eq!(compared.differences[1].source.as_ref().unwrap().number, 4);
    }
}
