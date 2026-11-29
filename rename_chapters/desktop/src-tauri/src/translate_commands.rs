use std::collections::BTreeMap;
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;

use novel_studio_core::translate::dichngay::{TranslateBatchConfig, TranslationHttpTransport};
use novel_studio_core::translate::name_set::{parse_name_set_text, serialize_name_set_text};
use novel_studio_core::translate::selection::{
    SelectionNameMapResult, SelectionSourceSegmentResult,
};
use novel_studio_core::translate::storage::{
    BookNameHistoryRow, ClearTranslationCacheOutcome, FreeTextTranslateResult, GlobalDictsState,
    NameSetState, NameSuggestResponse, TranslationCacheStats, TranslationStore, VpSetState,
};
use novel_studio_core::translate::text::normalize_vi_display_text;
use novel_studio_core::{CoreError, library, text_encoding};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Window};
use tauri_plugin_dialog::DialogExt;
use tempfile::NamedTempFile;

use crate::winhttp_transport::open_desktop_translate_transport;
use crate::workspace::Workspace;

pub const TRANSLATE_WORKSPACE_ENV: &str = "NOVEL_STUDIO_TRANSLATE_DIR";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranslatedChapterView {
    pub book_id: u32,
    pub chapter_index: usize,
    pub chapter_id: String,
    pub title_raw: String,
    pub title_translated: String,
    pub raw_text: String,
    pub translated_text: String,
    pub translation_mode: String,
    pub trans_sig: String,
    pub unit_count: usize,
    pub name_hit_count: usize,
    pub active_set: String,
    pub name_set_version: u32,
    pub cache_hit_count: usize,
    pub missing_count: usize,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SelectionMapRequest {
    pub book_id: u32,
    pub chapter_index: usize,
    pub selected_text: String,
    pub start_offset: isize,
    pub end_offset: isize,
    #[serde(default)]
    pub translation_mode: String,
    #[serde(default)]
    pub translated_text: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct NameSuggestRequest {
    pub source_text: String,
    pub book_id: Option<u32>,
    pub set_name: Option<String>,
    #[serde(default)]
    pub dict_type: String,
    #[serde(default)]
    pub scope: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateNameEntryRequest {
    pub book_id: Option<u32>,
    pub source: String,
    pub target: String,
    pub set_name: Option<String>,
    #[serde(default)]
    pub delete: bool,
    pub chapter_index: Option<usize>,
    pub origin: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SetNameSetsRequest {
    pub book_id: Option<u32>,
    pub sets: BTreeMap<String, BTreeMap<String, String>>,
    pub active_set: Option<String>,
    #[serde(default = "default_true")]
    pub bump_version: bool,
    pub origin: Option<String>,
    pub chapter_index: Option<usize>,
}

fn default_true() -> bool {
    true
}

pub fn translate_workspace_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Ok(custom) = std::env::var(TRANSLATE_WORKSPACE_ENV)
        && !custom.trim().is_empty()
    {
        return Ok(PathBuf::from(custom.trim()));
    }
    let base = crate::app_storage::root(app)?;
    Ok(base.join("translate-workspace"))
}

pub fn library_workspace_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Ok(custom) = std::env::var(TRANSLATE_WORKSPACE_ENV)
        && !custom.trim().is_empty()
    {
        return Ok(PathBuf::from(custom.trim()));
    }
    crate::app_storage::root(app)
}

fn book_key(book_id: Option<u32>) -> Option<String> {
    book_id.map(|id| format!("lib_{id}"))
}

fn chapter_key(book_id: u32, chapter_index: usize) -> String {
    format!("lib_{book_id}_ch_{chapter_index}")
}

fn reader_chapter_key(
    book_id: u32,
    index: usize,
    chapter: &crate::library_commands::ReaderChapter,
) -> String {
    let key = chapter_key(book_id, index);
    if chapter.unfiltered_text.is_some() {
        let digest =
            novel_studio_core::vbook::package::content_key(chapter.content.text.as_bytes());
        return format!("{key}_clean_{digest}");
    }
    key
}

async fn run_translate<T: Send + 'static>(
    app: AppHandle,
    action: impl FnOnce(TranslationStore, library::Library, Option<PathBuf>) -> Result<T, CoreError>
    + Send
    + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store_dir = translate_workspace_dir(&app)?;
        let lib_dir = library_workspace_dir(&app)?;
        let interpreter = app
            .state::<Mutex<Workspace>>()
            .lock()
            .ok()
            .and_then(|ws| ws.interpreter());
        action(
            TranslationStore::new(store_dir),
            library::Library::new(lib_dir),
            interpreter,
        )
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn get_translate_server_config(app: AppHandle) -> Result<TranslateBatchConfig, String> {
    run_translate(app, |store, _, _| store.get_server_config()).await
}

#[tauri::command]
pub async fn save_translate_server_config(
    app: AppHandle,
    config: TranslateBatchConfig,
) -> Result<TranslateBatchConfig, String> {
    run_translate(app, move |store, _, _| store.set_server_config(config)).await
}

#[tauri::command]
pub async fn get_reader_name_sets(
    app: AppHandle,
    book_id: Option<u32>,
) -> Result<NameSetState, String> {
    let bkey = book_key(book_id);
    run_translate(app, move |store, _, _| {
        store.get_name_set_state(bkey.as_deref())
    })
    .await
}

#[tauri::command]
pub async fn save_reader_name_sets(
    app: AppHandle,
    request: SetNameSetsRequest,
) -> Result<NameSetState, String> {
    let bkey = book_key(request.book_id);
    let ckey = request
        .book_id
        .zip(request.chapter_index)
        .map(|(b, c)| chapter_key(b, c));
    run_translate(app, move |store, _, _| {
        store.set_name_set_state(
            request.sets,
            request.active_set.as_deref(),
            request.bump_version,
            bkey.as_deref(),
            request.origin.as_deref(),
            ckey.as_deref(),
        )
    })
    .await
}

#[tauri::command]
pub async fn update_reader_name_entry(
    app: AppHandle,
    request: UpdateNameEntryRequest,
) -> Result<NameSetState, String> {
    let bkey = book_key(request.book_id);
    let ckey = request
        .book_id
        .zip(request.chapter_index)
        .map(|(b, c)| chapter_key(b, c));
    run_translate(app, move |store, _, _| {
        store.update_name_set_entry(
            &request.source,
            &request.target,
            request.set_name.as_deref(),
            request.delete,
            bkey.as_deref(),
            request.origin.as_deref(),
            ckey.as_deref(),
        )
    })
    .await
}

#[tauri::command]
pub async fn import_reader_name_set_text(
    app: AppHandle,
    book_id: Option<u32>,
    set_name: Option<String>,
    raw_text: String,
    replace: bool,
) -> Result<NameSetState, String> {
    let bkey = book_key(book_id);
    run_translate(app, move |store, _, _| {
        let parsed = parse_name_set_text(&raw_text);
        if parsed.is_empty() {
            return Err("Không tìm thấy dòng Tên_gốc=Tên_dịch hợp lệ nào.".into());
        }
        let current = store.get_name_set_state(bkey.as_deref())?;
        let mut sets = current.sets;
        let active = set_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&current.active_set)
            .to_owned();
        let target_map = sets.entry(active.clone()).or_default();
        if replace {
            *target_map = parsed;
        } else {
            for (k, v) in parsed {
                target_map.insert(k, v);
            }
        }
        store.set_name_set_state(
            sets,
            Some(&active),
            true,
            bkey.as_deref(),
            Some("reader_import"),
            None,
        )
    })
    .await
}

#[tauri::command]
pub async fn export_reader_name_set_text(
    app: AppHandle,
    book_id: Option<u32>,
    set_name: Option<String>,
) -> Result<String, String> {
    let bkey = book_key(book_id);
    run_translate(app, move |store, _, _| {
        let state = store.get_name_set_state(bkey.as_deref())?;
        let active = set_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&state.active_set);
        let entries = state.sets.get(active).cloned().unwrap_or_default();
        Ok(serialize_name_set_text(&entries))
    })
    .await
}

