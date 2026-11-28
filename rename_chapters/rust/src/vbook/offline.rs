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
) -> Result<usize, CoreError> {
    let mut known = load(folder).map_or_else(Vec::new, |book| book.chapters);
    let mut records: std::collections::HashMap<_, _> = known
        .drain(..)
        .chain(added)
        .map(|item| (item.url.clone(), item))
        .collect();
    let mut chapters: Vec<_> = records.drain().map(|(_, item)| item).collect();
    chapters.sort_unstable_by(|a, b| a.index.cmp(&b.index).then_with(|| a.url.cmp(&b.url)));
    let count = chapters.len();
    super::store::write_json_atomic(&folder.join("book.json"), &OfflineBook { book, chapters })?;
    Ok(count)
}

const MAX_PAGE_BYTES: u64 = 16 << 20;
const MAX_COMIC_PAGES: usize = 2_000;

fn comic_path(folder: &Path, url: &str) -> PathBuf {
    folder
        .join("chapters")
        .join(format!("{}.cbz", content_key(url.as_bytes())))
}

fn comic_archive(folder: &Path, url: &str) -> Result<zip::ZipArchive<fs::File>, CoreError> {
    let path = comic_path(folder, url);
    if !fs::symlink_metadata(&path)?.is_file() {
        return Err("Gói ảnh không hợp lệ.".into());
    }
    let zip = zip::ZipArchive::new(fs::File::open(path)?)?;
    if zip.is_empty() || zip.len() > MAX_COMIC_PAGES {
        return Err("Số trang trong gói ảnh không hợp lệ.".into());
    }
    Ok(zip)
}

pub fn comic_pages(folder: &Path, url: &str) -> Option<usize> {
    comic_archive(folder, url).ok().map(|zip| zip.len())
}

pub fn comic_page(folder: &Path, url: &str, page: usize) -> Result<Vec<u8>, CoreError> {
    use std::io::Read;
    let mut zip = comic_archive(folder, url)?;
    let index = page.checked_sub(1).ok_or("Số trang không hợp lệ.")?;
    let mut file = zip.by_index(index)?;
    if file.size() > MAX_PAGE_BYTES || !file.is_file() {
        return Err("Trang ảnh vượt giới hạn.".into());
    }
    let mut bytes = Vec::new();
    file.read_to_end(&mut bytes)?;
    if image_suffix(&bytes).is_none() {
        return Err("Định dạng ảnh không được hỗ trợ.".into());
    }
    Ok(bytes)
}

pub fn image_suffix(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("png")
    } else if bytes.starts_with(b"\xff\xd8\xff") {
        Some("jpg")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("gif")
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        Some("webp")
    } else if avif_brand(bytes) {
        Some("avif")
    } else {
        None
    }
}

// The AVIF brand can appear as a compatible brand inside the ftyp box.
fn avif_brand(bytes: &[u8]) -> bool {
    has_image_brand(bytes, |brand| matches!(brand, b"avif" | b"avis"))
}

pub fn is_heif(bytes: &[u8]) -> bool {
    has_image_brand(bytes, |brand| {
        matches!(
            brand,
            b"heic" | b"heix" | b"hevc" | b"hevx" | b"mif1" | b"msf1"
        )
    })
}

fn has_image_brand(bytes: &[u8], matches_brand: impl Fn(&[u8]) -> bool) -> bool {
    if bytes.get(4..8) != Some(b"ftyp") {
        return false;
    }
    let Some(length) = bytes
        .get(..4)
        .and_then(|size| <[u8; 4]>::try_from(size).ok())
    else {
        return false;
    };
    let length = u32::from_be_bytes(length) as usize;
    length >= 16
        && (bytes.get(8..12).is_some_and(&matches_brand)
            || bytes
                .get(16..length.min(bytes.len()))
                .is_some_and(|brands| brands.chunks_exact(4).any(matches_brand)))
}

pub fn save_comic(
    folder: &Path,
    url: &str,
    count: usize,
    mut fetch: impl FnMut(usize) -> Result<Vec<u8>, CoreError>,
) -> Result<(), CoreError> {
    if count == 0 || count > MAX_COMIC_PAGES {
        return Err("Số trang ảnh không hợp lệ.".into());
    }
    let dir = folder.join("chapters");
    fs::create_dir_all(&dir)?;
    let mut stage = tempfile::NamedTempFile::new_in(&dir)?;
    {
        let mut zip = zip::ZipWriter::new(stage.as_file_mut());
        for index in 0..count {
            let data = fetch(index)?;
            append_image(&mut zip, "", index + 1, &data)?;
        }
        zip.finish()?;
    }
    stage.as_file().sync_all()?;
    stage.persist(comic_path(folder, url))?;
    Ok(())
}

