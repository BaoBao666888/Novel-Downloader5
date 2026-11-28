use std::collections::{BTreeMap, HashMap};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use novel_studio_core::CoreError;
use novel_studio_core::vbook::browser_bridge::{
    VBookBrowserBackend, VBookBrowserBridgeServer, VBookBrowserScope, url_matches_any_pattern,
};
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const MAX_WAIT_MS: u64 = 60_000;
const CALLBACK_TIMEOUT: Duration = Duration::from_secs(8);

const BROWSER_INITIALIZATION: &str = r#"(function(){
  if (window.__nsVbookInit) return;
  window.__nsVbookInit = true;
  window.__nsVbookUrls = [];
  const variables = new Map();
  window.__nsVbookVariables = variables;
  const putVariable = (key, value) => {
    if (variables.has(String(key)) || variables.size < 256) variables.set(String(key), String(value ?? ""));
  };
  window._callNativeFunction = packet => {
    try {
      const [method, key, value] = JSON.parse(packet);
      if (method === "putVariable") putVariable(key, value);
    } catch (_) {}
  };
  if (window.Cache) window.Cache.putVariable = putVariable;
  else window.Cache = { putVariable };
  function rec(u) {
    try {
      if (!u || typeof u !== 'string') return;
      const url = new URL(u, location.href);
      if (!/^https?:$/.test(url.protocol)) return;
      if (window.__nsVbookUrls.length >= 2048) window.__nsVbookUrls.shift();
      if (!window.__nsVbookUrls.includes(url.href)) window.__nsVbookUrls.push(url.href);
    } catch (_) {}
  }
  if (typeof window.fetch === 'function') {
    var origFetch = window.fetch;
    window.fetch = function(input) {
      try { rec(typeof input === 'string' ? input : (input && input.url ? input.url : '')); } catch(_){}
      return origFetch.apply(this, arguments);
    };
  }
  if (window.XMLHttpRequest && window.XMLHttpRequest.prototype) {
    var origOpen = window.XMLHttpRequest.prototype.open;
    window.XMLHttpRequest.prototype.open = function(method, url) {
      try { rec(String(url || '')); } catch(_){}
      return origOpen.apply(this, arguments);
    };
  }
})();"#;

pub struct VBookBrowserBridgeState {
    server: Mutex<Option<(VBookBrowserBridgeServer, Arc<DesktopVBookBrowserBackend>)>>,
}

impl Default for VBookBrowserBridgeState {
    fn default() -> Self {
        Self {
            server: Mutex::new(None),
        }
    }
}

impl VBookBrowserBridgeState {
    pub fn init(&self, app: AppHandle) -> Result<(), String> {
        let mut guard = self
            .server
            .lock()
            .map_err(|_| "Browser bridge state lock failed".to_owned())?;
        if guard.is_some() {
            return Ok(());
        }
        let backend = Arc::new(DesktopVBookBrowserBackend::new(app));
        let server =
            VBookBrowserBridgeServer::start(backend.clone()).map_err(|err| err.to_string())?;
        *guard = Some((server, backend));
        Ok(())
    }

    pub fn open_runner_scope(&self) -> Result<Option<VBookBrowserScope>, CoreError> {
        let guard = self.server.lock().map_err(|_| "Trình duyệt đang bận.")?;
        guard
            .as_ref()
            .map(|(srv, _)| srv.open_runner_scope())
            .transpose()
    }

    fn backend(&self) -> Result<Arc<DesktopVBookBrowserBackend>, String> {
        self.server
            .lock()
            .map_err(|_| "Trình duyệt đang bận.")?
            .as_ref()
            .map(|(_, backend)| backend.clone())
            .ok_or_else(|| "Trình duyệt chưa sẵn sàng.".into())
    }

    pub fn is_ready(&self) -> bool {
        self.server
            .lock()
            .map(|guard| guard.is_some())
            .unwrap_or(false)
    }
}

struct SessionEntry {
    label: String,
    user_agent: String,
    pending_cookies: Vec<String>,
    nav_urls: Arc<Mutex<Vec<String>>>,
    load_signal: Arc<(Mutex<u64>, Condvar)>,
    window_created: bool,
}

