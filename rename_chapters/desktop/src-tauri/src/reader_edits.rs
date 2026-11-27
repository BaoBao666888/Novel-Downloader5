use std::fs;
use std::io::{self, BufReader};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use novel_studio_core::{CoreError, vbook::package::content_key};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, async_runtime::spawn_blocking};

const MAX_TEXT_BYTES: usize = 2 * 1024 * 1024;
pub const DIRECTORY: &str = "reader-edits";
static LOCK: Mutex<()> = Mutex::new(());

#[derive(Deserialize, Serialize)]
pub struct ChapterEdit {
    pub title: String,
    pub text: String,
}

pub fn local_folder(root: &Path, book: u32) -> PathBuf {
    root.join(DIRECTORY).join(format!("book-{book}"))
}

pub fn local_path(
    root: &Path,
    book: u32,
    chapter: &novel_studio_core::library::ChapterContent,
) -> PathBuf {
    // The ordinal identifies the chapter within this edition of the linked source.
    let identity =
        content_key(format!("{}\0{}\0{}", chapter.index, chapter.title, chapter.text).as_bytes());
    local_folder(root, book).join(format!("{identity}.json"))
}

pub fn online_folder(root: &Path, extension: &str, book: &str) -> PathBuf {
    root.join(DIRECTORY)
        .join(content_key(format!("{extension}\0{book}").as_bytes()))
}

pub(crate) fn online_path(
    root: &Path,
    extension: &str,
    book: &str,
    chapter: &str,
) -> Result<PathBuf, CoreError> {
    let valid = |address: &str| {
        address.len() <= 65536
            && tauri::Url::parse(address).is_ok_and(|url| {
                matches!(url.scheme(), "http" | "https")
                    && url.has_host()
                    && url.username().is_empty()
                    && url.password().is_none()
            })
    };
    if !crate::reader_cache::safe_id(extension) || !valid(book) || !valid(chapter) {
        return Err("Địa chỉ chương không hợp lệ.".into());
    }
    Ok(online_folder(root, extension, book)
        .join(format!("{}.json", content_key(chapter.as_bytes()))))
}

fn check_parent(root: &Path, file: &Path) -> Result<(), CoreError> {
    if file
        .parent()
        .is_some_and(|dir| crate::reader_cache::safe_subdir(root, dir))
    {
        Ok(())
    } else {
        Err("Thư mục sửa chương không hợp lệ.".into())
    }
}

pub fn load(root: &Path, file: &Path) -> Result<Option<ChapterEdit>, CoreError> {
    check_parent(root, file)?;
    match fs::symlink_metadata(file) {
        Ok(meta) if crate::app_storage::regular(&meta) && meta.is_file() => {
            let reader = BufReader::new(fs::File::open(file)?);
            Ok(Some(serde_json::from_reader(reader)?))
        }
        Ok(_) => Err("Tệp sửa chương không hợp lệ.".into()),
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(err) => Err(err.into()),
    }
}

pub fn write(root: &Path, file: &Path, edit: Option<ChapterEdit>) -> Result<(), CoreError> {
    let _guard = LOCK.lock().map_err(|_| "Bộ sửa chương đang bận.")?;
    check_parent(root, file)?;
    match edit {
        Some(mut edit) => {
            edit.title = edit.title.trim().to_owned();
            if edit.title.is_empty()
                || edit.title.chars().count() > 500
                || edit.text.len() > MAX_TEXT_BYTES
            {
                return Err("Tiêu đề cần từ 1 đến 500 ký tự. Nội dung tối đa 2 MiB.".into());
            }
            let folder = file.parent().ok_or("Thiếu thư mục sửa chương.")?;
            fs::create_dir_all(folder)?;
            let mut stage = tempfile::NamedTempFile::new_in(folder)?;
            serde_json::to_writer(stage.as_file_mut(), &edit)?;
            stage.as_file().sync_all()?;
            stage.persist(file).map_err(|err| err.error)?;
        }
        None => match fs::remove_file(file) {
            Ok(()) => {}
            Err(err) if err.kind() == io::ErrorKind::NotFound => {}
            Err(err) => return Err(err.into()),
        },
    }
    Ok(())
}

pub fn purge(root: &Path, folder: &Path) -> Result<(), CoreError> {
    let _guard = LOCK.lock().map_err(|_| "Bộ sửa chương đang bận.")?;
    if !crate::reader_cache::safe_subdir(root, folder) {
        return Err("Thư mục sửa chương không hợp lệ.".into());
    }
    match fs::remove_dir_all(folder) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(err.into()),
    }
}

#[tauri::command]
pub async fn read_vbook_chapter_edit(
    app: AppHandle,
    extension: String,
    book: String,
    chapter: String,
) -> Result<Option<ChapterEdit>, String> {
    spawn_blocking(move || {
        let root = crate::app_storage::root(&app)?;
        let path =
            online_path(&root, &extension, &book, &chapter).map_err(|err| err.to_string())?;
        load(&root, &path).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn write_vbook_chapter_edit(
    app: AppHandle,
    extension: String,
    book: String,
    chapter: String,
    edit: Option<ChapterEdit>,
) -> Result<(), String> {
    spawn_blocking(move || {
        let root = crate::app_storage::root(&app)?;
        let path =
            online_path(&root, &extension, &book, &chapter).map_err(|err| err.to_string())?;
        write(&root, &path, edit).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}