fn append_image<W: Write + std::io::Seek>(
    zip: &mut zip::ZipWriter<W>,
    prefix: &str,
    page: usize,
    bytes: &[u8],
) -> Result<(), CoreError> {
    let suffix = image_suffix(bytes).ok_or("Định dạng ảnh không được hỗ trợ.")?;
    if bytes.len() as u64 > MAX_PAGE_BYTES {
        return Err("Trang ảnh vượt giới hạn.".into());
    }
    let name = format!("{prefix}{page:04}.{suffix}");
    zip.start_file(
        name,
        zip::write::SimpleFileOptions::default().large_file(true),
    )?;
    zip.write_all(bytes)?;
    Ok(())
}

pub fn export_comic(
    folder: &Path,
    items: &[VBookDownloadItem],
    output: &Path,
    cancel: &std::sync::atomic::AtomicBool,
) -> Result<(), CoreError> {
    use std::io::Read;
    use std::sync::atomic::Ordering;
    let parent = output.parent().ok_or("Chưa chọn thư mục xuất truyện.")?;
    let mut stage = tempfile::NamedTempFile::new_in(parent)?;
    {
        let mut zip = zip::ZipWriter::new(stage.as_file_mut());
        for (index, item) in items.iter().enumerate() {
            let mut chapter = comic_archive(folder, &item.url)?;
            let prefix = format!(
                "{:05}-{}/",
                index + 1,
                super::download::sanitize_entry_title(&item.title, index + 1)
            );
            for page in 0..chapter.len() {
                if cancel.load(Ordering::Relaxed) {
                    return Err("Đã hủy xuất truyện tranh.".into());
                }
                let mut entry = chapter.by_index(page)?;
                if !entry.is_file() || entry.size() > MAX_PAGE_BYTES {
                    return Err("Trang ảnh trong gói không hợp lệ.".into());
                }
                let mut bytes = Vec::new();
                entry.read_to_end(&mut bytes)?;
                append_image(&mut zip, &prefix, page + 1, &bytes)?;
            }
        }
        zip.finish()?;
    }
    stage.as_file().sync_all()?;
    stage.persist(output)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::AtomicBool;

    #[test]
    fn recognizes_avif_with_a_compatible_brand_without_accepting_heic() {
        assert_eq!(
            image_suffix(b"\0\0\0\x18ftypmif1\0\0\0\0mif1avif"),
            Some("avif")
        );
        assert_eq!(image_suffix(b"\0\0\0\x18ftypmif1\0\0\0\0mif1heic"), None);
        assert_eq!(image_suffix(b"\0\0\0\x10ftypmif1\0\0\0\0mif1avif"), None);
    }

    #[test]
    fn comic_archives_keep_order_and_failed_writes_are_atomic() {
        let temp = tempfile::tempdir().unwrap();
        let chapter = "https://example.test/comic/1";
        let images: [&[u8]; 2] = [b"\x89PNG\r\n\x1a\nfirst", b"\xff\xd8\xffsecond"];
        save_comic(temp.path(), chapter, images.len(), |i| {
            Ok(images[i].to_vec())
        })
        .unwrap();
        let fail = save_comic(temp.path(), chapter, images.len(), |i| {
            if i == 0 {
                Ok(images[0].to_vec())
            } else {
                Err("page unavailable".into())
            }
        });
        assert!(fail.is_err());
        assert_eq!(comic_pages(temp.path(), chapter), Some(2));
        assert_eq!(comic_page(temp.path(), chapter, 2).unwrap(), images[1]);
        assert!(comic_page(temp.path(), chapter, 0).is_err());
        let output = temp.path().join("book.cbz");
        let item = VBookDownloadItem {
            index: 0,
            title: "Chương thử".into(),
            url: chapter.into(),
        };
        export_comic(temp.path(), &[item], &output, &AtomicBool::new(false)).unwrap();
        let mut zip = zip::ZipArchive::new(fs::File::open(output).unwrap()).unwrap();
        assert_eq!(zip.by_index(0).unwrap().name(), "00001-Chương thử/0001.png");
        assert_eq!(zip.by_index(1).unwrap().name(), "00001-Chương thử/0002.jpg");
    }
}
