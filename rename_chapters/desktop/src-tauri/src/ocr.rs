//! Verified language packs are installed individually in the studio data folder.
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Emitter};

pub const DIRECTORY: &str = "ocr-models";
const FAST_REVISION: &str = "87416418657359cb625c412a48b6e1d6d41c29bd";
const BEST_REVISION: &str = "e12c65a915945e4c28e237a9b52bc4a8f39a0cec";
static MUTATION: Mutex<()> = Mutex::new(());

struct Model {
    id: &'static str,
    label: &'static str,
    size: usize,
    hash: &'static str,
    best: bool,
}
static MODELS: &[Model] = &[
    Model {
        id: "vie",
        label: "Tiếng Việt",
        size: 531275,
        best: false,
        hash: "79df64caf7bcfb2a27df5042ecb6121e196eada34da774956995747636d5bfa1",
    },
    Model {
        id: "eng",
        label: "Tiếng Anh",
        size: 4113088,
        best: false,
        hash: "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2",
    },
    Model {
        id: "chi_sim",
        label: "Tiếng Trung giản thể",
        size: 2469156,
        best: false,
        hash: "a5fcb6f0db1e1d6d8522f39db4e848f05984669172e584e8d76b6b3141e1f730",
    },
    Model {
        id: "chi_tra",
        label: "Tiếng Trung phồn thể",
        size: 2366642,
        best: false,
        hash: "529c5b5797d64b126065cd55f2bb4c7fd7b15790798091b1ff259941a829330b",
    },
    Model {
        id: "jpn",
        label: "Tiếng Nhật",
        size: 2471260,
        best: false,
        hash: "1f5de9236d2e85f5fdf4b3c500f2d4926f8d9449f28f5394472d9e8d83b91b4d",
    },
    Model {
        id: "kor",
        label: "Tiếng Hàn",
        size: 1677415,
        best: false,
        hash: "6b85e11d9bbf07863b97b3523b1b112844c43e713df8b66418a081fd1060b3b2",
    },
    Model {
        id: "best-vie",
        label: "Tiếng Việt",
        size: 12435550,
        best: true,
        hash: "b6b49293d95d0b6dbd8780174627e82c75be957b6f4ed9862155540d6b00bb45",
    },
    Model {
        id: "best-eng",
        label: "Tiếng Anh",
        size: 15400601,
        best: true,
        hash: "8280aed0782fe27257a68ea10fe7ef324ca0f8d85bd2fd145d1c2b560bcb66ba",
    },
    Model {
        id: "best-chi_sim",
        label: "Tiếng Trung giản thể",
        size: 13077423,
        best: true,
        hash: "4fef2d1306c8e87616d4d3e4c6c67faf5d44be3342290cf8f2f0f6e3aa7e735b",
    },
    Model {
        id: "best-chi_tra",
        label: "Tiếng Trung phồn thể",
        size: 12985735,
        best: true,
        hash: "1aa60488574cafa69486d919284f079ca9b68fcc7f6ad8dc1ff1b318dfd97028",
    },
    Model {
        id: "best-jpn",
        label: "Tiếng Nhật",
        size: 14330109,
        best: true,
        hash: "36bdf9ac823f5911e624c30d0553e890b8abc7c31a65b3ef14da943658c40b79",
    },
    Model {
        id: "best-kor",
        label: "Tiếng Hàn",
        size: 12528128,
        best: true,
        hash: "f888d4038348a0c3d25151e7f452bda0d74ca275b18cab146798bcbb94084fff",
    },
    Model {
        id: "best-chi_sim_vert",
        label: "Tiếng Trung giản thể · chữ dọc",
        size: 13077507,
        best: true,
        hash: "ea672a78157199c333aa12ec4e74550077689b545df5fc770903716850c8b2e5",
    },
    Model {
        id: "best-chi_tra_vert",
        label: "Tiếng Trung phồn thể · chữ dọc",
        size: 12985521,
        best: true,
        hash: "bbe518f94b9e3852109113507357bfe7e257834d88d2d1ead44178046bcd2181",
    },
    Model {
        id: "best-jpn_vert",
        label: "Tiếng Nhật · chữ dọc",
        size: 14330809,
        best: true,
        hash: "1258be6eb2a9851f18043234ad18cca13ed32690bfff62b335c898bbea371548",
    },
    Model {
        id: "best-kor_vert",
        label: "Tiếng Hàn · chữ dọc",
        size: 3964469,
        best: true,
        hash: "e6c72327617c0bf195a9a8b631827bf102c75735bbb932126e6fa1c4656c7568",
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
    quality: &'static str,
    language: &'static str,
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
            quality: if m.best { "best" } else { "fast" },
            language: m.id.trim_start_matches("best-"),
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
        let (edition, revision) = if model.best {
            ("best", BEST_REVISION)
        } else {
            ("fast", FAST_REVISION)
        };
        let language = model.id.trim_start_matches("best-");
        let url = format!("https://raw.githubusercontent.com/tesseract-ocr/tessdata_{edition}/{revision}/{language}.traineddata");
        fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
        let mut tmp = tempfile::NamedTempFile::new_in(&dir).map_err(|err| err.to_string())?;
        let mut received = 0;
        let mut digest = Sha256::new();
        let mut report_at = 0;
        crate::winhttp_transport::download_ocr_model(&url, model.size, |chunk| {
            tmp.write_all(chunk)?;
            digest.update(chunk);
            received += chunk.len();
            if received >= report_at || received == model.size {
                let _ = app.emit("ocr-model-progress", (&id, received));
                report_at = received + (128 << 10);
            }
            Ok(())
        }).map_err(|err| err.to_string())?;
        if received != model.size || format!("{:x}", digest.finalize()) != model.hash {
            return Err("Gói tải về không khớp mã kiểm tra.".into());
        }
        tmp.as_file().sync_all().map_err(|err| err.to_string())?;
        tmp.persist(file).map_err(|err| err.to_string())?;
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
