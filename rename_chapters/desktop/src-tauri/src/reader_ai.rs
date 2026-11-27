use std::sync::Mutex;

use novel_studio_core::{CoreError, library, vbook};
use serde::Deserialize;
use serde_json::{Value, json};
use tauri::{AppHandle, Manager};

use vbook::ai_tools::{ReaderAiBook, ReaderAiChapter, ReaderAiText, ReaderAiTools};
use vbook::runner::VBookChapterContent;

#[derive(Deserialize)]
pub struct ReaderAiContext {
    #[serde(default)]
    percent: u8,
    #[serde(flatten)]
    book: ReaderBook,
}

#[derive(Deserialize)]
#[serde(tag = "source", rename_all = "snake_case")]
enum ReaderBook {
    Local {
        id: u32,
        position: usize,
    },
    Online {
        extension: String,
        book: String,
        chapter: String,
    },
}

impl ReaderAiContext {
    pub fn tools(self, app: AppHandle) -> Result<ReaderAiTools, CoreError> {
        let percent = self.percent.min(100);
        match self.book {
            ReaderBook::Local { id, position } => local_tools(app, id, position, percent),
            ReaderBook::Online {
                extension,
                book,
                chapter,
            } => online_tools(app, extension, book, chapter, percent),
        }
    }
}

fn local_tools(
    app: AppHandle,
    id: u32,
    position: usize,
    percent: u8,
) -> Result<ReaderAiTools, CoreError> {
    let root = crate::translate_commands::library_workspace_dir(&app)?;
    let library = library::Library::new(root.clone());
    let item = library
        .list_overview()?
        .into_iter()
        .find(|item| item.id() == id)
        .ok_or("Truyện không còn trong thư viện.")?;
    let item = serde_json::to_value(item)?;
    let toc = {
        let state = app.state::<Mutex<library::ReadCache>>();
        let mut cache = state.lock().map_err(|_| "Bộ đệm thư viện đang bận.")?;
        library.chapters_cached(id, &mut cache, None)?
    };
    let toc: Vec<_> = toc
        .chapters
        .into_iter()
        .map(|chapter| ReaderAiChapter {
            position: chapter.index,
            title: chapter.title,
            locator: String::new(),
            section: false,
        })
        .collect();
    let info = json!({
        "id": id.to_string(), "name":{"raw": item["title"]},
        "author":{"raw": text(&item["profile"]["author"])},
        "description":{"raw": text(&item["profile"]["description"])},
        "totalChapter":toc.len(), "type":"novel", "lastReadChapterIndex":position,
        "lastReadChapterName":toc.get(position).map(|item| &item.title),
    });
    Ok(ReaderAiTools::new(
        ReaderAiBook {
            info,
            toc,
            current: Some(position),
            percent,
        },
        move |chapter| {
            let state = app.state::<Mutex<library::ReadCache>>();
            let mut cache = state.lock().map_err(|_| "Bộ đệm thư viện đang bận.")?;
            let content =
                library.read_chapter_without_progress(id, chapter.position, &mut cache)?;
            drop(cache);
            let file = crate::reader_edits::local_path(&root, id, &content);
            let found = match crate::reader_edits::load(&root, &file)? {
                Some(edit) => ReaderAiText {
                    text: edit.text,
                    truncated: false,
                },
                None => ReaderAiText {
                    text: content.text,
                    truncated: content.truncated,
                },
            };
            Ok(Some(found))
        },
    ))
}

fn online_tools(
    app: AppHandle,
    extension: String,
    book: String,
    current_url: String,
    percent: u8,
) -> Result<ReaderAiTools, CoreError> {
    let root = crate::app_storage::root(&app)?;
    let extension = crate::vbook_commands::open_store(&app)?.get_installed(&extension)?;
    let manifest = vbook::reading::book_manifest(&root, &extension.id, &book)?
        .ok_or("Chưa lưu mục lục của truyện này. Hãy mở lại mục lục rồi thử.")?;
    let rows = manifest.toc.ok_or("Truyện này chưa có mục lục đã lưu.")?;
    let detail = manifest.detail;
    let hint = detail.as_ref().map(|detail| detail.detail_type.clone());
    let toc: Vec<_> = rows
        .into_iter()
        .enumerate()
        .map(|(position, row)| ReaderAiChapter {
            position,
            title: row.name,
            locator: row.url,
            section: row.item_type == "section",
        })
        .collect();
    let current = toc
        .iter()
        .find(|chapter| !chapter.section && chapter.locator == current_url)
        .map(|chapter| chapter.position);
    let id = vbook::package::content_key(&serde_json::to_vec(&(&extension.id, &book))?);
    let info = json!({
        "id": id, "name":{"raw":detail.as_ref().map_or(extension.name.as_str(), |d| &d.name)},
        "author":{"raw":detail.as_ref().map_or("", |d| &d.author)},
        "description":{"raw":detail.as_ref().map_or("", |d| &d.description)},
        "language":detail.as_ref().map_or("", |d| &d.language),
        "type":hint.as_deref().unwrap_or("novel"),
        "format":detail.as_ref().map_or("", |d| &d.format),
        "totalChapter":toc.iter().filter(|entry| !entry.section).count(),
        "lastReadChapterIndex":current,
        "lastReadChapterName":current.and_then(|position| toc.get(position)).map(|item| &item.title),
    });
    let downloaded = crate::vbook_commands::offline_folder(&app, &extension.id, &book)?;
    Ok(ReaderAiTools::new(
        ReaderAiBook {
            info,
            toc,
            current,
            percent,
        },
        move |chapter| {
            let url = &chapter.locator;
            if let Ok(path) = crate::reader_edits::online_path(&root, &extension.id, &book, url)
                && let Some(edit) = crate::reader_edits::load(&root, &path)?
            {
                return Ok(Some(ReaderAiText {
                    text: edit.text,
                    truncated: false,
                }));
            }
            if let Some((_, text)) = vbook::offline::read(&downloaded, url) {
                return Ok(Some(ReaderAiText {
                    text,
                    truncated: false,
                }));
            }
            let cached = [hint.as_deref(), Some("novel"), None]
                .into_iter()
                .find_map(|kind| {
                    let slot = crate::reader_cache::cache_slot(
                        &app,
                        crate::reader_cache::CHAPTERS,
                        &extension,
                        &(url, kind),
                    );
                    crate::reader_cache::load(slot.as_deref())
                });
            Ok(match cached {
                Some(VBookChapterContent::Novel { text, .. }) => Some(ReaderAiText {
                    text,
                    truncated: false,
                }),
                _ => None,
            })
        },
    ))
}

fn text(value: &Value) -> &str {
    value.as_str().unwrap_or_default()
}
