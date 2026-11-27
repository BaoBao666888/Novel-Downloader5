use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{BufReader, BufWriter, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::CoreError;
use crate::upload::html::{WikiChapterLink, wiki_chapter_url};
use crate::upload::protocol::DEFAULT_WIKI_HOST;

use super::WorksStore;
use super::chapter_edit::{
    MAX_BATCH_BYTES, MAX_BATCH_CHAPTERS, WikiChapterDraft, WikiChapterEdit, validate_edit_fields,
};

const MAX_STORED_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Deserialize, Serialize)]
pub struct StoredWikiChapterDraft {
    pub chapter: WikiChapterLink,
    pub original: WikiChapterEdit,
    pub title: String,
    pub content: String,
}

#[derive(Deserialize, Serialize)]
struct ChapterDraftArchive {
    version: u32,
    account: String,
    book_path: String,
    drafts: Vec<StoredWikiChapterDraft>,
}

#[derive(Serialize)]
pub struct WikiDraftImport {
    pub added: usize,
    pub kept: usize,
    pub drafts: Vec<StoredWikiChapterDraft>,
}

impl WorksStore {
    fn chapter_drafts_path(
        &self,
        account: &str,
        book_id: &str,
        book_path: &str,
    ) -> Result<PathBuf, CoreError> {
        let scope = serde_json::to_vec(&(account, book_id, book_path))?;
        Ok(self
            .0
            .join("chapter-drafts")
            .join(format!("{:x}.json", Sha256::digest(scope))))
    }

    pub fn list_chapter_drafts(
        &self,
        account: &str,
        book_id: &str,
    ) -> Result<Vec<StoredWikiChapterDraft>, CoreError> {
        let book_path = self.saved_book_path(account, book_id)?;
        read_drafts(&self.chapter_drafts_path(account, book_id, &book_path)?)
    }

    pub fn prepare_chapter_draft_batch(
        &self,
        account: &str,
        book_id: &str,
        selected_urls: &[String],
    ) -> Result<Vec<WikiChapterDraft>, CoreError> {
        if selected_urls.is_empty() || selected_urls.len() > MAX_BATCH_CHAPTERS {
            return Err("Chọn từ 1 đến 50 bản nháp để lưu.".into());
        }
        let book_path = self.saved_book_path(account, book_id)?;
        let mut selected = HashSet::new();
        for url in selected_urls {
            if !selected.insert(wiki_chapter_url(url, &book_path, DEFAULT_WIKI_HOST)?) {
                return Err("Có chương trùng trong đợt lưu.".into());
            }
        }
        let path = self.chapter_drafts_path(account, book_id, &book_path)?;
        let drafts = read_drafts(&path)?
            .into_iter()
            .filter(|draft| selected.remove(&draft.chapter.url))
            .map(|draft| WikiChapterDraft {
                chapter_url: draft.chapter.url,
                revision: draft.original.revision,
                title: draft.title,
                content: draft.content,
            })
            .collect();
        if !selected.is_empty() {
            return Err(
                "Danh sách bản nháp đã thay đổi. Hãy mở lại và chọn chương cần lưu.".into(),
            );
        }
        Ok(drafts)
    }

    pub fn store_chapter_draft(
        &self,
        account: &str,
        book_id: &str,
        mut draft: StoredWikiChapterDraft,
    ) -> Result<Vec<StoredWikiChapterDraft>, CoreError> {
        let book_path = self.saved_book_path(account, book_id)?;
        normalize_draft(&mut draft, &book_path)?;
        let path = self.chapter_drafts_path(account, book_id, &book_path)?;
        let mut drafts = read_drafts(&path)?;
        if let Some(item) = drafts
            .iter_mut()
            .find(|item| item.chapter.url == draft.chapter.url)
        {
            *item = draft;
        } else {
            drafts.push(draft);
        }
        check_draft_limits(&drafts)?;
        write_drafts(&path, &drafts)?;
        Ok(drafts)
    }

    pub fn export_chapter_drafts(
        &self,
        account: &str,
        book_id: &str,
        destination: &Path,
    ) -> Result<usize, CoreError> {
        let book_path = self.saved_book_path(account, book_id)?;
        let drafts = read_drafts(&self.chapter_drafts_path(account, book_id, &book_path)?)?;
        if drafts.is_empty() {
            return Err("Chưa có bản nháp để xuất.".into());
        }
        let count = drafts.len();
        write_drafts(
            destination,
            &ChapterDraftArchive {
                version: 1,
                account: account.to_owned(),
                book_path,
                drafts,
            },
        )?;
        Ok(count)
    }

