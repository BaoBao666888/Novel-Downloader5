use std::fs::{self, File};
use std::io::{BufReader, ErrorKind};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tempfile::NamedTempFile;

const DEFAULT_HOME_URL: &str = "https://wikicv.org/";
const MAX_HISTORY_ENTRIES: usize = 500;
const MAX_BOOKMARKS: usize = 300;
const TAB_LABEL_PREFIX: &str = "shared-browser-";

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
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct PersistedBrowserState {
    #[serde(default)]
    bookmarks: Vec<BrowserBookmark>,
    #[serde(default)]
    history: Vec<BrowserHistoryEntry>,
}

pub struct SharedBrowserState {
    next_id: AtomicU64,
    io_lock: Mutex<()>,
    tabs: Mutex<TabRegistry>,
}

#[derive(Default)]
struct TabRegistry {
    active_tab_id: Option<u64>,
    tabs: Vec<BrowserTabInfo>,
}

impl Default for SharedBrowserState {
    fn default() -> Self {
        Self {
            next_id: AtomicU64::new(1),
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
        return Err("Trình duyệt chung chỉ mở liên kết HTTP/HTTPS an toàn.".to_owned());
    }
    Ok(parsed)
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

fn record_history_in(root: &Path, title: &str, url: &str) -> Result<(), String> {
    let mut data = load_persisted_from(root)?;
    let now = now_ms();
    let cleaned_title = title.trim();
    let final_title = if cleaned_title.is_empty() {
        url.to_owned()
    } else {
        cleaned_title.chars().take(180).collect()
    };
    if let Some(last) = data.history.first_mut()
        && last.url == url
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
                url: url.to_owned(),
                visited_at_ms: now,
            },
        );
        if data.history.len() > MAX_HISTORY_ENTRIES {
            data.history.truncate(MAX_HISTORY_ENTRIES);
        }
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

fn clear_history_in(root: &Path) -> Result<PersistedBrowserState, String> {
    let mut data = load_persisted_from(root)?;
    data.history.clear();
    save_persisted_to(root, &data)?;
    Ok(data)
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

    // Truy vấn win.url()/win.title() ngoài khóa tabs để không bao giờ kẹt với luồng UI WebView2.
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
    Ok(SharedBrowserSnapshot {
        tabs: tabs_snapshot.0,
        active_tab_id: tabs_snapshot.1,
        bookmarks: persisted.bookmarks,
        history: persisted.history,
    })
}

impl TabRegistry {
    fn clone_snapshot_parts(&self) -> (Vec<BrowserTabInfo>, Option<u64>) {
        (self.tabs.clone(), self.active_tab_id)
    }
}

fn record_history_for_app(app: &AppHandle, title: &str, url: &str) {
    let state = app.state::<SharedBrowserState>();
    let Ok(_guard) = state.io_lock.lock() else {
        return;
    };
    if let Ok(root) = shared_browser_root(app) {
        let _ = record_history_in(&root, title, url);
    }
}

pub fn open_in_shared_browser(
    app: &AppHandle,
    raw_url: &str,
    title_hint: Option<&str>,
    new_tab: bool,
) -> Result<SharedBrowserSnapshot, String> {
    let url = parse_web_url(raw_url)?;
    let url_str = url.to_string();
    let display_title = title_hint
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| url.host_str().unwrap_or("Trình duyệt chung"))
        .to_owned();

    let state = app.state::<SharedBrowserState>();
    let target_existing = if !new_tab {
        let mut reg = state
            .tabs
            .lock()
            .map_err(|_| "Trạng thái trình duyệt đang bận.".to_owned())?;
        reg.tabs
            .retain(|t| app.get_webview_window(&t.label).is_some());
        let chosen = reg
            .active_tab_id
            .and_then(|id| reg.tabs.iter().find(|t| t.id == id))
            .or_else(|| reg.tabs.last());
        chosen.map(|t| (t.id, t.label.clone()))
    } else {
        None
    };

