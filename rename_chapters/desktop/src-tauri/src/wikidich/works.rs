use std::sync::Mutex;
use std::time::Duration;

use novel_studio_core::upload::protocol::DEFAULT_WIKI_HOST;
use novel_studio_core::upload::runner::TransportReadAdapter;
use novel_studio_core::upload::verifier::ReadCancellation;
use novel_studio_core::wiki_works::{WorksBatchKind, WorksStore, WorksView};
use tauri::{AppHandle, Emitter, Manager, Window};
use tauri_plugin_dialog::DialogExt;

use crate::secret_store::SessionSecretStore;
use crate::upload_commands::upload_workspace_dir;
use crate::winhttp_transport::open_desktop_transport;

#[derive(Default)]
pub struct WikiWorksRuntime {
    write: Mutex<()>,
    sync: Mutex<Option<ReadCancellation>>,
}

struct SyncRun<'a>(&'a Mutex<Option<ReadCancellation>>);

impl Drop for SyncRun<'_> {
    fn drop(&mut self) {
        if let Ok(mut sync) = self.0.lock() {
            *sync = None;
        }
    }
}

impl WikiWorksRuntime {
    fn begin_sync(&self) -> Result<(ReadCancellation, SyncRun<'_>), String> {
        let cancel = ReadCancellation::new();
        *self.sync.lock().map_err(|err| err.to_string())? = Some(cancel.clone());
        Ok((cancel, SyncRun(&self.sync)))
    }
}

fn store(app: &AppHandle) -> Result<WorksStore, String> {
    crate::app_storage::root(app).map(|dir| WorksStore::new(dir.join("wiki-works")))
}

#[tauri::command]
pub async fn load_wiki_works(app: AppHandle, account: String) -> Result<WorksView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        store(&app)?.view(&account).map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn import_wiki_works(window: Window) -> Result<Option<WorksView>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Nhập danh sách Wikidich từ Python")
            .add_filter("JSON", &["json"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|err| err.to_string())?;
        let runtime = window.state::<WikiWorksRuntime>();
        let _guard = runtime
            .write
            .try_lock()
            .map_err(|_| "Đang xử lý danh sách Wikidich.")?;
        store(window.app_handle())?
            .import_legacy(&path)
            .map(Some)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn sync_wiki_works(app: AppHandle, account: String) -> Result<WorksView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let runtime = app.state::<WikiWorksRuntime>();
        let _guard = runtime
            .write
            .try_lock()
            .map_err(|_| "Đang xử lý danh sách Wikidich.")?;
        let store = store(&app)?;
        let cookie = SessionSecretStore::new(upload_workspace_dir(&app)?)
            .load()?
            .ok_or("Hãy lưu phiên Wikidich trong Cài đặt → Tài khoản.")?;
        let mut transport = open_desktop_transport(DEFAULT_WIKI_HOST, Some(&cookie))
            .map_err(|err| err.to_string())?;
        let (cancel, _run) = runtime.begin_sync()?;
        let result = store.sync(
            &account,
            &mut TransportReadAdapter(&mut transport),
            &cancel,
            Duration::from_millis(1500),
        );
        result.map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn run_wiki_detail_batch(
    app: AppHandle,
    account: String,
    ids: Option<Vec<String>>,
    kind: Option<WorksBatchKind>,
) -> Result<WorksView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let runtime = app.state::<WikiWorksRuntime>();
        let _guard = runtime
            .write
            .try_lock()
            .map_err(|_| "Đang xử lý danh sách Wikidich.")?;
        let (cancel, _run) = runtime.begin_sync()?;
        let cookie = SessionSecretStore::new(upload_workspace_dir(&app)?)
            .load()?
            .ok_or("Hãy lưu phiên trong Wikidich → Tài khoản.")?;
        let mut transport = open_desktop_transport(DEFAULT_WIKI_HOST, Some(&cookie))
            .map_err(|err| err.to_string())?;
        store(&app)?
            .detail_batch(
                &account,
                ids.map(|ids| (kind.unwrap_or_default(), ids)),
                &mut TransportReadAdapter(&mut transport),
                &cancel,
                Duration::from_millis(1500),
                |progress| {
                    let _ = app.emit("wiki-detail-batch", progress);
                },
            )
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn apply_wiki_checked_count(
    app: AppHandle,
    account: String,
    book_id: String,
    count: usize,
) -> Result<WorksView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let runtime = app.state::<WikiWorksRuntime>();
        let _guard = runtime
            .write
            .try_lock()
            .map_err(|_| "Đang xử lý danh sách Wikidich.")?;
        store(&app)?
            .apply_checked_count(&account, &book_id, count)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn discard_wiki_detail_batch(
    app: AppHandle,
    account: String,
) -> Result<WorksView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let runtime = app.state::<WikiWorksRuntime>();
        let _guard = runtime
            .write
            .try_lock()
            .map_err(|_| "Đang xử lý danh sách Wikidich.")?;
        store(&app)?
            .discard_detail_batch(&account)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub fn cancel_wiki_sync(app: AppHandle) -> Result<(), String> {
    let runtime = app.state::<WikiWorksRuntime>();
    let sync = runtime.sync.lock().map_err(|err| err.to_string())?;
    if let Some(cancel) = sync.as_ref() {
        cancel.cancel();
    }
    Ok(())
}

#[tauri::command]
pub async fn remove_local_wiki_works(
    app: AppHandle,
    account: String,
    ids: Vec<String>,
) -> Result<WorksView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let runtime = app.state::<WikiWorksRuntime>();
        let _guard = runtime
            .write
            .try_lock()
            .map_err(|_| "Đang xử lý danh sách Wikidich.")?;
        store(&app)?
            .remove_local(&account, ids)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn update_wiki_book_meta(
    app: AppHandle,
    account: String,
    book_id: String,
    notes: String,
    extra_links: Vec<String>,
) -> Result<WorksView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let runtime = app.state::<WikiWorksRuntime>();
        let _guard = runtime
            .write
            .try_lock()
            .map_err(|_| "Đang xử lý danh sách Wikidich.")?;
        store(&app)?
            .update_book_meta(&account, &book_id, notes, extra_links)
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn refresh_wiki_book_detail(
    app: AppHandle,
    account: String,
    book_id: String,
) -> Result<WorksView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let runtime = app.state::<WikiWorksRuntime>();
        let _guard = runtime
            .write
            .try_lock()
            .map_err(|_| "Đang xử lý danh sách Wikidich.")?;
        let store = store(&app)?;
        let cookie = SessionSecretStore::new(upload_workspace_dir(&app)?)
            .load()?
            .ok_or("Hãy lưu phiên Wikidich trong Cài đặt → Tài khoản.")?;
        let mut transport = open_desktop_transport(DEFAULT_WIKI_HOST, Some(&cookie))
            .map_err(|err| err.to_string())?;
        let (cancel, _run) = runtime.begin_sync()?;
        store
            .refresh_book_detail(
                &account,
                &book_id,
                &mut TransportReadAdapter(&mut transport),
                &cancel,
            )
            .map_err(|err| err.to_string())
    })
    .await
    .map_err(|err| err.to_string())?
}
