use std::{fs, io, path::PathBuf};

use serde::Deserialize;
use tauri::{AppHandle, Url};

use novel_studio_core::upload::protocol::DEFAULT_WIKI_HOST;

const DEFAULT_PROFILE: &str = "mac-dinh";
#[derive(Deserialize)]
pub struct OpenOptions {
    profile: String,
    address: String,
}

fn wiki_host(host: &str) -> bool {
    matches!(host, DEFAULT_WIKI_HOST | "wikicv.net")
}

fn allowed_url(url: &Url) -> bool {
    url.scheme() == "https"
        && url.host_str().is_some_and(wiki_host)
        && url.port().is_none()
        && url.username().is_empty()
        && url.password().is_none()
}

fn resolve_address(address: &str) -> Result<Url, String> {
    let address = address.trim();
    let home = format!("https://{DEFAULT_WIKI_HOST}/");
    let url = Url::parse(if address.is_empty() { &home } else { address })
        .map_err(|_| "Hãy nhập địa chỉ HTTPS đầy đủ của Wikidich.".to_owned())?;
    if !allowed_url(&url) {
        return Err("Cửa sổ này chỉ mở Wikidich trên wikicv.org hoặc wikicv.net.".into());
    }
    Ok(url)
}

fn valid_profile(name: &str) -> bool {
    let starts_with_letter = name.as_bytes().first().is_some_and(u8::is_ascii_lowercase);
    let reserved_port = name
        .strip_prefix("com")
        .or_else(|| name.strip_prefix("lpt"))
        .is_some_and(|suffix| matches!(suffix.as_bytes(), [b'1'..=b'9']));
    starts_with_letter
        && name.len() <= 32
        && name
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !reserved_port
        && !matches!(name, "con" | "prn" | "aux" | "nul")
}

fn profile_root(app: &AppHandle) -> Result<PathBuf, String> {
    crate::app_storage::root(app).map(|dir| dir.join("wiki-browser"))
}

#[tauri::command]
pub fn list_wiki_profiles(app: AppHandle) -> Result<Vec<String>, String> {
    let root = profile_root(&app)?;
    let mut profiles = vec![DEFAULT_PROFILE.to_owned()];
    match fs::read_dir(&root) {
        Ok(entries) => {
            for entry in entries {
                let entry = entry.map_err(|err| err.to_string())?;
                if let Ok(name) = entry.file_name().into_string()
                    && name != DEFAULT_PROFILE
                    && valid_profile(&name)
                    && entry.file_type().is_ok_and(|kind| kind.is_dir())
                {
                    profiles.push(name);
                }
            }
        }
        Err(err) if err.kind() == io::ErrorKind::NotFound => {}
        Err(err) => return Err(err.to_string()),
    }
    profiles[1..].sort_unstable();
    Ok(profiles)
}

#[tauri::command]
pub async fn open_wiki(app: AppHandle, options: OpenOptions) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let _ = options.profile;
        let url = resolve_address(&options.address)?;
        crate::shared_browser::open_in_shared_browser(&app, url.as_str(), Some("Wikidich"), false)
            .map(|_| ())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn import_wiki_cookie_from_browser(
    app: AppHandle,
) -> Result<crate::secret_store::SessionSecretStatus, String> {
    use tauri::Manager;

    tauri::async_runtime::spawn_blocking(move || {
        let primary = format!("https://{DEFAULT_WIKI_HOST}/");
        let mut cookie = crate::shared_browser::export_cookies_for_url(&app, &primary)?;
        if cookie.trim().is_empty() {
            cookie = crate::shared_browser::export_cookies_for_url(&app, "https://wikicv.net/")?;
        }
        if cookie.trim().is_empty() {
            return Err(
                "Chưa tìm thấy cookie Wikidich trong Trình duyệt. Hãy mở Trình duyệt và đăng nhập Wikidich trước."
                    .into(),
            );
        }
        let dir = crate::upload_commands::upload_workspace_dir(&app)?;
        let status = crate::secret_store::SessionSecretStore::new(dir).save(&cookie)?;
        app.state::<crate::upload_runtime::UploadRuntime>()
            .set_verified_result(
                None,
                Some("Đã lấy cookie phiên từ Trình duyệt vào kho bảo mật.".to_owned()),
            );
        Ok(status)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn browser_addresses_require_an_exact_wiki_origin() {
        assert_eq!(
            resolve_address("").unwrap().host_str(),
            Some(DEFAULT_WIKI_HOST)
        );
        assert!(resolve_address("https://wikicv.net/truyen/a").is_ok());
        for url in [
            "http://wikicv.org/",
            "https://wikicv.org.evil.com/",
            "https://wikicv.org:444/",
            "https://user@wikicv.org/",
            "https://koanchay.org/",
            "tauri://localhost",
        ] {
            assert!(resolve_address(url).is_err(), "{url}");
        }
    }

    #[test]
    fn validates_profile_ids() {
        assert!(valid_profile("nguoi-doc-2"));
        for name in ["../escape", "con", "COM1", "com1", "lpt9", "", "lỗi"] {
            assert!(!valid_profile(name));
        }
    }
}
