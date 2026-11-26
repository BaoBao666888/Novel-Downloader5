use std::fs::{self, File};
use std::io::{self, BufReader};
use std::path::PathBuf;
use std::sync::Mutex;

use novel_studio_core::{CoreError, vbook::package::content_key};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, async_runtime::spawn_blocking};

pub const DIRECTORY: &str = "reader-cleanup";
const MAX_RULES: usize = 500;
const MAX_RESULT: usize = 16 * 1024 * 1024;
static LOCK: Mutex<()> = Mutex::new(());

#[derive(Clone, Deserialize, Serialize)]
pub struct Rule {
    id: u32,
    source: String,
    replacement: String,
    whole_line: bool,
}

fn path(app: &AppHandle, book: &str) -> Result<PathBuf, CoreError> {
    if book.is_empty() || book.len() > 131072 {
        return Err("Không nhận diện được truyện.".into());
    }
    let root = crate::app_storage::root(app)?;
    let folder = root.join(DIRECTORY);
    if !crate::reader_cache::safe_subdir(&root, &folder) {
        return Err("Thư mục quy tắc đọc không hợp lệ.".into());
    }
    Ok(folder.join(format!("{}.json", content_key(book.as_bytes()))))
}

fn load(path: &std::path::Path) -> Result<Vec<Rule>, CoreError> {
    match fs::symlink_metadata(path) {
        Ok(meta) if crate::app_storage::regular(&meta) && meta.is_file() => {
            Ok(serde_json::from_reader(BufReader::new(File::open(path)?))?)
        }
        Ok(_) => Err("Tệp quy tắc đọc không hợp lệ.".into()),
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(Vec::new()),
        Err(err) => Err(err.into()),
    }
}

pub(crate) fn purge(app: &AppHandle, book: &str) -> Result<(), CoreError> {
    let _guard = LOCK.lock().map_err(|_| "Danh sách quy tắc đang bận.")?;
    match fs::remove_file(path(app, book)?) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(err.into()),
    }
}

fn apply(mut text: String, rules: &[Rule]) -> Result<String, CoreError> {
    for rule in rules {
        if rule.source.is_empty() || !text.contains(&rule.source) {
            continue;
        }
        if rule.whole_line {
            text = text
                .split_inclusive('\n')
                .filter(|line| line.trim() != rule.source)
                .collect();
            continue;
        }
        let growth = rule.replacement.len().saturating_sub(rule.source.len());
        if growth > 0
            && text
                .len()
                .saturating_add(growth.saturating_mul(text.matches(&rule.source).count()))
                > MAX_RESULT
        {
            return Err("Nội dung sau khi sửa vượt 16 MiB.".into());
        }
        text = text.replace(&rule.source, &rule.replacement);
    }
    Ok(text)
}

pub fn for_book(app: &AppHandle, key: &str, source: String) -> Result<String, CoreError> {
    apply(source, &load(&path(app, key)?)?)
}

#[tauri::command]
pub async fn clean_reader_text(
    app: AppHandle,
    book: String,
    text: String,
) -> Result<String, String> {
    spawn_blocking(move || for_book(&app, &book, text).map_err(|err| err.to_string()))
        .await
        .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn get_reader_cleanup(app: AppHandle, book: String) -> Result<Vec<Rule>, String> {
    spawn_blocking(move || {
        (|| Ok(load(&path(&app, &book)?)?))().map_err(|err: CoreError| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn update_reader_cleanup(
    app: AppHandle,
    book: String,
    rule: Rule,
    remove: bool,
) -> Result<Vec<Rule>, String> {
    spawn_blocking(move || {
        let change = || -> Result<Vec<Rule>, CoreError> {
            let _guard = LOCK.lock().map_err(|_| "Danh sách quy tắc đang bận.")?;
            let file = path(&app, &book)?;
            let mut rules = load(&file)?;
            let mut rule = rule;
            if remove {
                rules.retain(|item| item.id != rule.id);
            } else {
                rule.source = rule.source.trim().to_owned();
                if rule.source.is_empty()
                    || rule.source.len() > 4096
                    || rule.replacement.len() > 4096
                    || rule.whole_line && rule.source.contains(['\n', '\r'])
                {
                    return Err("Cụm gốc hoặc cụm thay thế không hợp lệ.".into());
                }
                if rule.whole_line {
                    rule.replacement.clear();
                }
                if let Some(row) = rules.iter_mut().find(|row| row.id == rule.id) {
                    *row = rule;
                } else {
                    if rules.len() >= MAX_RULES {
                        return Err("Truyện đã có 500 quy tắc.".into());
                    }
                    rule.id = rules
                        .iter()
                        .map(|row| row.id)
                        .max()
                        .unwrap_or(0)
                        .checked_add(1)
                        .ok_or("Không thêm được quy tắc.")?;
                    rules.push(rule);
                }
            }
            fs::create_dir_all(file.parent().ok_or("Thiếu thư mục quy tắc.")?)?;
            crate::app_storage::write_json(&file, &rules)?;
            if let Some(id) = book
                .strip_prefix("local:")
                .and_then(|value| value.parse::<u32>().ok())
            {
                let root = crate::translate_commands::translate_workspace_dir(&app)?;
                novel_studio_core::translate::storage::TranslationStore::new(root)
                    .clear_chapter_cache_group(&format!("lib_{id}"))?;
            }
            Ok(rules)
        };
        change().map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleanup_preserves_context_and_exact_lines() {
        let rules = [
            Rule {
                id: 1,
                source: "广告".into(),
                replacement: String::new(),
                whole_line: true,
            },
            Rule {
                id: 2,
                source: "蕭炎".into(),
                replacement: "萧炎".into(),
                whole_line: false,
            },
        ];
        assert_eq!(
            apply("广告\r\n蕭炎。广告里\n".into(), &rules).unwrap(),
            "萧炎。广告里\n"
        );
    }
}
