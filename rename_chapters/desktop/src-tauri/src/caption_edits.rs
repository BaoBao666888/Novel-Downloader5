use std::collections::BTreeMap;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::reader_cache::{self, CHAPTERS, CacheLabel};
use crate::vbook_commands::SubtitleBookContext;
use novel_studio_core::vbook::package::content_key;

#[derive(Deserialize, Serialize)]
pub struct CaptionTranslation {
    engine: String,
    from: String,
    to: String,
    model: String,
    style: String,
    enabled: Option<bool>,
}

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
pub struct CaptionEdits {
    pub overrides: BTreeMap<String, String>,
    pub replacements: BTreeMap<String, String>,
    pub size: Option<String>,
    pub color: Option<String>,
    pub background: Option<String>,
    pub translation: Option<CaptionTranslation>,
    pub ocr_area: Option<[f64; 4]>,
    pub ocr_fps: Option<u8>,
}

fn slot(app: &AppHandle, book: &SubtitleBookContext) -> Result<(PathBuf, CacheLabel), String> {
    if !reader_cache::safe_id(&book.extension)
        || book.book_url.is_empty()
        || book.chapter_url.is_empty()
        || book.book_url.len() > 8192
        || book.chapter_url.len() > 8192
    {
        return Err("Không xác định được video để lưu phụ đề.".into());
    }
    let source = crate::vbook_commands::open_store(app)?
        .get_installed(&book.extension)
        .map_err(|err| err.to_string())?;
    let root = crate::app_storage::root(app)?;
    let key = serde_json::to_vec(&("caption-edits-v1", &book.book_url, &book.chapter_url))
        .map_err(|err| err.to_string())?;
    let path = root
        .join(CHAPTERS)
        .join(&book.extension)
        .join(content_key(&key));
    if !reader_cache::safe_subdir(&root, &path) {
        return Err("Thư mục phụ đề không hợp lệ.".into());
    }
    Ok((
        path,
        CacheLabel {
            source: source.name,
            book: book.book_title.chars().take(200).collect(),
            book_url: book.book_url.clone(),
            chapter_url: book.chapter_url.clone(),
            chapter: format!(
                "Phụ đề đã sửa · {}",
                book.title.chars().take(200).collect::<String>()
            ),
            page: None,
        },
    ))
}

#[tauri::command]
pub async fn video_caption_edits(
    app: AppHandle,
    book: SubtitleBookContext,
) -> Result<(CaptionEdits, u64), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let generation = reader_cache::generation();
        let (path, _) = slot(&app, &book)?;
        let edits = reader_cache::load_caption(&app, &path, generation)?.unwrap_or_default();
        Ok((edits, generation))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn save_video_caption_edits(
    app: AppHandle,
    book: SubtitleBookContext,
    edits: CaptionEdits,
    generation: u64,
) -> Result<(), String> {
    if edits.ocr_fps.is_some_and(|fps| ![1, 2, 4, 6].contains(&fps))
        || edits.ocr_area.is_some_and(|[x,y,w,h]| [x,y,w,h].iter().any(|v| !v.is_finite() || *v < 0.0)
            || w < 0.039 || h < 0.039 || x+w > 1.000001 || y+h > 1.000001)
        || edits.translation.as_ref().is_some_and(|choice| {
        [
            &choice.engine,
            &choice.from,
            &choice.to,
            &choice.model,
            &choice.style,
        ]
        .iter()
        .any(|value| value.len() > 320)
            || choice.engine.is_empty()
    }) || edits.overrides.len() > 2500
        || edits.replacements.len() > 400
        || edits
            .overrides
            .iter()
            .chain(&edits.replacements)
            .any(|(key, text)| key.is_empty() || key.len() > 360 || text.len() > 6000)
        || edits
            .size
            .as_deref()
            .is_some_and(|v| !["sm", "md", "lg", "xl"].contains(&v))
        || edits
            .color
            .as_deref()
            .is_some_and(|v| !["white", "gold"].contains(&v))
        || edits
            .background
            .as_deref()
            .is_some_and(|v| !["blur", "solid", "none"].contains(&v))
    {
        return Err("Chỉnh sửa phụ đề vượt giới hạn hoặc không hợp lệ.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let (path, label) = slot(&app, &book)?;
        reader_cache::save_caption(&app, &path, &label, &edits, generation)
    })
    .await
    .map_err(|err| err.to_string())?
}