    pub fn import_chapter_drafts(
        &self,
        account: &str,
        book_id: &str,
        source: &Path,
    ) -> Result<WikiDraftImport, CoreError> {
        let book_path = self.saved_book_path(account, book_id)?;
        let path = self.chapter_drafts_path(account, book_id, &book_path)?;
        let mut archive: ChapterDraftArchive = read_draft_file(File::open(source)?)?;
        if archive.version != 1 {
            return Err("Phiên bản tệp bản nháp chưa được hỗ trợ.".into());
        }
        if archive.account != account || archive.book_path != book_path {
            return Err("Tệp bản nháp thuộc tài khoản hoặc tác phẩm khác.".into());
        }
        if archive.drafts.is_empty() {
            return Err("Tệp này chưa có bản nháp.".into());
        }
        check_draft_limits(&archive.drafts)?;
        let mut seen = HashSet::new();
        for draft in &mut archive.drafts {
            normalize_draft(draft, &book_path)?;
            if !seen.insert(&draft.chapter.url) {
                return Err("Tệp bản nháp chứa chương trùng.".into());
            }
        }
        let mut drafts = read_drafts(&path)?;
        let count = archive.drafts.len();
        let before = drafts.len();
        let to_add: Vec<_> = archive
            .drafts
            .into_iter()
            .filter(|row| {
                !drafts
                    .iter()
                    .any(|current| current.chapter.url == row.chapter.url)
            })
            .collect();
        drafts.extend(to_add);
        check_draft_limits(&drafts)?;
        let added = drafts.len() - before;
        if added > 0 {
            write_drafts(&path, &drafts)?;
        }
        Ok(WikiDraftImport {
            added,
            kept: count - added,
            drafts,
        })
    }

    pub fn remove_chapter_drafts(
        &self,
        account: &str,
        book_id: &str,
        chapter_urls: &[String],
    ) -> Result<(), CoreError> {
        if chapter_urls.is_empty() {
            return Ok(());
        }
        let book_path = self.saved_book_path(account, book_id)?;
        let urls: Vec<String> = chapter_urls
            .iter()
            .map(|url| wiki_chapter_url(url, &book_path, DEFAULT_WIKI_HOST))
            .collect::<Result<_, _>>()?;
        let path = self.chapter_drafts_path(account, book_id, &book_path)?;
        let mut drafts = read_drafts(&path)?;
        let before = drafts.len();
        drafts.retain(|item| !urls.contains(&item.chapter.url));
        if drafts.len() == before {
            return Ok(());
        }
        if drafts.is_empty() {
            fs::remove_file(path)?;
        } else {
            write_drafts(&path, &drafts)?;
        }
        Ok(())
    }
}

fn normalize_draft(draft: &mut StoredWikiChapterDraft, book_path: &str) -> Result<(), CoreError> {
    validate_edit_fields(&draft.original.revision, &draft.title, &draft.content)?;
    draft.chapter.url = wiki_chapter_url(&draft.chapter.url, book_path, DEFAULT_WIKI_HOST)?;
    Ok(())
}

fn check_draft_limits(drafts: &[StoredWikiChapterDraft]) -> Result<(), CoreError> {
    if drafts.len() > MAX_BATCH_CHAPTERS {
        return Err("Mỗi đợt lưu được tối đa 50 chương.".into());
    }
    let edits_size: usize = drafts
        .iter()
        .map(|item| item.title.len() + item.content.len())
        .sum();
    if edits_size > MAX_BATCH_BYTES {
        return Err("Đợt lưu quá lớn. Hãy chọn ít chương hơn.".into());
    }
    Ok(())
}

fn read_drafts(path: &Path) -> Result<Vec<StoredWikiChapterDraft>, CoreError> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(err) if err.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(err) => return Err(err.into()),
    };
    read_draft_file(file)
}

fn read_draft_file<T: DeserializeOwned>(file: File) -> Result<T, CoreError> {
    if file.metadata()?.len() > MAX_STORED_BYTES {
        return Err("Tệp bản nháp Wikidich quá lớn.".into());
    }
    Ok(serde_json::from_reader(BufReader::new(
        file.take(MAX_STORED_BYTES),
    ))?)
}

