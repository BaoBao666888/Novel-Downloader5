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
            if let Some((_, text)) = vbook::offline::read(&crate::offline_codec::RunnerCodec(&app), &downloaded, url) {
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

pub(crate) const PERMISSIONS_FILE: &str = "ai-tool-permissions.json";
static PERMISSIONS_LOCK: Mutex<()> = Mutex::new(());

type Permissions = std::collections::BTreeSet<String>;

fn read_permissions(path: &std::path::Path) -> Result<Permissions, CoreError> {
    use vbook::ai_tools::{BOOK_TOOLS, LIBRARY_TOOLS, TRANSLATION_TOOLS};
    let mut permissions = match std::fs::read(path) {
        Ok(bytes) => serde_json::from_slice::<Permissions>(&bytes)?,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => BOOK_TOOLS
            .iter()
            .chain(LIBRARY_TOOLS).chain(TRANSLATION_TOOLS)
            .map(|tool| (*tool).to_owned())
            .collect(),
        Err(error) => return Err(error.into()),
    };
    permissions.retain(|tool| {
        BOOK_TOOLS.contains(&tool.as_str()) || LIBRARY_TOOLS.contains(&tool.as_str()) || TRANSLATION_TOOLS.contains(&tool.as_str())
    });
    Ok(permissions)
}

#[tauri::command]
pub fn get_ai_tool_permissions(app: AppHandle) -> Result<Permissions, String> {
    read_permissions(&crate::app_storage::root(&app)?.join(PERMISSIONS_FILE))
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn set_ai_tool_permission(
    app: AppHandle,
    tool: String,
    enabled: bool,
) -> Result<Permissions, String> {
    use vbook::ai_tools::{BOOK_TOOLS, LIBRARY_TOOLS, TRANSLATION_TOOLS};
    if !BOOK_TOOLS.contains(&tool.as_str()) && !LIBRARY_TOOLS.contains(&tool.as_str()) && !TRANSLATION_TOOLS.contains(&tool.as_str()) {
        return Err("Công cụ AI này chưa có.".into());
    }
    let _lock = PERMISSIONS_LOCK
        .lock()
        .map_err(|_| "Cài đặt AI đang bận.")?;
    let path = crate::app_storage::root(&app)?.join(PERMISSIONS_FILE);
    let mut permissions = read_permissions(&path).map_err(|error| error.to_string())?;
    if enabled {
        permissions.insert(tool);
    } else {
        permissions.remove(&tool);
    }
    crate::app_storage::write_json(&path, &permissions).map_err(|error| error.to_string())?;
    Ok(permissions)
}

pub(crate) fn tool_set(
    app: AppHandle,
    context: Option<ReaderAiContext>,
    allow_library: bool,
) -> Result<Option<vbook::ai_tools::AiToolSet>, CoreError> {
    use vbook::ai_tools::{AiToolSet, BOOK_TOOLS, LIBRARY_TOOLS, TRANSLATION_TOOLS};
    let permissions = read_permissions(&crate::app_storage::root(&app)?.join(PERMISSIONS_FILE))?;
    let have_book = context.is_some() && BOOK_TOOLS.iter().any(|tool| permissions.contains(*tool));
    let have_library =
        allow_library && LIBRARY_TOOLS.iter().any(|tool| permissions.contains(*tool));
    let have_translation = TRANSLATION_TOOLS.iter().any(|tool| permissions.contains(*tool));
    let book_key = context.as_ref().map(|context| match &context.book {
        ReaderBook::Local { id, .. } => format!("local:{id}"),
        ReaderBook::Online { extension, book, .. } => json!([extension, book]).to_string(),
    });
    if !have_book && !have_library && !have_translation {
        return Ok(None);
    }
    let book = if have_book || (have_translation && book_key.is_some()) {
        context
            .map(|context| context.tools(app.clone()))
            .transpose()?
    } else {
        None
    };
    let mut tools = AiToolSet::new(book, permissions);
    if have_translation {
        let app = app.clone();
        tools = tools.with_translation(move |name, args| {
            crate::quick_translate::runner_dictionary(&app, book_key.as_deref(), name, args)
        });
    }
    if have_library {
        tools = tools.with_library(move |name, args| library_tool(&app, name, args));
    }
    Ok(Some(tools))
}

fn limit(args: &Value, default: usize, max: usize) -> usize {
    args["limit"]
        .as_u64()
        .and_then(|n| usize::try_from(n).ok())
        .unwrap_or(default)
        .clamp(1, max)
}

fn library_tool(app: &AppHandle, name: &str, args: &Value) -> Result<Value, CoreError> {
    let state = vbook::reading::snapshot(&crate::app_storage::root(app)?)?;
    if name == "get_reading_history" {
        let history: Vec<_> = state.history.iter().take(limit(args, 20, 50)).map(|entry| json!({
            "name":{"raw":entry.title}, "source":entry.source, "chapter":entry.chapter,
            "lastReadChapterName":entry.chapter, "type":entry.content_type, "time":entry.time,
        })).collect();
        return Ok(json!({"history":history, "total":state.history.len()}));
    }
    let library = library::Library::new(crate::translate_commands::library_workspace_dir(app)?);
    let local = library.list_overview()?;
    if name == "get_reading_stats" {
        return Ok(json!({"shelfBooks":local.len() + state.saved.len()}));
    }
    let local: Vec<_> = local
        .into_iter()
        .map(serde_json::to_value)
        .collect::<Result<_, _>>()?;
    if name == "get_categories" {
        let mut counts = std::collections::BTreeMap::<String, usize>::new();
        for names in local
            .iter()
            .map(|item| {
                item["profile"]["categories"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(Value::as_str)
                    .collect::<Vec<_>>()
            })
            .chain(state.saved.iter().map(|entry| {
                entry
                    .profile
                    .iter()
                    .flat_map(|profile| profile.categories.iter().map(String::as_str))
                    .collect()
            }))
        {
            for name in names {
                *counts.entry(name.to_owned()).or_default() += 1;
            }
        }
        return Ok(
            json!({"categories": counts.into_iter().map(|(name, count)| json!({"name":name,"bookCount":count})).collect::<Vec<_>>() }),
        );
    }
    let query = if name == "search_library" {
        let query = text(&args["query"]).trim();
        if query.is_empty() || query.chars().take(201).count() > 200 {
            return Ok(json!({"error":"invalid_args"}));
        }
        Some(query.to_lowercase())
    } else {
        None
    };
    let offset = args["offset"]
        .as_u64()
        .and_then(|n| usize::try_from(n).ok())
        .unwrap_or_default();
    let cap = limit(args, 20, 50);
    let matches = |title: &str, author: &str| {
        query.as_ref().is_none_or(|query| {
            title.to_lowercase().contains(query) || author.to_lowercase().contains(query)
        })
    };
    let mut results = local.iter().filter_map(|item| {
        let title = text(&item["title"]);
        let author = text(&item["profile"]["author"]);
        matches(title, author).then(|| json!({
            "id":format!("local:{}", item["id"]), "name":{"raw":title}, "author":{"raw":author},
            "type":"novel", "format":item["kind"], "lastReadChapterIndex":item["last_chapter"],
        }))
    }).chain(state.saved.iter().filter_map(|entry| {
        let author = entry.profile.as_ref().map_or("", |profile| profile.author.as_str());
        matches(&entry.title, author).then(|| json!({
            "id":vbook::package::content_key(format!("{}\0{}", entry.extension, entry.url).as_bytes()),
            "name":{"raw":entry.title}, "author":{"raw":author}, "type":entry.content_type,
            "lastReadChapterName":entry.chapter,
        }))
    })).skip(offset);
    let books: Vec<_> = results.by_ref().take(cap).collect();
    let next_offset = results.next().map(|_| offset + books.len());
    Ok(json!({"books":books,"next_offset":next_offset}))
}
