use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use novel_studio_core::library;
use novel_studio_core::vbook::customize::ExtensionActions;
use novel_studio_core::vbook::download::{
    ChapterRequestWindow, DownloadPreferences, VBookBatchDownloadResult, VBookChapterFailure, VBookDownloadItem,
    VBookExportFormat, collect_chapters_configured, download_chapters_to_file_configured,
    next_request_delay, reuse_read_cache,
};
use novel_studio_core::vbook::model::{
    InstalledExtension, VBookBatchUpdateResult, VBookRefreshResult, VBookWorkspaceSnapshot,
};
use novel_studio_core::vbook::offline::{self, OfflineBook};
use novel_studio_core::vbook::runner::{
    CoreVBookExecutor, RunnerStatus, SourceWebContext, VBookAiReply, VBookChapterContent,
    VBookChatMessage, VBookDetail, VBookMediaImage, VBookResolvedTrack, VBookRunnerService,
    VBookSearchPage, VBookTocItem, VBookTranslateMeta, VBookTranslateResult, VBookTtsAudio,
    VBookTtsVoice,
};
use novel_studio_core::vbook::store::{DatabaseEdit, ExtensionDatabaseRow, VBookExtensionStore};
use tauri::{AppHandle, Emitter, Manager, Window};
use tauri_plugin_dialog::DialogExt;

#[derive(Default)]
pub struct VBookDownloadState {
    pub(crate) active: AtomicBool,
    pub(crate) cancel: AtomicBool,
}

pub(crate) struct DownloadGuard<'a>(&'a AtomicBool);

impl Drop for DownloadGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

pub(crate) fn start_direct_transfer(app: &AppHandle) -> Result<(&VBookDownloadState, DownloadGuard<'_>), String> {
    let state = app.state::<VBookDownloadState>().inner();
    if state.active.swap(true, Ordering::SeqCst) {
        return Err("Đang có một lượt tải hoặc xuất truyện khác.".into());
    }
    state.cancel.store(false, Ordering::SeqCst);
    Ok((state, DownloadGuard(&state.active)))
}

pub(crate) struct SourceDownloadCooldown<'a> {
    queue: tauri::State<'a, crate::vbook_queue::VBookQueue>,
    extension: &'a InstalledExtension,
    preferences: DownloadPreferences,
    pub(crate) window: ChapterRequestWindow,
}

impl Drop for SourceDownloadCooldown<'_> {
    fn drop(&mut self) {
        if self.window.started() {
            self.queue.set_source_cooldown(
            &self.extension.id,
                Duration::from_millis(next_request_delay(self.extension, self.preferences)),
            );
        }
    }
}

pub(crate) fn direct_download_window<'a>(
    app: &'a AppHandle,
    extension: &'a InstalledExtension,
    preferences: DownloadPreferences,
) -> Result<SourceDownloadCooldown<'a>, String> {
    let queue = app.state::<crate::vbook_queue::VBookQueue>();
    let window = ChapterRequestWindow::new(queue.next_source_download(&extension.id)?);
    Ok(SourceDownloadCooldown { queue, extension, preferences, window })
}

use crate::vbook_browser::VBookBrowserBridgeState;
use crate::winhttp_transport::open_desktop_vbook_transport;

pub fn download_active(app: &AppHandle) -> bool {
    app.state::<VBookDownloadState>()
        .active
        .load(Ordering::SeqCst)
}

pub const VBOOK_DIR_ENV: &str = "NOVEL_STUDIO_VBOOK_DIR";
pub const VBOOK_MOCK_RUNNER_ENV: &str = "NOVEL_STUDIO_VBOOK_MOCK_RUNNER";

fn is_mock_runner_enabled() -> bool {
    matches!(
        std::env::var(VBOOK_MOCK_RUNNER_ENV)
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase()
            .as_str(),
        "1" | "true" | "yes"
    )
}

const BUNDLED_RUNNER_SHA256: Option<&str> = option_env!("NOVEL_STUDIO_BUNDLED_RUNNER_SHA256");

fn verify_bundled_runner(path: &std::path::Path) -> bool {
    use sha2::{Digest, Sha256};
    use std::io::Read;
    use std::sync::Mutex;
    use std::time::SystemTime;

    type FileStamp = (PathBuf, u64, SystemTime);
    static VERIFIED: Mutex<Option<FileStamp>> = Mutex::new(None);

    let Some(expected) = BUNDLED_RUNNER_SHA256 else {
        return true;
    };
    let verify = || -> std::io::Result<bool> {
        let mut file = std::fs::File::open(path)?;
        let meta = file.metadata()?;
        let stamp = (path.to_path_buf(), meta.len(), meta.modified()?);
        let mut verified = VERIFIED
            .lock()
            .map_err(|_| std::io::Error::other("Runner verification lock unavailable"))?;
        if verified.as_ref() == Some(&stamp) {
            return Ok(true);
        }
        let mut digest = Sha256::new();
        let mut buffer = [0u8; 64 * 1024];
        loop {
            let size = file.read(&mut buffer)?;
            if size == 0 {
                break;
            }
            digest.update(&buffer[..size]);
        }
        let valid = format!("{:x}", digest.finalize()) == expected;
        *verified = valid.then_some(stamp);
        Ok(valid)
    };
    verify().unwrap_or(false)
}

fn bundled_rust_runner(app: &AppHandle) -> Option<PathBuf> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    if crate::release_trust::required() {
        let trust = app.state::<crate::release_trust::ReleaseTrust>();
        if trust.includes(crate::release_trust::SEALED_RUNNER) {
            return crate::sealed_runner::open(app, &trust);
        }
    }
    let binary = app
        .path()
        .resolve(
            "runtime/vbook-runner-private.exe",
            tauri::path::BaseDirectory::Resource,
        )
        .ok()?;
    let verified = if crate::release_trust::required() {
        app.state::<crate::release_trust::ReleaseTrust>().verify_file(crate::release_trust::RUNNER, &binary)
    } else {
        verify_bundled_runner(&binary)
    };
    (verified && binary.is_file()).then_some(binary)
}

pub(crate) fn trusted_rust_runner(app: &AppHandle) -> Option<PathBuf> {
    let dev_runner = (!crate::release_trust::required() && BUNDLED_RUNNER_SHA256.is_none())
        .then(|| std::env::var_os("NOVEL_STUDIO_VBOOK_RUST_RUNNER"))
        .flatten()
        .filter(|path| !path.is_empty())
        .map(PathBuf::from);
    dev_runner.or_else(|| bundled_rust_runner(app))
}

pub(crate) fn open_executor(app: &AppHandle) -> CoreVBookExecutor {
    let rust_runner = trusted_rust_runner(app);
    let bridge_app = app.clone();
    let cookie_app = app.clone();
    let qt_app = app.clone();
    CoreVBookExecutor::open_sidecar(!crate::release_trust::required() && is_mock_runner_enabled(), rust_runner, move || {
        bridge_app
            .try_state::<VBookBrowserBridgeState>()
            .map(|state| state.open_runner_scope())
            .transpose()
            .map(Option::flatten)
    })
    .with_quick_translate(move |args| crate::quick_translate::runner_translate(&qt_app, None, args))
    .with_source_web(move |storage, source| {
        Some(SourceWebContext {
            origin: source_origin(source)?,
            cookie: source_cookie_header(&cookie_app, storage, source, None).unwrap_or_default(),
            user_agent: crate::shared_browser::webview_user_agent(&cookie_app),
        })
    })
}

pub fn resolve_vbook_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Ok(raw) = std::env::var(VBOOK_DIR_ENV) {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            return Ok(PathBuf::from(trimmed));
        }
    }
    let root = crate::app_storage::root(app)?;
    Ok(root.join("vbook-extensions"))
}

pub fn install_bundled_extensions(app: &AppHandle) -> Result<(), String> {
    let archive = app
        .path()
        .resolve(
            "extensions/fanqie-bridge.zip",
            tauri::path::BaseDirectory::Resource,
        )
        .map_err(|err| err.to_string())?;
    match fs::read(archive) {
        Ok(bytes) if !crate::release_trust::required() || app.state::<crate::release_trust::ReleaseTrust>()
            .verify_bytes(crate::release_trust::FANQIE, &bytes) => open_store(app)?
                .ensure_bundled_fanqie(&bytes)
                .map_err(|err| err.to_string()),
        Ok(_) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(err.to_string()),
    }
}

pub(crate) fn open_store(app: &AppHandle) -> Result<VBookExtensionStore, String> {
    let dir = resolve_vbook_dir(app)?;
    VBookExtensionStore::new(dir).map_err(|err| err.to_string())
}

