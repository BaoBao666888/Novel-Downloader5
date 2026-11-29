//! Read-only vBook AI tools with per-request access to the library and current book.
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde_json::{Value, json};

use crate::CoreError;

const CHAPTER_CHARS: usize = 16_000;
const MAX_CHAPTER_READS: usize = 96;

pub struct ReaderAiBook {
    pub info: Value,
    pub toc: Vec<ReaderAiChapter>,
    pub current: Option<usize>,
    pub percent: u8,
}

pub struct ReaderAiChapter {
    pub position: usize,
    pub title: String,
    pub locator: String,
    pub section: bool,
}

pub struct ReaderAiText {
    pub text: String,
    pub truncated: bool,
}

type ReadChapter =
    Box<dyn Fn(&ReaderAiChapter) -> Result<Option<ReaderAiText>, CoreError> + Send + Sync>;

pub struct ReaderAiTools {
    book: ReaderAiBook,
    read_chapter: ReadChapter,
    budget: Mutex<usize>,
}

impl ReaderAiTools {
    pub fn new(
        book: ReaderAiBook,
        read_chapter: impl Fn(&ReaderAiChapter) -> Result<Option<ReaderAiText>, CoreError>
        + Send
        + Sync
        + 'static,
    ) -> Self {
        Self {
            book,
            read_chapter: Box::new(read_chapter),
            budget: Mutex::new(MAX_CHAPTER_READS),
        }
    }

    pub fn list(&self) -> Value {
        let integer = |description| json!({"type":"INTEGER","description":description});
        let page = json!({"offset":integer("Start at this 0-based TOC position."),
                          "limit":integer("Maximum number of entries.")});
        json!([
            spec(
                "get_book_info",
                "Get metadata for the current book.",
                json!({}),
                &[]
            ),
            spec(
                "get_reading_position",
                "Get the current chapter index, title, and reading progress.",
                json!({}),
                &[]
            ),
            spec(
                "get_table_of_content",
                "Get the current book's TOC with original titles and 0-based positions.",
                page.clone(),
                &[]
            ),
            spec(
                "get_chapter_content",
                "Get text from one locally available chapter.",
                json!({"position":integer("0-based TOC position.")}),
                &["position"]
            ),
            spec(
                "get_chapters_content",
                "Get up to four locally available chapters within an inclusive range.",
                json!({
                    "from":integer("First 0-based TOC position."), "to":integer("Last 0-based TOC position, inclusive.")
                }),
                &["from", "to"]
            ),
            spec(
                "search_in_book",
                "Find a literal string in locally available original chapter text. Check how many chapters were searched.",
                json!({
                    "query":{"type":"STRING", "description":"Literal text to find."}, "offset":page["offset"], "limit":page["limit"]
                }),
                &["query"]
            )
        ])
    }

    pub fn execute(&self, name: &str, args: &Value) -> Value {
        match name {
            "get_book_info" => json!({"book": self.book.info}),
            "get_reading_position" => self.reading_position(),
            "get_table_of_content" => {
                let offset = number(args, "offset").unwrap_or(0);
                let limit = number(args, "limit").unwrap_or(5000).clamp(1, 5000);
                let (toc, next) = self.toc(offset, limit);
                json!({"toc": toc, "total": self.book.toc.len(), "next_offset": next})
            }
            "get_chapter_content" => match number(args, "position") {
                Some(position) => self.chapter(position),
                None => invalid_args(),
            },
            "get_chapters_content" => match (number(args, "from"), number(args, "to")) {
                (Some(from), Some(to)) if to >= from && to - from < 4 => {
                    let chapters: Vec<_> =
                        (from..=to).map(|position| self.chapter(position)).collect();
                    json!({"chapters": chapters, "truncated": chapters.iter().any(|x| x["truncated"] == true)})
                }
                _ => invalid_args(),
            },
            "search_in_book" => self.search(args),
            _ => json!({"error":"tool_unavailable"}),
        }
    }