type LoadSignal = Arc<(Mutex<u64>, Condvar)>;
type EnsureWindowHandle = (WebviewWindow, LoadSignal, Arc<Mutex<Vec<String>>>);

pub struct DesktopVBookBrowserBackend {
    app: AppHandle,
    next_session: AtomicU64,
    sessions: Mutex<HashMap<String, SessionEntry>>,
}

impl DesktopVBookBrowserBackend {
    pub fn new(app: AppHandle) -> Self {
        Self {
            app,
            next_session: AtomicU64::new(1),
            sessions: Mutex::new(HashMap::new()),
        }
    }

    fn find_playable(
        &self,
        location: &str,
        user_agent: Option<&str>,
        referer: Option<&str>,
    ) -> Result<String, CoreError> {
        let page = crate::shared_browser::parse_web_url(location)?;
        let id = self.create_session()?;
        let result = (|| {
            if let Some(agent) = user_agent.and_then(player_user_agent) {
                self.set_user_agent(&id, agent)?;
            }
            let referer = player_referer(referer);
            let initial = if referer.is_some() {
                Url::parse("about:blank")?
            } else {
                page.clone()
            };
            let (window, _, _) = self.ensure_window(&id, initial)?;
            if let Some(referer) = referer {
                navigate_player(&window, page.clone(), referer)?;
            }
            let deadline = Instant::now() + Duration::from_secs(9);
            let script = r#"JSON.stringify({
                base: location.href,
                media: [...document.querySelectorAll('video, audio, video source, audio source')]
                    .map(el => el.currentSrc || el.src || '').filter(Boolean).slice(0, 24),
                hls: [...(window.__nsVbookUrls || []), ...performance.getEntriesByType('resource').slice(-200).map(entry => entry.name)]
                    .filter(url => typeof url === 'string' && /\.(?:m3u8|mpd|mp4|m4v|webm|mkv|mov|mp3|m4a|aac|flac|ogg|opus|wav)(?:[?#]|$)/i.test(url)).slice(-24)
            })"#;
            #[derive(serde::Deserialize)]
            struct Found {
                base: String,
                media: Vec<String>,
                hls: Vec<String>,
            }
            loop {
                thread::sleep(Duration::from_millis(220));
                if let Ok(raw) = self.eval_and_collect(&window, script)
                    && let Ok(found) = ::serde_json::from_str::<Found>(&raw)
                {
                    let base = Url::parse(&found.base).unwrap_or_else(|_| page.clone());
                    let is_manifest = |url: &Url| {
                        let p = url.path().to_ascii_lowercase();
                        p.ends_with(".m3u8") || p.ends_with(".mpd")
                    };
                    let candidates: Vec<Url> = found
                        .hls
                        .iter()
                        .rev()
                        .chain(found.media.iter())
                        .filter_map(|raw| base.join(raw).ok())
                        .filter(|url| crate::shared_browser::parse_web_url(url.as_str()).is_ok())
                        .collect();
                    if let Some(url) = candidates
                        .iter()
                        .find(|u| is_manifest(u))
                        .or_else(|| candidates.first())
                    {
                        return Ok(url.to_string());
                    }
                }
                if Instant::now() >= deadline {
                    return Err("Không tìm thấy luồng phát trên trang này.".into());
                }
            }
        })();
        let _ = self.close_session(&id);
        result
    }

    fn ensure_window(
        &self,
        session_id: &str,
        initial_url: Url,
    ) -> Result<EnsureWindowHandle, CoreError> {
        let (label, ua, cookies, nav_urls, load_signal, already_created) = {
            let mut guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
            let sess = guard
                .get_mut(session_id)
                .ok_or("Browser session không tồn tại hoặc đã đóng.")?;
            (
                sess.label.clone(),
                sess.user_agent.clone(),
                sess.pending_cookies.clone(),
                Arc::clone(&sess.nav_urls),
                Arc::clone(&sess.load_signal),
                sess.window_created,
            )
        };

        if already_created && let Some(win) = self.app.get_webview_window(&label) {
            return Ok((win, load_signal, nav_urls));
        }

        crate::shared_browser::prepare_shared_profile(&self.app)?;
        let data_dir = crate::shared_browser::shared_browser_webview_dir(&self.app)?;
        let nav_urls_hook = Arc::clone(&nav_urls);
        let load_hook = Arc::clone(&load_signal);

        let mut init_js = BROWSER_INITIALIZATION.to_owned();
        let initial_origin = serde_json::to_string(&initial_url.origin().ascii_serialization())?;
        for c in &cookies {
            if let Ok(lit) = serde_json::to_string(c) {
                init_js.push_str(&format!(
                    "\ntry {{ if (location.origin === {initial_origin}) document.cookie = {lit}; }} catch(_){{}}"
                ));
            }
        }

        let checkpoint_app = self.app.clone();
        let mut builder =
            WebviewWindowBuilder::new(&self.app, label.clone(), WebviewUrl::External(initial_url))
                .title("vBook Browser Bridge")
                .inner_size(1024.0, 720.0)
                .visible(false)
                .data_directory(data_dir)
                .initialization_script(&init_js)
                .on_navigation(move |url| {
                    let s = url.as_str();
                    if let Ok(mut list) = nav_urls_hook.lock()
                        && !list.iter().any(|u| u == s)
                    {
                        list.push(s.to_owned());
                    }
                    url.as_str() == "about:blank" || crate::shared_browser::is_allowed_web_url(url)
                })
                .on_new_window(|_, _| NewWindowResponse::Deny)
                .on_page_load(move |_win, payload| {
                    if matches!(payload.event(), PageLoadEvent::Finished) {
                        crate::shared_browser::note_cookie_target(&checkpoint_app, payload.url());
                        crate::shared_browser::schedule_cookie_checkpoint(&checkpoint_app);
                        let (lock, cvar) = &*load_hook;
                        if let Ok(mut load_gen) = lock.lock() {
                            *load_gen += 1;
                            cvar.notify_all();
                        }
                    }
                });

        if !ua.is_empty() {
            builder = builder.user_agent(&ua);
        }

        let win = builder
            .build()
            .map_err(|err| format!("Không tạo được WebView2 bridge session: {err}"))?;

        let registered = self.sessions.lock().is_ok_and(|mut sessions| {
            if let Some(sess) = sessions.get_mut(session_id) {
                sess.window_created = true;
                true
            } else {
                false
            }
        });
        if !registered {
            let _ = win.destroy();
            return Err("Phiên WebView đã kết thúc.".into());
        }
        Ok((win, load_signal, nav_urls))
    }

    fn evaluate(
        &self,
        win: &WebviewWindow,
        script: &str,
        timeout: Duration,
    ) -> Result<serde_json::Value, CoreError> {
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        win.eval_with_callback(script, move |result| {
            let _ = tx.try_send(result);
        })?;
        let result = rx
            .recv_timeout(timeout)
            .map_err(|_| "Hết thời gian chờ kết quả WebView.")?;
        if result.len() > 16 * 1024 * 1024 {
            return Err("Kết quả WebView vượt giới hạn dung lượng.".into());
        }
        if result.trim().is_empty() {
            return Ok(serde_json::Value::Null);
        }
        Ok(serde_json::from_str(&result)?)
    }

    fn eval_and_collect(&self, win: &WebviewWindow, expression: &str) -> Result<String, CoreError> {
        let value = self.evaluate(win, expression, CALLBACK_TIMEOUT)?;
        Ok(match value {
            serde_json::Value::Null => String::new(),
            serde_json::Value::String(text) => text,
            value => value.to_string(),
        })
    }

    fn session_window(&self, session_id: &str) -> Result<WebviewWindow, CoreError> {
        let label = self
            .sessions
            .lock()
            .map_err(|_| "Session lock poisoned")?
            .get(session_id)
            .ok_or("Browser session không tồn tại.")?
            .label
            .clone();
        self.app
            .get_webview_window(&label)
            .ok_or_else(|| "Browser session chưa mở trang nào.".into())
    }

    fn start_navigation(
        &self,
        session_id: &str,
        raw_url: &str,
    ) -> Result<(WebviewWindow, LoadSignal, u64), CoreError> {
        // vBook extensions may start a script-only session on a blank page.
        let parsed = if raw_url.trim() == "about:blank" {
            Url::parse("about:blank")?
        } else {
            crate::shared_browser::parse_web_url(raw_url)?
        };
        crate::shared_browser::note_cookie_target(&self.app, &parsed);
        let was_created = {
            let sessions = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
            let session = sessions
                .get(session_id)
                .ok_or("Browser session không tồn tại.")?;
            session
                .nav_urls
                .lock()
                .map_err(|_| "Navigation state unavailable")?
                .clear();
            session.window_created
        };
        let (window, load_signal, _) = self.ensure_window(session_id, parsed.clone())?;
        let target = if was_created {
            let start = *load_signal.0.lock().map_err(|_| "Load lock poisoned")?;
            window.navigate(parsed)?;
            start + 1
        } else {
            1
        };
        Ok((window, load_signal, target))
    }

    fn record_url(&self, session_id: &str, url: &str) {
        if let Ok(guard) = self.sessions.lock()
            && let Some(sess) = guard.get(session_id)
            && let Ok(mut list) = sess.nav_urls.lock()
            && !list.iter().any(|u| u == url)
        {
            list.push(url.to_owned());
        }
    }
}

impl Drop for DesktopVBookBrowserBackend {
    fn drop(&mut self) {
        if let Ok(mut guard) = self.sessions.lock() {
            for (_, sess) in guard.drain() {
                if let Some(win) = self.app.get_webview_window(&sess.label) {
                    let _ = win.destroy();
                }
            }
        }
    }
}

impl VBookBrowserBackend for DesktopVBookBrowserBackend {
    fn source_cookie(&self, source: &str) -> Result<String, CoreError> {
        Ok(crate::shared_browser::export_cookies_for_url(
            &self.app, source,
        )?)
    }

