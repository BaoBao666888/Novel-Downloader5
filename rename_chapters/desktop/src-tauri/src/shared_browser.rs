use std::fs::{self, File};
use std::io::{BufReader, ErrorKind};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use novel_studio_core::upload::html::percent_encode_component;
use serde::{Deserialize, Serialize};
use tauri::webview::{Cookie, NewWindowResponse, PageLoadEvent, WebviewBuilder};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Rect, Url, WebviewUrl};
use tempfile::NamedTempFile;

#[cfg(windows)]
#[path = "shared_browser_context.rs"]
mod browser_context;

const DEFAULT_HOME_URL: &str = "https://www.google.com/";
const MAX_OPEN_TABS: usize = 8;
const MAX_HISTORY_ENTRIES: usize = 500;
const MAX_BOOKMARKS: usize = 300;
const MAX_RECENT_SEARCHES: usize = 50;
const TAB_LABEL_PREFIX: &str = "shared-browser-";

const BLOCKED_AD_HOSTS: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "google-analytics.com",
    "googletagmanager.com",
    "adnxs.com",
    "taboola.com",
    "outbrain.com",
    "scorecardresearch.com",
    "criteo.com",
    "adsrvr.org",
];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BrowserBookmark {
    pub id: String,
    pub title: String,
    pub url: String,
    pub created_at_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BrowserHistoryEntry {
    pub title: String,
    pub url: String,
    pub visited_at_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct SavedTabEntry {
    pub title: String,
    pub url: String,
    pub zoom: f64,
    #[serde(default)]
    pub mobile: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrowserTabInfo {
    pub id: u64,
    pub label: String,
    pub title: String,
    pub url: String,
    pub zoom: f64,
    pub mobile: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct SharedBrowserSnapshot {
    pub tabs: Vec<BrowserTabInfo>,
    pub active_tab_id: Option<u64>,
    pub bookmarks: Vec<BrowserBookmark>,
    pub history: Vec<BrowserHistoryEntry>,
    pub recent_searches: Vec<String>,
    pub saved_tabs: Vec<SavedTabEntry>,
    pub search_engine: String,
    pub block_ads: bool,
    pub online_suggestions: bool,
}

fn default_search_engine() -> String {
    "google".to_owned()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Serialize, Deserialize)]
struct PersistedBrowserState {
    #[serde(default)]
    bookmarks: Vec<BrowserBookmark>,
    #[serde(default)]
    history: Vec<BrowserHistoryEntry>,
    #[serde(default)]
    recent_searches: Vec<String>,
    #[serde(default)]
    saved_tabs: Vec<SavedTabEntry>,
    #[serde(default = "default_search_engine")]
    search_engine: String,
    #[serde(default = "default_true")]
    block_ads: bool,
    #[serde(default)]
    online_suggestions: bool,
}

impl Default for PersistedBrowserState {
    fn default() -> Self {
        Self {
            bookmarks: Vec::new(),
            history: Vec::new(),
            recent_searches: Vec::new(),
            saved_tabs: Vec::new(),
            search_engine: default_search_engine(),
            block_ads: true,
            online_suggestions: false,
        }
    }
}

pub struct SharedBrowserState {
    next_id: AtomicU64,
    block_ads_cached: std::sync::atomic::AtomicBool,
    io_lock: Mutex<()>,
    tab_creation: Mutex<()>,
    cookies: Mutex<()>,
    user_agent: std::sync::OnceLock<String>,
    cookie_targets: Mutex<std::collections::BTreeMap<String, Url>>,
    checkpoint_pending: std::sync::atomic::AtomicBool,
    #[cfg(windows)]
    closing: std::sync::atomic::AtomicU8,
    viewport: Mutex<BrowserViewport>,
    tabs: Mutex<TabRegistry>,
}

#[derive(Clone, Copy, Deserialize, PartialEq)]
pub struct BrowserBounds {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
    #[serde(default, rename = "rightRadius")]
    right_radius: f64,
}

#[derive(Default)]
struct BrowserViewport {
    bounds: Option<BrowserBounds>,
    visible_label: Option<String>,
    position: Option<BrowserBounds>,
    occlusions: Vec<BrowserBounds>,
}

#[derive(Default)]
struct TabRegistry {
    active_tab_id: Option<u64>,
    tabs: Vec<BrowserTabInfo>,
}

impl TabRegistry {
    fn clone_snapshot_parts(&self) -> (Vec<BrowserTabInfo>, Option<u64>) {
        (self.tabs.clone(), self.active_tab_id)
    }

    fn saved_entries(&self) -> Vec<SavedTabEntry> {
        self.tabs
            .iter()
            .filter_map(|tab| {
                let url = Url::parse(&tab.url).ok()?;
                should_record_history(&url).then(|| SavedTabEntry {
                    title: tab.title.clone(),
                    url: history_url_without_fragment(&url),
                    zoom: tab.zoom,
                    mobile: tab.mobile,
                })
            })
            .take(MAX_OPEN_TABS)
            .collect()
    }
}

impl Default for SharedBrowserState {
    fn default() -> Self {
        Self {
            next_id: AtomicU64::new(1),
            block_ads_cached: std::sync::atomic::AtomicBool::new(true),
            io_lock: Mutex::new(()),
            tab_creation: Mutex::new(()),
            cookies: Mutex::new(()),
            user_agent: std::sync::OnceLock::new(),
            cookie_targets: Mutex::default(),
            checkpoint_pending: std::sync::atomic::AtomicBool::new(false),
            #[cfg(windows)]
            closing: std::sync::atomic::AtomicU8::new(0),
            viewport: Mutex::default(),
            tabs: Mutex::new(TabRegistry::default()),
        }
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
        .unwrap_or(0)
}

pub fn normalize_search_engine(engine: &str) -> &'static str {
    match engine.trim().to_ascii_lowercase().as_str() {
        "bing" => "bing",
        "baidu" => "baidu",
        _ => "google",
    }
}

pub fn build_search_url(engine: &str, query: &str) -> String {
    let encoded = percent_encode_component(query.trim());
    match normalize_search_engine(engine) {
        "bing" => {
            if encoded.is_empty() {
                "https://www.bing.com/".to_owned()
            } else {
                format!("https://www.bing.com/search?q={encoded}")
            }
        }
        "baidu" => {
            if encoded.is_empty() {
                "https://www.baidu.com/".to_owned()
            } else {
                format!("https://www.baidu.com/s?wd={encoded}")
            }
        }
        _ => {
            if encoded.is_empty() {
                DEFAULT_HOME_URL.to_owned()
            } else {
                format!("https://www.google.com/search?q={encoded}")
            }
        }
    }
}

pub fn is_blocked_ad_host(host: &str) -> bool {
    let lower = host.trim().trim_end_matches('.').to_ascii_lowercase();
    BLOCKED_AD_HOSTS
        .iter()
        .any(|blocked| lower == *blocked || lower.ends_with(&format!(".{blocked}")))
}

pub fn is_allowed_web_url(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
        && url.username().is_empty()
        && url.password().is_none()
        && url.host_str().is_some_and(|host| {
            !matches!(
                host.trim_end_matches('.'),
                "ipc.localhost" | "tauri.localhost" | "asset.localhost"
            )
        })
}

pub fn parse_web_url(raw: &str) -> Result<Url, String> {
    let trimmed = raw.trim();
    if trimmed.len() > 8192 {
        return Err("Địa chỉ web quá dài.".into());
    }
    let candidate = if trimmed.is_empty() {
        DEFAULT_HOME_URL.to_owned()
    } else if !trimmed.contains("://")
        && !trimmed.starts_with("javascript:")
        && !trimmed.starts_with("data:")
        && !trimmed.starts_with("about:")
        && !trimmed.starts_with("file:")
        && !trimmed.starts_with("tauri:")
        && trimmed.contains('.')
    {
        format!("https://{trimmed}")
    } else {
        trimmed.to_owned()
    };
    let parsed = Url::parse(&candidate)
        .map_err(|_| "Địa chỉ web không hợp lệ. Hãy nhập URL http:// hoặc https://.".to_owned())?;
    if !is_allowed_web_url(&parsed) {
        return Err("Trình duyệt chỉ mở liên kết HTTP/HTTPS an toàn.".to_owned());
    }
    Ok(parsed)
}

pub fn resolve_address_or_search(raw: &str, engine: &str) -> Result<(Url, Option<String>), String> {
    let trimmed = raw.trim();
    if trimmed.len() > 8192 {
        return Err("Nội dung nhập quá dài.".into());
    }
    if trimmed.is_empty() {
        return Ok((
            Url::parse(&build_search_url(engine, "")).map_err(|err| err.to_string())?,
            None,
        ));
    }
    let lower = trimmed.to_ascii_lowercase();
    let has_forbidden_scheme = lower.starts_with("javascript:")
        || lower.starts_with("data:")
        || lower.starts_with("about:")
        || lower.starts_with("file:")
        || lower.starts_with("tauri:");
    if !has_forbidden_scheme
        && !trimmed.contains("://")
        && (trimmed.contains(' ') || !trimmed.contains('.'))
    {
        let search_url = build_search_url(engine, trimmed);
        let parsed = Url::parse(&search_url).map_err(|err| err.to_string())?;
        return Ok((parsed, Some(trimmed.to_owned())));
    }
    Ok((parse_web_url(trimmed)?, None))
}

pub fn should_record_history(url: &Url) -> bool {
    if !is_allowed_web_url(url) {
        return false;
    }
    let sensitive = url.path().split('/').any(|seg| {
        matches!(
            seg.to_ascii_lowercase().as_str(),
            "login" | "logout" | "signin" | "oauth" | "authorize" | "callback"
        )
    });
    !sensitive
        && !url.query_pairs().any(|(key, _)| {
            matches!(
                key.to_ascii_lowercase().as_str(),
                "access_token"
                    | "id_token"
                    | "refresh_token"
                    | "oauth_token"
                    | "api_key"
                    | "client_secret"
            )
        })
}

fn history_url_without_fragment(url: &Url) -> String {
    let mut clean = url.clone();
    clean.set_fragment(None);
    clean.to_string()
}

pub fn google_translate_url(raw_url: &str) -> Result<String, String> {
    let parsed = parse_web_url(raw_url)?;
    let encoded = percent_encode_component(parsed.as_str());
    Ok(format!(
        "https://translate.google.com/translate?sl=auto&tl=vi&hl=vi&u={encoded}"
    ))
}

pub fn shared_browser_root(app: &AppHandle) -> Result<PathBuf, String> {
    crate::app_storage::root(app).map(|dir| dir.join("shared-browser"))
}

pub fn shared_browser_webview_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = shared_browser_root(app)?.join("webview");
    fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
    Ok(dir)
}

fn state_file_path(root: &Path) -> PathBuf {
    root.join("state.json")
}

fn load_persisted_from(root: &Path) -> Result<PersistedBrowserState, String> {
    match File::open(state_file_path(root)) {
        Ok(file) => serde_json::from_reader(BufReader::new(file)).map_err(|err| err.to_string()),
        Err(err) if err.kind() == ErrorKind::NotFound => Ok(PersistedBrowserState::default()),
        Err(err) => Err(err.to_string()),
    }
}

fn save_persisted_to(root: &Path, data: &PersistedBrowserState) -> Result<(), String> {
    fs::create_dir_all(root).map_err(|err| err.to_string())?;
    let mut tmp = NamedTempFile::new_in(root).map_err(|err| err.to_string())?;
    serde_json::to_writer_pretty(tmp.as_file_mut(), data).map_err(|err| err.to_string())?;
    tmp.as_file().sync_all().map_err(|err| err.to_string())?;
    tmp.persist(state_file_path(root))
        .map_err(|err| err.error.to_string())?;
    Ok(())
}

fn record_history_in(root: &Path, title: &str, url: &Url) -> Result<(), String> {
    if !should_record_history(url) {
        return Ok(());
    }
    let url_str = history_url_without_fragment(url);
    let mut data = load_persisted_from(root)?;
    let now = now_ms();
    let cleaned_title = title.trim();
    let final_title = if cleaned_title.is_empty() {
        url_str.clone()
    } else {
        cleaned_title.chars().take(180).collect()
    };
    if let Some(last) = data.history.first_mut()
        && last.url == url_str
    {
        last.visited_at_ms = now;
        if !cleaned_title.is_empty() {
            last.title = final_title;
        }
    } else {
        data.history.insert(
            0,
            BrowserHistoryEntry {
                title: final_title,
                url: url_str,
                visited_at_ms: now,
            },
        );
        if data.history.len() > MAX_HISTORY_ENTRIES {
            data.history.truncate(MAX_HISTORY_ENTRIES);
        }
    }
    save_persisted_to(root, &data)
}

const SEARCH_HISTORY_CHANGED: &str = "shared-search-history-changed";

fn search_history_term(query: &str) -> String {
    query.trim().chars().take(180).collect()
}

fn record_search_in(root: &Path, query: &str) -> Result<Vec<String>, String> {
    let term = search_history_term(query);
    let mut data = load_persisted_from(root)?;
    if !term.is_empty() && !term.chars().any(char::is_control) {
        let key = term.to_lowercase();
        data.recent_searches
            .retain(|item| item.to_lowercase() != key);
        data.recent_searches.insert(0, term);
        data.recent_searches.truncate(MAX_RECENT_SEARCHES);
        save_persisted_to(root, &data)?;
    }
    Ok(data.recent_searches)
}

fn delete_search_in(root: &Path, query: &str) -> Result<Vec<String>, String> {
    let key = search_history_term(query).to_lowercase();
    let mut data = load_persisted_from(root)?;
    data.recent_searches
        .retain(|item| item.to_lowercase() != key);
    save_persisted_to(root, &data)?;
    Ok(data.recent_searches)
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum SearchHistoryEdit {
    Record { query: String },
    Delete { query: String },
}

fn update_search_history(
    app: &AppHandle,
    edit: Option<SearchHistoryEdit>,
) -> Result<Vec<String>, String> {
    let state = app.state::<SharedBrowserState>();
    let _guard = state
        .io_lock
        .lock()
        .map_err(|_| "Kho trình duyệt đang bận.")?;
    let root = shared_browser_root(app)?;
    let list = match &edit {
        Some(SearchHistoryEdit::Record { query }) => record_search_in(&root, query)?,
        Some(SearchHistoryEdit::Delete { query }) => delete_search_in(&root, query)?,
        None => load_persisted_from(&root)?.recent_searches,
    };
    if edit.is_some() {
        let _ = app.emit(SEARCH_HISTORY_CHANGED, &list);
    }
    Ok(list)
}

#[tauri::command]
pub async fn shared_search_history(
    app: AppHandle,
    edit: Option<SearchHistoryEdit>,
) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || update_search_history(&app, edit))
        .await
        .map_err(|err| err.to_string())?
}

fn add_bookmark_in(root: &Path, title: &str, url: &str) -> Result<PersistedBrowserState, String> {
    let mut data = load_persisted_from(root)?;
    let parsed = parse_web_url(url)?;
    let norm_url = parsed.to_string();
    let final_title = {
        let trimmed = title.trim();
        if trimmed.is_empty() {
            parsed.host_str().unwrap_or(&norm_url).to_owned()
        } else {
            trimmed.chars().take(160).collect()
        }
    };
    if let Some(existing) = data.bookmarks.iter_mut().find(|b| b.url == norm_url) {
        existing.title = final_title;
    } else {
        if data.bookmarks.len() >= MAX_BOOKMARKS {
            data.bookmarks.pop();
        }
        let stamp = now_ms();
        data.bookmarks.insert(
            0,
            BrowserBookmark {
                id: format!("bm-{stamp}-{}", data.bookmarks.len()),
                title: final_title,
                url: norm_url,
                created_at_ms: stamp,
            },
        );
    }
    save_persisted_to(root, &data)?;
    Ok(data)
}

fn remove_bookmark_in(root: &Path, id: &str) -> Result<PersistedBrowserState, String> {
    let mut data = load_persisted_from(root)?;
    data.bookmarks.retain(|b| b.id != id);
    save_persisted_to(root, &data)?;
    Ok(data)
}

fn delete_history_entry_in(
    root: &Path,
    url: &str,
    timestamp: Option<u64>,
) -> Result<PersistedBrowserState, String> {
    let mut data = load_persisted_from(root)?;
    data.history.retain(|entry| {
        entry.url != url || timestamp.is_some_and(|stamp| entry.visited_at_ms != stamp)
    });
    save_persisted_to(root, &data)?;
    Ok(data)
}

fn clear_history_in(root: &Path) -> Result<PersistedBrowserState, String> {
    let mut data = load_persisted_from(root)?;
    data.history.clear();
    save_persisted_to(root, &data)?;
    Ok(data)
}

fn clear_searches_in(root: &Path) -> Result<PersistedBrowserState, String> {
    let mut data = load_persisted_from(root)?;
    data.recent_searches.clear();
    save_persisted_to(root, &data)?;
    Ok(data)
}

fn sync_saved_tabs_for_app(app: &AppHandle) {
    let saved = {
        let state = app.state::<SharedBrowserState>();
        let Ok(reg) = state.tabs.lock() else {
            return;
        };
        reg.saved_entries()
    };
    let state = app.state::<SharedBrowserState>();
    let Ok(_guard) = state.io_lock.lock() else {
        return;
    };
    if let Ok(root) = shared_browser_root(app)
        && let Ok(mut data) = load_persisted_from(&root)
    {
        data.saved_tabs = saved;
        let _ = save_persisted_to(&root, &data);
    }
}

fn build_snapshot(app: &AppHandle) -> Result<SharedBrowserSnapshot, String> {
    let state = app.state::<SharedBrowserState>();
    let tabs_snapshot = state
        .tabs
        .lock()
        .map_err(|_| "Trạng thái trình duyệt đang bận.")?
        .clone_snapshot_parts();
    let persisted = {
        let _guard = state
            .io_lock
            .lock()
            .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
        load_persisted_from(&shared_browser_root(app)?)?
    };
    state
        .block_ads_cached
        .store(persisted.block_ads, Ordering::Relaxed);
    Ok(SharedBrowserSnapshot {
        tabs: tabs_snapshot.0,
        active_tab_id: tabs_snapshot.1,
        bookmarks: persisted.bookmarks,
        history: persisted.history,
        recent_searches: persisted.recent_searches,
        saved_tabs: persisted.saved_tabs,
        search_engine: persisted.search_engine,
        block_ads: persisted.block_ads,
        online_suggestions: persisted.online_suggestions,
    })
}

fn record_history_for_app(app: &AppHandle, title: &str, url: &Url) {
    let state = app.state::<SharedBrowserState>();
    let Ok(_guard) = state.io_lock.lock() else {
        return;
    };
    if let Ok(root) = shared_browser_root(app) {
        let _ = record_history_in(&root, title, url);
    }
}

fn current_search_engine(app: &AppHandle) -> String {
    let state = app.state::<SharedBrowserState>();
    let Ok(_guard) = state.io_lock.lock() else {
        return default_search_engine();
    };
    shared_browser_root(app)
        .and_then(|root| load_persisted_from(&root))
        .map(|data| data.search_engine)
        .unwrap_or_else(|_| default_search_engine())
}

#[cfg(windows)]
fn clip_viewport(
    view: &tauri::Webview,
    bounds: BrowserBounds,
    excluded: Vec<BrowserBounds>,
) -> Result<(), String> {
    use windows_sys::Win32::{
        Foundation::RECT,
        Graphics::Gdi::{
            CombineRgn, CreateRectRgn, CreateRoundRectRgn, DeleteObject, RGN_DIFF, RGN_OR,
            SetWindowRgn,
        },
        UI::WindowsAndMessaging::GetClientRect,
    };

    let scale = view
        .window()
        .scale_factor()
        .map_err(|err| err.to_string())?;
    view.with_webview(move |platform| unsafe {
        let mut parent = Default::default();
        if platform.controller().ParentWindow(&mut parent).is_err() || parent.0.is_null() {
            return;
        }
        if excluded.is_empty() {
            SetWindowRgn(parent.0, std::ptr::null_mut(), 1);
            return;
        }
        let mut client: RECT = std::mem::zeroed();
        if GetClientRect(parent.0, &mut client) == 0 {
            return;
        }
        let region = CreateRectRgn(0, 0, client.right, client.bottom);
        if region.is_null() {
            return;
        }
        for rect in excluded {
            let left = ((rect.x - bounds.x) * scale).floor() as i32;
            let top = ((rect.y - bounds.y) * scale).floor() as i32;
            let right = ((rect.x + rect.width - bounds.x) * scale).ceil() as i32;
            let bottom = ((rect.y + rect.height - bounds.y) * scale).ceil() as i32;
            let radius = (rect
                .right_radius
                .clamp(0.0, rect.width.min(rect.height) / 2.0)
                * scale)
                .round() as i32;
            let hole = if radius > 0 {
                // The label merges into the square rail at its left edge.
                let rounded = CreateRoundRectRgn(left, top, right, bottom, radius * 2, radius * 2);
                let leading = CreateRectRgn(left, top, (left + radius).min(right), bottom);
                if !rounded.is_null() && !leading.is_null() {
                    CombineRgn(rounded, rounded, leading, RGN_OR);
                }
                if !leading.is_null() {
                    DeleteObject(leading);
                }
                rounded
            } else {
                CreateRectRgn(left, top, right, bottom)
            };
            if !hole.is_null() {
                CombineRgn(region, region, hole, RGN_DIFF);
                DeleteObject(hole);
            }
        }
        // Windows owns the region after successful assignment.
        if SetWindowRgn(parent.0, region, 1) == 0 {
            DeleteObject(region);
        }
    })
    .map_err(|err| err.to_string())
}

fn update_viewport(app: &AppHandle, viewport: &mut BrowserViewport) -> Result<(), String> {
    let state = app.state::<SharedBrowserState>();
    let active_label = {
        let tabs = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.")?;
        tabs.tabs
            .iter()
            .find(|tab| Some(tab.id) == tabs.active_tab_id)
            .map(|tab| tab.label.clone())
    };
    let current = viewport.bounds.zip(active_label);
    if let Some(previous) = viewport.visible_label.as_deref()
        && current.as_ref().is_none_or(|(_, label)| label != previous)
    {
        if let Some(view) = app.get_webview(previous) {
            view.hide().map_err(|err| err.to_string())?;
        }
        viewport.visible_label = None;
    }
    if let Some((bounds, label)) = current
        && let Some(view) = app.get_webview(&label)
    {
        if viewport.position != Some(bounds) || viewport.visible_label.as_deref() != Some(&label) {
            view.set_bounds(Rect {
                position: LogicalPosition::new(bounds.x, bounds.y).into(),
                size: LogicalSize::new(bounds.width, bounds.height).into(),
            })
            .map_err(|err| err.to_string())?;
            viewport.position = Some(bounds);
        }
        #[cfg(windows)]
        clip_viewport(&view, bounds, viewport.occlusions.clone())?;
        if viewport.visible_label.as_deref() != Some(&label) {
            view.show().map_err(|err| err.to_string())?;
            viewport.visible_label = Some(label);
        }
    }
    Ok(())
}

fn present_active_tab(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<SharedBrowserState>();
    let mut viewport = state.viewport.lock().map_err(|_| "Trình duyệt đang bận.")?;
    update_viewport(app, &mut viewport)
}

#[tauri::command]
pub async fn shared_browser_set_viewport(
    app: AppHandle,
    bounds: Option<BrowserBounds>,
    occlusions: Option<Vec<BrowserBounds>>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<SharedBrowserState>();
        let mut viewport = state.viewport.lock().map_err(|_| "Trình duyệt đang bận.")?;
        viewport.bounds = bounds.filter(|b| {
            [b.x, b.y, b.width, b.height]
                .into_iter()
                .all(f64::is_finite)
                && b.x >= 0.0
                && b.y >= 0.0
                && b.width >= 1.0
                && b.height >= 1.0
        });
        viewport.occlusions = occlusions
            .unwrap_or_default()
            .into_iter()
            .take(4)
            .filter(|b| {
                [b.x, b.y, b.width, b.height, b.right_radius]
                    .into_iter()
                    .all(f64::is_finite)
                    && b.width > 0.0
                    && b.height > 0.0
            })
            .collect();
        update_viewport(&app, &mut viewport)
    })
    .await
    .map_err(|err| err.to_string())?
}

