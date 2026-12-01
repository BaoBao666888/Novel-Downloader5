use std::fs::{self, File, OpenOptions};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use super::runner::{VBookDetail, VBookTocItem};
use crate::{CoreError, library::BookProfile};

const RETENTION_MS: u64 = 30 * 24 * 60 * 60 * 1000;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineVisit {
    pub extension: String,
    pub source: String,
    pub url: String,
    pub title: String,
    pub cover: String,
    pub content_type: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub source_language: String,
    #[serde(default)]
    pub chapter_url: String,
    #[serde(default)]
    pub chapter: String,
    #[serde(default)]
    pub time: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub scroll_permille: Option<u16>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub profile: Option<BookProfile>,
}

impl OnlineVisit {
    pub fn valid(&self) -> bool {
        !self.extension.is_empty() && self.extension.len() <= 128 && !self.url.trim().is_empty()
    }

    fn retained(&self, now: u64) -> bool {
        self.time <= now && now - self.time < RETENTION_MS
    }

    fn matches(&self, other: &Self) -> bool {
        self.extension == other.extension && self.url == other.url
    }

    fn keep_chapter(&mut self, other: &Self) {
        if self.chapter_url.is_empty() {
            self.chapter_url.clone_from(&other.chapter_url);
            self.chapter.clone_from(&other.chapter);
        }
        if self.chapter_url == other.chapter_url && self.scroll_permille.is_none() {
            self.scroll_permille = other.scroll_permille;
        }
    }
}

#[derive(Default, Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BookManifest {
    pub detail: Option<VBookDetail>,
    pub toc: Option<Vec<VBookTocItem>>,
}

fn manifest_path(root: &Path, extension: &str, url: &str) -> std::path::PathBuf {
    let key = super::package::content_key(
        &serde_json::to_vec(&(extension, url)).expect("serialize strings"),
    );
    root.join("vbook-reading-books").join(format!("{key}.json"))
}

pub fn book_manifest(
    root: &Path,
    extension: &str,
    url: &str,
) -> Result<Option<BookManifest>, CoreError> {
    match fs::read(manifest_path(root, extension, url)) {
        Ok(bytes) => Ok(Some(serde_json::from_slice(&bytes)?)),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.into()),
    }
}

fn write_manifest(
    root: &Path,
    extension: &str,
    url: &str,
    mut manifest: BookManifest,
) -> Result<(), CoreError> {
    let path = manifest_path(root, extension, url);
    if manifest.detail.is_none() || manifest.toc.is_none() {
        let previous = book_manifest(root, extension, url)?.unwrap_or_default();
        manifest.detail = manifest.detail.or(previous.detail);
        manifest.toc = manifest.toc.or(previous.toc);
    }
    if manifest.detail.is_some() || manifest.toc.is_some() {
        super::store::write_json_atomic(&path, &manifest)?;
    }
    Ok(())
}

pub fn record_book(
    root: &Path,
    entry: OnlineVisit,
    keep_history: bool,
    manifest: Option<BookManifest>,
) -> Result<ReadingState, CoreError> {
    update_with(root, |state| {
        if let Some(manifest) = manifest
            && (keep_history || state.saved.iter().any(|book| book.matches(&entry)))
        {
            write_manifest(root, &entry.extension, &entry.url, manifest)?;
        }
        Ok(state.record(entry, keep_history))
    })
}

pub fn save_book(
    root: &Path,
    entry: OnlineVisit,
    manifest: BookManifest,
) -> Result<ReadingState, CoreError> {
    update_with(root, |state| {
        write_manifest(root, &entry.extension, &entry.url, manifest)?;
        Ok(state.save(entry))
    })
}

pub fn refresh_saved_manifest(
    root: &Path,
    extension: &str,
    url: &str,
    manifest: BookManifest,
) -> Result<(), CoreError> {
    update_with(root, |state| {
        if state
            .saved
            .iter()
            .chain(&state.history)
            .any(|book| book.extension == extension && book.url == url)
        {
            write_manifest(root, extension, url, manifest)?;
        }
        Ok(false)
    })?;
    Ok(())
}

