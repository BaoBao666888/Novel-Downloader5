use std::collections::{BTreeMap, BTreeSet};
use std::io::Read;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};

use base64::{Engine, engine::general_purpose::STANDARD};
use novel_studio_core::{
    CoreError,
    document_export::{BookFormat, DocumentWriter, PlainTextOptions},
    epub_export::{EpubOptions, EpubWriter},
    library,
    vbook::{
        download::{
            DownloadPreferences, VBookDownloadItem, collect_chapters_configured, reuse_read_cache,
        },
        offline,
        runner::VBookRunnerService,
    },
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Window, ipc::Channel};
use tauri_plugin_dialog::DialogExt;

use crate::{quick_translate::QuickExportContext, vbook_commands as vbook};

#[derive(Deserialize)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum ExportSource {
    Local {
        book_id: u32,
        indices: Vec<usize>,
    },
    Online {
        extension: String,
        book_url: String,
        content_type: String,
        items: Vec<VBookDownloadItem>,
        sections: BTreeMap<usize, String>,
        preferences: DownloadPreferences,
    },
}

#[derive(Deserialize)]
#[serde(tag = "engine", rename_all = "camelCase")]
pub enum ExportTranslation {
    Original,
    Qt,
    HanViet,
    DichNgay,
    Extension {
        id: String,
        from: String,
        to: String,
        model: String,
        style: String,
    },
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ExportCover {
    None,
    Local,
    Source { url: String },
    Custom { data: String },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportPlan {
    #[serde(default)]
    pub format: BookFormat,
    #[serde(default)]
    pub plain: PlainTextOptions,
    pub options: EpubOptions,
    pub source: ExportSource,
    pub cover: ExportCover,
    pub translation: ExportTranslation,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportProgress {
    phase: &'static str,
    completed: usize,
    total: usize,
    reused: usize,
    title: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportReceipt {
    path: String,
    bytes: u64,
    chapters: usize,
}

const COVER_LIMIT: u64 = 5 * 1024 * 1024;

#[tauri::command]
pub async fn choose_epub_cover(window: Window) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(chosen) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn ảnh bìa EPUB")
            .add_filter("Ảnh bìa", &["png", "jpg", "jpeg", "gif", "webp"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let input = std::fs::File::open(chosen.into_path().map_err(|err| err.to_string())?)
            .map_err(|err| err.to_string())?;
        let mut bytes = Vec::new();
        input
            .take(COVER_LIMIT + 1)
            .read_to_end(&mut bytes)
            .map_err(|err| err.to_string())?;
        if bytes.len() as u64 > COVER_LIMIT {
            return Err("Ảnh bìa tối đa 5 MB.".into());
        }
        let kind = offline::image_suffix(&bytes).ok_or("Tệp ảnh bìa không hợp lệ.")?;
        let mime = if kind == "jpg" { "jpeg" } else { kind };
        Ok(Some(format!(
            "data:image/{mime};base64,{}",
            STANDARD.encode(&bytes)
        )))
    })
    .await
    .map_err(|err| err.to_string())?
}

fn check_cancel(cancel: &AtomicBool) -> Result<(), CoreError> {
    if cancel.load(Ordering::Acquire) {
        Err("Đã hủy xuất sách.".into())
    } else {
        Ok(())
    }
}

fn image_bytes(bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    #[cfg(windows)]
    if offline::image_suffix(&bytes) == Some("avif") || offline::is_heif(&bytes) {
        return crate::cover_image::decode_heif(&bytes);
    }
    Ok(bytes)
}

fn export_cover(
    app: &AppHandle,
    cover: ExportCover,
    source: &ExportSource,
) -> Result<Option<Vec<u8>>, String> {
    let data = match (cover, source) {
        (ExportCover::None, _) => return Ok(None),
        (ExportCover::Custom { data }, _) => Some(data),
        (ExportCover::Local, ExportSource::Local { book_id, .. }) => {
            tauri::async_runtime::block_on(crate::library_commands::library_cover(
                app.clone(),
                *book_id,
            ))?
        }
        (
            ExportCover::Source { url },
            ExportSource::Online {
                extension,
                book_url,
                ..
            },
        ) => {
            let (bytes, _) = vbook::cover_bytes(app, &url, Some(book_url), Some(extension))?;
            return image_bytes(bytes).map(Some);
        }
        _ => return Err("Ảnh bìa không khớp với truyện.".into()),
    };
    let Some(data) = data else { return Ok(None) };
    let (_, encoded) = data.split_once(";base64,").ok_or("Ảnh bìa không hợp lệ.")?;
    if encoded.len() as u64 > COVER_LIMIT.div_ceil(3) * 4 {
        return Err("Ảnh bìa tối đa 5 MB.".into());
    }
    let bytes = STANDARD
        .decode(encoded)
        .map_err(|_| "Ảnh bìa không hợp lệ.")?;
    if bytes.len() as u64 > COVER_LIMIT {
        return Err("Ảnh bìa tối đa 5 MB.".into());
    }
    image_bytes(bytes).map(Some)
}

struct ExportTranslator<'a> {
    app: &'a AppHandle,
    translation: &'a ExportTranslation,
    book: &'a str,
    quick: Option<QuickExportContext>,
}

impl<'a> ExportTranslator<'a> {
    fn new(app: &'a AppHandle, translation: &'a ExportTranslation, book: &'a str) -> Self {
        Self {
            app,
            translation,
            book,
            quick: None,
        }
    }

    fn text(&mut self, text: String) -> Result<String, CoreError> {
        let (app, translation, book) = (self.app, self.translation, self.book);
        if text.trim().is_empty() {
            return Ok(text);
        }
        let result = match translation {
            ExportTranslation::Original => return Ok(text),
            ExportTranslation::Qt | ExportTranslation::HanViet => {
                if self.quick.is_none() {
                    self.quick = Some(QuickExportContext::load(
                        app,
                        book,
                        matches!(translation, ExportTranslation::HanViet),
                    )?);
                }
                self.quick
                    .as_ref()
                    .expect("QT context loaded")
                    .translate(&text)?
            }
            ExportTranslation::DichNgay => {
                use crate::translate_commands::{FreeTextTranslateRequest, translate_free_text};
                tauri::async_runtime::block_on(translate_free_text(
                    app.clone(),
                    FreeTextTranslateRequest {
                        text,
                        translation_mode: "server".into(),
                        target_lang: "vi".into(),
                        set_name: None,
                        reader_book: Some(book.to_owned()),
                    },
                    None,
                ))?
                .translated_text
            }
            ExportTranslation::Extension {
                id,
                from,
                to,
                model,
                style,
            } => {
                let response = tauri::async_runtime::block_on(vbook::vbook_translate_text(
                    app.clone(),
                    id.clone(),
                    text,
                    from.clone(),
                    to.clone(),
                    "chapter".into(),
                    model.clone(),
                    style.clone(),
                    None,
                ))?;
                if response.text.is_empty() {
                    response
                        .segments
                        .iter()
                        .filter_map(|part| {
                            part.get("translated")
                                .or_else(|| part.get("text"))
                                .and_then(serde_json::Value::as_str)
                        })
                        .collect::<Vec<_>>()
                        .join("\n")
                } else {
                    response.text
                }
            }
        };
        Ok(result)
    }
}

#[tauri::command]
pub async fn reader_export_book(
    window: Window,
    plan: ExportPlan,
    progress: Channel<ExportProgress>,
) -> Result<Option<ExportReceipt>, String> {
    let app = window.app_handle().clone();
    tauri::async_runtime::spawn_blocking(move || {
        crate::reader_access::require_vip(&app)?;
        let count = match &plan.source {
            ExportSource::Local { indices, .. } => indices.len(),
            ExportSource::Online { items, .. } => items.len(),
        };
        if count == 0 {
            return Err("Chưa chọn chương nào để xuất.".into());
        }
        let (extension, label) = plan.format.file_type();
        let name = format!(
            "{}.{extension}",
            vbook::sanitize_filename_part(&plan.options.title, "Truyen")
        );
        let (state, _guard) = vbook::start_direct_transfer(&app)?;
        let Some(destination) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Lưu tệp xuất")
            .set_file_name(name)
            .add_filter(label, &[extension])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let mut path = destination.into_path().map_err(|err| err.to_string())?;
        if !path
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case(extension))
        {
            let mut full = path.into_os_string();
            full.push(format!(".{extension}"));
            path = full.into();
        }
        let notify = |phase, completed, title, reused| {
            let _ = progress.send(ExportProgress {
                phase,
                completed,
                total: count,
                reused,
                title,
            });
        };
        notify("preparing", 0, String::new(), 0);
        let cancel = &state.cancel;
        check_cancel(cancel).map_err(|err| err.to_string())?;
        let mut writer = if plan.format == BookFormat::Epub {
            let cover = export_cover(&app, plan.cover, &plan.source)?;
            let mut writer = EpubWriter::new(&path, plan.options).map_err(|err| err.to_string())?;
            if let Some(cover) = cover {
                writer.cover(&cover).map_err(|err| err.to_string())?;
            }
            BookWriter::Epub(writer)
        } else {
            BookWriter::Document(
                DocumentWriter::new(&path, plan.format, plan.options)
                    .map_err(|err| err.to_string())?.with_plain_options(plan.plain),
            )
        };
        write_chapters(
            &app,
            &mut writer,
            &path,
            plan.source,
            &plan.translation,
            cancel,
            |n, title, reused| notify("chapters", n, title, reused),
        )
        .map_err(|err| err.to_string())?;
        check_cancel(cancel).map_err(|err| err.to_string())?;
        notify("saving", count, String::new(), 0);
        let bytes = writer
            .finish(&path, cancel)
            .map_err(|err| err.to_string())?;
        Ok(Some(ExportReceipt {
            path: path.display().to_string(),
            bytes,
            chapters: count,
        }))
    })
    .await
    .map_err(|err| err.to_string())?
}

enum BookWriter {
    Epub(EpubWriter),
    Document(DocumentWriter),
}

impl BookWriter {
    fn text(
        &mut self,
        index: usize,
        title: &str,
        section: Option<&str>,
        text: &str,
    ) -> Result<(), CoreError> {
        match self {
            Self::Epub(writer) => writer.text(index, title, section, text),
            Self::Document(writer) => writer.text(index, title, text),
        }
    }

