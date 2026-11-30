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

type PaddleAsset = (&'static str, usize, &'static str, &'static str);

const PADDLE: &[PaddleAsset] = &[
    (
        "paddle-detection",
        4826518,
        "a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d",
        "https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx/resolve/e6f4fa85f00e168c862bc462aebca69eef9b3d3d/inference.onnx",
    ),
    (
        "paddle-recognition",
        16534782,
        "da72dc72ca4dc220df0dfde68c1dedc31c58d3e76a25871122e5056227d50092",
        "https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_rec_onnx/resolve/ed152b8b495f84de93cda5709d768548a9127622/inference.onnx",
    ),
    (
        "paddle-server-det",
        88116791,
        "10803475a591f7dc623e24670fb5752ec94d39a1f8cf069aac1b6f0ce19cfc85",
        "https://huggingface.co/PaddlePaddle/PP-OCRv5_server_det_onnx/resolve/dcf248c4dcc064c6d030db241255f9e8fbc6733a/inference.onnx",
    ),
    (
        "paddle-server-rec",
        84503027,
        "d9dc333c9c7b042c6dffb8e33d72b6f65c9c1d463d0a3c2f78174fea55e94752",
        "https://huggingface.co/PaddlePaddle/PP-OCRv5_server_rec_onnx/resolve/b70df217f4fd99d14f970bad092cebe7d74cc4d1/inference.onnx",
    ),
    (
        "paddle-rec-latin",
        8042023,
        "7888113072263cb471b93f66dd5e2ad70548dc526fa1ace760d0d973dd121498",
        "https://huggingface.co/PaddlePaddle/latin_PP-OCRv5_mobile_rec_onnx/resolve/89d3a50e2c27e2e7cceeab0e944c25c807d5db4f/inference.onnx",
    ),
    (
        "paddle-rec-eng",
        7848423,
        "b5f833dfc5d0eb71da397b4efa06ebeee9b431b690a47d6af40d77d8eabc557f",
        "https://huggingface.co/PaddlePaddle/en_PP-OCRv5_mobile_rec_onnx/resolve/3fafbc3b5dcf93dd72add9f48368be8a3a2cd33b/inference.onnx",
    ),
    (
        "paddle-rec-kor",
        13418787,
        "92f0b7785e64fc9090106a241cf4c1eb97472824558272751b88a2a4476d3a08",
        "https://huggingface.co/PaddlePaddle/korean_PP-OCRv5_mobile_rec_onnx/resolve/5c6f574b8e2230adf4287b33e736d71b9fabd28e/inference.onnx",
    ),
    (
        "paddle-rec-eslav",
        7887627,
        "b3018ef2b09a0250b6e0c8e871c927098363e5fd4df890cc68e8358eb0aaf1bd",
        "https://huggingface.co/PaddlePaddle/eslav_PP-OCRv5_mobile_rec_onnx/resolve/9a32171fc5718746875e1a261818884517975013/inference.onnx",
    ),
    (
        "paddle-rec-cyrillic",
        8048799,
        "5371ee1ddaa7983cc62d0818d99e982b6804638c85e4f960d59a574094e172e5",
        "https://huggingface.co/PaddlePaddle/cyrillic_PP-OCRv5_mobile_rec_onnx/resolve/2cef88145434beb8afa9dd82d77d799eb1ad7b29/inference.onnx",
    ),
    (
        "paddle-rec-tha",
        7891015,
        "27618be66018f8598ac0a526a593f9f1cebf794e7eded93428e8fb016e537f5f",
        "https://huggingface.co/PaddlePaddle/th_PP-OCRv5_mobile_rec_onnx/resolve/1d4adbbafb1034a2fd6618498575b81ea7b69f69/inference.onnx",
    ),
    (
        "paddle-rec-ell",
        7808735,
        "2acf17fcaea2bc81b878e311e6263b8885f48bb03796f75f9f30ed3242bbaa6d",
        "https://huggingface.co/PaddlePaddle/el_PP-OCRv5_mobile_rec_onnx/resolve/8152b89d2ee0e1d4c92decab75fe75e5e3d836b6/inference.onnx",
    ),
    (
        "paddle-rec-ara",
        7998947,
        "799113ebf267fbe742deb99eb36e8d42c9ddc5291ceacf92add41b4d52a59110",
        "https://huggingface.co/PaddlePaddle/arabic_PP-OCRv5_mobile_rec_onnx/resolve/14aaedcd75825982689ecf5cd64ab33ee083215a/inference.onnx",
    ),
    (
        "paddle-rec-hin",
        7912311,
        "cb789212ce96c69d3e74728ae4309d179281d68cb3945d0616b67cafab41c986",
        "https://huggingface.co/PaddlePaddle/devanagari_PP-OCRv5_mobile_rec_onnx/resolve/251aec19e36739540d35e2cc943f6aa7503b98e5/inference.onnx",
    ),
    (
        "paddle-rec-tam",
        7885691,
        "c6d2b682d2a0ea4cb1fccdba295976f93fd439964d16cdc666cadef531accbee",
        "https://huggingface.co/PaddlePaddle/ta_PP-OCRv5_mobile_rec_onnx/resolve/0db89798af0d5218fad9ea7ace0557526e9077f1/inference.onnx",
    ),
    (
        "paddle-rec-tel",
        7898759,
        "8238bfc46d4cffe720ed6706e3842802467343497428693ff2bfb4e6b3caa36b",
        "https://huggingface.co/PaddlePaddle/te_PP-OCRv5_mobile_rec_onnx/resolve/f1197c83430241c58c64b0952b3a80366d04eeba/inference.onnx",
    ),
    (
        "paddle-v3-rec-jpn",
        10093083,
        "329eec1da950c729780712052b50aee602fadbdc985b7b4984394332a5cdd7e2",
        "https://huggingface.co/breezedeus/cnocr-ppocr-japan_PP-OCRv3/resolve/d4bbb0746dec3dfec43c32ac62a4f4d340897601/japan_PP-OCRv3_rec_infer.onnx",
    ),
    (
        "paddle-v3-rec-chi_tra",
        11152536,
        "779656d044ce388045e02ea9244724616194e63928606436cdfc6dc3c9528cc6",
        "https://www.modelscope.cn/models/RapidAI/RapidOCR/resolve/v3.10.0/onnx/PP-OCRv4/rec/chinese_cht_PP-OCRv3_rec_mobile.onnx",
    ),
];

struct PaddlePreset {
    id: &'static str,
    language: &'static str,
    label: &'static str,
    name: &'static str,
    detector: &'static str,
    recognizer: &'static str,
}

const PADDLE_PRESETS: &[PaddlePreset] = &[
    PaddlePreset {
        id: "paddle-chi_sim",
        language: "chi_sim",
        label: "Tiếng Trung giản thể",
        name: "PP-OCRv5 Mobile",
        detector: "paddle-detection",
        recognizer: "paddle-recognition",
    },
    PaddlePreset {
        id: "paddle-server-chi_sim",
        language: "chi_sim",
        label: "Tiếng Trung giản thể",
        name: "PP-OCRv5 Server",
        detector: "paddle-server-det",
        recognizer: "paddle-server-rec",
    },
    PaddlePreset {
        id: "paddle-chi_tra",
        language: "chi_tra",
        label: "Tiếng Trung phồn thể",
        name: "PP-OCRv5 Mobile",
        detector: "paddle-detection",
        recognizer: "paddle-recognition",
    },
    PaddlePreset {
        id: "paddle-server-chi_tra",
        language: "chi_tra",
        label: "Tiếng Trung phồn thể",
        name: "PP-OCRv5 Server",
        detector: "paddle-server-det",
        recognizer: "paddle-server-rec",
    },
    PaddlePreset {
        id: "paddle-jpn",
        language: "jpn",
        label: "Tiếng Nhật",
        name: "PP-OCRv5 Mobile",
        detector: "paddle-detection",
        recognizer: "paddle-recognition",
    },
    PaddlePreset {
        id: "paddle-server-jpn",
        language: "jpn",
        label: "Tiếng Nhật",
        name: "PP-OCRv5 Server",
        detector: "paddle-server-det",
        recognizer: "paddle-server-rec",
    },
    PaddlePreset {
        id: "paddle-eng",
        language: "eng",
        label: "Tiếng Anh",
        name: "PP-OCRv5 Mobile",
        detector: "paddle-detection",
        recognizer: "paddle-recognition",
    },
    PaddlePreset {
        id: "paddle-latin",
        language: "latin",
        label: "Chữ Latin",
        name: "PP-OCRv5 Mobile · Latin",
        detector: "paddle-detection",
        recognizer: "paddle-rec-latin",
    },
    PaddlePreset {
        id: "paddle-en",
        language: "eng",
        label: "Tiếng Anh",
        name: "PP-OCRv5 Mobile · Anh",
        detector: "paddle-detection",
        recognizer: "paddle-rec-eng",
    },
    PaddlePreset {
        id: "paddle-kor",
        language: "kor",
        label: "Tiếng Hàn",
        name: "PP-OCRv5 Mobile · Hàn",
        detector: "paddle-detection",
        recognizer: "paddle-rec-kor",
    },
    PaddlePreset {
        id: "paddle-eslav",
        language: "eslav",
        label: "Đông Slav",
        name: "PP-OCRv5 Mobile · Đông Slav",
        detector: "paddle-detection",
        recognizer: "paddle-rec-eslav",
    },
    PaddlePreset {
        id: "paddle-cyrillic",
        language: "cyrillic",
        label: "Chữ Kirin",
        name: "PP-OCRv5 Mobile · Kirin",
        detector: "paddle-detection",
        recognizer: "paddle-rec-cyrillic",
    },
    PaddlePreset {
        id: "paddle-tha",
        language: "tha",
        label: "Tiếng Thái",
        name: "PP-OCRv5 Mobile · Thái",
        detector: "paddle-detection",
        recognizer: "paddle-rec-tha",
    },
    PaddlePreset {
        id: "paddle-ell",
        language: "ell",
        label: "Tiếng Hy Lạp",
        name: "PP-OCRv5 Mobile · Hy Lạp",
        detector: "paddle-detection",
        recognizer: "paddle-rec-ell",
    },
    PaddlePreset {
        id: "paddle-ara",
        language: "ara",
        label: "Tiếng Ả Rập",
        name: "PP-OCRv5 Mobile · Ả Rập",
        detector: "paddle-detection",
        recognizer: "paddle-rec-ara",
    },
    PaddlePreset {
        id: "paddle-hin",
        language: "hin",
        label: "Chữ Devanagari",
        name: "PP-OCRv5 Mobile · Devanagari",
        detector: "paddle-detection",
        recognizer: "paddle-rec-hin",
    },
    PaddlePreset {
        id: "paddle-tam",
        language: "tam",
        label: "Tiếng Tamil",
        name: "PP-OCRv5 Mobile · Tamil",
        detector: "paddle-detection",
        recognizer: "paddle-rec-tam",
    },
    PaddlePreset {
        id: "paddle-tel",
        language: "tel",
        label: "Tiếng Telugu",
        name: "PP-OCRv5 Mobile · Telugu",
        detector: "paddle-detection",
        recognizer: "paddle-rec-tel",
    },
    PaddlePreset {
        id: "paddle-v3-jpn",
        language: "jpn",
        label: "Tiếng Nhật",
        name: "PP-OCRv3 Mobile · Nhật",
        detector: "paddle-detection",
        recognizer: "paddle-v3-rec-jpn",
    },
    PaddlePreset {
        id: "paddle-v3-chi_tra",
        language: "chi_tra",
        label: "Tiếng Trung phồn thể",
        name: "PP-OCRv3 Mobile · Trung phồn thể",
        detector: "paddle-detection",
        recognizer: "paddle-v3-rec-chi_tra",
    },
];

impl PaddlePreset {
    fn assets(&self) -> [&'static PaddleAsset; 2] {
        [self.detector, self.recognizer]
            .map(|id| PADDLE.iter().find(|asset| asset.0 == id).unwrap())
    }
}

fn paddle_path(dir: &Path, name: &str) -> PathBuf {
    dir.join(format!("{name}.onnx"))
}

fn verified_file(path: &Path, size: usize) -> bool {
    fs::symlink_metadata(path).is_ok_and(|meta| {
        crate::app_storage::regular(&meta) && meta.is_file() && meta.len() == size as u64
    })
}

fn download(
    app: &AppHandle,
    dir: &Path,
    id: &str,
    base: usize,
    size: usize,
    hash: &str,
    url: &str,
) -> Result<tempfile::NamedTempFile, String> {
    let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(|err| err.to_string())?;
    let mut received = 0;
    let mut digest = Sha256::new();
    let mut report_at = 0;
    crate::winhttp_transport::download_ocr_model(url, size, |chunk| {
        tmp.write_all(chunk)?;
        digest.update(chunk);
        received += chunk.len();
        if received >= report_at || received == size {
            let _ = app.emit("ocr-model-progress", (id, base + received));
            report_at = received + (128 << 10);
        }
        Ok(())
    })
    .map_err(|err| err.to_string())?;
    if received != size || format!("{:x}", digest.finalize()) != hash {
        return Err("Gói tải về không khớp mã kiểm tra.".into());
    }
    tmp.as_file().sync_all().map_err(|err| err.to_string())?;
    Ok(tmp)
}

fn remove_file(path: PathBuf) -> Result<(), String> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(err.to_string()),
    }
}