#[tauri::command]
pub async fn vbook_get_snapshot(app: AppHandle) -> Result<VBookWorkspaceSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_store(&app)?.snapshot().map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_add_repo(app: AppHandle, url: String) -> Result<VBookWorkspaceSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_store(&app)?
            .add_repo(&url)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_remove_repo(
    app: AppHandle,
    url: String,
) -> Result<VBookWorkspaceSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_store(&app)?
            .remove_repo(&url)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_toggle_repo(
    app: AppHandle,
    url: String,
    enabled: bool,
) -> Result<VBookWorkspaceSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_store(&app)?
            .toggle_repo(&url, enabled)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_refresh_repos(app: AppHandle) -> Result<VBookRefreshResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let snapshot = store.snapshot().map_err(|err| err.to_string())?;
        let hint = snapshot
            .repos
            .iter()
            .find(|r| r.enabled)
            .map(|r| r.url.clone())
            .unwrap_or_default();
        let mut transport = open_desktop_vbook_transport(&hint)
            .map_err(|err| err.to_string())?
            .with_browser_session(&app);
        store
            .refresh_repos(&mut transport)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_install_from_url(
    app: AppHandle,
    url: String,
    target_installed_id: Option<String>,
) -> Result<InstalledExtension, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut transport = open_desktop_vbook_transport(&url)
            .map_err(|err| err.to_string())?
            .with_browser_session(&app);
        store
            .install_from_url(&url, target_installed_id.as_deref(), &mut transport)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_update_extension(
    app: AppHandle,
    installed_id: String,
) -> Result<InstalledExtension, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let snap = store.snapshot().map_err(|err| err.to_string())?;
        let hint = snap
            .updates
            .iter()
            .find(|u| u.installed_id == installed_id)
            .map(|u| u.remote.path.clone())
            .unwrap_or_default();
        let mut transport = open_desktop_vbook_transport(&hint)
            .map_err(|err| err.to_string())?
            .with_browser_session(&app);
        store
            .update_extension(&installed_id, &mut transport)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_update_all(app: AppHandle) -> Result<VBookBatchUpdateResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let snap = store.snapshot().map_err(|err| err.to_string())?;
        let hint = snap
            .updates
            .first()
            .map(|u| u.remote.path.clone())
            .unwrap_or_default();
        let mut transport = open_desktop_vbook_transport(&hint)
            .map_err(|err| err.to_string())?
            .with_browser_session(&app);
        store
            .update_all_extensions(&mut transport)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_pick_and_install_local_zip(
    window: Window,
    app: AppHandle,
) -> Result<Option<InstalledExtension>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(selected) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn gói nguồn mở rộng vBook (.zip)")
            .add_filter("vBook Extension ZIP", &["zip"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = selected.into_path().map_err(|err| err.to_string())?;
        let filename = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("plugin.zip")
            .to_owned();
        if !filename.to_ascii_lowercase().ends_with(".zip") {
            return Err("Chỉ hỗ trợ cài đặt gói nguồn mở rộng định dạng .zip.".into());
        }
        let bytes = fs::read(&path).map_err(|err| format!("Không đọc được tệp ZIP: {err}"))?;
        let store = open_store(&app)?;
        let installed = store
            .install_from_local_zip(&filename, &bytes)
            .map_err(|err| err.to_string())?;
        Ok(Some(installed))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_restore_bundled_fanqie(
    app: AppHandle,
) -> Result<VBookWorkspaceSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_store(&app)?
            .restore_bundled_fanqie()
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_uninstall_extension(
    app: AppHandle,
    installed_id: String,
) -> Result<VBookWorkspaceSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_store(&app)?
            .uninstall_extension(&installed_id)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_toggle_pin_extension(
    app: AppHandle,
    installed_id: String,
    pinned: bool,
) -> Result<VBookWorkspaceSnapshot, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_store(&app)?
            .set_extension_pinned(&installed_id, pinned)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

type ExtensionValues = BTreeMap<String, serde_json::Value>;

fn source_origin(source: &str) -> Option<String> {
    let url = tauri::Url::parse(source).ok()?;
    matches!(url.scheme(), "http" | "https").then(|| url.origin().ascii_serialization())
}

fn source_cookie_store(storage: &Path) -> crate::secret_store::SessionSecretStore {
    crate::secret_store::SessionSecretStore::new(storage.with_extension("cookie"))
}

fn source_cookie_header(
    app: &AppHandle,
    storage: &Path,
    source: &str,
    replacement: Option<&str>,
) -> Result<String, String> {
    let origin = source_origin(source).ok_or("Nguồn này chưa có địa chỉ web.")?;
    // Serialize legacy conversion with edits, including a request to clear the site.
    static SOURCE_COOKIES: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let _migration = SOURCE_COOKIES.lock().map_err(|_| "Kho cookie đang bận.")?;
    let secret = source_cookie_store(storage);
    let legacy = secret.load().ok().flatten();
    let previous = legacy.as_deref().and_then(|saved| {
        let (scope, cookie) = saved.split_once('\t')?;
        (scope == origin).then_some(cookie)
    });
    let header = crate::shared_browser::site_cookie_header(app, source, replacement, previous)?;
    if previous.is_some() {
        secret.clear()?;
    }
    Ok(header)
}

#[tauri::command]
pub async fn vbook_source_cookie(
    app: AppHandle,
    installed_id: String,
    value: Option<String>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let ext = store
            .get_installed(&installed_id)
            .map_err(|err| err.to_string())?;
        let path = store.storage_file(&ext.id).map_err(|err| err.to_string())?;
        source_cookie_header(&app, &path, &ext.source, value.as_deref())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_extension_storage(
    app: AppHandle,
    installed_id: String,
    key: Option<String>,
    value: Option<serde_json::Value>,
) -> Result<ExtensionValues, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        match key {
            Some(key) => store.edit_extension_storage(&installed_id, &key, value),
            None => store.read_extension_storage(&installed_id),
        }
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_extension_database(
    app: AppHandle,
    installed_id: String,
    table: String,
    book: String,
    edit: Option<DatabaseEdit>,
) -> Result<Vec<ExtensionDatabaseRow>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        open_store(&app)?
            .extension_database_rows(&installed_id, &table, &book, edit)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_save_extension_config(
    app: AppHandle,
    installed_id: String,
    config_json: String,
    dynamic_changes: Option<ExtensionValues>,
) -> Result<InstalledExtension, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let static_settings = serde_json::from_str(&config_json).map_err(|err| err.to_string())?;
        open_store(&app)?
            .save_extension_settings(
                &installed_id,
                static_settings,
                dynamic_changes.unwrap_or_default(),
            )
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_dynamic_settings(
    app: AppHandle,
    installed_id: String,
    changes: ExtensionValues,
) -> Result<ExtensionValues, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        VBookRunnerService::new(&store)
            .dynamic_settings(&installed_id, changes, &mut open_executor(&app))
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_extension_actions(
    app: AppHandle,
    installed_id: String,
) -> Result<ExtensionActions, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        VBookRunnerService::new(&store)
            .extension_actions(&installed_id, &mut open_executor(&app))
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_run_extension_action(
    app: AppHandle,
    installed_id: String,
    key: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        VBookRunnerService::new(&store)
            .run_extension_action(&installed_id, &key, &mut open_executor(&app))
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_read_delay(
    app: AppHandle,
    installed_id: String,
    preferences: DownloadPreferences,
) -> Result<u64, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let extension = open_store(&app)?
            .get_installed(&installed_id)
            .map_err(|err| err.to_string())?;
        Ok(next_request_delay(&extension, preferences))
    })
    .await
    .map_err(|err| err.to_string())?
}

pub(crate) fn cover_bytes(
    app: &AppHandle,
    url: &str,
    referer: Option<&str>,
    installed_id: Option<&str>,
) -> Result<(Vec<u8>, &'static str), String> {
    use base64::{Engine, engine::general_purpose::STANDARD};
    use crate::reader_cache::{self, IMAGES};
    let mut target = crate::shared_browser::parse_web_url(url)?;
    let mut script = None;
    let mut policy = None;
    if let Some(fragment) = target.fragment() {
        let mut options = target.clone();
        options.set_query(Some(fragment));
        for (key, value) in options.query_pairs() {
            match key.as_ref() {
                "script" => script = Some(value.into_owned()),
                "referrerpolicy" => policy = Some(value.into_owned()),
                _ => {}
            }
        }
    }
    target.set_fragment(None);
    let validated_image = |bytes: Vec<u8>| {
        if let Some(ext) = offline::image_suffix(&bytes) {
            return Ok((bytes, ext));
        }
        #[cfg(windows)]
        if offline::is_heif(&bytes) {
            return crate::cover_image::decode_heif(&bytes).map(|png| (png, "png"));
        }
        Err("Nguồn không trả ảnh bìa hợp lệ.".to_owned())
    };
    if let Some(script) = script {
        let id = installed_id.ok_or("Thiếu nguồn để tải ảnh bìa.")?;
        let store = open_store(app)?;
        let ext = store.get_installed(id).map_err(|error| error.to_string())?;
        let generation = reader_cache::generation();
        let slot = reader_cache::cache_slot(app, IMAGES, &ext, &("cover", target.as_str(), &script));
        if let Some(data) = reader_cache::load::<String>(slot.as_deref())
            && let Ok(result) = STANDARD.decode(&data).map_err(|err| err.to_string()).and_then(validated_image)
        {
            return Ok(result);
        }
        let data = VBookRunnerService::new(&store)
            .image_script(id, &script, target.as_str(), &mut open_executor(app))
            .map_err(|err| err.to_string())?;
        let result = validated_image(STANDARD.decode(&data).map_err(|err| err.to_string())?)?;
        let label = reader_cache::CacheLabel {
            source: ext.name,
            book: String::new(),
            book_url: referer.unwrap_or_default().to_owned(),
            chapter_url: String::new(),
            chapter: String::new(),
            page: None,
        };
        reader_cache::save(slot.as_deref(), &label, &data, generation);
        return Ok(result);
    }
    let mut headers = BTreeMap::from([(
        "Accept".into(),
        "image/avif,image/webp,image/png,image/jpeg,image/gif,image/*;q=0.8,*/*;q=0.5".into(),
    )]);
    let read_cover = |address: &tauri::Url, headers| {
        let bytes = crate::winhttp_transport::read_vbook_auxiliary(address.as_str(), headers)
            .map_err(|error| error.to_string())?;
        validated_image(bytes)
    };
    if policy.as_deref() != Some("no-referrer")
        && let Some(mut page) = referer
            .and_then(|url| crate::shared_browser::parse_web_url(url).ok())
    {
        page.set_fragment(None);
        let address = if policy.as_deref() == Some("origin") {
            format!("{}/", page.origin().ascii_serialization())
        } else {
            page.to_string()
        };
        headers.insert("Referer".into(), address);
        if let Ok(cover) = read_cover(&target, headers.clone()) {
            return Ok(cover);
        }
        headers.remove("Referer");
    }
    read_cover(&target, headers.clone()).or_else(|err| {
        let public = fanqie_public_cover(&target).ok_or(err.clone())?;
        read_cover(&public, headers).map_err(|_| err)
    })
}

// The Fanqie source uses this public origin for unadorned artwork keys.
fn fanqie_public_cover(source: &tauri::Url) -> Option<tauri::Url> {
    let host = source.host_str()?
        .strip_suffix("-reading-sign.fqnovelpic.com")?
        .strip_prefix('p')?;
    if host.is_empty() || !host.bytes().all(|byte| byte.is_ascii_digit()) {
        return None;
    }
    let (key, transform) = source.path().strip_prefix('/')?.split_once("~tplv-")?;
    if !transform.ends_with(".heic")
        || !key.split('/').all(|part| !part.is_empty() && part != "." && part != ".."
            && part.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"._-".contains(&byte))) {
        return None;
    }
    tauri::Url::parse(&format!("https://p6-novel.byteimg.com/origin/{key}")).ok()
}