pub fn show_in_shared_browser(
    app: &AppHandle,
    url: &str,
    title: Option<&str>,
    new_tab: bool,
) -> Result<SharedBrowserSnapshot, String> {
    let snapshot = open_in_shared_browser(app, url, title, new_tab)?;
    let _ = app.emit_to("main", "shared-browser-show", ());
    Ok(snapshot)
}

fn notify_tabs(app: &AppHandle) {
    let _ = app.emit_to("main", "shared-browser-tabs-changed", ());
}

fn update_tab_page(app: &AppHandle, id: u64, url: Option<&Url>, title: Option<&str>) {
    if let Some(url) = url {
        note_cookie_target(app, url);
    }
    let state = app.state::<SharedBrowserState>();
    let entry = {
        let Ok(mut tabs) = state.tabs.lock() else {
            return;
        };
        let Some(tab) = tabs.tabs.iter_mut().find(|tab| tab.id == id) else {
            return;
        };
        if let Some(url) = url
            && is_allowed_web_url(url)
            && tab.url != url.as_str()
        {
            tab.url = url.to_string();
            tab.title = url.host_str().unwrap_or("Trang web").to_owned();
        }
        if let Some(title) = title.map(str::trim).filter(|title| !title.is_empty()) {
            tab.title = title.chars().take(175).collect();
        }
        (tab.url.clone(), tab.title.clone())
    };
    if let Ok(url) = Url::parse(&entry.0) {
        record_history_for_app(app, &entry.1, &url);
    }
    sync_saved_tabs_for_app(app);
    notify_tabs(app);
}