    fn set_source_cookie(&self, source: &str, value: &str) -> Result<(), CoreError> {
        Ok(crate::shared_browser::set_site_cookie(
            &self.app, source, value,
        )?)
    }

    fn create_session(&self) -> Result<String, CoreError> {
        let id = format!("vb-{}", self.next_session.fetch_add(1, Ordering::Relaxed));
        let label = format!("vbook-bridge-{id}");
        let mut guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
        guard.insert(
            id.clone(),
            SessionEntry {
                label,
                user_agent: String::new(),
                pending_cookies: Vec::new(),
                nav_urls: Arc::new(Mutex::new(Vec::new())),
                load_signal: Arc::new((Mutex::new(0), Condvar::new())),
                window_created: false,
            },
        );
        Ok(id)
    }

    fn set_user_agent(&self, session_id: &str, user_agent: &str) -> Result<(), CoreError> {
        let mut guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
        let sess = guard
            .get_mut(session_id)
            .ok_or("Browser session không tồn tại.")?;
        sess.user_agent = user_agent.trim().to_owned();
        Ok(())
    }

    fn set_cookie(
        &self,
        session_id: &str,
        cookies: &BTreeMap<String, String>,
        cookie_header: Option<&str>,
    ) -> Result<(), CoreError> {
        let mut entries = Vec::new();
        for (k, v) in cookies {
            entries.push(format!("{k}={v}; path=/"));
        }
        if let Some(raw) = cookie_header {
            for part in raw.split(';') {
                let trimmed = part.trim();
                if !trimmed.is_empty() && trimmed.contains('=') {
                    entries.push(format!("{trimmed}; path=/"));
                }
            }
        }
        let label = {
            let mut guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
            let sess = guard
                .get_mut(session_id)
                .ok_or("Browser session không tồn tại.")?;
            sess.pending_cookies.extend(entries.iter().cloned());
            if sess.window_created {
                Some(sess.label.clone())
            } else {
                None
            }
        };
        if let Some(lbl) = label
            && let Some(win) = self.app.get_webview_window(&lbl)
        {
            for entry in entries {
                if let Ok(lit) = serde_json::to_string(&entry) {
                    let _ = win.eval(format!("try {{ document.cookie = {lit}; }} catch(_){{}}"));
                }
            }
        }
        Ok(())
    }