#[tauri::command]
pub async fn list_reader_name_history(
    app: AppHandle,
    book_id: u32,
    limit: Option<usize>,
) -> Result<Vec<BookNameHistoryRow>, String> {
    let bkey = format!("lib_{book_id}");
    run_translate(app, move |store, _, _| {
        store.list_book_name_history(&bkey, limit.unwrap_or(100))
    })
    .await
}

#[tauri::command]
pub async fn get_reader_book_vp_set(app: AppHandle, book_id: u32) -> Result<VpSetState, String> {
    let bkey = format!("lib_{book_id}");
    run_translate(app, move |store, _, _| store.get_book_vp_set(&bkey)).await
}

#[tauri::command]
pub async fn update_reader_book_vp_entry(
    app: AppHandle,
    book_id: u32,
    source: String,
    target: String,
    delete: bool,
) -> Result<VpSetState, String> {
    let bkey = format!("lib_{book_id}");
    run_translate(app, move |store, _, _| {
        store.update_book_vp_entry(&bkey, &source, &target, delete)
    })
    .await
}

#[tauri::command]
pub async fn get_reader_global_dicts(app: AppHandle) -> Result<GlobalDictsState, String> {
    run_translate(app, |store, _, _| store.get_global_dicts()).await
}

#[tauri::command]
pub async fn save_reader_global_dicts(
    app: AppHandle,
    name: Option<BTreeMap<String, String>>,
    vp: Option<BTreeMap<String, String>>,
) -> Result<GlobalDictsState, String> {
    run_translate(app, move |store, _, _| store.set_global_dicts(name, vp)).await
}

