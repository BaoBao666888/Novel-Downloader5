use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use super::{download::VBookDownloadItem, package::content_key, reading::OnlineVisit};
use crate::CoreError;

const MAX_CHAPTER_BYTES: usize = 64 << 20;

#[derive(Clone, Serialize, Deserialize)]
pub struct OfflineBook {
    pub book: OnlineVisit,
    pub chapters: Vec<VBookDownloadItem>,
}

#[derive(Serialize, Deserialize)]
struct Chapter {
    title: String,
    text: String,
}

pub fn book_folder(root: &Path, extension: &str, url: &str) -> PathBuf {
    let key = content_key(format!("{extension}\0{url}").as_bytes());
    root.join("vbook-offline").join(key)
}

fn chapter_path(folder: &Path, url: &str) -> PathBuf {
    folder
        .join("chapters")
        .join(format!("{}.z", content_key(url.as_bytes())))
}

pub fn load(folder: &Path) -> Option<OfflineBook> {
    let path = folder.join("book.json");
    if !fs::symlink_metadata(&path).ok()?.is_file() {
        return None;
    }
    serde_json::from_reader(fs::File::open(path).ok()?).ok()
}

pub fn read(folder: &Path, url: &str) -> Option<(String, String)> {
    let path = chapter_path(folder, url);
    let info = fs::symlink_metadata(&path).ok()?;
    if !info.is_file() || info.len() > MAX_CHAPTER_BYTES as u64 {
        return None;
    }
    let bytes = fs::read(path).ok()?;
    let plain =
        miniz_oxide::inflate::decompress_to_vec_zlib_with_limit(&bytes, MAX_CHAPTER_BYTES).ok()?;
    let chapter: Chapter = serde_json::from_slice(&plain).ok()?;
    Some((chapter.title, chapter.text))
}

pub fn save_chapter(folder: &Path, url: &str, title: &str, text: String) -> Result<(), CoreError> {
    let dir = folder.join("chapters");
    fs::create_dir_all(&dir)?;
    let plain = serde_json::to_vec(&Chapter {
        title: title.to_owned(),
        text,
    })?;
    if plain.len() > MAX_CHAPTER_BYTES {
        return Err("Chương vượt dung lượng lưu ngoại tuyến.".into());
    }
    let bytes = miniz_oxide::deflate::compress_to_vec_zlib(&plain, 3);
    let mut stage = tempfile::NamedTempFile::new_in(&dir)?;
    stage.write_all(&bytes)?;
    stage.as_file().sync_all()?;
    stage.persist(chapter_path(folder, url))?;
    Ok(())
}

pub fn merge_index(
    folder: &Path,
    book: OnlineVisit,
    added: Vec<VBookDownloadItem>,
) -> Result<(), CoreError> {
    let mut known = load(folder).map_or_else(Vec::new, |book| book.chapters);
    let mut records: std::collections::HashMap<_, _> = known
        .drain(..)
        .chain(added)
        .map(|item| (item.url.clone(), item))
        .collect();
    let mut chapters: Vec<_> = records.drain().map(|(_, item)| item).collect();
    chapters.sort_unstable_by(|a, b| a.index.cmp(&b.index).then_with(|| a.url.cmp(&b.url)));
    super::store::write_json_atomic(&folder.join("book.json"), &OfflineBook { book, chapters })
}