    fn launch(&self, session_id: &str, url: &str, timeout_ms: u64) -> Result<String, CoreError> {
        let (win, load_signal, target_gen) = self.start_navigation(session_id, url)?;
        let wait_limit = Duration::from_millis(timeout_ms.clamp(200, MAX_WAIT_MS));
        let deadline = Instant::now() + wait_limit;
        let (lock, cvar) = &*load_signal;
        let mut load_gen = lock.lock().map_err(|_| "Load lock poisoned")?;
        while *load_gen < target_gen {
            let now = Instant::now();
            if now >= deadline {
                break;
            }
            let (next_gen, _) = cvar
                .wait_timeout(load_gen, deadline - now)
                .map_err(|_| "Load wait poisoned")?;
            load_gen = next_gen;
        }
        drop(load_gen);

        self.eval_and_collect(
            &win,
            "(document.documentElement ? document.documentElement.outerHTML : '')",
        )
    }

    fn launch_async(&self, session_id: &str, url: &str) -> Result<(), CoreError> {
        self.start_navigation(session_id, url).map(|_| ())
    }

    fn call_js(
        &self,
        session_id: &str,
        script: &str,
        timeout_ms: u64,
    ) -> Result<String, CoreError> {
        let window = self.session_window(session_id)?;
        let timeout = Duration::from_millis(timeout_ms.clamp(100, MAX_WAIT_MS));
        let script = format!("{BROWSER_INITIALIZATION}\n{script}");
        let result = self.evaluate(&window, &script, timeout)?;
        Ok(result.as_str().unwrap_or_default().to_owned())
    }

