//! Only the selected, verified tessdata_fast language packs live in app storage.
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::AppHandle;

pub const DIRECTORY: &str = "ocr-models";
const REVISION: &str = "87416418657359cb625c412a48b6e1d6d41c29bd";
static MUTATION: Mutex<()> = Mutex::new(());

struct Model {
    id: &'static str,
    label: &'static str,
    size: usize,
    hash: &'static str,
}
static MODELS: &[Model] = &[
    Model {
        id: "vie",
        label: "Tiếng Việt",
        size: 531275,
        hash: "79df64caf7bcfb2a27df5042ecb6121e196eada34da774956995747636d5bfa1",
    },
    Model {
        id: "eng",
        label: "Tiếng Anh",
        size: 4113088,
        hash: "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2",
    },
    Model {
        id: "chi_sim",
        label: "Tiếng Trung giản thể",
        size: 2469156,
        hash: "a5fcb6f0db1e1d6d8522f39db4e848f05984669172e584e8d76b6b3141e1f730",
    },
    Model {
        id: "chi_tra",
        label: "Tiếng Trung phồn thể",
        size: 2366642,
        hash: "529c5b5797d64b126065cd55f2bb4c7fd7b15790798091b1ff259941a829330b",
    },
    Model {
        id: "jpn",
        label: "Tiếng Nhật",
        size: 2471260,
        hash: "1f5de9236d2e85f5fdf4b3c500f2d4926f8d9449f28f5394472d9e8d83b91b4d",
    },
    Model {
        id: "kor",
        label: "Tiếng Hàn",
        size: 1677415,
        hash: "6b85e11d9bbf07863b97b3523b1b112844c43e713df8b66418a081fd1060b3b2",
    },
];

fn model(id: &str) -> Result<&'static Model, String> {
    MODELS
        .iter()
        .find(|model| model.id == id)
        .ok_or_else(|| "Gói ngôn ngữ không hợp lệ.".into())
}

fn folder(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = crate::app_storage::root(app)?.join(DIRECTORY);
    match fs::symlink_metadata(&dir) {
        Ok(meta) if meta.is_dir() && crate::app_storage::regular(&meta) => Ok(dir),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(dir),
        _ => Err("Không mở được thư mục ngôn ngữ OCR.".into()),
    }
}

fn path(dir: &Path, model: &Model) -> PathBuf {
    dir.join(format!("{}.traineddata", model.id))
}

fn valid_size(file: &Path, model: &Model) -> bool {
    fs::symlink_metadata(file).is_ok_and(|meta| {
        crate::app_storage::regular(&meta) && meta.is_file() && meta.len() == model.size as u64
    })
}

fn verify(bytes: &[u8], model: &Model) -> Result<(), String> {
    if bytes.len() == model.size && format!("{:x}", Sha256::digest(bytes)) == model.hash {
        Ok(())
    } else {
        Err("Gói ngôn ngữ bị hỏng. Hãy gỡ rồi tải lại.".into())
    }
}

#[derive(Serialize)]
pub struct ModelStatus {
    id: &'static str,
    label: &'static str,
    bytes: usize,
    installed: bool,
}

#[tauri::command]
pub fn ocr_models(app: AppHandle) -> Result<Vec<ModelStatus>, String> {
    let dir = folder(&app)?;
    Ok(MODELS
        .iter()
        .map(|m| ModelStatus {
            id: m.id,
            label: m.label,
            bytes: m.size,
            installed: valid_size(&path(&dir, m), m),
        })
        .collect())
}

#[tauri::command]
pub async fn ocr_model_change(app: AppHandle, id: String, install: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = MUTATION.try_lock().map_err(|_| "Đang thay đổi gói ngôn ngữ khác.")?;
        let model = model(&id)?;
        let dir = folder(&app)?;
        let file = path(&dir, model);
        if !install {
            return match fs::remove_file(file) {
                Ok(()) => Ok(()),
                Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
                Err(err) => Err(err.to_string()),
            };
        }
        let url = format!("https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/{REVISION}/{}.traineddata", model.id);
        let bytes = crate::winhttp_transport::read_vbook_auxiliary(&url, Default::default()).map_err(|e| e.to_string())?;
        verify(&bytes, model)?;
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let mut tmp = tempfile::NamedTempFile::new_in(&dir).map_err(|e| e.to_string())?;
        tmp.write_all(&bytes).and_then(|_| tmp.as_file().sync_all()).map_err(|e| e.to_string())?;
        tmp.persist(file).map_err(|e| e.to_string())?;
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ocr_model_read(app: AppHandle, id: String) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let model = model(&id)?;
        let file = path(&folder(&app)?, model);
        if !valid_size(&file, model) {
            return Err("Hãy tải gói ngôn ngữ trước khi nhận chữ.".into());
        }
        let mut bytes = Vec::with_capacity(model.size);
        fs::File::open(file)
            .and_then(|f| f.take(model.size as u64 + 1).read_to_end(&mut bytes))
            .map_err(|e| e.to_string())?;
        verify(&bytes, model)?;
        Ok(tauri::ipc::Response::new(bytes))
    })
    .await
    .map_err(|e| e.to_string())?
}