    pub fn local_book(&self, name: &str, args: &Value) -> Value {
        match name {
            "getInfo" => self.book.info.clone(),
            "getTableOfContent" => json!(self.toc(0, 5000).0),
            "getChapterContent" => {
                let chapter = self.execute("get_chapter_content", args);
                if chapter.get("error").is_some() {
                    Value::Null
                } else {
                    chapter
                }
            }
            _ => Value::Null,
        }
    }

    fn reading_position(&self) -> Value {
        let Some(chapter) = self.book.current.and_then(|pos| self.by_position(pos)) else {
            return json!({"error":"no_reading_position"});
        };
        json!({
            "chapterIndex": chapter.position, "chapterTitle": chapter.title,
            "chapterPercent": self.book.percent, "totalChapter": self.book.info["totalChapter"],
        })
    }

    fn by_position(&self, position: usize) -> Option<&ReaderAiChapter> {
        self.book
            .toc
            .binary_search_by_key(&position, |chapter| chapter.position)
            .ok()
            .map(|index| &self.book.toc[index])
    }

    fn toc(&self, offset: usize, limit: usize) -> (Vec<Value>, Option<usize>) {
        let start = self
            .book
            .toc
            .partition_point(|entry| entry.position < offset);
        let end = start.saturating_add(limit).min(self.book.toc.len());
        let rows = self.book.toc[start..end]
            .iter()
            .map(|entry| {
                json!({
                    "id": entry.position.to_string(),
                    "title": {"raw": clip(&entry.title, 300).0},
                    "position": entry.position,
                    "type": if entry.section {"section"} else {"chapter"},
                })
            })
            .collect();
        (rows, self.book.toc.get(end).map(|entry| entry.position))
    }

    fn read(&self, chapter: &ReaderAiChapter) -> Result<Option<ReaderAiText>, &'static str> {
        let mut budget = self.budget.lock().map_err(|_| "chapter_unavailable")?;
        if *budget == 0 {
            return Err("tool_limit");
        }
        *budget -= 1;
        drop(budget);
        (self.read_chapter)(chapter).map_err(|_| "chapter_unavailable")
    }

    fn chapter(&self, position: usize) -> Value {
        let Some(chapter) = self.by_position(position).filter(|entry| !entry.section) else {
            return json!({"error":"chapter_not_found","position":position});
        };
        match self.read(chapter) {
            Ok(Some(value)) => {
                let (text, trimmed) = clip(&value.text, CHAPTER_CHARS);
                json!({"bookId":self.book.info["id"],"position":position,
                    "title":{"raw":chapter.title}, "content":{"raw":text},
                    "truncated":value.truncated || trimmed})
            }
            Ok(None) => json!({"error":"chapter_not_downloaded","position":position,
                "message":"Open the chapter in the reader or download it first."}),
            Err(error) => json!({"error":error,"position":position}),
        }
    }

    fn search(&self, args: &Value) -> Value {
        let Some(query) = args
            .get("query")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|text| !text.is_empty() && text.chars().take(241).count() <= 240)
        else {
            return invalid_args();
        };
        let limit = number(args, "limit").unwrap_or(10).clamp(1, 20);
        let offset = number(args, "offset").unwrap_or(0);
        let start = self
            .book
            .toc
            .partition_point(|entry| entry.position < offset);
        let mut hits = Vec::new();
        let mut searched = 0;
        let mut next = None;
        let mut incomplete = false;
        let until = Instant::now() + Duration::from_secs(3);
        for (index, chapter) in self.book.toc[start..]
            .iter()
            .filter(|entry| !entry.section)
            .enumerate()
        {
            if index >= 48 || hits.len() == limit || Instant::now() >= until {
                next = Some(chapter.position);
                break;
            }
            let text = match self.read(chapter) {
                Ok(Some(text)) => text,
                Ok(None) => continue,
                Err("tool_limit") => {
                    incomplete = true;
                    break;
                }
                Err(_) => {
                    incomplete = true;
                    continue;
                }
            };
            searched += 1;
            incomplete |= text.truncated;
            if let Some(at) = text.text.find(query) {
                let start = text.text[..at]
                    .char_indices()
                    .rev()
                    .nth(89)
                    .map_or(0, |(idx, _)| idx);
                let after = at + query.len();
                let end = after
                    + text.text[after..]
                        .char_indices()
                        .nth(90)
                        .map_or(text.text.len() - after, |(idx, _)| idx);
                hits.push(json!({"position":chapter.position, "title":chapter.title,
                    "snippet": &text.text[start..end]}));
            }
        }
        json!({"results":hits, "searched_chapters":searched, "total_chapters": self.book.info["totalChapter"],
            "next_offset":next, "truncated":incomplete || next.is_some()})
    }
}

