use super::MODEL;
use bzip2::read::BzDecoder;
use novel_studio_core::CoreError;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Component, Path, PathBuf};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

pub(super) const RUNTIME_DIR: &str = "sherpa-1.12.40";
pub(super) const RUNTIME_FILES: [&str; 3] = [
    "sherpa-onnx-c-api.dll",
    "onnxruntime.dll",
    "onnxruntime_providers_shared.dll",
];

pub(super) struct Pack {
    pub id: &'static str,
    pub name: &'static str,
    pub url: &'static str,
    pub bytes: usize,
    pub sha256: &'static str,
}

pub(super) const RUNTIME: Pack = Pack {
    id: RUNTIME_DIR,
    name: "Bộ chạy giọng AI",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.12.40/sherpa-onnx-v1.12.40-win-x64-shared-MD-MinSizeRel-lib.tar.bz2",
    bytes: 5_713_165,
    sha256: "fc6cb280a6052397ff801d48336866801cf84e1294ecdac120a1ae5017baa30d",
};

pub(super) const MODELS: [Pack; 2] = [
    Pack {
        id: "vais1000-light",
        name: "Tiếng Việt · Nhẹ",
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-vi_VN-vais1000-medium-int8.tar.bz2",
        bytes: 21_574_925,
        sha256: "60e8b82a27cfb9bfa527f5789f0879d02ec73a7397659973b937c823c326d5dd",
    },
    Pack {
        id: "vais1000-medium",
        name: "Tiếng Việt · Đầy đủ",
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-vi_VN-vais1000-medium.tar.bz2",
        bytes: 67_154_040,
        sha256: "fa1367710767d36ed5cf13b4a449e20c35ffd12791c2e47c2e64142bfa55551a",
    },
];

pub(super) fn runtime_ready(dir: &Path) -> bool {
    RUNTIME_FILES.iter().all(|name| dir.join(name).is_file())
}

pub(super) fn model_ready(dir: &Path) -> bool {
    dir.join(MODEL).is_file()
        && dir.join("tokens.txt").is_file()
        && dir.join("espeak-ng-data").is_dir()
}

#[derive(Clone, Serialize)]
struct Progress {
    id: &'static str,
    bytes: usize,
    total: usize,
}

pub(super) fn install(app: &AppHandle, root: &Path, pack: &Pack) -> Result<(), CoreError> {
    let runtime = pack.id == RUNTIME_DIR;
    let destination = root.join(pack.id);
    let ready = if runtime { runtime_ready } else { model_ready };
    if ready(&destination) {
        return Ok(());
    }
    fs::create_dir_all(root)?;
    let stage = tempfile::Builder::new()
        .prefix(".install-")
        .tempdir_in(root)?;
    let archive = stage.path().join("voice.tar.bz2");
    let mut file = File::create(&archive)?;
    let mut sha = Sha256::new();
    let mut received = 0;
    let mut progress_at = Instant::now();
    let report = |received| {
        let _ = app.emit(
            "offline-tts-progress",
            Progress {
                id: pack.id,
                bytes: received,
                total: pack.bytes,
            },
        );
    };
    report(0);
    crate::winhttp_transport::download_voice_asset(pack.url, pack.bytes, |bytes| {
        file.write_all(bytes)?;
        sha.update(bytes);
        received += bytes.len();
        if progress_at.elapsed() >= Duration::from_millis(120) {
            progress_at = Instant::now();
            report(received);
        }
        Ok(())
    })?;
    drop(file);
    if received != pack.bytes || format!("{:x}", sha.finalize()) != pack.sha256 {
        return Err("Gói giọng tải về không khớp bản phát hành.".into());
    }
    report(received);
    let extracted = stage.path().join("files");
    fs::create_dir(&extracted)?;
    unpack(&archive, &extracted, runtime)?;
    if !ready(&extracted) {
        return Err("Gói giọng thiếu tệp cần thiết.".into());
    }
    if destination.exists() {
        return Err("Thư mục giọng đã có nhưng thiếu tệp. Hãy chọn lại bộ giọng khác.".into());
    }
    fs::rename(extracted, destination)?;
    Ok(())
}

fn unpack(file: &Path, destination: &Path, runtime: bool) -> Result<(), CoreError> {
    let mut archive = tar::Archive::new(BzDecoder::new(File::open(file)?));
    let mut copied = 0u64;
    for entry in archive.entries()? {
        let mut entry = entry?;
        if !entry.header().entry_type().is_file() {
            continue;
        }
        let path = entry.path()?;
        let mut components = path.components();
        if !matches!(components.next(), Some(Component::Normal(_))) {
            return Err("Đường dẫn trong gói giọng không hợp lệ.".into());
        }
        let relative = components.as_path();
        let parts = relative
            .components()
            .map(|part| match part {
                Component::Normal(name) => name.to_str().filter(|name| {
                    name.bytes()
                        .all(|c| c.is_ascii_alphanumeric() || b"._-! ".contains(&c))
                }),
                _ => None,
            })
            .collect::<Option<Vec<_>>>()
            .ok_or("Đường dẫn trong gói giọng không hợp lệ.")?;
        let keep = if runtime {
            matches!(parts.as_slice(), ["lib", name] if RUNTIME_FILES.contains(name))
        } else {
            matches!(parts.as_slice(), [name] if [MODEL, "tokens.txt", "MODEL_CARD", "vi_VN-vais1000-medium.onnx.json"].contains(name))
                || matches!(parts.as_slice(), ["espeak-ng-data", _, ..])
        };
        if !keep {
            continue;
        }
        copied = copied
            .checked_add(entry.size())
            .ok_or("Gói giọng quá lớn.")?;
        if copied > 160 * 1024 * 1024 {
            return Err("Gói giọng quá lớn.".into());
        }
        let output: PathBuf = if runtime {
            destination.join(parts[1])
        } else {
            destination.join(relative)
        };
        let parent = output.parent().ok_or("Thiếu thư mục giọng.")?;
        fs::create_dir_all(parent)?;
        let mut target = File::create_new(output)?;
        io::copy(&mut entry, &mut target)?;
    }
    Ok(())
}
