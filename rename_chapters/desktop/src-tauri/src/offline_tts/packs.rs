use bzip2::read::BzDecoder;
use crate::offline_asr::AsrModel;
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
    pub language: &'static str,
    pub model_file: &'static str,
    pub url: &'static str,
    pub bytes: usize,
    pub sha256: &'static str,
}

pub(super) const RUNTIME: Pack = Pack {
    id: RUNTIME_DIR,
    name: "Bộ chạy giọng AI",
    language: "",
    model_file: "",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/v1.12.40/sherpa-onnx-v1.12.40-win-x64-shared-MD-MinSizeRel-lib.tar.bz2",
    bytes: 5_713_165,
    sha256: "fc6cb280a6052397ff801d48336866801cf84e1294ecdac120a1ae5017baa30d",
};

pub(super) struct AsrPack {
    pub model: AsrModel,
    pub pack: Pack,
    pub files: &'static [&'static str],
    pub ram_gb: u8,
    pub logical_cores: usize,
    pub disk_mb: u16,
    pub timeout_secs: u64,
}

impl AsrPack {
    pub fn ready(&self, directory: &Path) -> bool {
        self.files.iter().all(|name| directory.join(name).is_file())
    }
}

pub(super) const ASR_MODELS: [AsrPack; 4] = [
    AsrPack {
        model: AsrModel::Tiny,
        pack: Pack {
            id: "whisper-tiny-int8",
            name: "Whisper Tiny",
            language: "",
            model_file: "",
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-tiny.tar.bz2",
            bytes: 116_204_861,
            sha256: "c46116994e539aa165266d96b325252728429c12535eb9d8b6a2b10f129e66b1",
        },
        files: &["tiny-encoder.int8.onnx", "tiny-decoder.int8.onnx", "tiny-tokens.txt"],
        ram_gb: 4,
        logical_cores: 2,
        disk_mb: 260,
        timeout_secs: 70,
    },
    AsrPack {
        model: AsrModel::Base,
        pack: Pack {
            id: "whisper-base-int8",
            name: "Whisper Base",
            language: "",
            model_file: "",
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-base.tar.bz2",
            bytes: 207_557_382,
            sha256: "911b2083efd7c0dca2ac3b358b75222660dc09fb716d64fbfc417ba6c99ff3de",
        },
        files: &["base-encoder.int8.onnx", "base-decoder.int8.onnx", "base-tokens.txt"],
        ram_gb: 8,
        logical_cores: 4,
        disk_mb: 450,
        timeout_secs: 100,
    },
    AsrPack {
        model: AsrModel::Small,
        pack: Pack {
            id: "whisper-small-int8",
            name: "Whisper Small",
            language: "",
            model_file: "",
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.tar.bz2",
            bytes: 639_387_718,
            sha256: "486a46afbb7ba798507190ffe02fea2dd726049af212e774537efac6afb210a6",
        },
        files: &["small-encoder.int8.onnx", "small-decoder.int8.onnx", "small-tokens.txt"],
        ram_gb: 16,
        logical_cores: 6,
        disk_mb: 1200,
        timeout_secs: 155,
    },
    AsrPack {
        model: AsrModel::SenseVoice,
        pack: Pack {
            id: "sensevoice-int8",
            name: "SenseVoice Small INT8",
            language: "zh,en,ja,ko,yue",
            model_file: "",
            url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17.tar.bz2",
            bytes: 163_002_883,
            sha256: "7d1efa2138a65b0b488df37f8b89e3d91a60676e416f515b952358d83dfd347e",
        },
        files: &["model.int8.onnx", "tokens.txt"],
        ram_gb: 4,
        logical_cores: 2,
        disk_mb: 450,
        timeout_secs: 70,
    },
];

pub(super) fn asr(model: AsrModel) -> &'static AsrPack {
    match model {
        AsrModel::Tiny => &ASR_MODELS[0],
        AsrModel::Base => &ASR_MODELS[1],
        AsrModel::Small => &ASR_MODELS[2],
        AsrModel::SenseVoice => &ASR_MODELS[3],
    }
}

