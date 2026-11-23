use std::fs::{self, File, OpenOptions};
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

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
    #[serde(default)]
    pub chapter_url: String,
    #[serde(default)]
    pub chapter: String,
    #[serde(default)]
    pub time: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub profile: Option<BookProfile>,
}

impl OnlineVisit {
    pub fn valid(&self) -> bool {
        !self.extension.is_empty() && self.extension.len() <= 128 && !self.url.trim().is_empty()
    }

    fn matches(&self, other: &Self) -> bool {
        self.extension == other.extension && self.url == other.url
    }

    fn keep_chapter(&mut self, other: &Self) {
        if self.chapter_url.is_empty() {
            self.chapter_url.clone_from(&other.chapter_url);
            self.chapter.clone_from(&other.chapter);
        }
    }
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
    let _lock = lock(root)?;
    let path = root.join("vbook-reading.json");
    let mut state = match fs::read(&path) {
        Ok(data) => serde_json::from_slice::<ReadingState>(&data)?,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => ReadingState::default(),
        Err(err) => return Err(err.into()),
    };
    let pruned = state.prune(current_time());
    if action(&mut state) || pruned {
        super::store::write_json_atomic(&path, &state)?;
    }
    Ok(state)
}

impl ReadingState {
    fn prune(&mut self, now: u64) -> bool {
        let before = self.history.len();
        self.history
            .retain(|entry| entry.time <= now && now - entry.time < RETENTION_MS);
        before != self.history.len()
    }

    pub fn record(&mut self, mut entry: OnlineVisit, keep_history: bool) -> bool {
        if let Some(saved) = self.saved.iter_mut().find(|saved| saved.matches(&entry)) {
            if !entry.chapter_url.is_empty() {
                saved.chapter_url = entry.chapter_url;
                saved.chapter = entry.chapter;
                return true;
            }
            return false;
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
            chapter_url: String::new(),
            chapter: String::new(),
            time: 0,
            profile: None,
        }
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