#[tauri::command]
pub async fn translate_library_chapter(
    app: AppHandle,
    book_id: u32,
    chapter_index: usize,
    translation_mode: Option<String>,
    force_reload: Option<bool>,
) -> Result<TranslatedChapterView, String> {
    let app_handle = app.clone();
    run_translate(app, move |store, library, interpreter| {
        let ch = crate::library_commands::read_chapter_for_reader(
            &app_handle,
            &library,
            interpreter.as_deref(),
            book_id,
            chapter_index,
        )?;
        let bkey = format!("lib_{book_id}");
        let ckey = reader_chapter_key(book_id, chapter_index, &ch);
        let ch = ch.content;
        let mode = translation_mode.as_deref().unwrap_or("server");
        let cfg = store.get_server_config()?;
        let mut transport = open_desktop_translate_transport(&cfg.server_url).ok();
        let transport_ref: Option<&mut dyn TranslationHttpTransport> = match transport {
            Some(ref mut t) => Some(t as &mut dyn TranslationHttpTransport),
            None => None,
        };

        let detail = store.translate_chapter_content(
            Some(&bkey),
            &ckey,
            &ch.text,
            mode,
            force_reload.unwrap_or(false),
            transport_ref,
        )?;

        let mut transport_title = open_desktop_translate_transport(&cfg.server_url).ok();
        let sig_opts = store.effective_signature_options_for_book(Some(&bkey), mode, None)?;
        let title_detail = novel_studio_core::translate::pipeline::translate_detailed(
            &ch.title,
            &sig_opts,
            &cfg,
            None,
            match transport_title {
                Some(ref mut t) => Some(t as &mut dyn TranslationHttpTransport),
                None => None,
            },
        );
        let title_vi = normalize_vi_display_text(&title_detail.translated);
        let title_translated = if title_vi.is_empty() {
            ch.title.clone()
        } else {
            title_vi
        };

        Ok(TranslatedChapterView {
            book_id,
            chapter_index,
            chapter_id: ckey,
            title_raw: ch.title,
            title_translated,
            raw_text: ch.text,
            translated_text: detail.translated,
            translation_mode: detail.mode,
            trans_sig: detail.trans_sig,
            unit_count: detail.unit_map.len(),
            name_hit_count: detail.name_map.hits.len(),
            active_set: detail.name_map.active_set,
            name_set_version: detail.name_map.version,
            cache_hit_count: detail.cache_hit_count,
            missing_count: detail.missing_count,
        })
    })
    .await
}

#[tauri::command]
pub async fn map_reader_selection_to_name(
    app: AppHandle,
    request: SelectionMapRequest,
) -> Result<SelectionNameMapResult, String> {
    let app_handle = app.clone();
    run_translate(app, move |store, library, interpreter| {
        let ch = crate::library_commands::read_chapter_for_reader(
            &app_handle,
            &library,
            interpreter.as_deref(),
            request.book_id,
            request.chapter_index,
        )?;
        let bkey = format!("lib_{}", request.book_id);
        let ckey = reader_chapter_key(request.book_id, request.chapter_index, &ch);
        let ch = ch.content;
        let mode = if request.translation_mode.trim().is_empty() {
            "server"
        } else {
            request.translation_mode.trim()
        };
        let translated_text = if !request.translated_text.trim().is_empty() {
            request.translated_text
        } else if let Some(cached) = store.get_chapter_translation_cache(&ckey, mode)? {
            cached.translated_text
        } else {
            String::new()
        };
        store.map_chapter_selection_to_name(
            Some(&bkey),
            &ckey,
            &ch.text,
            &translated_text,
            &request.selected_text,
            request.start_offset,
            request.end_offset,
            mode,
            Some(dich_ngay_readings()),
        )
    })
    .await
}

