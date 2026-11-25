use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::CoreError;

pub const MAX_HISTORY: usize = 30;
pub const MAX_RECENT: usize = 12;
pub const MAX_HISTORY_FILES: usize = 500;
pub const MAX_AUTOSAVE: usize = 20;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TextOpsFont {
    pub family: String,
    pub size: u8,
    pub weight: String,
}

impl Default for TextOpsFont {
    fn default() -> Self {
        Self {
            family: "auto".to_owned(),
            size: 14,
            weight: "normal".to_owned(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileHistoryEntry {
    pub path: String,
    pub first_opened_at: String,
    pub last_opened_at: String,
    pub open_count: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct TextOpsPins {
    #[serde(default)]
    pub find: Vec<String>,
    #[serde(default)]
    pub replace: Vec<String>,
    #[serde(default)]
    pub split: Vec<String>,
    #[serde(default)]
    pub quick_regex: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AutosaveMeta {
    pub id: String,
    pub path: String,
    pub title: String,
    pub encoding: String,
    #[serde(default = "default_utf8")]
    pub save_encoding: String,
    pub content_file: String,
    pub modified: bool,
    pub updated_at: String,
    pub content_length: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AutosaveDoc {
    #[serde(flatten)]
    pub meta: AutosaveMeta,
    pub content: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TextOpsState {
    #[serde(default)]
    pub recent_files: Vec<String>,
    #[serde(default)]
    pub history_files: Vec<FileHistoryEntry>,
    #[serde(default)]
    pub find_history: Vec<String>,
    #[serde(default)]
    pub replace_find_history: Vec<String>,
    #[serde(default)]
    pub replace_history: Vec<String>,
    #[serde(default)]
    pub split_regex_history: Vec<String>,
    #[serde(default)]
    pub split_format_history: Vec<String>,
    #[serde(default)]
    pub quick_regex_history: Vec<String>,
    #[serde(default)]
    pub pins: TextOpsPins,
    #[serde(default)]
    pub font: TextOpsFont,
    #[serde(default = "default_true")]
    pub toolbar_visible: bool,
    #[serde(default = "default_true")]
    pub word_wrap: bool,
    #[serde(default)]
    pub autosave_docs: Vec<AutosaveMeta>,
}

impl Default for TextOpsState {
    fn default() -> Self {
        Self {
            recent_files: Vec::new(),
            history_files: Vec::new(),
            find_history: Vec::new(),
            replace_find_history: Vec::new(),
            replace_history: Vec::new(),
            split_regex_history: Vec::new(),
            split_format_history: Vec::new(),
            quick_regex_history: Vec::new(),
            pins: TextOpsPins::default(),
            font: TextOpsFont::default(),
            toolbar_visible: true,
            word_wrap: true,
            autosave_docs: Vec::new(),
        }
    }
}

fn default_true() -> bool {
    true
}

fn default_utf8() -> String {
    "utf-8".to_owned()
}

pub fn sanitize_autosave_id(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || matches!(ch, '.' | '_' | '-') {
                ch
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('.').trim();
    if trimmed.is_empty() {
        "draft".to_owned()
    } else {
        trimmed.chars().take(80).collect()
    }
}

pub fn autosave_id_for_path(path: &Path) -> String {
    use sha2::{Digest, Sha256};

    let raw = path.to_string_lossy();
    let key = path_eq_key(&raw);
    let digest = Sha256::digest(key.as_bytes());
    let mut id = String::with_capacity(21);
    id.push_str("file-");
    for byte in digest.iter().take(8) {
        id.push_str(&format!("{byte:02x}"));
    }
    sanitize_autosave_id(&id)
}

fn path_eq_key(path: &str) -> String {
    #[cfg(windows)]
    {
        path.trim().replace('/', "\\").to_ascii_lowercase()
    }
    #[cfg(not(windows))]
    {
        path.trim().to_owned()
    }
}

fn now_iso_utc() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    format_unix_utc(secs)
}

fn format_unix_utc(unix_secs: i64) -> String {
    let days = unix_secs.div_euclid(86_400);
    let rem = unix_secs.rem_euclid(86_400);
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = mp + if mp < 10 { 3 } else { -9 };
    let year = y + if m <= 2 { 1 } else { 0 };
    format!("{year:04}-{m:02}-{d:02} {hour:02}:{minute:02}:{second:02}")
}

fn push_unique_front(list: &mut Vec<String>, value: &str, max_len: usize) {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return;
    }
    list.retain(|item| item != trimmed);
    list.insert(0, trimmed.to_owned());
    list.truncate(max_len);
}

pub struct TextOpsStateStore {
    root_dir: PathBuf,
    state_path: PathBuf,
    autosave_dir: PathBuf,
}

impl TextOpsStateStore {
    pub fn new(root_dir: PathBuf) -> Self {
        let state_path = root_dir.join("state.json");
        let autosave_dir = root_dir.join("autosave");
        Self {
            root_dir,
            state_path,
            autosave_dir,
        }
    }

    pub fn load(&self) -> TextOpsState {
        let Ok(bytes) = fs::read(&self.state_path) else {
            return TextOpsState::default();
        };
        let mut state: TextOpsState = serde_json::from_slice(&bytes).unwrap_or_default();
        state.font.size = state.font.size.clamp(10, 32);
        state
    }

    pub fn save(&self, state: &TextOpsState) -> Result<(), CoreError> {
        fs::create_dir_all(&self.root_dir)?;
        let mut temp = tempfile::NamedTempFile::new_in(&self.root_dir)?;
        serde_json::to_writer_pretty(&mut temp, state)?;
        temp.flush()?;
        temp.as_file().sync_all()?;
        temp.persist(&self.state_path)?;
        Ok(())
    }

    pub fn record_file(&self, path: &str) -> Result<TextOpsState, CoreError> {
        let clean = path.trim();
        if clean.is_empty() {
            return Ok(self.load());
        }
        let key = path_eq_key(clean);
        let now = now_iso_utc();
        let mut state = self.load();

        state.recent_files.retain(|item| path_eq_key(item) != key);
        state.recent_files.insert(0, clean.to_owned());
        state.recent_files.truncate(MAX_RECENT);

        if let Some(entry) = state
            .history_files
            .iter_mut()
            .find(|item| path_eq_key(&item.path) == key)
        {
            entry.path = clean.to_owned();
            entry.last_opened_at = now;
            entry.open_count = entry.open_count.saturating_add(1);
        } else {
            state.history_files.push(FileHistoryEntry {
                path: clean.to_owned(),
                first_opened_at: now.clone(),
                last_opened_at: now,
                open_count: 1,
            });
        }
        state
            .history_files
            .sort_by(|a, b| b.last_opened_at.cmp(&a.last_opened_at));
        state.history_files.truncate(MAX_HISTORY_FILES);

        self.save(&state)?;
        Ok(state)
    }

    pub fn remove_files(&self, paths: &[String]) -> Result<TextOpsState, CoreError> {
        let remove_keys: Vec<String> = paths.iter().map(|p| path_eq_key(p)).collect();
        let mut state = self.load();
        state
            .recent_files
            .retain(|p| !remove_keys.contains(&path_eq_key(p)));
        state
            .history_files
            .retain(|entry| !remove_keys.contains(&path_eq_key(&entry.path)));
        self.save(&state)?;
        Ok(state)
    }

    pub fn add_history(&self, key: &str, value: &str) -> Result<TextOpsState, CoreError> {
        let mut state = self.load();
        let list = match key {
            "find_history" => &mut state.find_history,
            "replace_find_history" => &mut state.replace_find_history,
            "replace_history" => &mut state.replace_history,
            "split_regex_history" => &mut state.split_regex_history,
            "split_format_history" => &mut state.split_format_history,
            "quick_regex_history" => &mut state.quick_regex_history,
            _ => return Err(format!("Khóa lịch sử không hợp lệ: {key}").into()),
        };
        push_unique_front(list, value, MAX_HISTORY);
        self.save(&state)?;
        Ok(state)
    }

    pub fn toggle_pin(&self, pin_key: &str, value: &str) -> Result<TextOpsState, CoreError> {
        let trimmed = value.trim();
        if trimmed.is_empty() {
            return Ok(self.load());
        }
        let mut state = self.load();
        let list = match pin_key {
            "find" => &mut state.pins.find,
            "replace" => &mut state.pins.replace,
            "split" => &mut state.pins.split,
            "quick_regex" => &mut state.pins.quick_regex,
            _ => return Err(format!("Khóa ghim không hợp lệ: {pin_key}").into()),
        };
        if let Some(pos) = list.iter().position(|item| item == trimmed) {
            list.remove(pos);
        } else {
            list.insert(0, trimmed.to_owned());
            list.truncate(MAX_HISTORY);
        }
        self.save(&state)?;
        Ok(state)
    }

    pub fn update_prefs(
        &self,
        font: Option<TextOpsFont>,
        toolbar_visible: Option<bool>,
        word_wrap: Option<bool>,
    ) -> Result<TextOpsState, CoreError> {
        let mut state = self.load();
        if let Some(mut font) = font {
            if font.family.trim().is_empty() {
                font.family = "auto".to_owned();
            }
            font.size = font.size.clamp(10, 32);
            font.weight = if font.weight.eq_ignore_ascii_case("bold") {
                "bold".to_owned()
            } else {
                "normal".to_owned()
            };
            state.font = font;
        }
        if let Some(visible) = toolbar_visible {
            state.toolbar_visible = visible;
        }
        if let Some(wrap) = word_wrap {
            state.word_wrap = wrap;
        }
        self.save(&state)?;
        Ok(state)
    }

    fn autosave_file(&self, clean_id: &str) -> PathBuf {
        self.autosave_dir.join(format!("{clean_id}.txt"))
    }

    #[allow(clippy::too_many_arguments)]
    pub fn save_autosave(
        &self,
        doc_id: &str,
        path: &str,
        title: &str,
        encoding: &str,
        save_encoding: &str,
        content: &str,
        modified: bool,
    ) -> Result<(), CoreError> {
        let clean_id = sanitize_autosave_id(doc_id);
        fs::create_dir_all(&self.autosave_dir)?;
        let content_path = self.autosave_file(&clean_id);
        let mut temp = tempfile::NamedTempFile::new_in(&self.autosave_dir)?;
        temp.write_all(content.as_bytes())?;
        temp.flush()?;
        temp.as_file().sync_all()?;
        temp.persist(&content_path)?;

        let mut state = self.load();
        state.autosave_docs.retain(|item| item.id != clean_id);
        state.autosave_docs.insert(
            0,
            AutosaveMeta {
                id: clean_id.clone(),
                path: path.trim().to_owned(),
                title: title.trim().to_owned(),
                encoding: if encoding.trim().is_empty() {
                    "utf-8".to_owned()
                } else {
                    encoding.trim().to_owned()
                },
                save_encoding: if save_encoding.trim().is_empty() {
                    "utf-8".to_owned()
                } else {
                    save_encoding.trim().to_owned()
                },
                content_file: format!("{clean_id}.txt"),
                modified,
                updated_at: now_iso_utc(),
                content_length: content.chars().count(),
            },
        );
        if state.autosave_docs.len() > MAX_AUTOSAVE {
            let dropped: Vec<AutosaveMeta> = state.autosave_docs.drain(MAX_AUTOSAVE..).collect();
            for item in dropped {
                let _ = fs::remove_file(self.autosave_file(&sanitize_autosave_id(&item.id)));
            }
        }
        self.save(&state)
    }

    pub fn remove_autosave(&self, doc_id: &str) -> Result<(), CoreError> {
        let clean_id = sanitize_autosave_id(doc_id);
        let mut state = self.load();
        state.autosave_docs.retain(|item| item.id != clean_id);
        let _ = fs::remove_file(self.autosave_file(&clean_id));
        self.save(&state)
    }

    pub fn list_autosave_docs(&self) -> Vec<AutosaveDoc> {
        let state = self.load();
        let mut out = Vec::new();
        for meta in state.autosave_docs {
            let file_name = Path::new(&meta.content_file)
                .file_name()
                .and_then(|s| s.to_str())
                .map(ToOwned::to_owned)
                .unwrap_or_else(|| format!("{}.txt", sanitize_autosave_id(&meta.id)));
            let target = self.autosave_dir.join(file_name);
            if let Ok(content) = fs::read_to_string(target) {
                out.push(AutosaveDoc { meta, content });
            }
        }
        out
    }

    pub fn find_autosave_for_path(&self, path: &str) -> Option<AutosaveDoc> {
        let key = path_eq_key(path);
        if key.is_empty() {
            return None;
        }
        self.list_autosave_docs()
            .into_iter()
            .find(|doc| !doc.meta.path.is_empty() && path_eq_key(&doc.meta.path) == key)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn records_files_history_pins_and_autosave_safely() {
        let dir = tempfile::tempdir().unwrap();
        let store = TextOpsStateStore::new(dir.path().to_path_buf());

        let state = store.record_file("/tmp/story_a.txt").unwrap();
        assert_eq!(state.recent_files, vec!["/tmp/story_a.txt"]);
        assert_eq!(state.history_files[0].open_count, 1);

        let state = store.record_file("/tmp/story_a.txt").unwrap();
        assert_eq!(state.history_files.len(), 1);
        assert_eq!(state.history_files[0].open_count, 2);

        let state = store.add_history("find_history", r"^第\d+章").unwrap();
        assert_eq!(state.find_history, vec![r"^第\d+章"]);
        let state = store.toggle_pin("find", r"^第\d+章").unwrap();
        assert_eq!(state.pins.find, vec![r"^第\d+章"]);
        let state = store.toggle_pin("find", r"^第\d+章").unwrap();
        assert!(state.pins.find.is_empty());

        store
            .save_autosave(
                "../../evil id",
                "/tmp/story_a.txt",
                "story_a.txt",
                "gb18030",
                "utf-8",
                "Nội dung tạm",
                true,
            )
            .unwrap();
        let restored = store.find_autosave_for_path("/tmp/story_a.txt").unwrap();
        assert_eq!(restored.content, "Nội dung tạm");
        assert_eq!(restored.meta.encoding, "gb18030");
        assert!(!restored.meta.id.contains('/'));

        store.remove_autosave(&restored.meta.id).unwrap();
        assert!(store.list_autosave_docs().is_empty());

        let state = store
            .remove_files(&["/tmp/story_a.txt".to_owned()])
            .unwrap();
        assert!(state.recent_files.is_empty());
        assert!(state.history_files.is_empty());
    }
}
