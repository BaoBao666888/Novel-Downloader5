use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::Path;
use std::time::{Duration, Instant};

use novel_studio_core::CoreError;
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter};

use super::OfflineSpeakerVoice;
use super::packs::Progress;

pub const RUNTIME_ID: &str = "mnn-3.6.2";
pub const DLL: &str = "MNN.dll";
pub const RUNTIME_BYTES: usize = 3_260_685;
const DLL_SIZE: usize = 9_374_208;
const DLL_HASH: &str = "696936d76807911219f0567ad138cc416bdf71eaf722a0abcd7228114da3b27b";
const RUNTIME_URL: &str = "https://github.com/alibaba/MNN/releases/download/3.6.2/mnn_3.6.2_windows_x64_cpu_opencl_vulkan_avx512.zip";

pub struct Model {
    pub id: &'static str,
    pub name: &'static str,
    pub language: &'static str,
    pub languages: &'static [&'static str],
    pub voices: &'static [(&'static str, &'static str)],
    pub bytes: usize,
    pub sha256: &'static str,
    graphs: &'static [&'static str],
    pub license: &'static str,
    pub license_url: &'static str,
}

pub const MODELS: [Model; 2] = [
    Model {
        id: "korva",
        name: "KorvaTTS",
        language: "vi",
        languages: &["vi", "en"],
        voices: &[
            ("bao_kim", "Bảo Kim"),
            ("gia_bao", "Gia Bảo"),
            ("hoang_nam", "Hoàng Nam"),
            ("huu_dat", "Hữu Đạt"),
            ("khanh_vy", "Khánh Vy"),
            ("ngoc_huyen", "Ngọc Diệp"),
            ("phuong_linh", "Phương Linh"),
            ("quang_huy", "Quang Huy"),
            ("quynh_nhu", "Quỳnh Như"),
            ("thanh_phong", "Thanh Phong"),
        ],
        bytes: 124_790_218,
        sha256: "1721785304a9de3707cb0616d5792ea0b5b8883ca863df6c96e053780c0955cc",
        graphs: &["ve_prefix.mnn", "ve_branch.mnn", "ve_uncond.bin"],
        license: "Apache-2.0",
        license_url: "https://github.com/dogenthq/KorvaTTS/blob/main/MODEL_LICENSE.md",
    },
    Model {
        id: "supertonic-3",
        name: "Supertonic 3",
        language: "en",
        languages: &[
            "en", "ko", "ja", "ar", "bg", "cs", "da", "de", "el", "es", "et", "fi", "fr", "hi",
            "hr", "hu", "id", "it", "lt", "lv", "nl", "pl", "pt", "ro", "ru", "sk", "sl", "sv",
            "tr", "uk",
        ],
        voices: &[
            ("F1", "Luna"),
            ("F2", "Nora"),
            ("F3", "Mia"),
            ("F4", "Elena"),
            ("F5", "Sofia"),
            ("M1", "Leo"),
            ("M2", "Max"),
            ("M3", "Noah"),
            ("M4", "Theo"),
            ("M5", "Hugo"),
        ],
        bytes: 100_272_281,
        sha256: "c74aa339c544896ccd20375ac29fc0201de7083e912c5cd406664a99d8f2d689",
        graphs: &["vector_estimator.mnn"],
        license: "OpenRAIL-M",
        license_url: "https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE",
    },
];

impl Model {
    pub fn speakers(&self, language: &str) -> Vec<OfflineSpeakerVoice> {
        self.voices
            .iter()
            .map(|(id, name)| OfflineSpeakerVoice {
                id: format!("{}:{id}", self.id),
                name: (*name).to_owned(),
                language: language.to_owned(),
            })
            .collect()
    }

    pub fn pick_speaker(&self, key: &str) -> &'static str {
        let id = key
            .strip_prefix(self.id)
            .and_then(|key| key.strip_prefix(':'))
            .unwrap_or("");
        self.voices
            .iter()
            .map(|(id, _)| *id)
            .find(|candidate| *candidate == id)
            .unwrap_or(self.voices[0].0)
    }

    pub fn language(&self, language: &str) -> &'static str {
        self.languages
            .iter()
            .copied()
            .find(|&candidate| candidate == language)
            .unwrap_or(self.language)
    }

    fn names(&self) -> impl Iterator<Item = String> + '_ {
        [
            "LICENSE",
            "config.json",
            "voices.meta.json",
            "unicode_indexer.bin",
            "duration_predictor.mnn",
            "text_encoder.mnn",
            "vocoder.mnn",
        ]
        .into_iter()
        .chain(self.graphs.iter().copied())
        .map(String::from)
        .chain(self.voices.iter().map(|(id, _)| format!("styles/{id}.bin")))
    }

    pub fn ready(&self, path: &Path) -> bool {
        self.names().all(|name| path.join(name).is_file())
    }
}