#[tauri::command]
pub async fn vbook_fetch_cover(
    app: AppHandle,
    url: String,
    referer: Option<String>,
    installed_id: Option<String>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (bytes, ext) = cover_bytes(&app, &url, referer.as_deref(), installed_id.as_deref())?;
        let mime = if ext == "jpg" { "jpeg" } else { ext };
        let data = novel_studio_core::vbook::package::encode_base64(&bytes);
        Ok(format!("data:image/{mime};base64,{data}"))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn vbook_save_cover(
    app: AppHandle,
    url: String,
    referer: Option<String>,
    title: String,
    installed_id: Option<String>,
) -> Result<bool, String> {
    use tauri_plugin_dialog::DialogExt;
    tauri::async_runtime::spawn_blocking(move || {
        let (bytes, ext) = cover_bytes(&app, &url, referer.as_deref(), installed_id.as_deref())?;
        let title = sanitize_filename_part(&title, "Bia truyen");
        let Some(file) = app
            .dialog()
            .file()
            .set_title("Lưu ảnh bìa")
            .set_file_name(format!("{title}.{ext}"))
            .add_filter("Ảnh bìa", &[ext])
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let path = file.into_path().map_err(|error| error.to_string())?;
        fs::write(path, bytes).map_err(|error| error.to_string())?;
        Ok(true)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn vbook_fetch_danmaku(
    url: String,
    headers: BTreeMap<String, String>,
) -> Result<tauri::ipc::Response, String> {
    use std::io::Read;
    tauri::async_runtime::spawn_blocking(move || {
        const MAX: u64 = 8 << 20;
        let bytes = crate::winhttp_transport::read_vbook_auxiliary(&url, headers)
            .map_err(|error| error.to_string())?;
        let inflated = |reader: &mut dyn Read| -> Option<Vec<u8>> {
            let mut data = Vec::new();
            reader.take(MAX + 1).read_to_end(&mut data).ok()?;
            (!data.is_empty() && data.len() as u64 <= MAX).then_some(data)
        };
        let result = if bytes.starts_with(&[0x1f, 0x8b]) {
            inflated(&mut flate2::read::GzDecoder::new(bytes.as_slice()))
                .ok_or("Dữ liệu bình luận nén không hợp lệ.")?
        } else if bytes
            .get(..2)
            .is_some_and(|head| head[0] == 0x78 && u16::from_be_bytes([head[0], head[1]]) % 31 == 0)
        {
            inflated(&mut flate2::read::ZlibDecoder::new(bytes.as_slice()))
                .ok_or("Dữ liệu bình luận nén không hợp lệ.")?
        } else if std::str::from_utf8(&bytes).is_err() {
            inflated(&mut flate2::read::DeflateDecoder::new(bytes.as_slice())).unwrap_or(bytes)
        } else {
            bytes
        };
        Ok(tauri::ipc::Response::new(result))
    })
    .await
    .map_err(|error| error.to_string())?
}

#[derive(serde::Deserialize)]
pub struct SubtitleBookContext {
    pub(crate) extension: String,
    pub(crate) book_url: String,
    pub(crate) chapter_url: String,
    pub(crate) title: String,
    pub(crate) book_title: String,
}

#[tauri::command]
pub async fn vbook_fetch_subtitle(
    app: AppHandle,
    url: String,
    headers: BTreeMap<String, String>,
    book: Option<SubtitleBookContext>,
) -> Result<String, String> {
    use crate::reader_cache::{self, CHAPTERS, CacheLabel};
    tauri::async_runtime::spawn_blocking(move || {
        let token = reader_cache::generation();
        let store = book.as_ref().map(|_| open_store(&app)).transpose()?;
        let slot = book.as_ref().zip(store.as_ref()).and_then(|(book, store)| {
            if book.book_url.trim().is_empty()
                || book.chapter_url.trim().is_empty()
                || book.book_url.len() > 8192
                || book.chapter_url.len() > 8192
            {
                return None;
            }
            let ext = store.get_installed(&book.extension).ok()?;
            let slot = reader_cache::cache_slot(
                &app,
                CHAPTERS,
                &ext,
                &(
                    "subtitle",
                    &book.book_url,
                    &book.chapter_url,
                    &url,
                    &headers,
                ),
            )?;
            let label = CacheLabel {
                source: ext.name,
                book: book.book_title.chars().take(200).collect(),
                book_url: book.book_url.clone(),
                chapter_url: book.chapter_url.clone(),
                chapter: format!(
                    "Phụ đề · {}",
                    book.title.chars().take(200).collect::<String>()
                ),
                page: None,
            };
            Some((slot, label))
        });
        if let Some((path, _)) = &slot
            && let Ok(Some(text)) = reader_cache::load_caption(&app, path, token)
        {
            return Ok(text);
        }
        let text = crate::winhttp_transport::read_vbook_subtitle(&url, headers)
            .map_err(|err| err.to_string())?;
        if let Some((path, label)) = &slot
            && (text.contains("-->") || text.contains("[Events]") && text.contains("Dialogue:"))
        {
            let _ = reader_cache::save_caption(&app, path, label, &text, token);
        }
        Ok(text)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_open_website(
    app: AppHandle,
    installed_id: String,
    playback: Option<String>,
    page: Option<String>,
) -> Result<(), String> {
    let ext = open_store(&app)?
        .get_installed(&installed_id)
        .map_err(|err| err.to_string())?;
    let player = playback.is_some();
    let location = playback
        .as_deref()
        .or(page.as_deref())
        .unwrap_or(&ext.source);
    crate::vbook_browser::open_visible_page(&app, &ext.name, location, player)
}

#[tauri::command]
pub fn studio_webview_version() -> Option<String> {
    tauri::webview_version().ok()
}

#[tauri::command]
pub async fn vbook_runner_status(app: AppHandle) -> Result<RunnerStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let bridge_ready = app
            .try_state::<VBookBrowserBridgeState>()
            .is_some_and(|state| state.is_ready());
        Ok(open_executor(&app).status(bridge_ready))
    })
    .await
    .map_err(|err| err.to_string())?
}

pub(crate) fn sanitize_filename_part(raw: &str, fallback: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| {
            if c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
                ' '
            } else {
                c
            }
        })
        .collect();
    let collapsed = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    let truncated: String = collapsed.chars().take(64).collect();
    if truncated.is_empty() {
        fallback.to_owned()
    } else {
        truncated
    }
}

pub(crate) fn offline_folder(
    app: &AppHandle,
    extension: &str,
    url: &str,
) -> Result<PathBuf, String> {
    let root = crate::app_storage::root(app)?;
    let dir = offline::book_folder(&root, extension, url);
    if !crate::reader_cache::safe_subdir(&root, &dir.join("chapters")) {
        return Err("Thư mục tải truyện không hợp lệ.".into());
    }
    Ok(dir)
}

#[derive(serde::Serialize)]
pub struct OfflineDownloadResult {
    total: usize,
    succeeded: usize,
    failed: usize,
    failures: Vec<VBookChapterFailure>,
    cancelled: bool,
}

#[tauri::command]
pub async fn vbook_offline_book(
    app: AppHandle,
    extension: String,
    url: String,
) -> Result<Option<OfflineBook>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let folder = offline_folder(&app, &extension, &url)?;
        Ok(offline::load(&folder))
    })
    .await
    .map_err(|err| err.to_string())?
}

