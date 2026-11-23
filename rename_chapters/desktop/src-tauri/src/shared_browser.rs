use std::fs::{self, File};
use std::io::{BufReader, ErrorKind};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use novel_studio_core::upload::html::percent_encode_component;
use serde::{Deserialize, Serialize};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tempfile::NamedTempFile;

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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BrowserTabInfo {
    pub id: u64,
    pub label: String,
    pub title: String,
    pub url: String,
    pub zoom: f64,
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
        }
    }
}

pub struct SharedBrowserState {
    next_id: AtomicU64,
    block_ads_cached: std::sync::atomic::AtomicBool,
    io_lock: Mutex<()>,
    tabs: Mutex<TabRegistry>,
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
            .filter(|tab| !tab.url.trim().is_empty())
            .take(MAX_OPEN_TABS)
            .map(|tab| SavedTabEntry {
                title: tab.title.clone(),
                url: tab.url.clone(),
                zoom: tab.zoom,
            })
            .collect()
    }
}

impl Default for SharedBrowserState {
    fn default() -> Self {
        Self {
            next_id: AtomicU64::new(1),
            block_ads_cached: std::sync::atomic::AtomicBool::new(true),
            io_lock: Mutex::new(()),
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

fn record_search_in(root: &Path, query: &str) -> Result<(), String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(());
    }
    let mut data = load_persisted_from(root)?;
    data.recent_searches
        .retain(|item| !item.eq_ignore_ascii_case(trimmed));
    data.recent_searches
        .insert(0, trimmed.chars().take(180).collect());
    if data.recent_searches.len() > MAX_RECENT_SEARCHES {
        data.recent_searches.truncate(MAX_RECENT_SEARCHES);
    }
    save_persisted_to(root, &data)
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

fn delete_history_entry_in(root: &Path, url: &str) -> Result<PersistedBrowserState, String> {
    let mut data = load_persisted_from(root)?;
    data.history.retain(|entry| entry.url != url);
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
    let mut tabs_snapshot = {
        let mut reg = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
        reg.tabs
            .retain(|t| app.get_webview_window(&t.label).is_some());
        if let Some(active) = reg.active_tab_id
            && !reg.tabs.iter().any(|t| t.id == active)
        {
            reg.active_tab_id = reg.tabs.last().map(|t| t.id);
        }
        reg.clone_snapshot_parts()
    };

    // Truy vấn win.url()/win.title() ngoài khóa tabs để không kẹt với luồng UI WebView2.
    let mut updated_meta = Vec::new();
    for tab in &mut tabs_snapshot.0 {
        if let Some(win) = app.get_webview_window(&tab.label) {
            let mut changed = false;
            if let Ok(current_url) = win.url()
                && is_allowed_web_url(&current_url)
            {
                let s = current_url.to_string();
                if s != tab.url {
                    tab.url = s;
                    changed = true;
                }
            }
            if let Ok(current_title) = win.title()
                && !current_title.trim().is_empty()
                && current_title != tab.title
            {
                tab.title = current_title;
                changed = true;
            }
            if changed {
                updated_meta.push((tab.id, tab.url.clone(), tab.title.clone()));
            }
        }
    }

    if !updated_meta.is_empty()
        && let Ok(mut reg) = state.tabs.lock()
    {
        for (id, url, title) in updated_meta {
            if let Some(tab) = reg.tabs.iter_mut().find(|t| t.id == id) {
                tab.url = url;
                tab.title = title;
            }
        }
    }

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

pub fn open_in_shared_browser(
    app: &AppHandle,
    raw_url: &str,
    title_hint: Option<&str>,
    new_tab: bool,
) -> Result<SharedBrowserSnapshot, String> {
    let engine = current_search_engine(app);
    let (url, search_query) = resolve_address_or_search(raw_url, &engine)?;
    let url_str = url.to_string();
    let display_title = title_hint
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .or_else(|| search_query.as_ref().map(|q| format!("Tìm: {q}")))
        .unwrap_or_else(|| url.host_str().unwrap_or("Trình duyệt").to_owned());

    if let Some(query) = &search_query {
        let state = app.state::<SharedBrowserState>();
        if let Ok(_guard) = state.io_lock.lock()
            && let Ok(root) = shared_browser_root(app)
        {
            let _ = record_search_in(&root, query);
        }
    }

    let state = app.state::<SharedBrowserState>();
    let (target_existing, open_count) = {
        let mut reg = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
        reg.tabs
            .retain(|t| app.get_webview_window(&t.label).is_some());
        let chosen = if !new_tab {
            reg.active_tab_id
                .and_then(|id| reg.tabs.iter().find(|t| t.id == id))
                .or_else(|| reg.tabs.last())
                .map(|t| (t.id, t.label.clone()))
        } else {
            None
        };
        (chosen, reg.tabs.len())
    };

    if let Some((tab_id, label)) = target_existing
        && let Some(win) = app.get_webview_window(&label)
    {
        win.navigate(url.clone()).map_err(|err| err.to_string())?;
        let _ = win.set_title(&display_title);
        win.set_focus().map_err(|err| err.to_string())?;
        {
            let mut reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
            reg.active_tab_id = Some(tab_id);
            if let Some(tab) = reg.tabs.iter_mut().find(|t| t.id == tab_id) {
                tab.url = url_str.clone();
                tab.title = display_title.clone();
            }
        }
        record_history_for_app(app, &display_title, &url);
        sync_saved_tabs_for_app(app);
        return build_snapshot(app);
    }

    if open_count >= MAX_OPEN_TABS {
        return Err(
            "Trình duyệt chỉ mở tối đa 8 tab cùng lúc. Hãy đóng bớt tab trước khi mở thêm.".into(),
        );
    }

    let tab_id = state.next_id.fetch_add(1, Ordering::Relaxed);
    let label = format!("{TAB_LABEL_PREFIX}{tab_id}");
    let webview_dir = shared_browser_webview_dir(app)?;

    let nav_app = app.clone();
    let nav_label = label.clone();
    let newwin_app = app.clone();
    let close_app = app.clone();

    let builder = WebviewWindowBuilder::new(app, label.clone(), WebviewUrl::External(url.clone()))
        .title(&display_title)
        .inner_size(1100.0, 740.0)
        .data_directory(webview_dir)
        .on_navigation(move |nav_url| {
            if !is_allowed_web_url(nav_url) {
                return false;
            }
            if nav_app
                .state::<SharedBrowserState>()
                .block_ads_cached
                .load(Ordering::Relaxed)
                && nav_url.host_str().is_some_and(is_blocked_ad_host)
            {
                return false;
            }
            let nav_str = nav_url.to_string();
            let title_now = nav_app
                .get_webview_window(&nav_label)
                .and_then(|w| w.title().ok())
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| nav_url.host_str().unwrap_or("Web").to_owned());
            if let Ok(mut reg) = nav_app.state::<SharedBrowserState>().tabs.lock()
                && let Some(tab) = reg.tabs.iter_mut().find(|t| t.id == tab_id)
            {
                tab.url = nav_str;
                tab.title = title_now.clone();
            }
            record_history_for_app(&nav_app, &title_now, nav_url);
            sync_saved_tabs_for_app(&nav_app);
            true
        })
        .on_new_window(move |target_url, _| {
            let blocked_ad = newwin_app
                .state::<SharedBrowserState>()
                .block_ads_cached
                .load(Ordering::Relaxed)
                && target_url.host_str().is_some_and(is_blocked_ad_host);
            if is_allowed_web_url(&target_url) && !blocked_ad {
                let target_str = target_url.to_string();
                let app_spawn = newwin_app.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    let _ = open_in_shared_browser(&app_spawn, &target_str, None, true);
                });
            }
            NewWindowResponse::Deny
        });