pub fn open_in_shared_browser(
    app: &AppHandle,
    raw_url: &str,
    title_hint: Option<&str>,
    new_tab: bool,
) -> Result<SharedBrowserSnapshot, String> {
    open_browser_tab(app, raw_url, title_hint, new_tab, true)
}

fn open_browser_tab(
    app: &AppHandle,
    raw_url: &str,
    title_hint: Option<&str>,
    new_tab: bool,
    foreground: bool,
) -> Result<SharedBrowserSnapshot, String> {
    prepare_shared_profile(app)?;
    let engine = current_search_engine(app);
    let (url, search_query) = resolve_address_or_search(raw_url, &engine)?;
    note_cookie_target(app, &url);
    let state = app.state::<SharedBrowserState>();
    let _create = state
        .tab_creation
        .lock()
        .map_err(|_| "Trình duyệt đang bận.")?;
    let display_title = title_hint
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .or_else(|| search_query.as_ref().map(|q| format!("Tìm: {q}")))
        .unwrap_or_else(|| url.host_str().unwrap_or("Trình duyệt").to_owned());

    if let Some(query) = &search_query {
        let _ = update_search_history(
            app,
            Some(SearchHistoryEdit::Record {
                query: query.clone(),
            }),
        );
    }

    let (target_existing, open_count) = {
        let reg = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.")?;
        let chosen = if new_tab {
            None
        } else {
            reg.tabs
                .iter()
                .find(|tab| Some(tab.id) == reg.active_tab_id)
                .or_else(|| reg.tabs.last())
                .cloned()
        };
        (chosen, reg.tabs.len())
    };

    if let Some(tab) = target_existing
        && let Some(view) = app.get_webview(&tab.label)
    {
        view.navigate(url.clone()).map_err(|err| err.to_string())?;
        state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.")?
            .active_tab_id = Some(tab.id);
        update_tab_page(app, tab.id, Some(&url), Some(&display_title));
        present_active_tab(app)?;
        return build_snapshot(app);
    }

    if open_count >= MAX_OPEN_TABS {
        return Err("Đã mở 8 tab. Hãy đóng bớt tab để mở trang mới.".into());
    }

    let window = app
        .get_window("main")
        .ok_or("Cửa sổ Novel Studio chưa sẵn sàng.")?;
    let tab_id = state.next_id.fetch_add(1, Ordering::Relaxed);
    let label = format!("{TAB_LABEL_PREFIX}{tab_id}");
    let webview_dir = shared_browser_webview_dir(app)?;
    let nav_app = app.clone();
    let title_app = app.clone();
    let load_app = app.clone();
    let popup_app = app.clone();
    let builder = WebviewBuilder::new(label.clone(), WebviewUrl::External(url.clone()))
        .data_directory(webview_dir)
        .on_navigation(move |target| {
            is_allowed_web_url(target)
                && !(nav_app
                    .state::<SharedBrowserState>()
                    .block_ads_cached
                    .load(Ordering::Relaxed)
                    && target.host_str().is_some_and(is_blocked_ad_host))
        })
        .on_page_load(move |_, page| {
            if page.event() == PageLoadEvent::Finished {
                update_tab_page(&load_app, tab_id, Some(page.url()), None);
                schedule_cookie_checkpoint(&load_app);
            }
        })
        .on_document_title_changed(move |_, title| {
            update_tab_page(&title_app, tab_id, None, Some(&title))
        })
        .on_new_window(move |target, _| {
            let blocked = popup_app
                .state::<SharedBrowserState>()
                .block_ads_cached
                .load(Ordering::Relaxed)
                && target.host_str().is_some_and(is_blocked_ad_host);
            if is_allowed_web_url(&target) && !blocked {
                let app = popup_app.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    let _ = open_in_shared_browser(&app, target.as_str(), None, true);
                });
            }
            NewWindowResponse::Deny
        });

    let view = window
        .add_child(
            builder,
            LogicalPosition::new(-4.0, -4.0),
            LogicalSize::new(1.0, 1.0),
        )
        .map_err(|err| err.to_string())?;
    if let Err(err) = view.hide() {
        let _ = view.close();
        return Err(err.to_string());
    }
    {
        let mut reg = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.")?;
        reg.tabs.push(BrowserTabInfo {
            id: tab_id,
            label,
            title: display_title.clone(),
            url: url.to_string(),
            zoom: 1.0,
            mobile: false,
        });
        if foreground || reg.active_tab_id.is_none() {
            reg.active_tab_id = Some(tab_id);
        }
    }
    #[cfg(windows)]
    browser_context::install(&view, app, tab_id);
    update_tab_page(app, tab_id, Some(&url), None);
    present_active_tab(app)?;
    build_snapshot(app)
}