pub fn remove_book(
    root: &Path,
    extension: &str,
    url: &str,
    _saved: bool,
) -> Result<ReadingState, CoreError> {
    let _lock = lock(root)?;
    let state = update_locked(root, |state| {
        let from_shelf = state.remove(extension, url, true);
        let from_history = state.remove(extension, url, false);
        Ok(from_shelf || from_history)
    })?;
    let _ = fs::remove_file(manifest_path(root, extension, url));
    Ok(state)
}

#[derive(Default, Serialize, Deserialize)]
pub struct ReadingState {
    pub saved: Vec<OnlineVisit>,
    pub history: Vec<OnlineVisit>,
    #[serde(default)]
    legacy_imported: bool,
}

fn current_time() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

fn lock(root: &Path) -> Result<File, CoreError> {
    let lock = OpenOptions::new()
        .create(true)
        .truncate(false)
        .read(true)
        .write(true)
        .open(root.join("vbook-reading.lock"))?;
    lock.lock()?;
    Ok(lock)
}

pub fn update(
    root: &Path,
    action: impl FnOnce(&mut ReadingState) -> bool,
) -> Result<ReadingState, CoreError> {
    update_with(root, |state| Ok(action(state)))
}

fn update_with(
    root: &Path,
    action: impl FnOnce(&mut ReadingState) -> Result<bool, CoreError>,
) -> Result<ReadingState, CoreError> {
    let _lock = lock(root)?;
    update_locked(root, action)
}

fn read_state(path: &Path) -> Result<ReadingState, CoreError> {
    match fs::read(path) {
        Ok(data) => Ok(serde_json::from_slice(&data)?),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(ReadingState::default()),
        Err(err) => Err(err.into()),
    }
}

pub fn snapshot(root: &Path) -> Result<ReadingState, CoreError> {
    let _lock = lock(root)?;
    let mut state = read_state(&root.join("vbook-reading.json"))?;
    state.prune(current_time());
    Ok(state)
}

fn update_locked(
    root: &Path,
    action: impl FnOnce(&mut ReadingState) -> Result<bool, CoreError>,
) -> Result<ReadingState, CoreError> {
    let path = root.join("vbook-reading.json");
    let mut state = read_state(&path)?;
    let now = current_time();
    let expired: Vec<_> = state
        .history
        .iter()
        .filter(|entry| !entry.retained(now))
        .map(|entry| (entry.extension.clone(), entry.url.clone()))
        .collect();
    let pruned = state.prune(now);
    if action(&mut state)? || pruned {
        super::store::write_json_atomic(&path, &state)?;
        for (ext, url) in expired {
            if !state
                .saved
                .iter()
                .chain(&state.history)
                .any(|entry| entry.extension == ext && entry.url == url)
            {
                crate::chapter_visits::purge(root, &serde_json::to_string(&(&ext, &url))?)?;
                let _ = fs::remove_file(manifest_path(root, &ext, &url));
            }
        }
    }
    Ok(state)
}

impl ReadingState {
    fn prune(&mut self, now: u64) -> bool {
        let before = self.history.len();
        self.history.retain(|entry| entry.retained(now));
        before != self.history.len()
    }

    pub fn record(&mut self, mut entry: OnlineVisit, keep_history: bool) -> bool {
        if let Some(saved) = self.saved.iter_mut().find(|saved| saved.matches(&entry)) {
            let language_changed = !entry.source_language.is_empty() && saved.source_language != entry.source_language;
            if language_changed {
                saved.source_language.clone_from(&entry.source_language);
            }
            if !entry.chapter_url.is_empty() {
                entry.keep_chapter(saved);
                let changed = saved.chapter_url != entry.chapter_url
                    || saved.chapter != entry.chapter
                    || saved.scroll_permille != entry.scroll_permille;
                saved.chapter_url = entry.chapter_url;
                saved.chapter = entry.chapter;
                saved.scroll_permille = entry.scroll_permille;
                return changed || language_changed;
            }
            return language_changed;
        }
        if !keep_history {
            return false;
        }
        if let Some(previous) = self
            .history
            .iter()
            .find(|previous| previous.matches(&entry))
        {
            entry.keep_chapter(previous);
            if entry.source_language.is_empty() {
                entry.source_language.clone_from(&previous.source_language);
            }
        }
        entry.time = current_time();
        self.history.retain(|previous| !previous.matches(&entry));
        self.history.insert(0, entry);
        true
    }