pub(crate) fn cached_text_chapter(
    app: &AppHandle,
    extension: &InstalledExtension,
    item: &VBookDownloadItem,
    hint: &Option<String>,
) -> Option<(String, String)> {
    let candidates = [hint.as_deref(), Some("novel"), Some("chinese_novel"), None];
    for index in 0..candidates.len() {
        let hint = candidates[index];
        if index > 0 && candidates[..index].contains(&hint) {
            continue;
        }
        let slot = crate::reader_cache::cache_slot(
            app, crate::reader_cache::CHAPTERS, extension, &(&item.url, hint),
        );
        if let Some(VBookChapterContent::Novel { title, text, .. }) =
            crate::reader_cache::load(slot.as_deref())
            && !text.trim().is_empty()
        {
            return Some((if title.is_empty() { item.title.clone() } else { title }, text));
        }
    }
    None
}

pub(crate) fn download_turn(
    app: &AppHandle,
    book: &OnlineVisit,
    extension: &InstalledExtension,
    items: &[VBookDownloadItem],
    prefs: DownloadPreferences,
    cancel: &AtomicBool,
) -> Result<(Vec<VBookDownloadItem>, Option<String>), String> {
    let folder = offline_folder(app, &book.extension, &book.url)?;
    let store = open_store(app)?;
    let service = VBookRunnerService::new(&store);
    let use_cache = reuse_read_cache(&extension.config_schema, &extension.user_config, prefs);
    if book.content_type == "comic" {
        let item = &items[0];
        if offline::comic_pages(&folder, &item.url).is_none() {
            let content = service
                .chap(
                    &book.extension,
                    &item.url,
                    Some("comic"),
                    &mut open_executor(app),
                )
                .map_err(|err| err.to_string())?;
            let VBookChapterContent::Comic { images } = content else {
                return Err("Nguồn không trả truyện tranh.".into());
            };
            offline::save_comic(&crate::offline_codec::RunnerCodec(&app), &folder, &item.url, images.len(), |index| {
                use base64::Engine;
                let until = std::time::Instant::now()
                    + std::time::Duration::from_millis(next_request_delay(extension, prefs));
                while std::time::Instant::now() < until {
                    if cancel.load(Ordering::Relaxed) {
                        return Err("Đã hủy tải.".into());
                    }
                    std::thread::sleep(
                        until
                            .saturating_duration_since(std::time::Instant::now())
                            .min(std::time::Duration::from_millis(50)),
                    );
                }
                if cancel.load(Ordering::Relaxed) {
                    return Err("Đã hủy tải.".into());
                }
                let label = crate::reader_cache::CacheLabel {
                    source: extension.name.clone(),
                    book: book.title.clone(),
                    book_url: book.url.clone(),
                    chapter_url: item.url.clone(),
                    chapter: item.title.clone(),
                    page: Some(index + 1),
                };
                let encoded = read_image(
                    app,
                    &store,
                    extension,
                    &images[index],
                    &label,
                    use_cache,
                    false,
                )?;
                Ok(base64::engine::general_purpose::STANDARD.decode(encoded)?)
            })
            .map_err(|err| err.to_string())?;
        }
        return Ok((vec![item.clone()], None));
    }
    let hint = Some(book.content_type.clone());
    let result = collect_chapters_configured(
        &service,
        &book.extension,
        hint.as_deref(),
        items,
        || open_executor(app),
        cancel,
        |_| {},
        |item| {
            offline::read(&crate::offline_codec::RunnerCodec(&app), &folder, &item.url).or_else(|| {
                use_cache
                    .then(|| cached_text_chapter(app, extension, item, &hint))
                    .flatten()
            })
        },
        prefs,
        None,
        |item, title, text| {
            offline::save_chapter(&crate::offline_codec::RunnerCodec(&app), &folder, &item.url, title, text)?;
            Ok(VBookDownloadItem {
                title: title.into(),
                ..item.clone()
            })
        },
    )
    .map_err(|err| err.to_string())?;
    Ok((
        result.downloaded,
        result
            .failures
            .into_iter()
            .next()
            .map(|failure| failure.error),
    ))
}