pub fn prepare_shared_profile(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<SharedBrowserState>();
    let _guard = state.cookies.lock().map_err(|_| "Kho cookie đang bận.")?;
    cookie_webview(app)?;
    Ok(())
}

const COOKIE_VIEW_LABEL: &str = "shared-browser-cookie-reader";

pub fn note_cookie_target(app: &AppHandle, url: &Url) {
    if !is_allowed_web_url(url) {
        return;
    }
    if let Ok(mut targets) = app.state::<SharedBrowserState>().cookie_targets.lock() {
        let mut target = url.clone();
        target.set_query(None);
        target.set_fragment(None);
        targets.insert(target.origin().ascii_serialization(), target);
    }
}

#[cfg(windows)]
#[derive(Serialize, Deserialize)]
struct BrowserSessionSnapshot {
    targets: Vec<Url>,
    cookies: Vec<String>,
}

#[cfg(windows)]
fn collect_browser_cookies(
    view: &tauri::Webview,
    targets: &[Url],
) -> Result<Vec<Cookie<'static>>, String> {
    let mut cookies = std::collections::BTreeMap::new();
    for target in targets {
        for cookie in view
            .cookies_for_url(target.clone())
            .map_err(|_| "Không đọc được phiên trình duyệt.")?
        {
            let key = (
                cookie.name().to_owned(),
                cookie.domain().unwrap_or_default().to_owned(),
                cookie.path().unwrap_or("/").to_owned(),
            );
            cookies.insert(key, cookie);
        }
    }
    Ok(cookies.into_values().collect())
}

fn browser_session_store(
    app: &AppHandle,
) -> Result<crate::secret_store::SessionSecretStore, String> {
    Ok(crate::secret_store::SessionSecretStore::new(
        shared_browser_root(app)?.join("session-cookies"),
    ))
}

#[cfg(windows)]
fn restore_session_cookies(app: &AppHandle, view: &tauri::Webview) -> Result<(), String> {
    let Some(snapshot) = browser_session_store(app)?.load()? else {
        return Ok(());
    };
    let saved: BrowserSessionSnapshot =
        serde_json::from_str(&snapshot).map_err(|_| "Không đọc được phiên trình duyệt đã lưu.")?;
    for url in &saved.targets {
        note_cookie_target(app, url);
    }
    let existing = collect_browser_cookies(view, &saved.targets)?;
    let now = (now_ms() / 1000) as i64;
    for raw in saved.cookies {
        let Ok(cookie) = Cookie::parse(raw) else {
            continue;
        };
        if cookie.domain().is_some()
            && cookie
                .expires_datetime()
                .is_none_or(|expires| expires.unix_timestamp() > now)
            && !existing.iter().any(|current| {
                current.name() == cookie.name()
                    && current.domain() == cookie.domain()
                    && current.path() == cookie.path()
            })
        {
            view.set_cookie(cookie)
                .map_err(|_| "Không khôi phục được phiên trình duyệt.")?;
        }
    }
    if let Some(target) = saved.targets.first() {
        let _ = view.cookies_for_url(target.clone());
    }
    Ok(())
}

#[cfg(windows)]
pub(crate) fn save_session_cookies(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<SharedBrowserState>();
    let _guard = state.cookies.lock().map_err(|_| "Kho cookie đang bận.")?;
    let Some(view) = app.get_webview(COOKIE_VIEW_LABEL) else {
        return Ok(());
    };
    let targets: Vec<Url> = state
        .cookie_targets
        .lock()
        .map_err(|_| "Kho cookie đang bận.")?
        .values()
        .cloned()
        .collect();
    if targets.is_empty() {
        return Ok(());
    }
    let cookies = collect_browser_cookies(&view, &targets)?;
    // A quick close can precede WebView2's disk flush, even for persistent cookies.
    let snapshot_cookies: Vec<String> = cookies.iter().map(ToString::to_string).collect();
    let store = browser_session_store(app)?;
    if snapshot_cookies.is_empty() {
        store.clear()?;
    } else {
        let snapshot = serde_json::to_string(&BrowserSessionSnapshot {
            targets,
            cookies: snapshot_cookies,
        })
        .map_err(|_| "Không lưu được phiên trình duyệt.")?;
        if store.load()?.as_deref() != Some(snapshot.as_str()) {
            store.save(&snapshot)?;
        }
    }
    Ok(())
}

fn sync_live_browser_urls(app: &AppHandle) {
    let tabs = app
        .state::<SharedBrowserState>()
        .tabs
        .lock()
        .map(|registry| registry.tabs.clone())
        .unwrap_or_default();
    for tab in tabs {
        let Some(view) = app.get_webview(&tab.label) else {
            continue;
        };
        if let Ok(url) = view.url()
            && is_allowed_web_url(&url)
            && url.as_str() != tab.url
        {
            update_tab_page(app, tab.id, Some(&url), None);
        }
    }
}

#[cfg(windows)]
pub fn before_close(window: &tauri::Window, api: &tauri::CloseRequestApi) {
    let app = window.app_handle();
    if window.label() != "main" || app.get_webview(COOKIE_VIEW_LABEL).is_none() {
        return;
    }
    let state = app.state::<SharedBrowserState>();
    match state
        .closing
        .compare_exchange(0, 1, Ordering::AcqRel, Ordering::Acquire)
    {
        Err(2) => return,
        Err(_) => {
            api.prevent_close();
            return;
        }
        Ok(_) => api.prevent_close(),
    }
    let app = app.clone();
    let window = window.clone();
    let (finished, wait) = std::sync::mpsc::sync_channel(1);
    let check_app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        sync_live_browser_urls(&check_app);
        let _ = save_session_cookies(&check_app);
        let _ = finished.send(());
    });
    tauri::async_runtime::spawn_blocking(move || {
        let _ = wait.recv_timeout(std::time::Duration::from_secs(2));
        app.state::<SharedBrowserState>()
            .closing
            .store(2, Ordering::Release);
        let _ = window.close();
    });
}