    pub fn save(&mut self, mut entry: OnlineVisit) -> bool {
        if let Some(profile) = entry.profile.as_mut() {
            profile.normalize();
        }
        if let Some(previous) = self
            .history
            .iter()
            .chain(self.saved.iter())
            .find(|previous| previous.matches(&entry))
        {
            entry.keep_chapter(previous);
            if entry.profile.is_none() {
                entry.profile.clone_from(&previous.profile);
                if previous.profile.is_some() {
                    entry.title.clone_from(&previous.title);
                }
            }
        }
        self.history.retain(|previous| !previous.matches(&entry));
        self.saved.retain(|previous| !previous.matches(&entry));
        entry.time = current_time();
        self.saved.insert(0, entry);
        true
    }

    pub fn set_scroll(&mut self, extension: &str, url: &str, chapter: &str, scroll: u16) -> bool {
        let Some(entry) = self
            .saved
            .iter_mut()
            .chain(self.history.iter_mut())
            .find(|entry| {
                entry.extension == extension && entry.url == url && entry.chapter_url == chapter
            })
        else {
            return false;
        };
        let scroll = Some(scroll.min(1000));
        if entry.scroll_permille == scroll {
            return false;
        }
        entry.scroll_permille = scroll;
        true
    }

    pub fn edit_saved(
        &mut self,
        extension: &str,
        url: &str,
        title: String,
        mut profile: BookProfile,
    ) -> bool {
        let Some(entry) = self
            .saved
            .iter_mut()
            .find(|entry| entry.extension == extension && entry.url == url)
        else {
            return false;
        };
        profile.normalize();
        entry.title = title;
        entry.profile = Some(profile);
        true
    }

    pub fn remove(&mut self, extension: &str, url: &str, saved: bool) -> bool {
        let rows = if saved {
            &mut self.saved
        } else {
            &mut self.history
        };
        let before = rows.len();
        rows.retain(|item| item.extension != extension || item.url != url);
        before != rows.len()
    }