fn change_paddle(
    app: &AppHandle,
    dir: &Path,
    preset: &PaddlePreset,
    install: bool,
) -> Result<(), String> {
    let [detector, recognizer] = preset.assets();
    if !install {
        remove_file(paddle_path(dir, recognizer.0))?;
        let used = PADDLE_PRESETS.iter().any(|other| {
            other.detector == detector.0 && paddle_path(dir, other.recognizer).is_file()
        });
        if !used {
            remove_file(paddle_path(dir, detector.0))?;
        }
        return Ok(());
    }
    fs::create_dir_all(dir).map_err(|err| err.to_string())?;
    let mut staged = Vec::new();
    let mut base = 0;
    for (name, size, hash, url) in [detector, recognizer] {
        let file = paddle_path(dir, name);
        if verified_file(&file, *size) {
            let mut reader = fs::File::open(&file).map_err(|err| err.to_string())?;
            let mut digest = Sha256::new();
            std::io::copy(&mut reader, &mut digest).map_err(|err| err.to_string())?;
            if format!("{:x}", digest.finalize()) == *hash {
                continue;
            }
        }
        staged.push((download(app, dir, preset.id, base, *size, hash, url)?, file));
        base += size;
    }
    for (temp, file) in staged {
        temp.persist(file).map_err(|err| err.to_string())?;
    }
    Ok(())
}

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