pub fn schedule_cookie_checkpoint(app: &AppHandle) {
    if !cfg!(windows) {
        return;
    }
    let state = app.state::<SharedBrowserState>();
    if state.checkpoint_pending.swap(true, Ordering::AcqRel) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        std::thread::sleep(std::time::Duration::from_millis(300));
        app.state::<SharedBrowserState>()
            .checkpoint_pending
            .store(false, Ordering::Release);
        #[cfg(windows)]
        if save_session_cookies(&app).is_err() {
            eprintln!("Không lưu được phiên trình duyệt chung.");
        }
    });
}

#[cfg(windows)]
pub(crate) fn checkpoint_before_update(app: &AppHandle) -> Result<(), String> {
    sync_live_browser_urls(app);
    save_session_cookies(app)
}

#[tauri::command]
pub async fn shared_browser_checkpoint(app: AppHandle) {
    let _ = tauri::async_runtime::spawn_blocking(move || {
        sync_live_browser_urls(&app);
        schedule_cookie_checkpoint(&app);
    })
    .await;
}

pub fn webview_user_agent(app: &AppHandle) -> Option<String> {
    let state = app.state::<SharedBrowserState>();
    if let Some(value) = state.user_agent.get() {
        return Some(value.clone());
    }
    let _guard = state.cookies.lock().ok()?;
    if let Some(value) = state.user_agent.get() {
        return Some(value.clone());
    }
    let view = cookie_webview(app).ok()?;
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    view.eval_with_callback("navigator.userAgent", move |value| {
        let _ = tx.send(value);
    })
    .ok()?;
    let response = rx.recv_timeout(std::time::Duration::from_secs(2)).ok()?;
    let agent: String = serde_json::from_str(&response).ok()?;
    if agent.is_empty() || agent.chars().any(char::is_control) {
        return None;
    }
    let _ = state.user_agent.set(agent.clone());
    Some(agent)
}

fn cookie_webview(app: &AppHandle) -> Result<tauri::Webview, String> {
    // A hidden child shares the browser profile and is destroyed with the main window.
    if let Some(view) = app.get_webview(COOKIE_VIEW_LABEL) {
        return Ok(view);
    }
    let blank = Url::parse("about:blank").map_err(|err| err.to_string())?;
    let builder = WebviewBuilder::new(COOKIE_VIEW_LABEL, WebviewUrl::External(blank))
        .data_directory(shared_browser_webview_dir(app)?);
    let window = app
        .get_window("main")
        .ok_or("Cửa sổ Novel Studio chưa sẵn sàng.")?;
    let view = window
        .add_child(
            builder,
            LogicalPosition::new(-4.0, -4.0),
            LogicalSize::new(1.0, 1.0),
        )
        .map_err(|err| err.to_string())?;
    if let Err(err) = view.hide() {
        let _ = view.close();
        return Err(err.to_string());
    }
    #[cfg(windows)]
    if restore_session_cookies(app, &view).is_err() {
        eprintln!("Không khôi phục được phiên trình duyệt chung.");
    }
    Ok(view)
}

fn cookie_scope_matches(cookie: &Cookie<'_>, target: &Url) -> bool {
    let Some(host) = target.host_str() else {
        return false;
    };
    let Some(domain) = cookie.domain() else {
        return false;
    };
    let domain = domain.trim_start_matches('.');
    if host != domain
        && !host
            .strip_suffix(domain)
            .is_some_and(|prefix| prefix.ends_with('.'))
    {
        return false;
    }
    let path = cookie.path().unwrap_or("/");
    !cookie.name().is_empty()
        && (cookie.secure() != Some(true) || target.scheme() == "https")
        && target
            .path()
            .strip_prefix(path)
            .is_some_and(|tail| tail.is_empty() || path.ends_with('/') || tail.starts_with('/'))
}

fn cookies_for_target(view: &tauri::Webview, url: &Url) -> Result<Vec<Cookie<'static>>, String> {
    view.cookies_for_url(url.clone())
        .map(|mut cookies| {
            cookies.retain(|cookie| cookie_scope_matches(cookie, url));
            // Send a more specific path first when both cookies have the same name.
            cookies.sort_by_key(|cookie| std::cmp::Reverse(cookie.path().unwrap_or("/").len()));
            cookies
        })
        .map_err(|_| "Không đọc được cookie của trang web.".into())
}

fn parse_cookie_header(header: &str) -> Result<Vec<(&str, &str)>, String> {
    const INVALID: &str = "Cookie không hợp lệ. Dùng dạng tên=giá trị; tên2=giá trị2.";
    let header = header
        .trim_start_matches('\u{feff}')
        .trim_matches([' ', '\t', '\r', '\n']);
    if header.len() > 32_768
        || !header
            .bytes()
            .all(|byte| byte == b'\t' || (32..127).contains(&byte))
    {
        return Err(INVALID.into());
    }
    let header = match header.split_once(':') {
        Some((name, value)) if name.trim_end().eq_ignore_ascii_case("cookie") => value,
        _ => header,
    };
    header
        .split(';')
        .map(str::trim)
        .filter(|pair| !pair.is_empty())
        .map(|pair| {
            let (name, value) = pair.split_once('=').ok_or(INVALID)?;
            let name = name.trim();
            let value = value.trim();
            let name_byte =
                |byte: u8| byte.is_ascii_alphanumeric() || b"!#$%&'*+-.^`_|~".contains(&byte);
            if name.is_empty() || !name.bytes().all(name_byte) || name.len() + value.len() > 4096 {
                return Err(INVALID.into());
            }
            if value.bytes().any(|byte| byte < b' ') {
                return Err(INVALID.into());
            }
            Ok((name, value))
        })
        .collect()
}

fn replace_site_cookies(
    view: &tauri::Webview,
    url: &Url,
    current: &[Cookie<'static>],
    header: &str,
) -> Result<Vec<Cookie<'static>>, String> {
    const SAVE_ERROR: &str = "Không lưu được cookie của trang web.";
    let requested = parse_cookie_header(header)?;
    let host = url.host_str().ok_or(SAVE_ERROR)?;
    let mut retained = vec![false; current.len()];
    let mut additions = Vec::new();
    let mut expected = Vec::new();
    for &(name, value) in &requested {
        if let Some((index, existing)) = current
            .iter()
            .enumerate()
            .find(|(index, existing)| !retained[*index] && existing.name() == name)
        {
            retained[index] = true;
            expected.push((name, value));
            if existing.value() != value {
                let mut replacement = existing.clone();
                replacement.set_value(value.to_owned());
                additions.push(replacement);
            }
        } else {
            if additions.iter().any(|cookie| cookie.name() == name)
                || current.iter().any(|cookie| cookie.name() == name)
            {
                // Cookie headers list the most specific path first but omit the actual scope.
                // Preserve known scopes and keep the first value if a new scope is ambiguous.
                continue;
            }
            expected.push((name, value));
            additions.push(
                Cookie::build((name.to_owned(), value.to_owned()))
                    .domain(host.to_owned())
                    .path("/")
                    .secure(url.scheme() == "https")
                    .http_only(true)
                    .permanent()
                    .build(),
            );
        }
    }
    for cookie in &additions {
        view.set_cookie(cookie.clone()).map_err(|_| SAVE_ERROR)?;
    }
    for (index, cookie) in current.iter().enumerate() {
        if !retained[index] {
            view.delete_cookie(cookie.clone()).map_err(|_| SAVE_ERROR)?;
        }
    }
    expected.sort_unstable();
    // WebView2 queues changes to its cookie store. Verify the final header after they settle.
    for attempt in 0..=8 {
        let updated = cookies_for_target(view, url)?;
        let mut actual: Vec<_> = updated
            .iter()
            .map(|cookie| (cookie.name(), cookie.value()))
            .collect();
        actual.sort_unstable();
        if actual == expected {
            return Ok(updated);
        }
        if attempt < 8 {
            std::thread::sleep(std::time::Duration::from_millis(35));
        }
    }
    Err(SAVE_ERROR.into())
}

/// Cookie header for a single website in the shared browser profile.
pub fn site_cookie_header(
    app: &AppHandle,
    raw_url: &str,
    replacement: Option<&str>,
    legacy: Option<&str>,
) -> Result<String, String> {
    let target = parse_web_url(raw_url)?;
    note_cookie_target(app, &target);
    let state = app.state::<SharedBrowserState>();
    let _guard = state.cookies.lock().map_err(|_| "Kho cookie đang bận.")?;
    let view = cookie_webview(app)?;
    let mut cookies = cookies_for_target(&view, &target)?;
    if let Some(header) = replacement.or_else(|| cookies.is_empty().then_some(legacy).flatten()) {
        cookies = replace_site_cookies(&view, &target, &cookies, header)?;
        schedule_cookie_checkpoint(app);
    }
    Ok(cookies
        .iter()
        .map(|cookie| format!("{}={}", cookie.name(), cookie.value()))
        .collect::<Vec<_>>()
        .join("; "))
}

