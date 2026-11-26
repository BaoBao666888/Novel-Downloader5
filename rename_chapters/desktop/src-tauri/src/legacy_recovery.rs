use std::path::PathBuf;

use novel_studio_core::{legacy_reader, library, wiki_works::WorksStore};
use serde::Serialize;
use tauri::{AppHandle, Window};
use tauri_plugin_dialog::DialogExt;

#[derive(Serialize)]
pub struct WikiBackup {
    account: String,
    books: usize,
}

#[derive(Serialize)]
pub struct RecoveryPreview {
    reader: Option<legacy_reader::LegacyReaderInspect>,
    wikidich: Option<WikiBackup>,
    errors: Vec<String>,
}

#[derive(Serialize)]
pub struct RecoveryResult {
    reader: Option<library::LegacyImportResult>,
    wikidich: Option<WikiBackup>,
    errors: Vec<String>,
}

fn collect<T>(errors: &mut Vec<String>, label: &str, result: Result<T, String>) -> Option<T> {
    result
        .map_err(|err| errors.push(format!("{label}: {err}")))
        .ok()
}

#[tauri::command]
pub async fn pick_legacy_studio_folder(window: Window) -> Result<Option<PathBuf>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn thư mục Novel Studio cũ")
            .blocking_pick_folder()
            .map(|folder| folder.into_path().map_err(|err| err.to_string()))
            .transpose()
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn inspect_legacy_studio_folder(
    app: AppHandle,
    folder: PathBuf,
) -> Result<RecoveryPreview, String> {
    let recovery_dir =
        crate::translate_commands::library_workspace_dir(&app)?.join("legacy-reader-books");
    crate::library_commands::run(app, move |library, interpreter| {
        let sources = legacy_reader::scan_studio_folder(&folder)?;
        let mut errors = Vec::new();
        let reader = sources.reader.and_then(|path| {
            collect(
                &mut errors,
                "Thư viện",
                legacy_reader::inspect_with_recovery(
                    &library,
                    &path,
                    interpreter.as_deref(),
                    Some(&recovery_dir),
                    false,
                )
                .map_err(|e| e.to_string()),
            )
        });
        let wikidich = sources.wikidich.and_then(|path| {
            collect(
                &mut errors,
                "Wikidich",
                WorksStore::inspect_legacy(&path)
                    .map(|(account, books)| WikiBackup { account, books })
                    .map_err(|e| e.to_string()),
            )
        });
        Ok(RecoveryPreview {
            reader,
            wikidich,
            errors,
        })
    })
    .await
}

#[tauri::command]
pub async fn restore_legacy_studio_folder(
    app: AppHandle,
    folder: PathBuf,
    reader: bool,
    wikidich: bool,
) -> Result<RecoveryResult, String> {
    let recovery_dir =
        crate::translate_commands::library_workspace_dir(&app)?.join("legacy-reader-books");
    crate::library_commands::run(app.clone(), move |library, interpreter| {
        let sources = legacy_reader::scan_studio_folder(&folder)?;
        let mut errors = Vec::new();
        let reader = if reader {
            collect(
                &mut errors,
                "Thư viện",
                (|| {
                    let db = sources.reader.ok_or("Không tìm thấy thư viện cũ.")?;
                    legacy_reader::import_with_recovery(
                        &library,
                        &db,
                        interpreter.as_deref(),
                        Some(&recovery_dir),
                    )
                    .map_err(|err| err.to_string())
                })(),
            )
        } else {
            None
        };
        let wikidich = if wikidich {
            collect(
                &mut errors,
                "Wikidich",
                (|| {
                    let path = sources.wikidich.ok_or("Không tìm thấy danh sách cũ.")?;
                    let view = crate::wikidich::works::import_recovered_works(&app, &path)?;
                    Ok(WikiBackup {
                        account: view.account,
                        books: view.rows.len(),
                    })
                })(),
            )
        } else {
            None
        };
        Ok(RecoveryResult {
            reader,
            wikidich,
            errors,
        })
    })
    .await
}