#[tauri::command]
pub async fn map_reader_selection_to_source(
    app: AppHandle,
    request: SelectionMapRequest,
) -> Result<SelectionSourceSegmentResult, String> {
    let app_handle = app.clone();
    run_translate(app, move |store, library, interpreter| {
        let ch = crate::library_commands::read_chapter_for_reader(
            &app_handle,
            &library,
            interpreter.as_deref(),
            request.book_id,
            request.chapter_index,
        )?;
        let ckey = reader_chapter_key(request.book_id, request.chapter_index, &ch);
        let ch = ch.content;
        let mode = if request.translation_mode.trim().is_empty() {
            "server"
        } else {
            request.translation_mode.trim()
        };
        let translated_text = if !request.translated_text.trim().is_empty() {
            request.translated_text
        } else if let Some(cached) = store.get_chapter_translation_cache(&ckey, mode)? {
            cached.translated_text
        } else {
            String::new()
        };
        store.map_chapter_selection_to_source(
            &ckey,
            &ch.text,
            &translated_text,
            &request.selected_text,
            request.start_offset,
            request.end_offset,
            mode,
        )
    })
    .await
}

#[tauri::command]
pub async fn suggest_reader_name(
    app: AppHandle,
    request: NameSuggestRequest,
) -> Result<NameSuggestResponse, String> {
    let bkey = book_key(request.book_id);
    run_translate(app, move |store, _, _| {
        let cfg = store.get_server_config()?;
        let mut transport = open_desktop_translate_transport(&cfg.server_url).ok();
        let transport_ref: Option<&mut dyn TranslationHttpTransport> = match transport {
            Some(ref mut t) => Some(t as &mut dyn TranslationHttpTransport),
            None => None,
        };
        store.build_name_suggestions(
            &request.source_text,
            bkey.as_deref(),
            request.set_name.as_deref(),
            &request.dict_type,
            &request.scope,
            None,
            transport_ref,
        )
    })
    .await
}

#[tauri::command]
pub async fn get_reader_translation_cache_stats(
    app: AppHandle,
) -> Result<TranslationCacheStats, String> {
    run_translate(app, |store, _, _| store.get_translation_cache_stats()).await
}

#[tauri::command]
pub async fn reload_reader_chapter_translation(
    app: AppHandle,
    book_id: u32,
    chapter_index: usize,
    translation_mode: Option<String>,
) -> Result<TranslatedChapterView, String> {
    translate_library_chapter(app, book_id, chapter_index, translation_mode, Some(true)).await
}

#[tauri::command]
pub async fn clear_reader_translation_cache(
    app: AppHandle,
) -> Result<ClearTranslationCacheOutcome, String> {
    run_translate(app, |store, _, _| store.clear_all_translated_cache()).await
}

#[derive(Debug, Clone, Deserialize)]
pub struct FreeTextTranslateRequest {
    pub text: String,
    #[serde(default)]
    pub translation_mode: String,
    #[serde(default)]
    pub target_lang: String,
    pub set_name: Option<String>,
    pub reader_book: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct LoadedTextFile {
    pub path: String,
    pub text: String,
    pub encoding: String,
}

fn reader_book_key(key: &str) -> String {
    if let Some(id) = key
        .strip_prefix("local:")
        .and_then(|id| id.parse::<u32>().ok())
    {
        format!("lib_{id}")
    } else {
        format!(
            "online_{}",
            novel_studio_core::vbook::package::content_key(key.as_bytes())
        )
    }
}

pub(crate) fn dich_ngay_readings() -> &'static std::collections::HashMap<String, String> {
    static READINGS: std::sync::OnceLock<std::collections::HashMap<String, String>> =
        std::sync::OnceLock::new();
    READINGS.get_or_init(|| {
        let pack = include_bytes!(concat!(env!("OUT_DIR"), "/dich-ngay-han-viet.json.gz"));
        let entries: std::collections::BTreeMap<String, String> =
            serde_json::from_reader(flate2::read::GzDecoder::new(pack.as_slice()))
                .expect("valid bundled Dịch Ngay Hán–Việt dictionary");
        entries
            .into_iter()
            .map(|(source, target)| (source.trim_start_matches('\u{feff}').to_owned(), target))
            .collect()
    })
}