pub(super) const MODELS: [Pack; 3] = [
    Pack {
        id: "vais1000-light",
        name: "Tiếng Việt · Nhẹ",
        language: "vi-VN",
        model_file: "vi_VN-vais1000-medium.onnx",
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-vi_VN-vais1000-medium-int8.tar.bz2",
        bytes: 21_574_925,
        sha256: "60e8b82a27cfb9bfa527f5789f0879d02ec73a7397659973b937c823c326d5dd",
    },
    Pack {
        id: "vais1000-medium",
        name: "Tiếng Việt · Đầy đủ",
        language: "vi-VN",
        model_file: "vi_VN-vais1000-medium.onnx",
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-vi_VN-vais1000-medium.tar.bz2",
        bytes: 67_154_040,
        sha256: "fa1367710767d36ed5cf13b4a449e20c35ffd12791c2e47c2e64142bfa55551a",
    },
    Pack {
        id: "amy-light",
        name: "English (US) · Amy",
        language: "en-US",
        model_file: "en_US-amy-low.onnx",
        url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-amy-low-int8.tar.bz2",
        bytes: 21_099_246,
        sha256: "93070ac9fadf512e56c46bdd0c5d2ce96b424fdc4e683d560167410bd2c4df7d",
    },
];

pub(super) fn runtime_ready(dir: &Path) -> bool {
    RUNTIME_FILES.iter().all(|name| dir.join(name).is_file())
}

pub(super) fn model_ready(dir: &Path, model: &str) -> bool {
    !model.is_empty()
        && dir.join(model).is_file()
        && dir.join("tokens.txt").is_file()
        && dir.join("espeak-ng-data").is_dir()
}

pub(super) fn voice_file(dir: &Path) -> Option<&'static str> {
    MODELS
        .iter()
        .find(|pack| model_ready(dir, pack.model_file))
        .map(|pack| pack.model_file)
}

#[derive(Clone, Serialize)]
pub(super) struct Progress {
    pub id: &'static str,
    pub bytes: usize,
    pub total: usize,
}

pub(super) fn install(app: &AppHandle, root: &Path, pack: &Pack) -> Result<(), CoreError> {
    let runtime = pack.id == RUNTIME_DIR;
    let asr = ASR_MODELS.iter().find(|item| item.pack.id == pack.id);
    let destination = root.join(pack.id);
    let ready = |directory: &Path| {
        if runtime {
            runtime_ready(directory)
        } else if let Some(asr) = asr {
            asr.ready(directory)
        } else {
            model_ready(directory, pack.model_file)
        }
    };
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
    crate::winhttp_transport::download_release_asset(pack.url, pack.bytes, |bytes| {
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
    unpack(&archive, &extracted, runtime, asr, pack.model_file)?;
    if !ready(&extracted) {
        return Err("Gói giọng thiếu tệp cần thiết.".into());
    }
    if destination.exists() {
        return Err("Thư mục giọng đã có nhưng thiếu tệp. Hãy chọn lại bộ giọng khác.".into());
    }
    fs::rename(extracted, destination)?;
    Ok(())
}

fn unpack(
    file: &Path,
    destination: &Path,
    runtime: bool,
    asr: Option<&AsrPack>,
    model: &str,
) -> Result<(), CoreError> {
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
        } else if let Some(asr) = asr {
            matches!(parts.as_slice(), [name] if asr.files.contains(name) || ["LICENSE", "README.md"].contains(name))
        } else {
            matches!(parts.as_slice(), [name] if *name == model || ["tokens.txt", "MODEL_CARD"].contains(name) || name.strip_suffix(".json") == Some(model))
                || matches!(parts.as_slice(), ["espeak-ng-data", _, ..])
        };
        if !keep {
            continue;
        }
        copied = copied
            .checked_add(entry.size())
            .ok_or("Gói giọng quá lớn.")?;
        let limit = if asr.is_some() { 480 } else { 160 };
        if copied > limit * 1024 * 1024 {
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