    fn stored_var(&self, session_id: &str, key: &str) -> Result<Option<String>, CoreError> {
        let window = self.session_window(session_id)?;
        let key = serde_json::to_string(key)?;
        let value = self.evaluate(
            &window,
            &format!("(window.__nsVbookVariables?.get({key}) ?? null)"),
            CALLBACK_TIMEOUT,
        )?;
        Ok(value.as_str().map(ToOwned::to_owned))
    }

    fn load_html(
        &self,
        session_id: &str,
        base_url: &str,
        html: &str,
        timeout_ms: u64,
    ) -> Result<(), CoreError> {
        let target_url = if matches!(base_url.trim(), "" | "about:blank") {
            Url::parse("about:blank")?
        } else {
            crate::shared_browser::parse_web_url(base_url)?
        };
        if !base_url.trim().is_empty() {
            self.record_url(session_id, target_url.as_str());
        }
        let (win, _, _) = self.ensure_window(session_id, target_url)?;
        let html_lit = serde_json::to_string(html)?;
        let script = format!(
            "{BROWSER_INITIALIZATION}\nwindow.__nsVbookVariables?.clear(); document.open(); document.write({html_lit}); document.close();"
        );
        win.eval(&script)
            .map_err(|err| format!("Không nạp được HTML vào WebView2: {err}"))?;
        let pause = timeout_ms.min(250);
        if pause > 0 {
            thread::sleep(Duration::from_millis(pause));
        }
        Ok(())
    }

    fn run_js(&self, session_id: &str, script: &str, wait_ms: u64) -> Result<String, CoreError> {
        let label = {
            let guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
            let sess = guard
                .get(session_id)
                .ok_or("Browser session không tồn tại.")?;
            sess.label.clone()
        };
        let win = self
            .app
            .get_webview_window(&label)
            .ok_or("Browser session chưa mở trang nào.")?;
        win.eval(format!("{BROWSER_INITIALIZATION}\n{script}"))
            .map_err(|err| format!("Thực thi JS thất bại: {err}"))?;
        if wait_ms > 0 {
            thread::sleep(Duration::from_millis(wait_ms.min(MAX_WAIT_MS)));
        }
        self.eval_and_collect(
            &win,
            "(document.documentElement ? document.documentElement.outerHTML : '')",
        )
    }