fn spec(name: &str, description: &str, properties: Value, required: &[&str]) -> Value {
    json!({"name":name, "description":description,
        "parameters":{"type":"OBJECT","properties":properties,"required":required}})
}

fn number(value: &Value, key: &str) -> Option<usize> {
    let field = value.get(key)?;
    field
        .as_u64()
        .and_then(|x| usize::try_from(x).ok())
        .or_else(|| field.as_str()?.parse().ok())
}

fn invalid_args() -> Value {
    json!({"error":"invalid_args"})
}

fn clip(text: &str, limit: usize) -> (&str, bool) {
    match text.char_indices().nth(limit) {
        Some((end, _)) => (&text[..end], true),
        None => (text, false),
    }
}

pub const BOOK_TOOLS: &[&str] = &[
    "get_book_info",
    "get_reading_position",
    "get_table_of_content",
    "get_chapter_content",
    "get_chapters_content",
    "search_in_book",
];
pub const LIBRARY_TOOLS: &[&str] = &[
    "get_library",
    "search_library",
    "get_categories",
    "get_reading_history",
    "get_reading_stats",
];

pub const TRANSLATION_TOOLS: &[&str] = &["qt_translate", "get_qt_names", "get_qt_viet_phrases"];

type LibraryTool = Box<dyn Fn(&str, &Value) -> Result<Value, CoreError> + Send + Sync>;

/// The same allowlist gates tool discovery, direct execution, and the localBook aliases.
pub struct AiToolSet {
    book: Option<ReaderAiTools>,
    library: Option<LibraryTool>,
    translation: Option<LibraryTool>,
    enabled: std::collections::BTreeSet<String>,
}

impl AiToolSet {
    pub fn new(book: Option<ReaderAiTools>, enabled: std::collections::BTreeSet<String>) -> Self {
        Self {
            book,
            library: None,
            translation: None,
            enabled,
        }
    }

    pub fn with_library(
        mut self,
        execute: impl Fn(&str, &Value) -> Result<Value, CoreError> + Send + Sync + 'static,
    ) -> Self {
        self.library = Some(Box::new(execute));
        self
    }

    pub fn with_translation(
        mut self, execute: impl Fn(&str, &Value) -> Result<Value, CoreError> + Send + Sync + 'static,
    ) -> Self {
        self.translation = Some(Box::new(execute));
        self
    }