fn write_drafts<T: Serialize + ?Sized>(path: &Path, drafts: &T) -> Result<(), CoreError> {
    let dir = path
        .parent()
        .filter(|dir| !dir.as_os_str().is_empty())
        .unwrap_or_else(|| Path::new("."));
    fs::create_dir_all(dir)?;
    let mut staged = tempfile::NamedTempFile::new_in(dir)?;
    {
        let mut writer = BufWriter::new(staged.as_file_mut());
        serde_json::to_writer(&mut writer, drafts)?;
        writer.flush()?;
    }
    if staged.as_file().metadata()?.len() > MAX_STORED_BYTES {
        return Err("Bản nháp quá lớn. Hãy chọn ít chương hơn.".into());
    }
    staged.as_file().sync_all()?;
    staged.persist(path)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const BOOK: &str = "https://wikicv.org/truyen/truyen-mau";
    const CHAPTER: &str = "https://wikicv.org/truyen/truyen-mau/chuong-1-ab";

    fn seed_catalog(store: &WorksStore, input: &Path, account: &str, book: &str) {
        let fixture = serde_json::json!({
            "username": account,
            "book_ids": ["b1"],
            "books": {"b1": {"title": "Mẫu", "url": book}}
        });
        fs::write(input, fixture.to_string()).unwrap();
        store.import_legacy(input).unwrap();
    }

    fn make_draft(url: &str, title: &str) -> StoredWikiChapterDraft {
        StoredWikiChapterDraft {
            chapter: WikiChapterLink {
                number: 1,
                title: "Tên cũ 第一章".into(),
                url: url.into(),
            },
            original: WikiChapterEdit {
                title: "Tên cũ".into(),
                content: "Nguyên văn".into(),
                revision: "b".repeat(64),
            },
            title: title.into(),
            content: "Bản đang sửa\n\n第一章".into(),
        }
    }

    #[test]
    fn bulk_discard_validates_the_whole_selection_before_removing_any_drafts() {
        let folder = tempfile::tempdir().unwrap();
        let store = WorksStore::new(folder.path().join("works"));
        seed_catalog(&store, &folder.path().join("legacy.json"), "beta", BOOK);
        let second = format!("{BOOK}/chuong-2-cd");
        let third = format!("{BOOK}/chuong-3-ef");
        for url in [CHAPTER, &second, &third] {
            store
                .store_chapter_draft("beta", "b1", make_draft(url, "Bản nháp"))
                .unwrap();
        }

        let foreign = "https://wikicv.org/truyen/khac/chuong-1".to_owned();
        assert!(
            store
                .remove_chapter_drafts("beta", "b1", &[CHAPTER.into(), foreign])
                .is_err()
        );
        assert_eq!(store.list_chapter_drafts("beta", "b1").unwrap().len(), 3);

        store
            .remove_chapter_drafts("beta", "b1", &[CHAPTER.into(), third])
            .unwrap();
        let drafts = store.list_chapter_drafts("beta", "b1").unwrap();
        assert_eq!(drafts.len(), 1);
        assert_eq!(drafts[0].chapter.url, second);
    }

    #[test]
    fn local_drafts_reopen_are_scoped_and_remove_only_confirmed_rows() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path().join("works");
        let fixture = folder.path().join("legacy.json");
        let store = WorksStore::new(root.clone());
        seed_catalog(&store, &fixture, "beta", BOOK);
        seed_catalog(&store, &fixture, "other", BOOK);

        store
            .store_chapter_draft("beta", "b1", make_draft(CHAPTER, "Bản ban đầu"))
            .unwrap();
        store
            .store_chapter_draft("beta", "b1", make_draft(CHAPTER, "Chương sửa"))
            .unwrap();
        let second = format!("{BOOK}/chuong-2-cd");
        store
            .store_chapter_draft("beta", "b1", make_draft(&second, "Chương giữ lại"))
            .unwrap();
        assert!(
            store
                .store_chapter_draft(
                    "beta",
                    "b1",
                    make_draft("https://wikicv.org/truyen/khac/chuong-1", "Truyện khác")
                )
                .is_err()
        );

        let reopened = WorksStore::new(root);
        let saved = reopened.list_chapter_drafts("beta", "b1").unwrap();
        assert_eq!(saved.len(), 2);
        assert_eq!(saved[0].title, "Chương sửa");
        assert_eq!(saved[0].content, "Bản đang sửa\n\n第一章");
        assert_eq!(saved[0].original.revision, "b".repeat(64));
        assert!(
            reopened
                .list_chapter_drafts("other", "b1")
                .unwrap()
                .is_empty()
        );
        assert!(reopened.list_chapter_drafts("beta", "unknown").is_err());

        reopened
            .remove_chapter_drafts("beta", "b1", &[CHAPTER.into()])
            .unwrap();
        let saved = reopened.list_chapter_drafts("beta", "b1").unwrap();
        assert_eq!(saved.len(), 1);
        assert_eq!(saved[0].chapter.url, second);
        reopened
            .remove_chapter_drafts("beta", "b1", &[second])
            .unwrap();
        assert!(
            reopened
                .list_chapter_drafts("beta", "b1")
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn draft_batch_accepts_only_existing_selected_chapters_in_queue_order() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path().join("works");
        let store = WorksStore::new(root);
        seed_catalog(&store, &folder.path().join("works.json"), "beta", BOOK);
        let second = format!("{BOOK}/chuong-2-cd");
        let third = format!("{BOOK}/chuong-3-ef");
        for (url, title) in [(CHAPTER, "Một"), (&second, "Hai"), (&third, "Ba")] {
            store
                .store_chapter_draft("beta", "b1", make_draft(url, title))
                .unwrap();
        }
        let selection = [third.clone(), CHAPTER.into()];
        let batch = store
            .prepare_chapter_draft_batch("beta", "b1", &selection)
            .unwrap();
        assert_eq!(
            batch
                .iter()
                .map(|draft| draft.chapter_url.as_str())
                .collect::<Vec<_>>(),
            [CHAPTER, third.as_str()]
        );
        assert_eq!(batch[0].content, "Bản đang sửa\n\n第一章");
        assert_eq!(batch[1].title, "Ba");

        let unknown = format!("{BOOK}/chuong-4-gh");
        for invalid in [
            vec![],
            vec![third.clone(), third.clone()],
            vec![third.clone(), unknown],
            vec![
                third.clone(),
                "https://wikicv.org/truyen/khac/chuong-1".into(),
            ],
        ] {
            assert!(
                store
                    .prepare_chapter_draft_batch("beta", "b1", &invalid)
                    .is_err()
            );
        }
        store
            .remove_chapter_drafts("beta", "b1", &[CHAPTER.into()])
            .unwrap();
        assert!(
            store
                .prepare_chapter_draft_batch("beta", "b1", &selection)
                .is_err()
        );
        let saved = store.list_chapter_drafts("beta", "b1").unwrap();
        assert_eq!(
            saved
                .into_iter()
                .map(|row| row.chapter.url)
                .collect::<Vec<_>>(),
            [second, third]
        );
    }

    #[test]
    fn archive_round_trip_keeps_local_draft_and_rejects_invalid_archives_atomically() {
        let folder = tempfile::tempdir().unwrap();
        let a = WorksStore::new(folder.path().join("Máy A"));
        let b = WorksStore::new(folder.path().join("Máy B"));
        let fixture = folder.path().join("legacy.json");
        let archive = folder.path().join("Bản nháp 原文.json");
        seed_catalog(&a, &fixture, "beta", BOOK);
        seed_catalog(&b, &fixture, "beta", BOOK);
        seed_catalog(&b, &fixture, "other", BOOK);
        let second = format!("{BOOK}/chuong-2-cd");
        a.store_chapter_draft("beta", "b1", make_draft(CHAPTER, "Từ máy A"))
            .unwrap();
        a.store_chapter_draft("beta", "b1", make_draft(&second, "Chương chữ Hán 二"))
            .unwrap();
        b.store_chapter_draft("beta", "b1", make_draft(CHAPTER, "Đã sửa ở máy B"))
            .unwrap();

        assert_eq!(a.export_chapter_drafts("beta", "b1", &archive).unwrap(), 2);
        assert!(b.import_chapter_drafts("other", "b1", &archive).is_err());
        let result = b.import_chapter_drafts("beta", "b1", &archive).unwrap();
        assert_eq!((result.added, result.kept), (1, 1));
        assert_eq!(result.drafts[0].title, "Đã sửa ở máy B");
        assert_eq!(result.drafts[1].title, "Chương chữ Hán 二");
        assert_eq!(
            result.drafts[1].content,
            "Bản đang sửa

第一章"
        );
        let again = b.import_chapter_drafts("beta", "b1", &archive).unwrap();
        assert_eq!((again.added, again.kept), (0, 2));

        let mut corrupt: ChapterDraftArchive =
            read_draft_file(File::open(&archive).unwrap()).unwrap();
        corrupt
            .drafts
            .push(make_draft(&format!("{BOOK}/chuong-3-ef"), "Chương thứ ba"));
        corrupt.drafts.push(make_draft(CHAPTER, "Đã trùng"));
        write_drafts(&archive, &corrupt).unwrap();
        assert!(b.import_chapter_drafts("beta", "b1", &archive).is_err());
        assert_eq!(b.list_chapter_drafts("beta", "b1").unwrap().len(), 2);
        assert!(b.list_chapter_drafts("other", "b1").unwrap().is_empty());
    }
}