    fn get_html(&self, session_id: &str, wait_ms: u64) -> Result<String, CoreError> {
        if wait_ms > 0 {
            thread::sleep(Duration::from_millis(wait_ms.min(MAX_WAIT_MS)));
        }
        let label = {
            let guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
            let sess = guard
                .get(session_id)
                .ok_or("Browser session không tồn tại.")?;
            sess.label.clone()
        };
        let win = self
            .app
            .get_webview_window(&label)
            .ok_or("Browser session chưa mở trang nào.")?;
        self.eval_and_collect(
            &win,
            "(document.documentElement ? document.documentElement.outerHTML : '')",
        )
    }

    fn get_var(&self, session_id: &str, key: &str) -> Result<String, CoreError> {
        let label = {
            let guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
            let sess = guard
                .get(session_id)
                .ok_or("Browser session không tồn tại.")?;
            sess.label.clone()
        };
        let win = self
            .app
            .get_webview_window(&label)
            .ok_or("Browser session chưa mở trang nào.")?;
        let key_lit = serde_json::to_string(key)?;
        self.eval_and_collect(&win, &format!("window[{key_lit}]"))
    }

    fn urls(&self, session_id: &str) -> Result<Vec<String>, CoreError> {
        let (label, nav_urls, created) = {
            let guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
            let sess = guard
                .get(session_id)
                .ok_or("Browser session không tồn tại.")?;
            (
                sess.label.clone(),
                Arc::clone(&sess.nav_urls),
                sess.window_created,
            )
        };
        let mut out = nav_urls.lock().map(|list| list.clone()).unwrap_or_default();
        if created
            && let Some(win) = self.app.get_webview_window(&label)
            && let Ok(js_urls) =
                self.eval_and_collect(&win, r#"([...(window.__nsVbookUrls || []), ...performance
                    .getEntriesByType('resource').slice(-2048).map(entry => entry.name)].join('\n'))"#)
        {
            for line in js_urls.lines() {
                let u = line.trim();
                if !u.is_empty() && !out.iter().any(|existing| existing == u) {
                    out.push(u.to_owned());
                }
            }
        }
        Ok(out)
    }

    fn wait_url(
        &self,
        session_id: &str,
        patterns: &[String],
        timeout_ms: u64,
    ) -> Result<(), CoreError> {
        let deadline = Instant::now() + Duration::from_millis(timeout_ms.clamp(100, MAX_WAIT_MS));
        loop {
            let collected = self.urls(session_id)?;
            if url_matches_any_pattern(&collected, patterns) {
                return Ok(());
            }
            if Instant::now() >= deadline {
                return Err(format!("Hết thời gian chờ URL khớp {:?}", patterns).into());
            }
            thread::sleep(Duration::from_millis(120));
        }
    }

    fn close_session(&self, session_id: &str) -> Result<(), CoreError> {
        let removed = {
            let mut guard = self.sessions.lock().map_err(|_| "Session lock poisoned")?;
            guard.remove(session_id)
        };
        if let Some(sess) = removed
            && let Some(win) = self.app.get_webview_window(&sess.label)
        {
            let _ = win.destroy();
        }
        Ok(())
    }
}

pub fn open_visible_page(
    app: &AppHandle,
    title: &str,
    location: &str,
    player: bool,
) -> Result<(), String> {
    crate::shared_browser::show_in_shared_browser(app, location, Some(title), player).map(|_| ())
}

fn player_user_agent(value: &str) -> Option<&str> {
    let value = value.trim();
    (!value.is_empty() && value.len() <= 512 && value.bytes().all(|byte| (32..127).contains(&byte)))
        .then_some(value)
}

fn player_referer(referer: Option<&str>) -> Option<Url> {
    let mut url = crate::shared_browser::parse_web_url(referer?).ok()?;
    url.set_fragment(None);
    Some(url)
}