#[tauri::command]
pub async fn vbook_download_offline(
    app: AppHandle,
    book: OnlineVisit,
    mut items: Vec<VBookDownloadItem>,
    preferences: Option<DownloadPreferences>,
) -> Result<OfflineDownloadResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if !book.valid() || matches!(book.content_type.as_str(), "audio" | "video" | "comic") {
            return Err("Tải ngoại tuyến hiện hỗ trợ truyện chữ.".into());
        }
        let state = app.state::<VBookDownloadState>();
        if state.active.swap(true, Ordering::SeqCst) {
            return Err("Đang có một lượt tải vBook khác đang chạy.".into());
        }
        state.cancel.store(false, Ordering::SeqCst);
        let _guard = DownloadGuard(&state.active);
        let folder = offline_folder(&app, &book.extension, &book.url)?;
        let store = open_store(&app)?;
        let service = VBookRunnerService::new(&store);
        let extension = store
            .get_installed(&book.extension)
            .map_err(|err| err.to_string())?;
        if items.is_empty() {
            return Err("Chưa chọn chương nào để tải.".into());
        }
        crate::reader_access::record(
            &app, crate::reader_access::Allowance::Download, &book.extension, &book.url,
            crate::reader_access::is_vip(&app),
        )?;
        let prefs = preferences.unwrap_or_default();
        items.sort_by_key(|item| item.index);
        let cooldown = direct_download_window(&app, &extension, prefs)?;
        let use_cache = reuse_read_cache(&extension.config_schema, &extension.user_config, prefs);
        let hint = Some(book.content_type.clone());
        let result = collect_chapters_configured(
            &service,
            &book.extension,
            Some(&book.content_type),
            &items,
            || open_executor(&app),
            &state.cancel,
            |progress| {
                let _ = app.emit("vbook-download-progress", progress);
            },
            |item| {
                offline::read(&crate::offline_codec::RunnerCodec(&app), &folder, &item.url).or_else(|| {
                    use_cache
                        .then(|| cached_text_chapter(&app, &extension, item, &hint))
                        .flatten()
                })
            },
            prefs,
            Some(&cooldown.window),
            |item, title, text| {
                offline::save_chapter(&crate::offline_codec::RunnerCodec(&app), &folder, &item.url, title, text)?;
                Ok(VBookDownloadItem {
                    title: title.into(),
                    ..item.clone()
                })
            },
        )
        .map_err(|err| err.to_string())?;
        let succeeded = result.downloaded.len();
        offline::merge_index(&folder, book, result.downloaded).map_err(|err| err.to_string())?;
        Ok(OfflineDownloadResult {
            total: items.len(),
            succeeded,
            failed: result.failures.len(),
            failures: result.failures,
            cancelled: result.cancelled,
        })
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn vbook_export_chapters(
    window: Window,
    app: AppHandle,
    installed_id: String,
    book_title: String,
    content_type_hint: Option<String>,
    mut items: Vec<VBookDownloadItem>,
    format: VBookExportFormat,
    book_url: Option<String>,
    preferences: Option<DownloadPreferences>,
    export_progress: tauri::ipc::Channel<novel_studio_core::vbook::download::VBookDownloadProgress>,
) -> Result<Option<VBookBatchDownloadResult>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if items.is_empty() {
            return Err("Chưa chọn chương nào để xuất.".to_owned());
        }
        crate::reader_access::require_vip(&app)?;
        items.sort_by_key(|item| item.index);
        let safe_book = sanitize_filename_part(&book_title, "vBook");
        let comic = content_type_hint.as_deref() == Some("comic");
        let (ext, filter_label, default_name) = match (comic, format) {
            (true, _) => ("cbz", "Truyện tranh CBZ", format!("{safe_book}.cbz")),
            (false, VBookExportFormat::Zip) => ("zip", "Tệp ZIP", format!("{safe_book}.zip")),
            (false, VBookExportFormat::Txt) => ("txt", "Tệp văn bản", format!("{safe_book}.txt")),
        };
        let Some(selected) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn nơi lưu truyện tải từ vBook")
            .set_file_name(&default_name)
            .add_filter(filter_label, &[ext])
            .blocking_save_file()
        else {
            return Ok(None);
        };
        let mut out_path = selected.into_path().map_err(|err| err.to_string())?;
        if out_path.extension().is_none() {
            out_path.set_extension(ext);
        }

        let (dl_state, _guard) = start_direct_transfer(&app)?;
        let notify = |progress: &novel_studio_core::vbook::download::VBookDownloadProgress| {
            let _ = app.emit("vbook-download-progress", progress);
            let _ = export_progress.send(progress.clone());
        };
        notify(&novel_studio_core::vbook::download::VBookDownloadProgress {
            total: items.len(), completed: 0, succeeded: 0, reused: 0, failed: 0,
            current_title: String::new(), cancelled: false,
        });

        let store = open_store(&app)?;
        let svc = VBookRunnerService::new(&store);
        let folder = book_url
            .as_deref()
            .and_then(|url| offline_folder(&app, &installed_id, url).ok());
        if comic {
            let folder = folder
                .as_deref()
                .ok_or("Hãy tải truyện tranh trước khi xuất.")?;
            if items
                .iter()
                .any(|chapter| offline::comic_pages(folder, &chapter.url).is_none())
            {
                return Err("Hãy tải đủ các chương tranh đã chọn trước khi xuất.".into());
            }
            offline::export_comic(&crate::offline_codec::RunnerCodec(&app), folder, &items, &out_path, &dl_state.cancel)
                .map_err(|err| err.to_string())?;
            return Ok(Some(VBookBatchDownloadResult {
                output_path: out_path.display().to_string(),
                format: VBookExportFormat::Zip,
                total: items.len(),
                succeeded: items.len(),
                failed: 0,
                cancelled: false,
                failures: Vec::new(),
            }));
        }
        let extension = store
            .get_installed(&installed_id)
            .map_err(|err| err.to_string())?;
        let prefs = preferences.unwrap_or_default();
        let cooldown = direct_download_window(&app, &extension, prefs)?;
        let use_cache = prefs.use_read_cache && reuse_read_cache(&extension.config_schema, &extension.user_config, prefs);
        let res = download_chapters_to_file_configured(
            &svc,
            &installed_id,
            &book_title,
            content_type_hint.as_deref(),
            &items,
            &out_path,
            format,
            || open_executor(&app),
            &dl_state.cancel,
            notify,
            |item| {
                folder
                    .as_ref()
                    .and_then(|folder| offline::read(&crate::offline_codec::RunnerCodec(&app), folder, &item.url))
                    .or_else(|| {
                        use_cache
                            .then(|| {
                                cached_text_chapter(&app, &extension, item, &content_type_hint)
                            })
                            .flatten()
                    })
            },
            prefs,
            Some(&cooldown.window),
        )
        .map_err(|err| err.to_string())?;

        Ok(Some(res))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_cancel_download(app: AppHandle) -> Result<(), String> {
    let dl_state = app.state::<VBookDownloadState>();
    dl_state.cancel.store(true, Ordering::SeqCst);
    Ok(())
}

const OFFLINE_IMAGE: &str = "studio-offline-page";