    pub fn import_history(&mut self, mut legacy: Vec<OnlineVisit>) -> bool {
        if self.legacy_imported {
            return false;
        }
        self.legacy_imported = true;
        legacy.sort_by_key(|entry| std::cmp::Reverse(entry.time));
        let now = current_time();
        for entry in legacy {
            if entry.valid()
                && entry.time <= now
                && now - entry.time < RETENTION_MS
                && !self
                    .saved
                    .iter()
                    .chain(self.history.iter())
                    .any(|old| old.matches(&entry))
            {
                self.history.push(entry);
            }
        }
        self.history
            .sort_by_key(|entry| std::cmp::Reverse(entry.time));
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn book(name: &str) -> OnlineVisit {
        OnlineVisit {
            extension: "fixture".into(),
            source: "Nguồn".into(),
            url: name.into(),
            title: name.into(),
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
    fn history_manifest_follows_resume_promotion_and_expiry() {
        let root = tempfile::tempdir().unwrap();
        let root = root.path();
        let entry = book("story");
        let manifest = BookManifest {
            detail: None,
            toc: Some(vec![]),
        };
        record_book(root, entry.clone(), false, Some(manifest.clone())).unwrap();
        assert!(book_manifest(root, "fixture", "story").unwrap().is_none());
        record_book(root, entry.clone(), true, Some(manifest.clone())).unwrap();
        let mut chapter = entry.clone();
        chapter.chapter_url = "chapter".into();
        record_book(root, chapter, true, None).unwrap();
        let state = update(root, |state| {
            state.set_scroll("fixture", "story", "chapter", 350)
        })
        .unwrap();
        assert_eq!(state.history[0].scroll_permille, Some(350));
        assert_eq!(
            book_manifest(root, "fixture", "story").unwrap(),
            Some(manifest.clone())
        );
        save_book(root, entry, BookManifest::default()).unwrap();
        record_book(root, book("old"), true, Some(manifest.clone())).unwrap();
        update(root, |state| {
            state.history[0].time = 0;
            true
        })
        .unwrap();
        let state = update(root, |_| false).unwrap();
        assert!(state.history.is_empty());
        assert!(book_manifest(root, "fixture", "old").unwrap().is_none());
        assert_eq!(state.saved[0].scroll_permille, Some(350));
        assert_eq!(
            book_manifest(root, "fixture", "story").unwrap(),
            Some(manifest)
        );
    }

    #[test]
    fn saved_toc_survives_reopening_and_remains_outside_the_shelf_index() {
        let root = tempfile::tempdir().unwrap();
        let entry = book("Truyện A");
        let toc = vec![VBookTocItem {
            words: None,
            description: String::new(),
            name: "Chương thử".into(),
            url: "chapter-a".into(),
            host: String::new(),
            pay: false,
            item_type: "chapter".into(),
            index: 0,
        }];
        save_book(
            root.path(),
            entry.clone(),
            BookManifest {
                detail: None,
                toc: Some(toc.clone()),
            },
        )
        .unwrap();
        refresh_saved_manifest(
            root.path(),
            &entry.extension,
            &entry.url,
            BookManifest::default(),
        )
        .unwrap();
        let shelf = fs::read_to_string(root.path().join("vbook-reading.json")).unwrap();
        assert!(!shelf.contains("Chương thử"));
        let loaded = book_manifest(root.path(), &entry.extension, &entry.url)
            .unwrap()
            .unwrap();
        assert_eq!(loaded.toc, Some(toc));
        remove_book(root.path(), &entry.extension, &entry.url, true).unwrap();
        assert!(
            book_manifest(root.path(), &entry.extension, &entry.url)
                .unwrap()
                .is_none()
        );
    }

    #[test]
    fn scroll_position_belongs_to_the_current_chapter_and_survives_save() {
        let root = tempfile::tempdir().unwrap();
        let mut first = book("Truyện A");
        first.chapter_url = "chapter-a".into();
        update(root.path(), |state| state.record(first.clone(), true)).unwrap();
        update(root.path(), |state| {
            state.set_scroll("fixture", "Truyện A", "chapter-a", 472)
        })
        .unwrap();
        let saved = save_book(root.path(), first.clone(), BookManifest::default()).unwrap();
        assert_eq!(saved.saved[0].scroll_permille, Some(472));
        let mut second = first;
        second.chapter_url = "chapter-b".into();
        update(root.path(), |state| state.record(second, false)).unwrap();
        let saved = update(root.path(), |state| {
            state.set_scroll("fixture", "Truyện A", "chapter-a", 800)
        })
        .unwrap();
        assert_eq!(saved.saved[0].chapter_url, "chapter-b");
        assert_eq!(saved.saved[0].scroll_permille, None);
    }

    #[test]
    fn history_expires_at_thirty_days_and_moves_to_shelf_without_losing_progress() {
        let root = tempfile::tempdir().unwrap();
        let mut reading = book("Truyện");
        reading.chapter_url = "chương-3".into();
        reading.chapter = "Chương 3".into();
        update(root.path(), |state| state.record(reading, true)).unwrap();
        update(root.path(), |state| state.record(book("Truyện"), true)).unwrap();
        let saved = update(root.path(), |state| state.save(book("Truyện"))).unwrap();
        assert!(saved.history.is_empty());
        assert_eq!(saved.saved[0].chapter_url, "chương-3");
        let next = update(root.path(), |state| state.record(book("Truyện"), true)).unwrap();
        assert!(next.history.is_empty());
        let mut state = ReadingState {
            history: vec![
                book("Hết hạn"),
                OnlineVisit {
                    time: 1,
                    ..book("Còn hạn")
                },
            ],
            ..ReadingState::default()
        };
        assert!(state.prune(RETENTION_MS));
        assert_eq!(state.history.len(), 1);
        assert_eq!(state.history[0].title, "Còn hạn");
    }
}