/// Apply a single Set-Cookie value without replacing the other cookies of the source.
pub(crate) fn set_site_cookie(app: &AppHandle, raw_url: &str, value: &str) -> Result<(), String> {
    const INVALID: &str = "Cookie không hợp lệ.";
    const SAVE_ERROR: &str = "Không lưu được cookie của trang web.";
    if value.trim().is_empty() {
        return Ok(());
    }
    if value.len() > 4096 || !value.bytes().all(|byte| (32..127).contains(&byte)) {
        return Err(INVALID.into());
    }
    let target = parse_web_url(raw_url)?;
    let host = target.host_str().ok_or(INVALID)?;
    let mut cookie = Cookie::parse(value.to_owned()).map_err(|_| INVALID)?;
    if cookie
        .domain()
        .is_some_and(|domain| !domain.eq_ignore_ascii_case(host))
        || (cookie.secure() == Some(true) && target.scheme() != "https")
    {
        return Err(INVALID.into());
    }
    cookie.set_domain(host.to_owned());
    if !cookie.path().is_some_and(|path| path.starts_with('/')) {
        let (directory, _) = target.path().rsplit_once('/').unwrap_or(("", ""));
        cookie.set_path(if directory.is_empty() { "/" } else { directory }.to_owned());
    }
    note_cookie_target(app, &target);
    let state = app.state::<SharedBrowserState>();
    let _guard = state.cookies.lock().map_err(|_| "Kho cookie đang bận.")?;
    let view = cookie_webview(app)?;
    if cookie.max_age().is_some_and(|age| !age.is_positive()) {
        view.delete_cookie(cookie).map_err(|_| SAVE_ERROR)?;
    } else {
        view.set_cookie(cookie).map_err(|_| SAVE_ERROR)?;
    }
    schedule_cookie_checkpoint(app);
    Ok(())
}

pub fn export_cookies_for_url(app: &AppHandle, raw_url: &str) -> Result<String, String> {
    site_cookie_header(app, raw_url, None, None)
}

