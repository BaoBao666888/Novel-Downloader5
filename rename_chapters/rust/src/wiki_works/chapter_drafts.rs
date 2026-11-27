use std::fs::{self, File};
use std::io::{BufReader, BufWriter, ErrorKind, Write};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::CoreError;
use crate::upload::html::{WikiChapterLink, wiki_chapter_url};
use crate::upload::protocol::DEFAULT_WIKI_HOST;

use super::WorksStore;
use super::chapter_edit::{
    MAX_BATCH_BYTES, MAX_BATCH_CHAPTERS, WikiChapterEdit, validate_edit_fields,
};

const MAX_STORED_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Debug, Deserialize, Serialize)]
pub struct StoredWikiChapterDraft {
    pub chapter: WikiChapterLink,
    pub original: WikiChapterEdit,
    pub title: String,
    pub content: String,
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

    pub fn store_chapter_draft(
        &self,
        account: &str,
        book_id: &str,
        mut draft: StoredWikiChapterDraft,
    ) -> Result<Vec<StoredWikiChapterDraft>, CoreError> {
        validate_edit_fields(&draft.original.revision, &draft.title, &draft.content)?;
        let book_path = self.saved_book_path(account, book_id)?;
        draft.chapter.url = wiki_chapter_url(&draft.chapter.url, &book_path, DEFAULT_WIKI_HOST)?;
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
        write_drafts(&path, &drafts)?;
        Ok(drafts)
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

fn read_drafts(path: &Path) -> Result<Vec<StoredWikiChapterDraft>, CoreError> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(err) if err.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(err) => return Err(err.into()),
    };
    if file.metadata()?.len() > MAX_STORED_BYTES {
        return Err("Tệp bản nháp Wikidich quá lớn.".into());
    }
    Ok(serde_json::from_reader(BufReader::new(file))?)
}

fn write_drafts(path: &Path, drafts: &[StoredWikiChapterDraft]) -> Result<(), CoreError> {
    let dir = path
        .parent()
        .expect("chapter drafts have a parent directory");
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

    #[test]
    fn local_drafts_reopen_are_scoped_and_remove_only_confirmed_rows() {
        let folder = tempfile::tempdir().unwrap();
        let root = folder.path().join("works");
        let fixture = folder.path().join("legacy.json");
        let store = WorksStore::new(root.clone());
        seed_catalog(&store, &fixture, "beta", BOOK);
        seed_catalog(&store, &fixture, "other", BOOK);

        let make_draft = |url: &str, title: &str| StoredWikiChapterDraft {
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
        };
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
}