    pub fn list(&self) -> Value {
        let mut tools = self
            .book
            .as_ref()
            .map(|book| book.list().as_array().cloned().unwrap_or_default())
            .unwrap_or_default();
        if self.library.is_some() {
            let limit =
                json!({"limit":{"type":"INTEGER","description":"Maximum number of results."}});
            let mut page = limit.clone();
            page["offset"] = json!({"type":"INTEGER","description":"Skip this many matches. Use next_offset from a previous result."});
            tools.extend([
                spec(
                    "get_library",
                    "List books saved in Novel Studio's library.",
                    limit.clone(),
                    &[],
                ),
                spec(
                    "search_library",
                    "Find saved books by title or author.",
                    json!({
                        "query":{"type":"STRING","description":"Title or author to find."},
                        "offset":page["offset"], "limit":page["limit"]
                    }),
                    &["query"],
                ),
                spec(
                    "get_categories",
                    "List library categories and their book counts.",
                    json!({}),
                    &[],
                ),
                spec(
                    "get_reading_history",
                    "List recent visits to vBook sources.",
                    limit,
                    &[],
                ),
                spec(
                    "get_reading_stats",
                    "Count books in the library.",
                    json!({}),
                    &[],
                ),
            ]);
        }
        if self.translation.is_some() {
            tools.push(spec("qt_translate", "Translate Chinese offline using VietPhrase or Hán Việt.",
                json!({"text":{"type":"STRING"},"to":{"type":"STRING","enum":["vp","hv"]},
                    "person_name":{"type":"BOOLEAN"},"chapter_name":{"type":"BOOLEAN"}}), &["text"]));
            if self.book.is_some() {
                let fields = json!({"query":{"type":"STRING"},"offset":{"type":"INTEGER"},"limit":{"type":"INTEGER"}});
                tools.push(spec("get_qt_names", "Read the current book's QT name entries.", fields.clone(), &[]));
                tools.push(spec("get_qt_viet_phrases", "Read the current book's VietPhrase entries.", fields, &[]));
            }
        }
        tools.retain(|tool| {
            tool["name"]
                .as_str()
                .is_some_and(|name| self.enabled.contains(name))
        });
        Value::Array(tools)
    }

    pub fn execute(&self, name: &str, args: &Value) -> Value {
        if self.enabled.contains(name) {
            if TRANSLATION_TOOLS.contains(&name)
                && (name == "qt_translate" || self.book.is_some())
                && let Some(translate) = &self.translation
            {
                return match translate(name, args) {
                    Ok(value) if !value.is_null() => value,
                    _ => json!({"error":"translation_unavailable"}),
                };
            }
            if BOOK_TOOLS.contains(&name)
                && let Some(book) = &self.book
            {
                return book.execute(name, args);
            }
            if LIBRARY_TOOLS.contains(&name)
                && let Some(library) = &self.library
            {
                return library(name, args)
                    .unwrap_or_else(|_| json!({"error":"library_unavailable"}));
            }
        }
        json!({"error":"tool_unavailable"})
    }

    pub fn local_book(&self, name: &str, args: &Value) -> Value {
        let tool = match name {
            "getInfo" => "get_book_info",
            "getTableOfContent" => "get_table_of_content",
            "getChapterContent" => "get_chapter_content",
            _ => return Value::Null,
        };
        match &self.book {
            Some(book) if self.enabled.contains(tool) => book.local_book(name, args),
            _ => Value::Null,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tool_access_requires_permission_and_context() {
        let enabled = ["get_book_info", "get_library"]
            .map(str::to_owned)
            .into_iter()
            .collect();
        let main = AiToolSet::new(None, enabled).with_library(|name, _| Ok(json!({"called":name})));
        let schemas = main.list();
        assert_eq!(schemas.as_array().unwrap().len(), 1);
        assert_eq!(schemas[0]["name"], "get_library");
        assert_eq!(
            main.execute("get_library", &Value::Null)["called"],
            "get_library"
        );
        assert_eq!(
            main.execute("get_categories", &Value::Null)["error"],
            "tool_unavailable"
        );
        assert_eq!(
            main.execute("get_book_info", &Value::Null)["error"],
            "tool_unavailable"
        );
        assert!(main.local_book("getInfo", &Value::Null).is_null());

        let book = ReaderAiTools::new(
            ReaderAiBook {
                info: json!({"id":"book"}),
                toc: vec![],
                current: None,
                percent: 0,
            },
            |_| panic!("disabled chapter reader must not run"),
        );
        let reader = AiToolSet::new(Some(book), ["get_book_info".into()].into_iter().collect());
        assert_eq!(reader.local_book("getInfo", &Value::Null)["id"], "book");
        assert!(
            reader
                .local_book("getChapterContent", &json!({"position":0}))
                .is_null()
        );
        assert_eq!(
            reader.execute("get_chapter_content", &json!({"position":0}))["error"],
            "tool_unavailable"
        );
    }
}
