use std::{
    fs::{self, File},
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};

use base64::{Engine, engine::general_purpose::STANDARD};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};

const CHANNEL: &str = "novel-studio/update/windows-x64/v1";
const SOURCE: &str =
    "https://github.com/BaoBao666888/Novel-Downloader5/releases/download/novel-studio-update";
const MANIFEST: &str = "novel-studio-update.json";
const MANIFEST_LIMIT: usize = 12 * 1024;
const INSTALLER_LIMIT: u64 = 256 * 1024 * 1024;

#[derive(Default)]
pub struct AppUpdate {
    pending: Mutex<Option<Offer>>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Offer {
    channel: String,
    version: String,
    asset: String,
    bytes: u64,
    sha256: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct SignedOffer {
    payload: String,
    signature: String,
}

#[derive(Serialize)]
pub struct UpdateStatus {
    enabled: bool,
    current: String,
    ready: Option<String>,
}

fn release_number(text: &str) -> Option<[u64; 3]> {
    let mut number = [0; 3];
    let mut components = text.split('.');
    for part in &mut number {
        let component = components.next()?;
        if component.is_empty()
            || component.len() > 9
            || (component.len() > 1 && component.starts_with('0'))
            || !component.bytes().all(|b| b.is_ascii_digit())
        {
            return None;
        }
        *part = component.parse().ok()?;
    }
    components.next().is_none().then_some(number)
}

fn read_offer(bytes: &[u8], verify: impl Fn(&[u8], &[u8]) -> bool) -> Result<Offer, String> {
    const MALFORMED: &str = "Thông tin cập nhật không hợp lệ.";
    if bytes.len() > MANIFEST_LIMIT {
        return Err(MALFORMED.into());
    }
    let envelope: SignedOffer = serde_json::from_slice(bytes).map_err(|_| MALFORMED)?;
    let payload = STANDARD.decode(envelope.payload).map_err(|_| MALFORMED)?;
    let signature = STANDARD.decode(envelope.signature).map_err(|_| MALFORMED)?;
    if signature.len() != 64 || !verify(&payload, &signature) {
        return Err("Chữ ký bản cập nhật không hợp lệ.".into());
    }
    let offer: Offer = serde_json::from_slice(&payload).map_err(|_| MALFORMED)?;
    if offer.channel != CHANNEL
        || release_number(&offer.version).is_none()
        || offer.asset != format!("Novel-Studio-{}-x64-setup.exe", offer.version)
        || !(1..=INSTALLER_LIMIT).contains(&offer.bytes)
        || offer.sha256.len() != 64
        || !offer
            .sha256
            .bytes()
            .all(|c| c.is_ascii_digit() || (b'a'..=b'f').contains(&c))
    {
        return Err(MALFORMED.into());
    }
    Ok(offer)
}

fn newer(offer: &Offer, current: &str) -> bool {
    release_number(&offer.version)
        .zip(release_number(current))
        .is_some_and(|(candidate, installed)| candidate > installed)
}

fn eligible(app: &AppHandle) -> bool {
    cfg!(all(windows, target_arch = "x86_64"))
        && app
            .state::<crate::release_trust::ReleaseTrust>()
            .accepts_updates()
        && installation_directory().is_some()
}

fn installation_directory() -> Option<PathBuf> {
    let executable = std::env::current_exe().ok()?;
    let dir = executable.parent()?;
    let uninstaller = fs::symlink_metadata(dir.join("uninstall.exe")).ok()?;
    (uninstaller.is_file() && crate::app_storage::regular(&uninstaller)).then(|| dir.to_path_buf())
}

fn staged_path(app: &AppHandle) -> Result<PathBuf, String> {
    let root = crate::app_storage::config_dir(app)?;
    let path = root.join("app-update");
    if !crate::reader_cache::safe_subdir(&root, &path) {
        return Err("Thư mục cập nhật không hợp lệ.".into());
    }
    fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    Ok(path.join("pending.exe"))
}

fn open_installer(path: &Path) -> std::io::Result<File> {
    if !crate::app_storage::regular(&fs::symlink_metadata(path)?) {
        return Err(std::io::Error::other("Invalid updater file"));
    }
    let mut open = fs::OpenOptions::new();
    open.read(true);
    #[cfg(windows)]
    {
        // Keep the verified executable read-only and fixed in place until it is launched.
        use std::os::windows::fs::OpenOptionsExt;
        open.share_mode(1); // FILE_SHARE_READ
    }
    open.open(path)
}

fn verify_installer(file: &mut File, offer: &Offer) -> std::io::Result<bool> {
    if file.metadata()?.len() != offer.bytes {
        return Ok(false);
    }
    let mut digest = Sha256::new();
    let size = std::io::copy(&mut file.take(offer.bytes + 1), &mut digest)?;
    Ok(size == offer.bytes && format!("{:x}", digest.finalize()) == offer.sha256)
}

#[cfg(all(windows, target_arch = "x86_64"))]
fn fetch(
    asset: &str,
    max: usize,
    write: impl FnMut(&[u8]) -> Result<(), novel_studio_core::CoreError>,
) -> Result<(), String> {
    crate::winhttp_transport::download_release_asset(&format!("{SOURCE}/{asset}"), max, write)
        .map_err(|e| e.to_string())
}

#[cfg(not(all(windows, target_arch = "x86_64")))]
fn fetch(
    _asset: &str,
    _max: usize,
    _write: impl FnMut(&[u8]) -> Result<(), novel_studio_core::CoreError>,
) -> Result<(), String> {
    Err("Cập nhật tự động hiện hỗ trợ Windows x64.".into())
}

fn stage(
    path: &Path,
    offer: &Offer,
    download: impl FnOnce(&mut File) -> Result<(), String>,
) -> Result<(), String> {
    if open_installer(path)
        .is_ok_and(|mut file| verify_installer(&mut file, offer).unwrap_or(false))
    {
        return Ok(());
    }
    if fs::symlink_metadata(path)
        .is_ok_and(|meta| !meta.is_file() || !crate::app_storage::regular(&meta))
    {
        return Err("Tệp cập nhật đã lưu không hợp lệ.".into());
    }
    let mut tmp = tempfile::NamedTempFile::new_in(path.parent().ok_or("Thiếu thư mục cập nhật.")?)
        .map_err(|e| e.to_string())?;
    download(tmp.as_file_mut())?;
    tmp.as_file().sync_all().map_err(|e| e.to_string())?;
    use std::io::Seek;
    tmp.as_file_mut().rewind().map_err(|e| e.to_string())?;
    if !verify_installer(tmp.as_file_mut(), offer).map_err(|e| e.to_string())? {
        return Err("Bộ cài tải về không khớp chữ ký bản cập nhật.".into());
    }
    tmp.persist(path).map_err(|e| e.error.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn app_update_check(app: AppHandle) -> Result<UpdateStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let enabled = eligible(&app);
        let current = app.package_info().version.to_string();
        let mut result = UpdateStatus {
            enabled,
            current,
            ready: None,
        };
        if !enabled {
            return Ok(result);
        }
        let state = app.state::<AppUpdate>();
        let mut pending = state
            .pending
            .try_lock()
            .map_err(|_| "Đang kiểm tra hoặc tải bản cập nhật.")?;
        let mut bytes = Vec::new();
        if let Err(err) = fetch(MANIFEST, MANIFEST_LIMIT, |chunk| {
            bytes.extend_from_slice(chunk);
            Ok(())
        }) {
            if err.contains("HTTP 404") {
                return Ok(result);
            }
            return Err("Chưa kết nối được kênh cập nhật.".into());
        }
        let offer = read_offer(&bytes, crate::release_trust::verify_release_signature)?;
        let path = staged_path(&app)?;
        if newer(&offer, &result.current) {
            stage(&path, &offer, |file| {
                fetch(&offer.asset, offer.bytes as usize, |chunk| {
                    file.write_all(chunk)?;
                    Ok(())
                })
            })?;
            result.ready = Some(offer.version.clone());
            *pending = Some(offer);
        } else {
            *pending = None;
            let _ = fs::remove_file(path);
        }
        Ok(result)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn app_update_install(app: AppHandle) -> Result<(), String> {
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    {
        let _ = app;
        return Err("Cập nhật tự động hiện hỗ trợ Windows x64.".into());
    }
    #[cfg(all(windows, target_arch = "x86_64"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            use std::{os::windows::process::CommandExt, sync::atomic::Ordering};
            if !eligible(&app) {
                return Err("Bản cài hiện tại chưa sẵn sàng cập nhật.".into());
            }
            if app
                .state::<crate::vbook_commands::VBookDownloadState>()
                .active
                .load(Ordering::Acquire)
            {
                return Err("Hãy chờ tải hoặc xuất truyện xong rồi cập nhật.".into());
            }
            if crate::upload_runtime::upload_active(&app) {
                return Err("Hãy chờ đăng chương xong rồi cập nhật.".into());
            }
            let state = app.state::<AppUpdate>();
            let pending = state
                .pending
                .try_lock()
                .map_err(|_| "Đang chuẩn bị bản cập nhật.")?;
            let offer = pending
                .as_ref()
                .ok_or("Chưa có bản cập nhật đã xác minh.")?;
            if !newer(offer, &app.package_info().version.to_string()) {
                return Err("Phiên bản cập nhật không mới hơn bản hiện tại.".into());
            }
            let path = staged_path(&app)?;
            let mut file =
                open_installer(&path).map_err(|_| "Bản cập nhật đã lưu không còn dùng được.")?;
            if !verify_installer(&mut file, offer).map_err(|e| e.to_string())? {
                return Err("Bộ cài vừa thay đổi. Hãy kiểm tra cập nhật lại.".into());
            }
            let directory = installation_directory().ok_or("Không tìm thấy thư mục cài đặt.")?;
            crate::sealed_runner::preserve_starter_key(&app)
                .map_err(|_| "Chưa lưu được khóa mở runner của bản cài ban đầu.")?;
            let mut destination = std::ffi::OsString::from("/D=");
            destination.push(directory.as_os_str());
            crate::shared_browser::checkpoint_before_update(&app)
                .map_err(|_| "Chưa lưu được phiên trình duyệt. Hãy thử cập nhật lại.")?;
            std::process::Command::new(&path)
                .args(["/P", "/UPDATE", "/R"])
                .raw_arg(destination)
                .spawn()
                .map_err(|e| format!("Chưa mở được bộ cài cập nhật. {e}"))?;
            app.exit(0);
            Ok(())
        })
        .await
        .map_err(|e| e.to_string())?
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};

    fn make_offer() -> Offer {
        Offer {
            channel: CHANNEL.into(),
            version: "0.1.2".into(),
            asset: "Novel-Studio-0.1.2-x64-setup.exe".into(),
            bytes: 3,
            sha256: format!("{:x}", Sha256::digest(b"exe")),
        }
    }

    fn signed(offer: &Offer, key: &SigningKey, payload_override: Option<&[u8]>) -> Vec<u8> {
        let payload = serde_json::to_vec(offer).unwrap();
        let signature = key.sign(&payload);
        serde_json::to_vec(&serde_json::json!({
            "payload": STANDARD.encode(payload_override.unwrap_or(&payload)),
            "signature": STANDARD.encode(signature.to_bytes()),
        }))
        .unwrap()
    }

    #[test]
    fn rejects_modified_and_unsafe_offers_and_never_downgrades() {
        let key = SigningKey::from_bytes(&[31; 32]);
        let verify = |payload: &[u8], signature: &[u8]| {
            ed25519_dalek::Signature::try_from(signature)
                .is_ok_and(|sig| key.verifying_key().verify_strict(payload, &sig).is_ok())
        };
        let mut offer = make_offer();
        let original = signed(&offer, &key, None);
        assert!(read_offer(&original, verify).is_ok());
        assert!(read_offer(&original, crate::release_trust::verify_release_signature).is_err());
        assert!(read_offer(&signed(&offer, &key, Some(b"{}")), verify).is_err());
        assert!(newer(&offer, "0.1.1"));
        assert!(!newer(&offer, "0.1.2"));
        assert!(!newer(&offer, "0.1.10"));
        offer.asset = "../setup.exe".into();
        assert!(read_offer(&signed(&offer, &key, None), verify).is_err());
    }

    #[test]
    fn stages_only_verified_downloads_and_reuses_valid_cache() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("pending.exe");
        let offer = make_offer();
        let write = |file: &mut File, contents: &[u8]| {
            file.write_all(contents).map_err(|err| err.to_string())
        };
        assert!(stage(&path, &offer, |file| write(file, b"bad")).is_err());
        assert!(!path.exists());
        stage(&path, &offer, |file| write(file, b"exe")).unwrap();
        stage(&path, &offer, |_| {
            panic!("verified installer should be reused")
        })
        .unwrap();
        assert_eq!(fs::read(path).unwrap(), b"exe");
    }

    #[test]
    fn rechecks_the_installer_bytes_before_launch() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("pending.exe");
        let offer = make_offer();
        fs::write(&path, b"exe").unwrap();
        assert!(verify_installer(&mut open_installer(&path).unwrap(), &offer).unwrap());
        fs::write(&path, b"bad").unwrap();
        assert!(!verify_installer(&mut open_installer(&path).unwrap(), &offer).unwrap());
    }
}