pub fn runtime_ready(root: &Path) -> bool {
    fs::symlink_metadata(root.join(RUNTIME_ID).join(DLL)).is_ok_and(|meta| {
        crate::app_storage::regular(&meta) && meta.is_file() && meta.len() == DLL_SIZE as u64
    })
}

fn report(app: &AppHandle, id: &'static str, bytes: usize, total: usize) {
    let _ = app.emit("offline-tts-progress", Progress { id, bytes, total });
}

fn install_runtime(app: &AppHandle, root: &Path) -> Result<(), CoreError> {
    if runtime_ready(root) {
        return Ok(());
    }
    let stage = tempfile::Builder::new()
        .prefix(".install-")
        .tempdir_in(root)?;
    report(app, RUNTIME_ID, 0, RUNTIME_BYTES);
    let windows = crate::winhttp_transport::read_release_range(RUNTIME_URL, 58_916, RUNTIME_BYTES)?;
    // The pinned ZIP entry is deflate compressed. Check its header and the
    // expanded digest before installing the DLL.
    let header = &windows[..30];
    let field = |index| u16::from_le_bytes([header[index], header[index + 1]]) as usize;
    let offset = 30 + field(26) + field(28);
    if &header[..4] != b"PK\x03\x04" || field(6) != 0 || field(8) != 8 || offset != 111 {
        return Err("Gói bộ chạy không khớp bản phát hành.".into());
    }
    let mut bytes = Vec::with_capacity(DLL_SIZE);
    flate2::read::DeflateDecoder::new(&windows[offset..])
        .take((DLL_SIZE + 1) as u64)
        .read_to_end(&mut bytes)?;
    if bytes.len() != DLL_SIZE || format!("{:x}", Sha256::digest(&bytes)) != DLL_HASH {
        return Err("Bộ chạy giọng không khớp mã kiểm tra.".into());
    }
    let files = stage.path().join("runtime");
    fs::create_dir(&files)?;
    fs::write(files.join(DLL), bytes)?;
    fs::rename(files, root.join(RUNTIME_ID))?;
    report(app, RUNTIME_ID, RUNTIME_BYTES, RUNTIME_BYTES);
    Ok(())
}

pub fn install(app: &AppHandle, root: &Path, model: &Model) -> Result<(), CoreError> {
    fs::create_dir_all(root)?;
    install_runtime(app, root)?;
    let target = root.join(model.id);
    if model.ready(&target) {
        return Ok(());
    }
    let stage = tempfile::Builder::new()
        .prefix(".install-")
        .tempdir_in(root)?;
    let download = stage.path().join("model.zip");
    let mut file = File::create(&download)?;
    let mut sha = Sha256::new();
    let mut copied = 0;
    let mut last = Instant::now();
    report(app, model.id, 0, model.bytes);
    let url = format!(
        "https://github.com/Darkrai9x/vbook-settings/releases/download/ai-tts/{}.zip",
        model.id
    );
    crate::winhttp_transport::download_release_asset(&url, model.bytes, |data| {
        file.write_all(data)?;
        sha.update(data);
        copied += data.len();
        if last.elapsed() >= Duration::from_millis(120) {
            last = Instant::now();
            report(app, model.id, copied, model.bytes);
        }
        Ok(())
    })?;
    drop(file);
    if copied != model.bytes || format!("{:x}", sha.finalize()) != model.sha256 {
        return Err("Gói giọng không khớp mã kiểm tra.".into());
    }
    report(app, model.id, copied, model.bytes);

    let files = stage.path().join("files");
    fs::create_dir(&files)?;
    fs::create_dir(files.join("styles"))?;
    let mut zip = zip::ZipArchive::new(File::open(download)?).map_err(|err| err.to_string())?;
    let mut total = 0u64;
    for name in model.names() {
        let mut entry = zip.by_name(&name).map_err(|err| err.to_string())?;
        total = total
            .checked_add(entry.size())
            .ok_or("Gói giọng quá lớn.")?;
        if !entry.is_file() || entry.is_symlink() || entry.size() == 0 || total > 270 * 1024 * 1024
        {
            return Err("Tệp trong gói giọng không hợp lệ.".into());
        }
        let mut output = File::create_new(files.join(&name))?;
        if io::copy(&mut entry, &mut output)? != entry.size() {
            return Err("Tệp trong gói giọng chưa đủ.".into());
        }
    }
    fs::rename(files, target)?;
    Ok(())
}