    let win = builder.build().map_err(|err| err.to_string())?;
    win.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            if let Ok(mut reg) = close_app.state::<SharedBrowserState>().tabs.lock() {
                reg.tabs.retain(|t| t.id != tab_id);
                if reg.active_tab_id == Some(tab_id) {
                    reg.active_tab_id = reg.tabs.last().map(|t| t.id);
                }
            }
            sync_saved_tabs_for_app(&close_app);
        }
    });

    {
        let mut reg = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
        reg.tabs.push(BrowserTabInfo {
            id: tab_id,
            label,
            title: display_title.clone(),
            url: url_str,
            zoom: 1.0,
        });
        reg.active_tab_id = Some(tab_id);
    }
    record_history_for_app(app, &display_title, &url);
    sync_saved_tabs_for_app(app);
    build_snapshot(app)
}

/// Xuất chuỗi cookie hiện có cho một URL từ hồ sơ WebView chung (dùng cho module cần mượn phiên đăng nhập).
pub fn export_cookies_for_url(app: &AppHandle, raw_url: &str) -> Result<String, String> {
    let target = parse_web_url(raw_url)?;
    let existing_label = {
        let state = app.state::<SharedBrowserState>();
        let reg = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
        reg.tabs
            .iter()
            .find(|t| app.get_webview_window(&t.label).is_some())
            .map(|t| t.label.clone())
    };

    let (win, temp_created) = if let Some(label) = existing_label
        && let Some(w) = app.get_webview_window(&label)
    {
        (w, false)
    } else {
        let blank: Url = "about:blank".parse().map_err(|err| format!("{err}"))?;
        let webview_dir = shared_browser_webview_dir(app)?;
        let temp_label = "shared-browser-cookie-reader";
        if let Some(prev) = app.get_webview_window(temp_label) {
            let _ = prev.close();
        }
        let w = WebviewWindowBuilder::new(app, temp_label, WebviewUrl::External(blank))
            .visible(false)
            .data_directory(webview_dir)
            .build()
            .map_err(|err| err.to_string())?;
        (w, true)
    };

    let cookies = win.cookies_for_url(target).map_err(|err| err.to_string());
    if temp_created {
        let _ = win.close();
    }
    let list = cookies?;
    let header = list
        .into_iter()
        .filter(|cookie| !cookie.name().trim().is_empty())
        .map(|cookie| format!("{}={}", cookie.name(), cookie.value()))
        .collect::<Vec<_>>()
        .join("; ");
    Ok(header)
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
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_in_shared_browser(&app, &url, title.as_deref(), new_tab.unwrap_or(false))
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
        let label = {
            let state = app.state::<SharedBrowserState>();
            let mut reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
            let label = reg
                .tabs
                .iter()
                .find(|t| t.id == tab_id)
                .map(|t| t.label.clone())
                .ok_or("Không tìm thấy tab trình duyệt.")?;
            reg.active_tab_id = Some(tab_id);
            label
        };
        if let Some(win) = app.get_webview_window(&label) {
            let _ = win.unminimize();
            win.set_focus().map_err(|err| err.to_string())?;
        }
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
        if let Some(win) = app.get_webview_window(&label) {
            win.close().map_err(|err| err.to_string())?;
        }
        sync_saved_tabs_for_app(&app);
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
            let state = app.state::<SharedBrowserState>();
            if let Ok(_guard) = state.io_lock.lock()
                && let Ok(root) = shared_browser_root(&app)
            {
                let _ = record_search_in(&root, query);
            }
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
        if let Some(win) = app.get_webview_window(&label) {
            win.navigate(parsed.clone())
                .map_err(|err| err.to_string())?;
            win.set_focus().map_err(|err| err.to_string())?;
        }
        record_history_for_app(
            &app,
            search_query
                .as_deref()
                .unwrap_or(parsed.host_str().unwrap_or("")),
            &parsed,
        );
        sync_saved_tabs_for_app(&app);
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
        let win = app
            .get_webview_window(&label)
            .ok_or("Cửa sổ tab đã đóng.")?;
        let script = match action.trim() {
            "back" => "window.history.back();",
            "forward" => "window.history.forward();",
            "reload" => "window.location.reload();",
            _ => return Err("Thao tác điều hướng không hợp lệ.".into()),
        };
        win.eval(script).map_err(|err| err.to_string())?;
        win.set_focus().map_err(|err| err.to_string())?;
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
        if let Some(win) = app.get_webview_window(&label) {
            win.set_zoom(clamped).map_err(|err| err.to_string())?;
        }
        sync_saved_tabs_for_app(&app);
        build_snapshot(&app)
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
            save_persisted_to(&root, &data)?;
        }
        build_snapshot(&app)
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
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            delete_history_entry_in(&root, &url)?;
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_clear_history(app: AppHandle) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            clear_history_in(&root)?;
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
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
        }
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
            if let Ok(snapshot) = open_in_shared_browser(&app, &item.url, Some(&item.title), true)
                && let Some(last) = snapshot.tabs.last()
                && (item.zoom - 1.0).abs() > 0.01
                && let Some(win) = app.get_webview_window(&last.label)
            {
                let _ = win.set_zoom(item.zoom.clamp(0.5, 2.5));
            }
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn shared_browser_clear_browsing_data(
    app: AppHandle,
) -> Result<SharedBrowserSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let open_labels = {
            let state = app.state::<SharedBrowserState>();
            let reg = state
                .tabs
                .lock()
                .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
            reg.tabs.iter().map(|t| t.label.clone()).collect::<Vec<_>>()
        };
        if let Some(first_win) = open_labels
            .iter()
            .find_map(|label| app.get_webview_window(label))
        {
            first_win
                .clear_all_browsing_data()
                .map_err(|err| err.to_string())?;
        } else {
            let blank: Url = "about:blank".parse().map_err(|err| format!("{err}"))?;
            let webview_dir = shared_browser_webview_dir(&app)?;
            let w = WebviewWindowBuilder::new(
                &app,
                "shared-browser-data-cleaner",
                WebviewUrl::External(blank),
            )
            .visible(false)
            .data_directory(webview_dir)
            .build()
            .map_err(|err| err.to_string())?;
            let res = w.clear_all_browsing_data().map_err(|err| err.to_string());
            let _ = w.close();
            res?;
        }

        {
            let state = app.state::<SharedBrowserState>();
            let _guard = state
                .io_lock
                .lock()
                .map_err(|_| "Kho trình duyệt đang bận.".to_owned())?;
            let root = shared_browser_root(&app)?;
            let mut data = load_persisted_from(&root)?;
            data.history.clear();
            data.recent_searches.clear();
            data.saved_tabs.clear();
            save_persisted_to(&root, &data)?;
        }
        build_snapshot(&app)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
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

        let del = delete_history_entry_in(dir.path(), "https://example.org/read/1").unwrap();
        assert!(del.history.is_empty());

        record_search_in(dir.path(), "tu tien").unwrap();
        record_search_in(dir.path(), "huyen huyen").unwrap();
        record_search_in(dir.path(), "tu tien").unwrap();
        let searched = load_persisted_from(dir.path()).unwrap();
        assert_eq!(searched.recent_searches, vec!["tu tien", "huyen huyen"]);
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

        let cleared = clear_history_in(dir.path()).unwrap();
        assert!(cleared.history.is_empty());
    }
}