#[tauri::command]
pub async fn comic_page_cache(
    app: AppHandle,
    book: SubtitleBookContext,
    page: usize,
    settings: String,
    value: Option<serde_json::Value>,
    generation: Option<u64>,
) -> Result<(Option<serde_json::Value>, u64), String> {
    use crate::reader_cache;
    if book.book_url.is_empty()
        || book.chapter_url.is_empty()
        || settings.len() > 512
        || page > 100_000
    {
        return Err("Thông tin trang tranh không hợp lệ.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let token = reader_cache::generation();
        let ext = open_store(&app)?
            .get_installed(&book.extension)
            .map_err(|e| e.to_string())?;
        let key = (
            "comic-page-v1",
            &book.book_url,
            &book.chapter_url,
            page,
            &settings,
        );
        let Some(slot) = reader_cache::cache_slot(&app, reader_cache::CHAPTERS, &ext, &key) else {
            return Ok((None, token));
        };
        if let Some(value) = value {
            if value.to_string().len() > 4 << 20 {
                return Err("Kết quả trang quá lớn.".into());
            }
            let label = reader_cache::CacheLabel {
                source: ext.name,
                book: book.book_title,
                book_url: book.book_url,
                chapter_url: book.chapter_url,
                chapter: book.title,
                page: Some(page),
            };
            let generation = generation.ok_or("Thiếu phiên bộ nhớ.")?;
            if page == 0 {
                reader_cache::save_checked(&slot, &label, &value, generation)?;
            } else {
                reader_cache::save_caption(&app, &slot, &label, &value, generation)?;
            }
            Ok((None, token))
        } else {
            let cached = if page == 0 {
                reader_cache::load(Some(&slot))
            } else {
                reader_cache::load_caption(&app, &slot, token)?
            };
            Ok((cached, token))
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn vbook_read_image(
    app: AppHandle,
    installed_id: String,
    chapter_url: String,
    image: VBookMediaImage,
    chapter_title: Option<String>,
    book_title: Option<String>,
    book_url: Option<String>,
    page: Option<usize>,
    cache_image: Option<bool>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if image.url == OFFLINE_IMAGE {
            let book = book_url.as_deref().ok_or("Thiếu truyện ngoại tuyến.")?;
            let folder = offline_folder(&app, &installed_id, book)?;
            let bytes =
                offline::comic_page(&crate::offline_codec::RunnerCodec(&app), &folder, &chapter_url, page.ok_or("Thiếu số trang ảnh.")?)
                    .map_err(|err| err.to_string())?;
            return Ok(novel_studio_core::vbook::package::encode_base64(&bytes));
        }
        let store = open_store(&app)?;
        let ext = store
            .get_installed(&installed_id)
            .map_err(|err| err.to_string())?;
        let label = crate::reader_cache::CacheLabel {
            source: ext.name.clone(),
            book: book_title.unwrap_or_default(),
            book_url: book_url.unwrap_or_default(),
            chapter_url,
            chapter: chapter_title.unwrap_or_default(),
            page,
        };
        let cache = cache_image.unwrap_or(!cfg!(target_os = "android"));
        read_image(&app, &store, &ext, &image, &label, cache, cache)
    })
    .await
    .map_err(|err| err.to_string())?
}

fn read_image(
    app: &AppHandle,
    store: &VBookExtensionStore,
    ext: &InstalledExtension,
    image: &VBookMediaImage,
    label: &crate::reader_cache::CacheLabel,
    use_cache: bool,
    save_cache: bool,
) -> Result<String, String> {
    use crate::reader_cache::{self, IMAGES};
    use novel_studio_core::vbook::package::encode_base64;

    let generation = reader_cache::generation();
    let slot = if use_cache || save_cache {
        // Dimensions are layout metadata and do not identify the fetched bytes.
        let identity = VBookMediaImage {
            width: None,
            height: None,
            ..image.clone()
        };
        reader_cache::cache_slot(app, IMAGES, ext, &(&label.chapter_url, &identity))
    } else {
        None
    };
    if use_cache && let Some(data) = reader_cache::load(slot.as_deref()) {
        return Ok(data);
    }
    let service = VBookRunnerService::new(store);
    let mut headers = image.headers.clone();
    if image.referrer_policy == "no-referrer" {
        headers.retain(|name, _| !name.eq_ignore_ascii_case("referer"));
    } else if image.referrer_policy == "origin" {
        headers.retain(|name, _| !name.eq_ignore_ascii_case("referer"));
        if let Ok(url) = tauri::Url::parse(&label.chapter_url) {
            headers.insert(
                "Referer".to_owned(),
                format!("{}/", url.origin().ascii_serialization()),
            );
        }
    } else if !headers
        .keys()
        .any(|name| name.eq_ignore_ascii_case("referer"))
    {
        headers.insert("Referer".to_owned(), label.chapter_url.clone());
    }
    // An alternate URL may point at another CDN; do not send source headers to it.
    let original = tauri::Url::parse(&image.url).ok().map(|url| url.origin());
    for url in std::iter::once(&image.url).chain(image.fallback.iter()) {
        if !url.starts_with("https://") {
            continue;
        }
        let data = if image.script.is_empty() {
            let scoped = tauri::Url::parse(url)
                .ok()
                .is_some_and(|url| Some(url.origin()) == original);
            let request_headers = if scoped {
                headers.clone()
            } else {
                BTreeMap::new()
            };
            crate::winhttp_transport::read_vbook_image(url, request_headers)
                .ok()
                .and_then(|data| offline::image_suffix(&data).map(|_| encode_base64(&data)))
        } else {
            service
                .image_script(&ext.id, &image.script, url, &mut open_executor(app))
                .ok()
        };
        if let Some(data) = data {
            if save_cache {
                reader_cache::save(slot.as_deref(), label, &data, generation);
            }
            return Ok(data);
        }
    }
    Err("Không mở được trang ảnh.".into())
}

#[tauri::command]
pub async fn vbook_source_screen(
    app: AppHandle,
    installed_id: String,
    request: novel_studio_core::vbook::discovery::SourceRequest,
) -> Result<novel_studio_core::vbook::discovery::SourceResponse, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut executor = open_executor(&app);
        VBookRunnerService::new(&store)
            .source_screen(&installed_id, request, &mut executor)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_search(
    app: AppHandle,
    installed_id: String,
    query: String,
    page: Option<String>,
) -> Result<VBookSearchPage, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app);
        VBookRunnerService::new(&store)
            .search(&installed_id, &query, page.as_deref(), &mut exec)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_detail(
    app: AppHandle,
    installed_id: String,
    url: String,
) -> Result<VBookDetail, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app);
        VBookRunnerService::new(&store)
            .detail(&installed_id, &url, &mut exec)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_article(
    app: AppHandle,
    installed_id: String,
    url: String,
) -> Result<novel_studio_core::vbook::press::Article, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        VBookRunnerService::new(&store)
            .article(&installed_id, &url, &mut open_executor(&app))
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_forum_posts(
    app: AppHandle,
    installed_id: String,
    url: String,
    page: String,
) -> Result<novel_studio_core::vbook::press::ForumPage, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        VBookRunnerService::new(&store)
            .forum_posts(&installed_id, &url, &page, &mut open_executor(&app))
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_toc(
    app: AppHandle,
    installed_id: String,
    book_url: String,
) -> Result<Vec<VBookTocItem>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app);
        VBookRunnerService::new(&store)
            .toc(&installed_id, &book_url, &mut exec)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn vbook_chap(
    app: AppHandle,
    installed_id: String,
    chapter_url: String,
    content_type_hint: Option<String>,
    chapter_title: Option<String>,
    book_title: Option<String>,
    refresh: Option<bool>,
    book_url: Option<String>,
) -> Result<VBookChapterContent, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use crate::reader_cache::{self, CHAPTERS, CacheLabel};
        use novel_studio_core::vbook::store::is_bundled_fanqie;

        let generation = reader_cache::generation();

        if refresh != Some(true)
            && content_type_hint.as_deref() == Some("comic")
            && let Some(book) = book_url.as_deref()
            && let Ok(folder) = offline_folder(&app, &installed_id, book)
            && let Some(count) = offline::comic_pages(&folder, &chapter_url)
        {
            return Ok(VBookChapterContent::Comic {
                images: (0..count)
                    .map(|_| VBookMediaImage {
                        url: OFFLINE_IMAGE.into(),
                        width: None,
                        height: None,
                        script: String::new(),
                        referrer_policy: String::new(),
                        headers: BTreeMap::new(),
                        fallback: Vec::new(),
                    })
                    .collect(),
            });
        }

        if refresh != Some(true)
            && let Some(url) = book_url.as_deref()
            && let Ok(folder) = offline_folder(&app, &installed_id, url)
            && let Some((title, text)) = offline::read(&crate::offline_codec::RunnerCodec(&app), &folder, &chapter_url)
        {
            return Ok(VBookChapterContent::Novel {
                title,
                text,
                html: String::new(),
            });
        }
        let store = open_store(&app)?;
        let ext = store
            .get_installed(&installed_id)
            .map_err(|err| err.to_string())?;
        let slot = if is_bundled_fanqie(&installed_id) {
            None
        } else {
            reader_cache::cache_slot(&app, CHAPTERS, &ext, &(&chapter_url, &content_type_hint))
        };
        if refresh != Some(true)
            && let Some(data) = reader_cache::load(slot.as_deref())
        {
            return Ok(data);
        }
        let mut exec = open_executor(&app);
        let result = VBookRunnerService::new(&store)
            .chap(
                &installed_id,
                &chapter_url,
                content_type_hint.as_deref(),
                &mut exec,
            )
            .map_err(|err| err.to_string())?;
        let cached_title = match &result {
            VBookChapterContent::Novel { title, text, .. } if !text.trim().is_empty() => {
                Some(title.as_str())
            }
            VBookChapterContent::Comic { images } if !images.is_empty() => Some(""),
            _ => None,
        };
        if let Some(title) = cached_title {
            let chapter = chapter_title
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| title.to_owned());
            reader_cache::save(
                slot.as_deref(),
                &CacheLabel {
                    source: ext.name,
                    book: book_title.unwrap_or_default(),
                    book_url: book_url.unwrap_or_default(),
                    chapter_url,
                    chapter,
                    page: None,
                },
                &result,
                generation,
            );
        }
        Ok(result)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_fetch_media_resource(
    url: String,
    origin: String,
    headers: BTreeMap<String, String>,
    range: Option<(u64, u64)>,
) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        crate::winhttp_transport::read_vbook_media(&url, &origin, headers, range)
            .map(tauri::ipc::Response::new)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_resolve_track(
    app: AppHandle,
    installed_id: String,
    track_data: String,
) -> Result<VBookResolvedTrack, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app);
        VBookRunnerService::new(&store)
            .resolve_track(&installed_id, &track_data, &mut exec)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_tts_voices(
    app: AppHandle,
    installed_id: String,
) -> Result<Vec<VBookTtsVoice>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app);
        VBookRunnerService::new(&store)
            .tts_voices(&installed_id, &mut exec)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_tts_synthesize(
    app: AppHandle,
    installed_id: String,
    text: String,
    voice_id: String,
) -> Result<VBookTtsAudio, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app);
        VBookRunnerService::new(&store)
            .tts_synthesize(&installed_id, &text, &voice_id, &mut exec)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_translate_meta(
    app: AppHandle,
    installed_id: String,
) -> Result<VBookTranslateMeta, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app);
        VBookRunnerService::new(&store)
            .translate_meta(&installed_id, &mut exec)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn vbook_translate_text(
    app: AppHandle,
    installed_id: String,
    text: String,
    from: String,
    to: String,
    source: String,
    model: String,
    style: String,
    session: Option<String>,
) -> Result<VBookTranslateResult, String> {
    let cancelled = session.as_deref().map(|id| crate::offline_asr::get_session(&app, id)).transpose()?;
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app).with_cancellation(cancelled);
        VBookRunnerService::new(&store)
            .translate_text(
                &installed_id,
                &text,
                &from,
                &to,
                &source,
                &model,
                &style,
                &mut exec,
            )
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_ai_chat(
    app: AppHandle,
    installed_id: String,
    messages: Vec<VBookChatMessage>,
    selected_model: String,
) -> Result<VBookAiReply, String> {
    run_ai_chat(
        app,
        installed_id,
        messages,
        selected_model,
        (None, None),
        None,
        false,
    )
    .await
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
pub async fn vbook_ai_chat_stream(
    app: AppHandle,
    installed_id: String,
    messages: Vec<VBookChatMessage>,
    selected_model: String,
    on_token: tauri::ipc::Channel<String>,
    on_status: tauri::ipc::Channel<serde_json::Value>,
    reader_context: Option<crate::reader_ai::ReaderAiContext>,
    use_library_tools: Option<bool>,
) -> Result<VBookAiReply, String> {
    run_ai_chat(
        app,
        installed_id,
        messages,
        selected_model,
        (Some(on_token), Some(on_status)),
        reader_context,
        use_library_tools.unwrap_or(false),
    )
    .await
}

async fn run_ai_chat(
    app: AppHandle,
    installed_id: String,
    messages: Vec<VBookChatMessage>,
    selected_model: String,
    events: (
        Option<tauri::ipc::Channel<String>>,
        Option<tauri::ipc::Channel<serde_json::Value>>,
    ),
    reader_context: Option<crate::reader_ai::ReaderAiContext>,
    use_library_tools: bool,
) -> Result<VBookAiReply, String> {
    if messages.len() > 64
        || messages
            .iter()
            .map(|message| message.content.len())
            .sum::<usize>()
            > 256 * 1024
    {
        return Err("Cuộc trò chuyện quá dài. Hãy mở cuộc trò chuyện mới.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let store = open_store(&app)?;
        let mut exec = open_executor(&app);
        if reader_context.is_some() && !matches!(exec, CoreVBookExecutor::Sidecar(_)) {
            return Err("Chưa có bộ chạy vBook để AI tra truyện.".into());
        }
        if matches!(exec, CoreVBookExecutor::Sidecar(_))
            && (reader_context.is_some() || use_library_tools)
            && let Some(tools) =
                crate::reader_ai::tool_set(app.clone(), reader_context, use_library_tools)
                    .map_err(|err| err.to_string())?
        {
            exec = exec.with_reader_ai_tools(tools);
        }
        if let (Some(tokens), statuses) = events {
            use novel_studio_core::vbook::runner::VBookChatEvent;
            exec = exec.with_chat_events(move |event| match event {
                VBookChatEvent::Token(token) => {
                    let _ = tokens.send(token);
                }
                VBookChatEvent::Status(status) => {
                    if let Some(ref channel) = statuses {
                        let _ = channel.send(status);
                    }
                }
            });
        }
        VBookRunnerService::new(&store)
            .ai_chat_messages(&installed_id, &messages, &selected_model, &mut exec)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::path::Path;
    use std::sync::{
        Arc, Mutex,
        atomic::{AtomicUsize, Ordering},
    };
    use std::thread;

    use novel_studio_core::vbook::model::DEFAULT_VBOOK_REPO_URL;

    use super::*;
    use crate::winhttp_transport::VBOOK_MOCK_BASE_URL_ENV;

    static ENV_GUARD: Mutex<()> = Mutex::new(());

    fn make_stored_zip(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut cursor = std::io::Cursor::new(Vec::new());
        let stored_entries: Vec<novel_studio_core::upload::backup_zip::ZipStoredEntry> = entries
            .iter()
            .map(
                |(n, d)| novel_studio_core::upload::backup_zip::ZipStoredEntry {
                    name: (*n).to_owned(),
                    data: (*d).to_vec(),
                },
            )
            .collect();
        novel_studio_core::upload::backup_zip::write_stored_zip(&mut cursor, &stored_entries)
            .expect("write zip");
        cursor.into_inner()
    }

    #[test]
    fn desktop_vbook_transport_refreshes_installs_and_updates_via_mock_env() {
        let _guard = ENV_GUARD.lock().expect("env lock");
        let dir = tempfile::tempdir().expect("tempdir");
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
        let port = listener.local_addr().expect("addr").port();
        let ver = Arc::new(AtomicUsize::new(1));
        let stop = Arc::new(AtomicUsize::new(0));
        let ver_srv = Arc::clone(&ver);
        let stop_srv = Arc::clone(&stop);

        let srv = thread::spawn(move || {
            let _ = listener.set_nonblocking(true);
            while stop_srv.load(Ordering::Relaxed) == 0 {
                match listener.accept() {
                    Ok((mut sock, _)) => {
                        let _ = sock.set_nonblocking(false);
                        let mut buf = [0u8; 2048];
                        let n = sock.read(&mut buf).unwrap_or(0);
                        let req = String::from_utf8_lossy(&buf[..n]);
                        let path = req
                            .lines()
                            .next()
                            .and_then(|l| l.split_whitespace().nth(1))
                            .unwrap_or("/");
                        let v = ver_srv.load(Ordering::Relaxed);
                        if path == "/api/plugin.json" {
                            let body = format!(
                                r#"{{"metadata":{{"name":"WinMock"}},"data":[{{"name":"Demo Nguon","path":"ext/demo.zip","version":{v},"source":"https://demo.test","type":"novel","locale":"vi_VN","author":"Dev"}}]}}"#
                            );
                            let resp = format!(
                                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                                body.len()
                            );
                            let _ = sock.write_all(resp.as_bytes());
                        } else if path == "/api/ext/demo.zip" {
                            let pjson = format!(
                                r#"{{"metadata":{{"name":"Demo Nguon","author":"Dev","version":{v},"source":"https://demo.test","type":"novel"}},"script":{{"chap":"chap.js"}}}}"#
                            );
                            let zip = make_stored_zip(&[("plugin.json", pjson.as_bytes())]);
                            let head = format!(
                                "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                                zip.len()
                            );
                            let _ = sock.write_all(head.as_bytes());
                            let _ = sock.write_all(&zip);
                        } else {
                            let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                        }
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(std::time::Duration::from_millis(10));
                    }
                    Err(_) => break,
                }
            }
        });

        unsafe {
            std::env::set_var(VBOOK_MOCK_BASE_URL_ENV, format!("http://127.0.0.1:{port}"));
        }

        let store = VBookExtensionStore::new(dir.path()).expect("store");
        store
            .toggle_repo(DEFAULT_VBOOK_REPO_URL, false)
            .expect("disable default");
        store
            .add_repo("https://mock.invalid/api/plugin.json")
            .expect("add mock");

        let mut transport = open_desktop_vbook_transport("https://mock.invalid/api/plugin.json")
            .expect("transport");
        let r1 = store.refresh_repos(&mut transport).expect("refresh 1");
        assert_eq!(r1.snapshot.catalog.len(), 1);
        let url = r1.snapshot.catalog[0].remote.path.clone();
        let inst = store
            .install_from_url(&url, None, &mut transport)
            .expect("install v1");
        assert_eq!(inst.version, 1);

        store
            .save_extension_config_json(&inst.id, r#"{"timeout":42}"#)
            .expect("save cfg");

        ver.store(2, Ordering::Relaxed);
        let r2 = store.refresh_repos(&mut transport).expect("refresh 2");
        assert_eq!(r2.snapshot.updates.len(), 1);
        let updated = store
            .update_extension(&inst.id, &mut transport)
            .expect("update to v2");
        assert_eq!(updated.version, 2);
        assert_eq!(
            updated.user_config.get("timeout").and_then(|v| v.as_i64()),
            Some(42)
        );

        unsafe {
            std::env::remove_var(VBOOK_MOCK_BASE_URL_ENV);
        }
        stop.store(1, Ordering::Relaxed);
        let _ = srv.join();
    }

    #[test]
    fn desktop_mock_runner_executes_video_audio_tts_translate_and_ai() {
        let _guard = ENV_GUARD.lock().expect("env lock");
        let dir = tempfile::tempdir().expect("tempdir");
        let store = VBookExtensionStore::new(dir.path()).expect("store");
        unsafe {
            std::env::set_var(VBOOK_MOCK_RUNNER_ENV, "1");
        }

        let status = CoreVBookExecutor::probe_status(is_mock_runner_enabled());
        assert!(status.ready && status.mock_mode);
        let mut exec = CoreVBookExecutor::open(is_mock_runner_enabled());
        let svc = VBookRunnerService::new(&store);

        let video_zip = make_stored_zip(&[(
            "plugin.json",
            br#"{"metadata":{"name":"Anime Mock","type":"video","version":1,"source":"https://video.example"},"script":{"search":"search.js","detail":"detail.js","toc":"toc.js","chap":"chap.js","track":"track.js"}}"#,
        )]);
        let video = store
            .install_from_local_zip("anime.zip", &video_zip)
            .expect("install video");
        let search = svc
            .search(&video.id, "tu tien", None, &mut exec)
            .expect("search");
        assert_eq!(search.items.len(), 2);
        let detail = svc
            .detail(&video.id, &search.items[0].link, &mut exec)
            .expect("detail");
        assert_eq!(detail.detail_type, "video");
        let toc = svc.toc(&video.id, &detail.url, &mut exec).expect("toc");
        let chap = svc
            .chap(&video.id, &toc[0].url, None, &mut exec)
            .expect("chap");
        let VBookChapterContent::MediaTracks { tracks, .. } = chap else {
            panic!("expected MediaTracks");
        };
        let resolved = svc
            .resolve_track(&video.id, &tracks[0].data, &mut exec)
            .expect("track");
        assert!(resolved.data.ends_with("master.m3u8"));

        let tts_zip = make_stored_zip(&[(
            "plugin.json",
            br#"{"metadata":{"name":"TTS Mock","type":"tts","version":1},"script":{"voice":"voice.js","tts":"tts.js"}}"#,
        )]);
        let tts = store
            .install_from_local_zip("tts.zip", &tts_zip)
            .expect("install tts");
        let voices = svc.tts_voices(&tts.id, &mut exec).expect("voices");
        let audio = svc
            .tts_synthesize(&tts.id, "Xin chào", &voices[0].id, &mut exec)
            .expect("tts");
        assert_eq!(audio.mime_type, "audio/wav");

        let tr_zip = make_stored_zip(&[(
            "plugin.json",
            br#"{"metadata":{"name":"Translate Mock","type":"translate","version":1},"script":{"language":"language.js","model":"model.js","style":"style.js","translate":"translate.js"}}"#,
        )]);
        let tr = store
            .install_from_local_zip("tr.zip", &tr_zip)
            .expect("install tr");
        let meta = svc.translate_meta(&tr.id, &mut exec).expect("meta");
        assert!(!meta.models.is_empty());
        let tr_res = svc
            .translate_text(&tr.id, "你好", "zh", "vi", "", "fast", "hanviet", &mut exec)
            .expect("translate");
        assert!(tr_res.text.contains("你好"));

        let ai_zip = make_stored_zip(&[(
            "plugin.json",
            br#"{"metadata":{"name":"AI Mock","type":"ai","version":1},"script":{"chatStream":"chat.js"}}"#,
        )]);
        let ai = store
            .install_from_local_zip("ai.zip", &ai_zip)
            .expect("install ai");
        let reply = svc
            .ai_chat_messages(
                &ai.id,
                &[VBookChatMessage {
                    role: "user".to_owned(),
                    content: "Tóm tắt chương 1".to_owned(),
                }],
                "gpt-4o",
                &mut exec,
            )
            .expect("ai chat");
        assert!(reply.text.contains("Tóm tắt chương 1"));

        unsafe {
            std::env::remove_var(VBOOK_MOCK_RUNNER_ENV);
        }
    }
}

use novel_studio_core::vbook::reading::{self, BookManifest, OnlineVisit, ReadingState};

async fn update_reading(
    app: AppHandle,
    action: impl FnOnce(&mut ReadingState) -> bool + Send + 'static,
) -> Result<ReadingState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        reading::update(&crate::app_storage::root(&app)?, action).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_get_reading(app: AppHandle) -> Result<ReadingState, String> {
    update_reading(app, |_| false).await
}

#[tauri::command]
pub async fn vbook_record_reading(
    app: AppHandle,
    entry: OnlineVisit,
    keep_history: bool,
    manifest: Option<BookManifest>,
) -> Result<ReadingState, String> {
    if !entry.valid() {
        return Err("Thông tin truyện chưa đầy đủ.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        reading::record_book(
            &crate::app_storage::root(&app)?,
            entry,
            keep_history,
            manifest,
        )
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_save_reading(
    app: AppHandle,
    entry: OnlineVisit,
    manifest: Option<BookManifest>,
) -> Result<ReadingState, String> {
    if !entry.valid() {
        return Err("Thông tin truyện chưa đầy đủ.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let root = crate::app_storage::root(&app)?;
        let mut manifest = manifest.unwrap_or_default();
        if manifest.detail.is_none() || manifest.toc.is_none() {
            if let Some(existing) = reading::book_manifest(&root, &entry.extension, &entry.url)
                .map_err(|err| err.to_string())?
            {
                manifest.detail = manifest.detail.or(existing.detail);
                manifest.toc = manifest.toc.or(existing.toc);
            }
            let store = open_store(&app)?;
            if let Ok(ext) = store.get_installed(&entry.extension) {
                let service = VBookRunnerService::new(&store);
                let mut executor = open_executor(&app);
                if manifest.detail.is_none()
                    && manifest.toc.is_none()
                    && ext.scripts.contains_key("detail")
                {
                    manifest.detail = service.detail(&ext.id, &entry.url, &mut executor).ok();
                }
                if manifest.toc.is_none() && ext.scripts.contains_key("toc") {
                    let url = manifest
                        .detail
                        .as_ref()
                        .map_or(entry.url.as_str(), |detail| detail.url.as_str());
                    manifest.toc = Some(
                        service
                            .toc(&ext.id, url, &mut executor)
                            .map_err(|err| err.to_string())?,
                    );
                }
            }
        }
        reading::save_book(&root, entry, manifest).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_read_saved_manifest(
    app: AppHandle,
    extension: String,
    url: String,
) -> Result<Option<BookManifest>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        reading::book_manifest(&crate::app_storage::root(&app)?, &extension, &url)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_refresh_saved_manifest(
    app: AppHandle,
    extension: String,
    url: String,
    manifest: BookManifest,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        reading::refresh_saved_manifest(
            &crate::app_storage::root(&app)?,
            &extension,
            &url,
            manifest,
        )
        .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_save_reading_scroll(
    app: AppHandle,
    extension: String,
    url: String,
    chapter_url: String,
    scroll: u16,
) -> Result<(), String> {
    update_reading(app, move |state| {
        state.set_scroll(&extension, &url, &chapter_url, scroll)
    })
    .await
    .map(|_| ())
}

#[tauri::command]
pub async fn vbook_edit_saved(
    app: AppHandle,
    extension: String,
    url: String,
    title: String,
    profile: library::BookProfile,
) -> Result<ReadingState, String> {
    let title: String = title.trim().chars().take(500).collect();
    if title.is_empty() {
        return Err("Tên truyện không được để trống.".into());
    }
    let state = update_reading(app, move |state| {
        state.edit_saved(&extension, &url, title, profile)
    })
    .await?;
    Ok(state)
}

#[tauri::command]
pub async fn vbook_remove_reading(
    app: AppHandle,
    extension: String,
    url: String,
    saved: bool,
) -> Result<ReadingState, String> {
    tauri::async_runtime::spawn_blocking(move || {
        use std::collections::HashSet;
        let download = app.state::<VBookDownloadState>();
        if download.active.swap(true, Ordering::SeqCst) {
            return Err("Hãy chờ tác vụ tải xuống hoàn tất trước khi xóa truyện.".into());
        }
        let _guard = DownloadGuard(&download.active);
        let root = crate::app_storage::root(&app)?;
        let folder = offline_folder(&app, &extension, &url)?;
        let state = reading::update(&root, |_| false).map_err(|err| err.to_string())?;
        let manifest = reading::book_manifest(&root, &extension, &url)
            .ok()
            .flatten();
        let offline = offline::load(&folder);
        let (mut titles, mut chapters) = (HashSet::new(), HashSet::new());
        if let Some(book) = state
            .saved
            .iter()
            .chain(state.history.iter())
            .find(|book| book.extension == extension && book.url == url)
        {
            titles.insert(book.title.clone());
            chapters.insert(book.chapter_url.clone());
        }
        if let Some(manifest) = manifest {
            titles.extend(manifest.detail.map(|detail| detail.name));
            chapters.extend(
                manifest
                    .toc
                    .into_iter()
                    .flatten()
                    .map(|chapter| chapter.url),
            );
        }
        if let Some(offline) = offline {
            titles.insert(offline.book.title);
            chapters.extend(offline.chapters.into_iter().map(|chapter| chapter.url));
        }
        titles.retain(|title| {
            !title.is_empty()
                && !state.saved.iter().chain(state.history.iter()).any(|book| {
                    book.extension == extension && book.url != url && book.title == *title
                })
        });
        chapters.retain(|chapter| !chapter.is_empty());
        crate::reader_cache::purge_book(&root, &extension, &url, &chapters, &titles)
            .map_err(|err| err.to_string())?;
        if folder.is_dir() {
            fs::remove_dir_all(folder).map_err(|err| err.to_string())?;
        }
        crate::reader_edits::purge(
            &root,
            &crate::reader_edits::online_folder(&root, &extension, &url),
        )
        .map_err(|err| err.to_string())?;
        let book_key = serde_json::json!([&extension, &url]).to_string();
        crate::quick_translate::purge_book(&app, &book_key)?;
        crate::reader_cleanup::purge(&app, &book_key).map_err(|err| err.to_string())?;
        novel_studio_core::chapter_visits::purge(&root, &book_key).map_err(|e| e.to_string())?;
        let reading =
            reading::remove_book(&root, &extension, &url, saved).map_err(|err| err.to_string())?;
        app.state::<crate::vbook_queue::VBookQueue>()
            .remove_book_history(&extension, &url, Some(&app))?;
        let _ = app.emit("novel-studio-book-purged", book_key);
        Ok(reading)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn vbook_import_reading(
    app: AppHandle,
    entries: Vec<OnlineVisit>,
) -> Result<ReadingState, String> {
    update_reading(app, move |state| state.import_history(entries)).await
}