    fn finish(self, path: &Path, cancel: &AtomicBool) -> Result<u64, CoreError> {
        match self {
            Self::Epub(writer) => {
                let now = time::OffsetDateTime::now_utc();
                let modified = format!(
                    "{}T{:02}:{:02}:{:02}Z",
                    now.date(),
                    now.hour(),
                    now.minute(),
                    now.second()
                );
                writer.finish(path, &modified)
            }
            Self::Document(writer) => writer.finish(path, cancel),
        }
    }
}

fn write_chapters(
    app: &AppHandle,
    writer: &mut BookWriter,
    path: &Path,
    source: ExportSource,
    translation: &ExportTranslation,
    cancel: &AtomicBool,
    mut progress: impl FnMut(usize, String, usize),
) -> Result<(), CoreError> {
    match source {
        ExportSource::Local { book_id, indices } => {
            let root = crate::translate_commands::library_workspace_dir(app)?;
            let library = library::Library::new(root.clone());
            let builtin = matches!(translation, ExportTranslation::Qt | ExportTranslation::DichNgay | ExportTranslation::HanViet);
            let language = library.language(book_id)?;
            if builtin && !language.is_empty() && !library::chinese_book(&language, "") {
                return Err("QT và Dịch Ngay dùng cho sách tiếng Trung.".into());
            }
            let mut cache = library::ReadCache::default();
            let source = library.open_book_for_export(book_id, &mut cache)?;
            if path.canonicalize().is_ok_and(|out| out == source.path()) {
                return Err("Hãy chọn vị trí khác với tệp gốc.".into());
            }
            let key = format!("local:{book_id}");
            let mut translator = ExportTranslator::new(app, translation, &key);
            let mut seen = BTreeSet::new();
            for (position, index) in indices.into_iter().enumerate() {
                check_cancel(cancel)?;
                if !seen.insert(index) {
                    return Err("Mục lục có chương trùng.".into());
                }
                let mut chapter = source.chapter(index)?;
                let edit_path = crate::reader_edits::local_path(&root, book_id, &chapter);
                if let Some(edit) = crate::reader_edits::load(&root, &edit_path)? {
                    chapter.title = edit.title;
                    chapter.text = edit.text;
                    chapter.truncated = false;
                }
                if chapter.truncated {
                    return Err(
                        format!("Chương quá dài để xuất nguyên vẹn: {}", chapter.title).into(),
                    );
                }
                if builtin && !library::chinese_book(&language, &chapter.text) {
                    writer.text(index, &chapter.title, None, &chapter.text)?;
                    progress(position + 1, chapter.title, 0);
                    continue;
                }
                let title = translator.text(chapter.title)?;
                let text = translator.text(chapter.text)?;
                writer.text(index, &title, None, &text)?;
                progress(position + 1, title, 0);
            }
            source.verify_source()?;
        }
        ExportSource::Online {
            extension,
            book_url,
            content_type,
            mut items,
            sections,
            preferences,
        } => {
            items.sort_by_key(|item| item.index);
            if items.windows(2).any(|pair| pair[0].index == pair[1].index) {
                return Err("Mục lục có chương trùng.".into());
            }
            let folder = vbook::offline_folder(app, &extension, &book_url)?;
            if content_type == "comic" {
                let BookWriter::Epub(writer) = writer else {
                    return Err("Hãy chọn EPUB hoặc CBZ cho truyện tranh.".into());
                };
                for (position, item) in items.into_iter().enumerate() {
                    let mut images = Vec::new();
                    offline::visit_comic_pages(
                        &crate::offline_codec::RunnerCodec(&app),
                        &folder,
                        &item.url,
                        |page, bytes| {
                            check_cancel(cancel)?;
                            let bytes = image_bytes(bytes)?;
                            images.push(writer.image(item.index, page, &bytes)?);
                            Ok(())
                        },
                    )
                    .map_err(|err| format!("{}: {err}", item.title))?;
                    writer.comic(
                        item.index,
                        &item.title,
                        sections.get(&item.index).map(String::as_str),
                        &images,
                    )?;
                    progress(position + 1, item.title, position + 1);
                }
                return Ok(());
            }
            if !matches!(content_type.as_str(), "novel" | "chinese_novel") {
                return Err("Chỉ có thể xuất truyện chữ và truyện tranh đã tải.".into());
            }
            let store = vbook::open_store(app)?;
            let source = store.get_installed(&extension)?;
            let cooldown = vbook::direct_download_window(app, &source, preferences)?;
            let use_cache = preferences.use_read_cache
                && reuse_read_cache(&source.config_schema, &source.user_config, preferences);
            let hint = Some(content_type);
            let root = crate::app_storage::root(app)?;
            let key = serde_json::to_string(&[&extension, &book_url])?;
            let mut translator = ExportTranslator::new(app, translation, &key);
            let result = collect_chapters_configured(
                &VBookRunnerService::new(&store),
                &extension,
                hint.as_deref(),
                &items,
                || vbook::open_executor(app),
                cancel,
                |step| progress(step.completed, step.current_title.clone(), step.reused),
                |item| {
                    offline::read(&crate::offline_codec::RunnerCodec(&app), &folder, &item.url)
                        .or_else(|| {
                            use_cache
                                .then(|| vbook::cached_text_chapter(app, &source, item, &hint))
                                .flatten()
                        })
                },
                preferences,
                Some(&cooldown.window),
                |item, title, text| {
                    check_cancel(cancel)?;
                    let edit_path =
                        crate::reader_edits::online_path(&root, &extension, &book_url, &item.url)?;
                    let (title, text) = crate::reader_edits::load(&root, &edit_path)?
                        .map_or_else(|| (title.to_owned(), text), |edit| (edit.title, edit.text));
                    let title = translator.text(title)?;
                    let text = translator.text(text)?;
                    writer.text(
                        item.index,
                        &title,
                        sections.get(&item.index).map(String::as_str),
                        &text,
                    )
                },
            )?;
            check_cancel(cancel)?;
            if let Some(first) = result.failures.first() {
                return Err(format!("{}: {}", first.title, first.error).into());
            }
        }
    }
    Ok(())
}