#[derive(Serialize)]
pub struct ModelStatus {
    id: &'static str,
    label: &'static str,
    bytes: usize,
    installed: bool,
    quality: &'static str,
    language: &'static str,
    name: &'static str,
    download_bytes: usize,
    detector: Option<&'static str>,
    recognizer: Option<&'static str>,
}

#[tauri::command]
pub fn ocr_models(app: AppHandle) -> Result<Vec<ModelStatus>, String> {
    let dir = folder(&app)?;
    let mut result: Vec<_> = MODELS
        .iter()
        .map(|m| ModelStatus {
            id: m.id,
            label: m.label,
            bytes: m.size,
            quality: if m.best { "best" } else { "fast" },
            language: m.id.trim_start_matches("best-"),
            name: if m.best {
                "Tesseract Chính xác"
            } else {
                "Tesseract Nhanh"
            },
            download_bytes: m.size,
            detector: None,
            recognizer: None,
            installed: valid_size(&path(&dir, m), m),
        })
        .collect();
    for preset in PADDLE_PRESETS {
        let assets = preset.assets();
        let download_bytes = assets
            .iter()
            .filter(|(name, size, _, _)| !verified_file(&paddle_path(&dir, name), *size))
            .map(|asset| asset.1)
            .sum();
        result.push(ModelStatus {
            id: preset.id,
            label: preset.label,
            name: preset.name,
            quality: "paddle",
            language: preset.language,
            bytes: assets.iter().map(|asset| asset.1).sum(),
            download_bytes,
            installed: download_bytes == 0,
            detector: Some(preset.detector),
            recognizer: Some(preset.recognizer),
        });
    }
    Ok(result)
}