    if let Some((tab_id, label)) = target_existing
        && let Some(win) = app.get_webview_window(&label)
    {
        win.navigate(url).map_err(|err| err.to_string())?;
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
        record_history_for_app(app, &display_title, &url_str);
        return build_snapshot(app);
    }

    let tab_id = state.next_id.fetch_add(1, Ordering::Relaxed);
    let label = format!("{TAB_LABEL_PREFIX}{tab_id}");
    let webview_dir = shared_browser_webview_dir(app)?;

    let nav_app = app.clone();
    let nav_label = label.clone();
    let newwin_app = app.clone();
    let close_app = app.clone();

    let builder = WebviewWindowBuilder::new(app, label.clone(), WebviewUrl::External(url))
        .title(&display_title)
        .inner_size(1100.0, 740.0)
        .data_directory(webview_dir)
        .on_navigation(move |nav_url| {
            if !is_allowed_web_url(nav_url) {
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
                tab.url = nav_str.clone();
                tab.title = title_now.clone();
            }
            record_history_for_app(&nav_app, &title_now, &nav_str);
            true
        })
        .on_new_window(move |target_url, _| {
            if is_allowed_web_url(&target_url) {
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
        if let tauri::WindowEvent::Destroyed = event
            && let Ok(mut reg) = close_app.state::<SharedBrowserState>().tabs.lock()
        {
            reg.tabs.retain(|t| t.id != tab_id);
            if reg.active_tab_id == Some(tab_id) {
                reg.active_tab_id = reg.tabs.last().map(|t| t.id);
            }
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
            url: url_str.clone(),
            zoom: 1.0,
        });
        reg.active_tab_id = Some(tab_id);
    }
    record_history_for_app(app, &display_title, &url_str);
    build_snapshot(app)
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
        let parsed = parse_web_url(&url)?;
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
                tab.url = url_str.clone();
                tab.label.clone()
            };
            reg.active_tab_id = Some(tab_id);
            label
        };
        if let Some(win) = app.get_webview_window(&label) {
            win.navigate(parsed).map_err(|err| err.to_string())?;
            win.set_focus().map_err(|err| err.to_string())?;
        }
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_shared_browser_urls_and_blocks_internal_schemes() {
        assert_eq!(parse_web_url("").unwrap().as_str(), DEFAULT_HOME_URL);
        assert_eq!(
            parse_web_url("wikicv.net/truyen/test").unwrap().as_str(),
            "https://wikicv.net/truyen/test"
        );
        assert!(parse_web_url("http://127.0.0.1:8080/page").is_ok());

        for bad in [
            "javascript:alert(1)",
            "file:///C:/Windows/System32",
            "tauri://localhost",
            "https://ipc.localhost/invoke",
            "https://tauri.localhost/index.html",
            "https://user:pass@wikicv.org/",
        ] {
            assert!(parse_web_url(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn persists_bookmarks_and_caps_history_at_500() {
        let dir = tempfile::tempdir().unwrap();
        let saved = add_bookmark_in(dir.path(), "Trang chủ", "https://wikicv.org/").unwrap();
        assert_eq!(saved.bookmarks.len(), 1);
        assert_eq!(saved.bookmarks[0].title, "Trang chủ");

        // Duplicate URL updates title instead of adding duplicate row
        let updated = add_bookmark_in(dir.path(), "Wikidich", "https://wikicv.org/").unwrap();
        assert_eq!(updated.bookmarks.len(), 1);
        assert_eq!(updated.bookmarks[0].title, "Wikidich");

        let removed = remove_bookmark_in(dir.path(), &updated.bookmarks[0].id).unwrap();
        assert!(removed.bookmarks.is_empty());

        for i in 0..510 {
            record_history_in(
                dir.path(),
                &format!("Trang {i}"),
                &format!("https://example.org/p/{i}"),
            )
            .unwrap();
        }
        let persisted = load_persisted_from(dir.path()).unwrap();
        assert_eq!(persisted.history.len(), MAX_HISTORY_ENTRIES);
        assert_eq!(persisted.history[0].url, "https://example.org/p/509");

        let cleared = clear_history_in(dir.path()).unwrap();
        assert!(cleared.history.is_empty());
    }
}