fn navigate_player(window: &WebviewWindow, url: Url, referer: Url) -> Result<(), String> {
    #[cfg(windows)]
    {
        use webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT;
        use webview2_com::{WebResourceRequestedEventHandler, take_pwstr};
        use windows::core::{HSTRING, PWSTR};
        let (sender, receiver) = std::sync::mpsc::sync_channel(1);
        window
            .with_webview(move |platform| {
                let result = (|| -> windows::core::Result<()> {
                    unsafe {
                        let webview = platform.controller().CoreWebView2()?;
                        if referer.scheme() == "https" && url.scheme() == "http" {
                            return webview.Navigate(&HSTRING::from(url.as_str()));
                        }
                        // Chromium can discard Referer on a constructed navigation request.
                        // Set it on the first document request for this exact URL instead.
                        let mut document = url.clone();
                        document.set_fragment(None);
                        let filter = document.as_str().replace('?', "\\?").replace('*', "\\*");
                        webview.AddWebResourceRequestedFilter(
                            &HSTRING::from(filter),
                            COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT,
                        )?;
                        let mut sent = false;
                        let mut handler = 0;
                        webview.add_WebResourceRequested(
                            &WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
                                let Some(args) = args.filter(|_| !sent) else {
                                    return Ok(());
                                };
                                let request = args.Request()?;
                                let mut address = PWSTR::null();
                                request.Uri(&mut address)?;
                                if take_pwstr(address) == document.as_str() {
                                    sent = true;
                                    request.Headers()?.SetHeader(
                                        &HSTRING::from("Referer"),
                                        &HSTRING::from(referer.as_str()),
                                    )?;
                                }
                                Ok(())
                            })),
                            &mut handler,
                        )?;
                        webview.Navigate(&HSTRING::from(url.as_str()))
                    }
                })();
                let _ = sender.send(result.map_err(|err| err.to_string()));
            })
            .map_err(|err| err.to_string())?;
        receiver
            .recv_timeout(CALLBACK_TIMEOUT)
            .map_err(|_| "Không mở được trang phát WebView.")?
    }
    #[cfg(not(windows))]
    {
        let _ = referer;
        window.navigate(url).map_err(|err| err.to_string())
    }
}