#[tauri::command]
pub async fn shared_browser_state(app: AppHandle) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || build_snapshot(&app))
        .await
        .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_open(
    app: AppHandle,
    url: String,
    title: Option<String>,
    new_tab: Option<bool>,
    reveal: Option<bool>,
    background: Option<bool>,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if background == Some(true) {
            open_browser_tab(&app, &url, title.as_deref(), true, false)
        } else if reveal == Some(true) {
            show_in_shared_browser(&app, &url, title.as_deref(), new_tab.unwrap_or(false))
        } else {
            open_in_shared_browser(&app, &url, title.as_deref(), new_tab.unwrap_or(false))
        }
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_focus_tab(
    app: AppHandle,
    tab_id: u64,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        {
            let state = app.state::<SharedBrowserState>();
            let mut reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.")?;
            if !reg.tabs.iter().any(|t| t.id == tab_id) {
                return Err("Không tìm thấy tab trình duyệt.".into());
            }
            reg.active_tab_id = Some(tab_id);
        }
        present_active_tab(&app)?;
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_close_tab(
    app: AppHandle,
    tab_id: u64,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(windows)]
        let _ = save_session_cookies(&app);
        let label = {
            let state = app.state::<SharedBrowserState>();
            let mut reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
            let pos = reg
                .tabs
                .iter()
                .position(|t| t.id == tab_id)
                .ok_or("Không tìm thấy tab trình duyệt.")?;
            let removed = reg.tabs.remove(pos);
            if reg.active_tab_id == Some(tab_id) {
                reg.active_tab_id = reg.tabs.last().map(|t| t.id);
            }
            removed.label
        };
        if let Some(win) = app.get_webview(&label) {
            win.close().map_err(|err| err.to_string())?;
        }
        sync_saved_tabs_for_app(&app);
        present_active_tab(&app)?;
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_navigate(
    app: AppHandle,
    tab_id: u64,
    url: String,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let engine = current_search_engine(&app);
        let (parsed, search_query) = resolve_address_or_search(&url, &engine)?;
        if let Some(query) = &search_query {
            let _ = update_search_history(
                &app,
                Some(SearchHistoryEdit::Record {
                    query: query.clone(),
                }),
            );
        }
        let url_str = parsed.to_string();
        let label = {
            let state = app.state::<SharedBrowserState>();
            let mut reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
            let label = {
                let tab = reg
                    .tabs
                    .iter_mut()
                    .find(|t| t.id == tab_id)
                    .ok_or("Không tìm thấy tab trình duyệt.")?;
                tab.url = url_str;
                tab.label.clone()
            };
            reg.active_tab_id = Some(tab_id);
            label
        };
        if let Some(win) = app.get_webview(&label) {
            win.navigate(parsed.clone())
                .map_err(|err| err.to_string())?;
        }
        record_history_for_app(
            &app,
            search_query
                .as_deref()
                .unwrap_or(parsed.host_str().unwrap_or("")),
            &parsed,
        );
        sync_saved_tabs_for_app(&app);
        present_active_tab(&app)?;
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_action(
    app: AppHandle,
    tab_id: u64,
    action: String,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let label = {
            let state = app.state::<SharedBrowserState>();
            let reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
            reg.tabs
                .iter()
                .find(|t| t.id == tab_id)
                .map(|t| t.label.clone())
                .ok_or("Không tìm thấy tab trình duyệt.")?
        };
        let win = app.get_webview(&label).ok_or("Cửa sổ tab đã đóng.")?;
        let script = match action.trim() {
            "back" => "window.history.back();",
            "forward" => "window.history.forward();",
            "reload" => "window.location.reload();",
            _ => return Err("Thao tác điều hướng không hợp lệ.".into()),
        };
        win.eval(script).map_err(|err| err.to_string())?;

        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_set_zoom(
    app: AppHandle,
    tab_id: u64,
    zoom: f64,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !zoom.is_finite() {
            return Err("Mức thu phóng không hợp lệ.".into());
        }
        let clamped = zoom.clamp(0.5, 2.5);
        let label = {
            let state = app.state::<SharedBrowserState>();
            let mut reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
            let tab = reg
                .tabs
                .iter_mut()
                .find(|t| t.id == tab_id)
                .ok_or("Không tìm thấy tab trình duyệt.")?;
            tab.zoom = clamped;
            tab.label.clone()
        };
        if let Some(win) = app.get_webview(&label) {
            win.set_zoom(clamped).map_err(|err| err.to_string())?;
        }
        sync_saved_tabs_for_app(&app);
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

fn tab_webview(app: &AppHandle, tab_id: u64) -> Result<tauri::Webview, String> {
    let state = app.state::<SharedBrowserState>();
    let tabs = state
        .tabs
        .lock()
        .map_err(|_| "Trạng thái trình duyệt đang bận.")?;
    let tab = tabs
        .tabs
        .iter()
        .find(|tab| tab.id == tab_id)
        .ok_or("Tab đã đóng.")?;
    app.get_webview(&tab.label)
        .ok_or_else(|| "Tab đã đóng.".to_owned())
}

#[tauri::command]
pub async fn shared_browser_find(
    app: AppHandle,
    tab_id: u64,
    query: String,
    backwards: bool,
    reset: bool,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let query: String = query.trim().chars().take(400).collect();
        let literal = serde_json::to_string(&query).map_err(|err| err.to_string())?;
        let script = format!(
            "(() => {{ if ({reset} || !{literal}) window.getSelection()?.removeAllRanges(); return !!{literal} && window.find({literal}, false, {backwards}, true); }})()"
        );
        let (send, receive) = std::sync::mpsc::sync_channel(1);
        tab_webview(&app, tab_id)?.eval_with_callback(script, move |value| {
            let _ = send.send(value.trim() == "true");
        }).map_err(|err| err.to_string())?;
        receive.recv_timeout(std::time::Duration::from_secs(3))
            .map_err(|_| "Trang chưa phản hồi.".to_owned())
    }).await.map_err(|err| err.to_string())?
}

#[cfg(windows)]
fn set_tab_mobile(app: &AppHandle, tab_id: u64, mobile: bool) -> Result<(), String> {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings2;
    use windows::core::Interface;

    let default_agent = webview_user_agent(app).ok_or("Không lấy được thông tin trình duyệt.")?;
    let version = default_agent
        .split_whitespace()
        .find_map(|part| part.strip_prefix("Chrome/"))
        .filter(|part| part.chars().all(|ch| ch.is_ascii_digit() || ch == '.'))
        .ok_or("Không lấy được phiên bản trình duyệt.")?;
    let agent = if mobile {
        format!(
            "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/{version} Mobile Safari/537.36"
        )
    } else {
        default_agent
    };
    let view = tab_webview(app, tab_id)?;
    let (send, receive) = std::sync::mpsc::sync_channel(1);
    view.with_webview(move |platform| {
        let result = (|| -> windows::core::Result<()> {
            let agent = windows::core::HSTRING::from(agent);
            unsafe {
                let core = platform.controller().CoreWebView2()?;
                let settings: ICoreWebView2Settings2 = core.Settings()?.cast()?;
                settings.SetUserAgent(&agent)
            }
        })();
        let _ = send.send(result.map_err(|err| err.to_string()));
    })
    .map_err(|err| err.to_string())?;
    receive
        .recv_timeout(std::time::Duration::from_secs(3))
        .map_err(|_| "Trang chưa phản hồi.".to_owned())??;
    {
        let state = app.state::<SharedBrowserState>();
        let mut tabs = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.")?;
        let tab = tabs
            .tabs
            .iter_mut()
            .find(|tab| tab.id == tab_id)
            .ok_or("Tab đã đóng.")?;
        tab.mobile = mobile;
    }
    sync_saved_tabs_for_app(app);
    view.eval("window.location.reload();")
        .map_err(|err| err.to_string())
}

#[tauri::command]
pub async fn shared_browser_set_mobile(
    app: AppHandle,
    tab_id: u64,
    mobile: bool,
) -> Result<SharedBrowserSnapshot, String> {
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || {
        set_tab_mobile(&app, tab_id, mobile)?;
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?;
    #[cfg(not(windows))]
    {
        let _ = (app, tab_id, mobile);
        Err("Đổi phiên bản trang hiện hỗ trợ trên Windows.".into())
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BrowserPageTranslation {
    Qt,
    DichNgay,
    Restore,
}

fn browser_text_script(
    view: &tauri::Webview,
    action: &str,
    url: &str,
    job: &str,
    values: &[String],
) -> Result<Option<Vec<String>>, String> {
    const SCRIPT: &str = include_str!("shared_browser_text.js");
    let args = serde_json::to_string(&(action, url, job, values)).map_err(|err| err.to_string())?;
    let (send, receive) = std::sync::mpsc::sync_channel(1);
    view.eval_with_callback(format!("({SCRIPT})(...{args})"), move |response| {
        let _ = send.send(response);
    })
    .map_err(|err| err.to_string())?;
    let response = receive
        .recv_timeout(std::time::Duration::from_secs(4))
        .map_err(|_| "Trang chưa phản hồi.".to_owned())?;
    if response.len() > 90_000 {
        return Err("Nội dung trang quá dài.".into());
    }
    serde_json::from_str(&response).map_err(|_| "Không đọc được nội dung trang.".into())
}

#[tauri::command]
pub async fn shared_browser_translate_page(
    app: AppHandle,
    tab_id: u64,
    action: BrowserPageTranslation,
) -> Result<usize, String> {
    let view = tab_webview(&app, tab_id)?;
    let job = format!("{tab_id}-{}", now_ms());
    let view_to_read = view.clone();
    let job_to_read = job.clone();
    let restore = matches!(action, BrowserPageTranslation::Restore);
    let (url, texts) = tauri::async_runtime::spawn_blocking(move || {
        let url = view_to_read.url().map_err(|err| err.to_string())?;
        if !should_record_history(&url) {
            return Err("Không dịch trang đăng nhập hoặc trang xác thực.".to_owned());
        }
        let texts = browser_text_script(
            &view_to_read,
            if restore { "restore" } else { "collect" },
            url.as_str(),
            &job_to_read,
            &[],
        )?
        .ok_or("Trang đã thay đổi.")?;
        if texts.len() > 180 || texts.iter().map(String::len).sum::<usize>() > 36_000 {
            return Err("Nội dung trang quá dài.".to_owned());
        }
        Ok((url, texts))
    })
    .await
    .map_err(|err| err.to_string())??;
    if restore || texts.is_empty() {
        return Ok(0);
    }
    let count = texts.len();
    let translated = match action {
        BrowserPageTranslation::Qt => {
            crate::quick_translate::quick_translate_batch(app.clone(), texts, None, None).await?
        }
        BrowserPageTranslation::DichNgay => {
            use crate::translate_commands::{FreeTextTranslateRequest, translate_free_text};
            const SEPARATOR: &str = "<!--NOVEL-STUDIO-TEXT-->";
            if texts.iter().any(|text| text.contains(SEPARATOR)) {
                return Err("Văn bản trang có định dạng không hỗ trợ.".into());
            }
            let text = texts.join(&format!("\n{SEPARATOR}\n"));
            let output = translate_free_text(
                app,
                FreeTextTranslateRequest {
                    text,
                    translation_mode: "server".into(),
                    target_lang: "vi".into(),
                    set_name: None,
                    reader_book: None,
                },
                None,
            )
            .await?;
            output
                .translated_text
                .split(SEPARATOR)
                .map(|text| text.trim().to_owned())
                .collect()
        }
        BrowserPageTranslation::Restore => unreachable!(),
    };
    if translated.len() != count {
        return Err("Bản dịch trả về thiếu đoạn.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        browser_text_script(&view, "apply", url.as_str(), &job, &translated)?
            .ok_or("Trang đã thay đổi.")?;
        Ok(count)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_translate_tab(
    app: AppHandle,
    tab_id: u64,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let current_url = {
            let state = app.state::<SharedBrowserState>();
            let reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
            reg.tabs
                .iter()
                .find(|t| t.id == tab_id)
                .map(|t| t.url.clone())
                .ok_or("Không tìm thấy tab trình duyệt.")?
        };
        let translated_url = google_translate_url(&current_url)?;
        open_in_shared_browser(&app, &translated_url, Some("Dịch trang web"), true)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_set_prefs(
    app: AppHandle,
    search_engine: Option<String>,
    block_ads: Option<bool>,
    online_suggestions: Option<bool>,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            let mut data = load_persisted_from(&root)?;
            if let Some(eng) = search_engine {
                data.search_engine = normalize_search_engine(&eng).to_owned();
            }
            if let Some(block) = block_ads {
                data.block_ads = block;
                state.block_ads_cached.store(block, Ordering::Relaxed);
            }
            if let Some(online) = online_suggestions {
                data.online_suggestions = online;
            }
            save_persisted_to(&root, &data)?;
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_suggest(app: AppHandle, query: String) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let query = query.trim();
        if query.is_empty()
            || query.chars().count() > 120
            || query
                .chars()
                .any(|ch| ch.is_control() || "/:@?=&".contains(ch))
        {
            return Ok(Vec::new());
        }
        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.")?;
            if !load_persisted_from(&shared_browser_root(&app)?)?.online_suggestions {
                return Ok(Vec::new());
            }
        }
        let url = format!(
            "https://suggestqueries.google.com/complete/search?client=firefox&hl=vi&q={}",
            percent_encode_component(query)
        );
        let bytes = crate::winhttp_transport::read_browser_suggestions(&url)?;
        let response: Vec<serde_json::Value> =
            serde_json::from_slice(&bytes).map_err(|err| err.to_string())?;
        let rows = response.get(1).and_then(serde_json::Value::as_array);
        Ok(rows
            .into_iter()
            .flatten()
            .filter_map(|row| {
                let term = row.as_str()?.trim();
                (!term.is_empty()
                    && term.chars().count() <= 180
                    && !term.chars().any(char::is_control))
                .then(|| term.to_owned())
            })
            .take(8)
            .collect())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_add_bookmark(
    app: AppHandle,
    title: String,
    url: String,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            add_bookmark_in(&root, &title, &url)?;
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_remove_bookmark(
    app: AppHandle,
    id: String,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            remove_bookmark_in(&root, &id)?;
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_delete_history_entry(
    app: AppHandle,
    url: String,
    timestamp: Option<u64>,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            delete_history_entry_in(&root, &url, timestamp)?;
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(windows)]
fn clear_profile(app: &AppHandle, kind: BrowserCleanup) -> Result<(), String> {
    use webview2_com::ClearBrowsingDataCompletedHandler;
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use windows::core::Interface;

    let (send, receive) = std::sync::mpsc::channel();
    let completion = send.clone();
    cookie_webview(app)?
        .with_webview(move |platform| {
            let result = (|| -> windows::core::Result<()> {
                unsafe {
                    let webview: ICoreWebView2_13 = platform.controller().CoreWebView2()?.cast()?;
                    let profile: ICoreWebView2Profile2 = webview.Profile()?.cast()?;
                    let handler =
                        ClearBrowsingDataCompletedHandler::create(Box::new(move |status| {
                            let _ = completion.send(status.map_err(|err| err.to_string()));
                            Ok(())
                        }));
                    let flags = match kind {
                        BrowserCleanup::Cache => COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE,
                        BrowserCleanup::History => {
                            COREWEBVIEW2_BROWSING_DATA_KINDS_BROWSING_HISTORY
                        }
                        BrowserCleanup::Data => COREWEBVIEW2_BROWSING_DATA_KINDS_ALL_SITE,
                    };
                    profile.ClearBrowsingData(flags, &handler)
                }
            })();
            if let Err(err) = result {
                let _ = send.send(Err(err.to_string()));
            }
        })
        .map_err(|err| err.to_string())?;
    receive
        .recv_timeout(std::time::Duration::from_secs(30))
        .map_err(|_| "Trình duyệt chưa hoàn tất dọn dữ liệu.".to_owned())?
}

#[derive(Clone, Copy)]
enum BrowserCleanup {
    Cache,
    History,
    Data,
}

async fn clean_browser(
    app: AppHandle,
    kind: BrowserCleanup,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<SharedBrowserState>();
        {
            let _guard = state.cookies.lock().map_err(|_| "Kho cookie đang bận.")?;
            #[cfg(windows)]
            clear_profile(&app, kind)?;
            #[cfg(not(windows))]
            match kind {
                BrowserCleanup::Cache => {
                    return Err("Xóa riêng bộ nhớ tạm trình duyệt hiện hỗ trợ trên Windows.".into());
                }
                BrowserCleanup::Data => cookie_webview(&app)?
                    .clear_all_browsing_data()
                    .map_err(|err| err.to_string())?,
                BrowserCleanup::History => {}
            }
            if matches!(kind, BrowserCleanup::Data) {
                browser_session_store(&app)?.clear()?;
            }
        }
        if matches!(kind, BrowserCleanup::History) {
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.")?;
            clear_history_in(&shared_browser_root(&app)?)?;
        }
        notify_tabs(&app);
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_clear_cache(app: AppHandle) -> Result<SharedBrowserSnapshot, String> {
    clean_browser(app, BrowserCleanup::Cache).await
}

#[tauri::command]
pub async fn shared_browser_clear_history(app: AppHandle) -> Result<SharedBrowserSnapshot, String> {
    clean_browser(app, BrowserCleanup::History).await
}

#[tauri::command]
pub async fn shared_browser_clear_searches(
    app: AppHandle,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            clear_searches_in(&root)?;
            let _ = app.emit(SEARCH_HISTORY_CHANGED, Vec::<String>::new());
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BrowserSavedData {
    Bookmarks,
    Tabs,
}

#[tauri::command]
pub async fn shared_browser_clear_saved(
    app: AppHandle,
    kind: BrowserSavedData,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<SharedBrowserState>();
        if matches!(kind, BrowserSavedData::Tabs) {
            let _creation = state
                .tab_creation
                .lock()
                .map_err(|_| "Trình duyệt đang bận.")?;
            let removed = {
                let mut tabs = state
                    .tabs
                    .lock()
                    .map_err(|_| "Trạng thái trình duyệt đang bận.")?;
                tabs.active_tab_id = None;
                std::mem::take(&mut tabs.tabs)
            };
            for tab in removed {
                if let Some(view) = app.get_webview(&tab.label) {
                    let _ = view.close();
                }
            }
            sync_saved_tabs_for_app(&app);
        } else {
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.")?;
            let root = shared_browser_root(&app)?;
            let mut data = load_persisted_from(&root)?;
            data.bookmarks.clear();
            save_persisted_to(&root, &data)?;
        }
        notify_tabs(&app);
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_restore_session(
    app: AppHandle,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let saved = {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            load_persisted_from(&root)?.saved_tabs
        };
        for item in saved {
            if !Url::parse(&item.url).is_ok_and(|url| should_record_history(&url)) {
                continue;
            }
            if let Ok(snapshot) = open_in_shared_browser(&app, &item.url, Some(&item.title), true)
                && let Some(last) = snapshot.tabs.last()
            {
                #[cfg(windows)]
                if item.mobile {
                    let _ = set_tab_mobile(&app, last.id, true);
                }
                if (item.zoom - 1.0).abs() > 0.01 {
                    let clamped = item.zoom.clamp(0.5, 2.5);
                    if let Some(view) = app.get_webview(&last.label) {
                        let _ = view.set_zoom(clamped);
                    }
                    if let Ok(mut tabs) = app.state::<SharedBrowserState>().tabs.lock()
                        && let Some(tab) = tabs.tabs.iter_mut().find(|tab| tab.id == last.id)
                    {
                        tab.zoom = clamped;
                    }
                }
            }
        }
        sync_saved_tabs_for_app(&app);
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_clear_browsing_data(
    app: AppHandle,
) -> Result<SharedBrowserSnapshot, String> {
    clean_browser(app, BrowserCleanup::Data).await
}

#[cfg(test)]
mod tests {
    #[test]
    fn source_cookie_header_accepts_commas_and_repeated_names() {
        let parsed = super::parse_cookie_header(
            "\u{feff}Cookie: id=first; id=second; flags=x,y; quoted=\"tag\"\r\n",
        )
        .unwrap();
        assert_eq!(
            parsed,
            [
                ("id", "first"),
                ("id", "second"),
                ("flags", "x,y"),
                ("quoted", "\"tag\"")
            ]
        );
        assert!(super::parse_cookie_header("Cookie: a=x\nCookie: b=y").is_err());
    }

    use super::*;

    #[test]
    fn validates_urls_search_engines_translate_and_ad_hosts() {
        assert_eq!(
            resolve_address_or_search("", "google").unwrap().0.as_str(),
            DEFAULT_HOME_URL
        );
        let (bing_url, q_bing) = resolve_address_or_search("tien hiep", "bing").unwrap();
        assert_eq!(q_bing.as_deref(), Some("tien hiep"));
        assert_eq!(
            bing_url.as_str(),
            "https://www.bing.com/search?q=tien%20hiep"
        );

        let (baidu_url, q_baidu) = resolve_address_or_search("凡人修仙", "baidu").unwrap();
        assert_eq!(q_baidu.as_deref(), Some("凡人修仙"));
        assert!(
            baidu_url
                .as_str()
                .starts_with("https://www.baidu.com/s?wd=")
        );

        let (direct_url, q_direct) =
            resolve_address_or_search("example.org/truyen/test", "google").unwrap();
        assert_eq!(q_direct, None);
        assert_eq!(direct_url.as_str(), "https://example.org/truyen/test");

        for bad in [
            "javascript:alert(1)",
            "file:///C:/Windows/System32",
            "tauri://localhost",
            "https://ipc.localhost/invoke",
            "https://tauri.localhost/index.html",
            "https://user:pass@example.org/",
        ] {
            assert!(parse_web_url(bad).is_err(), "{bad}");
            assert!(resolve_address_or_search(bad, "google").is_err(), "{bad}");
        }

        assert!(is_blocked_ad_host("pagead.googlesyndication.com"));
        assert!(is_blocked_ad_host("doubleclick.net"));
        assert!(!is_blocked_ad_host("example.org"));

        let tr = google_translate_url("https://example.org/book/1").unwrap();
        assert!(tr.starts_with("https://translate.google.com/translate?sl=auto&tl=vi&hl=vi&u="));
    }

    #[test]
    fn skips_sensitive_auth_urls_strips_fragments_and_persists_state() {
        let dir = tempfile::tempdir().unwrap();

        let login_url = Url::parse("https://example.org/login?next=/").unwrap();
        assert!(!should_record_history(&login_url));
        record_history_in(dir.path(), "Login", &login_url).unwrap();
        assert!(load_persisted_from(dir.path()).unwrap().history.is_empty());

        let page_url = Url::parse("https://example.org/read/1#chapter-top").unwrap();
        assert!(should_record_history(&page_url));
        record_history_in(dir.path(), "Chương 1", &page_url).unwrap();
        let after_read = load_persisted_from(dir.path()).unwrap();
        assert_eq!(after_read.history.len(), 1);
        assert_eq!(after_read.history[0].url, "https://example.org/read/1");

        let del = delete_history_entry_in(dir.path(), "https://example.org/read/1", None).unwrap();
        assert!(del.history.is_empty());

        record_search_in(dir.path(), "tu tien").unwrap();
        record_search_in(dir.path(), "huyen huyen").unwrap();
        record_search_in(dir.path(), "tu tien").unwrap();
        let searched = load_persisted_from(dir.path()).unwrap();
        assert_eq!(searched.recent_searches, vec!["tu tien", "huyen huyen"]);
        assert_eq!(record_search_in(dir.path(), "  Đạo  ").unwrap().len(), 3);
        assert_eq!(record_search_in(dir.path(), "đạo").unwrap()[0], "đạo");
        assert_eq!(delete_search_in(dir.path(), "ĐẠO").unwrap().len(), 2);
        let cleared_searches = clear_searches_in(dir.path()).unwrap();
        assert!(cleared_searches.recent_searches.is_empty());

        let saved = add_bookmark_in(dir.path(), "Trang chủ", "https://example.org/").unwrap();
        assert_eq!(saved.bookmarks.len(), 1);
        let removed = remove_bookmark_in(dir.path(), &saved.bookmarks[0].id).unwrap();
        assert!(removed.bookmarks.is_empty());

        for i in 0..510 {
            let u = Url::parse(&format!("https://example.org/p/{i}")).unwrap();
            record_history_in(dir.path(), &format!("Trang {i}"), &u).unwrap();
        }
        let persisted = load_persisted_from(dir.path()).unwrap();
        assert_eq!(persisted.history.len(), MAX_HISTORY_ENTRIES);
        assert_eq!(persisted.history[0].url, "https://example.org/p/509");

        record_search_in(dir.path(), "tìm truyện").unwrap();
        let cleared = clear_history_in(dir.path()).unwrap();
        assert!(cleared.history.is_empty());
        assert_eq!(cleared.recent_searches, vec!["tìm truyện"]);
    }
}