#[tauri::command]
pub fn dich_ngay_name_suggestions(source: String) -> Vec<String> {
    use novel_studio_core::translate::text::{
        build_hanviet_from_map, build_incremental_hv_suggestions,
    };
    if source.len() > 512 {
        return Vec::new();
    }
    let readings = dich_ngay_readings();
    let reading = readings
        .get(source.trim())
        .cloned()
        .unwrap_or_else(|| build_hanviet_from_map(&source, readings));
    build_incremental_hv_suggestions(&source, &reading)
        .into_iter()
        .take(10)
        .map(|entry| entry.han_viet)
        .collect()
}

fn alignment_key(text: &str) -> String {
    text.split(|ch: char| !ch.is_alphanumeric() && !('\u{0300}'..='\u{036f}').contains(&ch))
        .filter(|word| !word.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn clauses(text: &[char]) -> Vec<std::ops::Range<usize>> {
    let mut result = Vec::new();
    let mut start = 0;
    let mut end = 0;
    for (index, ch) in text.iter().enumerate() {
        if "。！？!?；;，,：:\n".contains(*ch) {
            if end > start {
                result.push(start..end);
            }
            start = index + 1;
            end = start;
        } else if !ch.is_whitespace() {
            if start == end {
                start = index;
            }
            end = index + 1;
        }
    }
    if end > start {
        result.push(start..end);
    }
    result
}

type Selection = novel_studio_core::translate::quick::QuickSelection;

fn align_dich_ngay(
    source: &str,
    displayed: &str,
    selected: std::ops::Range<usize>,
    names: Option<&std::collections::BTreeMap<String, String>>,
) -> Option<Selection> {
    let source: Vec<char> = source.chars().collect();
    let shown: Vec<char> = displayed.chars().collect();
    let wanted = alignment_key(&shown.get(selected.clone())?.iter().collect::<String>());
    if wanted.is_empty() || wanted.len() > 400 {
        return None;
    }
    let src_clauses = clauses(&source);
    let vi_clauses = clauses(&shown);
    let paired = (src_clauses.len() == vi_clauses.len())
        .then(|| {
            vi_clauses
                .iter()
                .position(|range| range.start <= selected.start && range.end >= selected.end)
        })
        .flatten();
    let within = paired.map_or(0..source.len(), |index| src_clauses[index].clone());
    let match_range = |range: std::ops::Range<usize>| Selection {
        source_start: range.start,
        source_end: range.end,
        target_start: selected.start,
        target_end: selected.end,
    };
    let raw: String = source[within.clone()].iter().collect();
    if let Some(names) = names {
        // Prefer existing names of this book when their Vietnamese spelling matches.
        for (from, to) in names {
            if from.is_empty() || !raw.contains(from) || alignment_key(to) != wanted {
                continue;
            }
            if let Some((offset, _)) = raw.match_indices(from).next() {
                let start = within.start + raw[..offset].chars().count();
                return Some(match_range(start..start + from.chars().count()));
            }
        }
    }
    let readings = dich_ngay_readings();
    let candidates = within.start..within.end.min(within.start + 600);
    let mut matched = Vec::new();
    for start in candidates {
        let mut spelling = String::new();
        for (offset, ch) in source[start..within.end].iter().take(12).enumerate() {
            let mut encoded = [0u8; 4];
            let key: &str = ch.encode_utf8(&mut encoded);
            let Some(syllable) = readings.get(key) else {
                break;
            };
            if offset > 0 {
                spelling.push(' ');
            }
            spelling.push_str(syllable);
            let key = alignment_key(&spelling);
            if wanted == key {
                matched.push(start..start + offset + 1);
                break;
            }
            if !wanted
                .strip_prefix(&key)
                .is_some_and(|tail| tail.starts_with(' '))
            {
                break;
            }
        }
    }
    if let Some(range) = matched.into_iter().min_by_key(|range| {
        let target_clause = paired.map_or(0..shown.len(), |index| vi_clauses[index].clone());
        ((range.start - within.start) * target_clause.len())
            .abs_diff((selected.start - target_clause.start) * within.len())
    }) {
        return Some(match_range(range));
    }

    let paired = paired?;
    let target = &vi_clauses[paired];
    if within.len() <= 80
        && selected.len() * 5 >= target.len() * 3
        && source[within.clone()]
            .iter()
            .any(|ch| novel_studio_core::translate::text::is_cjk_char(*ch))
    {
        return Some(match_range(within));
    }
    None
}

#[tauri::command]
pub async fn dich_ngay_selection_match(
    app: AppHandle,
    paragraph: String,
    displayed: String,
    start: usize,
    end: usize,
    book: String,
) -> Result<Option<Selection>, String> {
    if paragraph.len() > 24_000 || displayed.len() > 48_000 || end <= start {
        return Ok(None);
    }
    run_translate(app, move |store, _, _| {
        let book = (!book.is_empty()).then(|| reader_book_key(&book));
        use novel_studio_core::translate::selection::tm_beta_predict_name_source;
        let mut names = store.get_global_dicts()?.name;
        let state = store.get_name_set_state(book.as_deref())?;
        if let Some(book_names) = state.sets.get(&state.active_set) {
            names.extend(book_names.clone());
        }
        let map = dich_ngay_readings();
        let predicted =
            tm_beta_predict_name_source(&paragraph, &displayed, start, end, Some(map), &names);
        if predicted.refined
            && predicted.method != "punctuation"
            && !predicted.source.trim().is_empty()
            && predicted.source.chars().count() <= 80
        {
            return Ok(Some(Selection {
                source_start: predicted.raw_start,
                source_end: predicted.raw_end,
                target_start: predicted.target_start,
                target_end: predicted.target_end,
            }));
        }
        Ok(align_dich_ngay(
            &paragraph,
            &displayed,
            start..end,
            Some(&names),
        ))
    })
    .await
}

#[tauri::command]
pub async fn edit_reader_dich_ngay_name(
    app: AppHandle,
    source: String,
    target: String,
    book: Option<String>,
) -> Result<(), String> {
    if source.trim().is_empty()
        || source.chars().count() > 80
        || target.trim().is_empty()
        || target.len() > 1024
    {
        return Err("Tên gốc hoặc tên dịch không hợp lệ.".into());
    }
    run_translate(app, move |store, _, _| {
        let book = book.as_deref().map(reader_book_key);
        if let Some(book) = book.as_deref() {
            store.update_name_set_entry(
                &source,
                &target,
                None,
                false,
                Some(book),
                Some("reader_selection"),
                None,
            )?;
        } else {
            store.set_global_name(&source, &target)?;
        }
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn translate_free_text(
    app: AppHandle,
    request: FreeTextTranslateRequest,
    session: Option<String>,
) -> Result<FreeTextTranslateResult, String> {
    let session = session
        .as_deref()
        .map(|id| crate::offline_asr::get_session(&app, id))
        .transpose()?;
    run_translate(app, move |store, _, _| {
        let cfg = store.get_server_config()?;
        let mut scoped = session
            .clone()
            .map(crate::caption_translation::CaptionTranslationTransport);
        let mut normal = if scoped.is_none() {
            open_desktop_translate_transport(&cfg.server_url).ok()
        } else {
            None
        };
        let transport_ref = scoped
            .as_mut()
            .map(|transport| transport as &mut dyn TranslationHttpTransport)
            .or_else(|| {
                normal
                    .as_mut()
                    .map(|transport| transport as &mut dyn TranslationHttpTransport)
            });
        let book = request
            .reader_book
            .as_deref()
            .filter(|key| !key.is_empty())
            .map(reader_book_key);
        let mut result = store.translate_scoped_text(
            &request.text,
            &request.translation_mode,
            &request.target_lang,
            request.set_name.as_deref(),
            book.as_deref(),
            transport_ref,
        )?;
        if session.is_some_and(|flag| flag.load(std::sync::atomic::Ordering::Acquire)) {
            return Err(crate::caption_translation::STOPPED.into());
        }
        if request.translation_mode == "server" && result.target_lang == "vi" {
            const DIVIDER: &str = "<!--NOVEL-STUDIO-TEXT-->";
            result.translated_text = result
                .translated_text
                .split(DIVIDER)
                .map(normalize_vi_display_text)
                .collect::<Vec<_>>()
                .join(DIVIDER);
        }
        Ok(result)
    })
    .await
}

#[tauri::command]
pub async fn pick_and_read_translate_text_file(
    window: Window,
) -> Result<Option<LoadedTextFile>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn tệp văn bản cần dịch")
            .add_filter("Tệp văn bản", &["txt", "md", "log"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|err| err.to_string())?;
        let (text, encoding) = text_encoding::read_text_file_auto(&path, 10 * 1024 * 1024)
            .map_err(|err| err.to_string())?;
        Ok(Some(LoadedTextFile {
            path: path.display().to_string(),
            text,
            encoding,
        }))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn export_translated_text_file(
    window: Window,
    text: String,
    default_name: Option<String>,
    subtitle: Option<crate::vbook_commands::SubtitleBookContext>,
) -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (title, label, extension, suggested) = if subtitle.is_some() {
            if text.len() > 16 * 1024 * 1024 || !text.starts_with("WEBVTT\n") {
                return Err("Tệp phụ đề WebVTT không hợp lệ.".into());
            }
            ("Xuất phụ đề", "Phụ đề WebVTT", "vtt", "phu-de.vtt")
        } else {
            if text.starts_with("WEBVTT\n") {
                return Err("Hãy xuất phụ đề từ trình xem video.".into());
            }
            ("Xuất kết quả dịch", "Tệp văn bản TXT", "txt", "ket-qua-dich.txt")
        };
        let file_name = default_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(suggested)
            .to_owned();
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title(title)
            .set_file_name(&file_name)
            .add_filter(label, &[extension])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|err| err.to_string())?;
        let parent = path
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| std::path::Path::new("."));
        let mut tmp = NamedTempFile::new_in(parent).map_err(|err| err.to_string())?;
        tmp.write_all(text.as_bytes())
            .map_err(|err| err.to_string())?;
        tmp.as_file().sync_all().map_err(|err| err.to_string())?;
        if let Some(book) = subtitle {
            let app = window.app_handle();
            crate::reader_access::record(
                app, crate::reader_access::Allowance::Subtitle, &book.extension, &book.chapter_url,
                crate::reader_access::is_vip(app),
            )?;
        }
        tmp.persist(&path).map_err(|err| err.error.to_string())?;
        Ok(Some(path.display().to_string()))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;
    use std::thread;

    #[test]
    fn desktop_translate_transport_roundtrips_dichngay_json_over_loopback() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();

        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut reader = BufReader::new(&mut stream);
            let mut content_len = 0usize;
            loop {
                let mut line = String::new();
                reader.read_line(&mut line).unwrap();
                let t = line.trim();
                if t.is_empty() {
                    break;
                }
                if let Some((k, v)) = t.split_once(':')
                    && k.trim().eq_ignore_ascii_case("content-length")
                {
                    content_len = v.trim().parse().unwrap_or(0);
                }
            }
            let mut body = vec![0u8; content_len];
            reader.read_exact(&mut body).unwrap();
            let body_str = String::from_utf8(body).unwrap();
            assert!(body_str.contains("__TM_NAME_0__"));

            let resp_body = r#"{"data":{"content":"[\"__TM_NAME_0__ nhìn bầu trời.\"]"}}"#;
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                resp_body.len(),
                resp_body
            );
            stream.write_all(resp.as_bytes()).unwrap();
            stream.flush().unwrap();
        });

        let mock_url = format!("http://{addr}/translate/text");
        let mut transport = open_desktop_translate_transport(&mock_url).unwrap();
        let dir = tempfile::tempdir().unwrap();
        let store = TranslationStore::new(dir.path());
        store
            .update_name_set_entry("萧炎", "Tiêu Viêm", None, false, Some("lib_1"), None, None)
            .unwrap();

        let detail = store
            .translate_chapter_content(
                Some("lib_1"),
                "lib_1_ch_0",
                "萧炎望向天空。",
                "server",
                false,
                Some(&mut transport),
            )
            .unwrap();
        assert_eq!(detail.translated, "Tiêu Viêm nhìn bầu trời.");
        assert_eq!(detail.unit_map.len(), 1);
        server.join().unwrap();
    }
}