#[tauri::command]
pub async fn vbook_auto_media(
    app: AppHandle,
    url: String,
    user_agent: Option<String>,
    referer: Option<String>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<VBookBrowserBridgeState>()
            .backend()?
            .find_playable(&url, user_agent.as_deref(), referer.as_deref())
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

static PLAYER_NUMBER: AtomicU64 = AtomicU64::new(1);

#[derive(Default)]
pub struct PlayerPages(Mutex<HashMap<String, Vec<u8>>>);

pub fn serve_player_page(
    context: tauri::UriSchemeContext<'_, tauri::Wry>,
    request: tauri::http::Request<Vec<u8>>,
) -> tauri::http::Response<Vec<u8>> {
    use tauri::http::{Method, Response, StatusCode, header};
    let label = context.webview_label();
    let root = format!("/{label}");
    let pages = context.app_handle().state::<PlayerPages>();
    let body = if request.method() == Method::GET && label.starts_with("vbook-player-") {
        pages.0.lock().ok().and_then(|pages| {
            let content = pages.get(label)?;
            if request.uri().path() == root {
                Some((
                    format!(r#"<!doctype html><meta charset="utf-8"><title>Trình phát vBook</title>
<style>html,body{{margin:0;height:100%;background:#101216;overflow:hidden}}iframe{{width:100%;height:100%;border:0}}</style>
<iframe title="Trình phát vBook" src="{root}/content" sandbox="allow-scripts" allow="fullscreen; autoplay" allowfullscreen></iframe>"#).into_bytes(),
                    "default-src 'none'; frame-src 'self'; style-src 'unsafe-inline'; base-uri 'none'",
                ))
            } else if request.uri().path() == format!("{root}/content") {
                Some((content.clone(), "sandbox allow-scripts"))
            } else {
                None
            }
        })
    } else {
        None
    };
    match body {
        Some((body, policy)) => Response::builder()
            .header(header::CONTENT_TYPE, "text/html; charset=utf-8")
            .header(header::CONTENT_SECURITY_POLICY, policy)
            .header(header::CACHE_CONTROL, "no-store")
            .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
            .header(header::REFERRER_POLICY, "no-referrer")
            .body(body)
            .expect("valid player response"),
        None => Response::builder()
            .status(StatusCode::NOT_FOUND)
            .body(Vec::new())
            .expect("valid response status"),
    }
}

#[tauri::command]
pub async fn vbook_webview_player(
    app: AppHandle,
    title: String,
    html: String,
    base: String,
    url: Option<String>,
    referer: Option<String>,
    user_agent: Option<String>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let remote = url
            .as_deref()
            .map(crate::shared_browser::parse_web_url)
            .transpose()?;
        if remote.is_none() && (html.len() > 500_000 || html.trim().is_empty()) {
            return Err("Trang phát trống hoặc quá dài.".into());
        }
        let base_tag = if remote.is_some() || base.trim().is_empty() {
            String::new()
        } else {
            let url = crate::shared_browser::parse_web_url(&base)?;
            let escaped = url
                .as_str()
                .replace('&', "&amp;")
                .replace('"', "&quot;")
                .replace('<', "&lt;");
            format!(r#"<base href="{escaped}">"#)
        };
        let label = format!(
            "vbook-player-{}",
            PLAYER_NUMBER.fetch_add(1, Ordering::Relaxed)
        );
        crate::shared_browser::prepare_shared_profile(&app)?;
        let data_dir = crate::shared_browser::shared_browser_webview_dir(&app)?;
        let pages = app.state::<PlayerPages>();
        let referer = player_referer(referer.as_deref());
        let location = if let Some(url) = remote.clone() {
            let initial = if referer.is_some() {
                Url::parse("about:blank").map_err(|err| err.to_string())?
            } else {
                url
            };
            WebviewUrl::External(initial)
        } else {
            let local = Url::parse(&format!("studio-player://localhost/{label}"))
                .map_err(|err| err.to_string())?;
            pages
                .0
                .lock()
                .map_err(|_| "Trình phát đang bận.")?
                .insert(label.clone(), format!("{base_tag}{html}").into_bytes());
            WebviewUrl::CustomProtocol(local)
        };

        let checkpoint_app = app.clone();
        let mut builder = WebviewWindowBuilder::new(&app, &label, location)
            .title(title.chars().take(150).collect::<String>())
            .inner_size(950.0, 605.0)
            .data_directory(data_dir)
            .on_navigation(|url| {
                url.scheme() == "studio-player"
                    || url.as_str() == "about:blank"
                    || crate::shared_browser::is_allowed_web_url(url)
            })
            .on_new_window(|_, _| NewWindowResponse::Deny)
            .on_page_load(move |_, payload| {
                if matches!(payload.event(), PageLoadEvent::Finished)
                    && crate::shared_browser::is_allowed_web_url(payload.url())
                {
                    crate::shared_browser::note_cookie_target(&checkpoint_app, payload.url());
                    crate::shared_browser::schedule_cookie_checkpoint(&checkpoint_app);
                }
            });
        if let Some(agent) = user_agent.as_deref().and_then(player_user_agent) {
            builder = builder.user_agent(agent);
        }
        match builder.build() {
            Ok(player) => {
                if let (Some(url), Some(referer)) = (remote, referer)
                    && let Err(err) = navigate_player(&player, url, referer)
                {
                    let _ = player.destroy();
                    return Err(err);
                }
                let event_app = app.clone();
                player.on_window_event(move |event| {
                    if matches!(event, tauri::WindowEvent::Destroyed)
                        && let Ok(mut pages) = event_app.state::<PlayerPages>().0.lock()
                    {
                        pages.remove(&label);
                    }
                });
                let _ = player.set_focus();
                Ok(())
            }
            Err(error) => {
                if let Ok(mut pages) = pages.0.lock() {
                    pages.remove(&label);
                }
                Err(error.to_string())
            }
        }
    })
    .await
    .map_err(|err| err.to_string())?
}