#[tauri::command]
pub async fn ocr_model_change(app: AppHandle, id: String, install: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = MUTATION.try_lock().map_err(|_| "Đang thay đổi gói ngôn ngữ khác.")?;
        let dir = folder(&app)?;
        if let Some(preset) = PADDLE_PRESETS.iter().find(|preset| preset.id == id) {
            return change_paddle(&app, &dir, preset, install);
        }
        let model = model(&id)?;
        let file = path(&dir, model);
        if !install { return remove_file(file); }
        let (edition, revision) = if model.best {
            ("best", BEST_REVISION)
        } else {
            ("fast", FAST_REVISION)
        };
        let language = model.id.trim_start_matches("best-");
        let url = format!("https://raw.githubusercontent.com/tesseract-ocr/tessdata_{edition}/{revision}/{language}.traineddata");
        fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
        download(&app, &dir, &id, 0, model.size, model.hash, &url)?
            .persist(file).map_err(|err| err.to_string())?;
        Ok(())
    }).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn ocr_model_read(app: AppHandle, id: String) -> Result<tauri::ipc::Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = folder(&app)?;
        let (file, size, hash) =
            if let Some((name, size, hash, _)) = PADDLE.iter().find(|asset| asset.0 == id) {
                (dir.join(format!("{name}.onnx")), *size, *hash)
            } else {
                let model = model(&id)?;
                (path(&dir, model), model.size, model.hash)
            };
        if !verified_file(&file, size) {
            return Err("Hãy tải gói ngôn ngữ trước khi nhận chữ.".into());
        }
        let mut bytes = Vec::with_capacity(size);
        fs::File::open(file)
            .and_then(|f| f.take(size as u64 + 1).read_to_end(&mut bytes))
            .map_err(|e| e.to_string())?;
        if bytes.len() != size || format!("{:x}", Sha256::digest(&bytes)) != hash {
            return Err("Gói ngôn ngữ bị hỏng. Hãy gỡ rồi tải lại.".into());
        }
        Ok(tauri::ipc::Response::new(bytes))
    })
    .await
    .map_err(|e| e.to_string())?
}
