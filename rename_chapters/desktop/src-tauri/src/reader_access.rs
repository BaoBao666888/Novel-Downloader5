use std::{
    collections::BTreeSet,
    fs,
    path::PathBuf,
    sync::Mutex,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use tauri::Url;
use tauri::{AppHandle, Emitter, Manager};

const DAILY_LIMIT: usize = 3;
const DAY_SECONDS: u64 = 86_400;
const VIETNAM_OFFSET: u64 = 7 * 3_600;
const COOKIE_NAME: &str = "vbook_ext_session";
const ACCOUNT_PATH: &str = "/api/novel-studio/status";

#[derive(Default)]
pub struct ReaderAccess {
    ledger: Mutex<()>,
    membership: Mutex<Option<(String, Instant, Membership)>>,
}

#[derive(Clone, Default, Deserialize)]
struct Membership {
    username: String,
    vip: bool,
}

#[derive(Default, Deserialize, Serialize)]
struct Usage {
    day: u64,
    downloads: BTreeSet<String>,
    subtitles: BTreeSet<String>,
}

#[derive(Clone, Copy)]
pub enum Allowance {
    Download,
    Subtitle,
}

impl Allowance {
    fn entries(self, usage: &mut Usage) -> &mut BTreeSet<String> {
        match self {
            Self::Download => &mut usage.downloads,
            Self::Subtitle => &mut usage.subtitles,
        }
    }

    fn error(self) -> &'static str {
        match self {
            Self::Download => "Hôm nay bạn đã tải 3 bộ truyện. Bạn vẫn có thể tải tiếp các bộ đó.",
            Self::Subtitle => {
                "Hôm nay bạn đã xuất phụ đề của 3 video. Bạn vẫn có thể xuất lại phụ đề của các video đó."
            }
        }
    }
}

#[derive(Serialize)]
pub struct ReaderAccessStatus {
    available: bool,
    username: Option<String>,
    vip: bool,
    downloads: usize,
    subtitles: usize,
    limit: usize,
}

fn base() -> Option<Url> {
    let url = Url::parse(option_env!("NOVEL_STUDIO_ACCOUNT_URL")?).ok()?;
    (url.scheme() == "https"
        && url.host_str().is_some()
        && url.username().is_empty()
        && url.password().is_none()
        && url.path() == "/"
        && url.query().is_none()
        && url.fragment().is_none())
    .then_some(url)
}

fn day() -> u64 {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    seconds.saturating_add(VIETNAM_OFFSET) / DAY_SECONDS
}

fn ledger_path(app: &AppHandle) -> Result<PathBuf, String> {
    crate::app_storage::config_dir(app).map(|dir| dir.join("reader-daily-usage.json"))
}

fn load_usage(path: &std::path::Path, today: u64) -> Result<Usage, String> {
    let mut usage: Usage = match fs::read(path) {
        Ok(bytes) => {
            serde_json::from_slice(&bytes).map_err(|_| "Không đọc được giới hạn Reader hôm nay.")?
        }
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Usage::default(),
        Err(_) => return Err("Không đọc được giới hạn Reader hôm nay.".into()),
    };
    if today > usage.day {
        usage = Usage {
            day: today,
            ..Usage::default()
        };
    }
    Ok(usage)
}

fn membership(app: &AppHandle, refresh: bool) -> Result<Membership, String> {
    let Some(base) = base() else {
        return Ok(Membership::default());
    };
    let url = base
        .join(ACCOUNT_PATH)
        .map_err(|_| "Không tìm thấy máy chủ tài khoản.")?;
    let Ok(cookies) = crate::shared_browser::site_cookie_header(app, url.as_str(), None, None)
    else {
        return Ok(Membership::default());
    };
    let Some(token) = cookies
        .split(';')
        .filter_map(|piece| piece.trim().split_once('='))
        .find_map(|(name, value)| {
            (name == COOKIE_NAME
                && value.len() == 64
                && value.bytes().all(|c| c.is_ascii_hexdigit()))
            .then_some(value)
        })
    else {
        return Ok(Membership::default());
    };

    let state = app.state::<ReaderAccess>();
    let mut cache = state
        .membership
        .lock()
        .map_err(|_| "Đang kiểm tra tài khoản.")?;
    let key = novel_studio_core::vbook::package::content_key(token.as_bytes());
    if !refresh
        && let Some((active, checked, member)) = cache.as_ref()
        && *active == key
        && checked.elapsed() < Duration::from_secs(120)
    {
        return Ok(member.clone());
    }
    let result = crate::winhttp_transport::read_reader_access(
        url.as_str(),
        &format!("{COOKIE_NAME}={token}"),
    )
    .map_err(|_| "Chưa kết nối được máy chủ tài khoản. Hãy thử lại.")?;
    let member = match result.status {
        200 => {
            serde_json::from_slice(&result.body).map_err(|_| "Phản hồi tài khoản không hợp lệ.")?
        }
        401 => Membership::default(),
        _ => return Err("Chưa kiểm tra được tài khoản. Hãy thử lại.".into()),
    };
    *cache = Some((key, Instant::now(), member.clone()));
    Ok(member)
}

pub fn is_vip(app: &AppHandle) -> bool {
    membership(app, false).is_ok_and(|member| member.vip)
}

#[derive(Clone, Serialize)]
struct AccessBlock {
    message: String,
    action: &'static str,
}

fn explain_block(app: &AppHandle, message: &str, member: Result<Membership, String>) -> String {
    let (action, message) = match member {
        _ if base().is_none() => ("unavailable", message.to_owned()),
        Ok(member) if member.username.is_empty() => ("login", message.to_owned()),
        Ok(_) => ("upgrade", message.to_owned()),
        Err(error) => ("unavailable", error),
    };
    let _ = app.emit(
        "reader-access-blocked",
        AccessBlock {
            message: message.clone(),
            action,
        },
    );
    message
}

pub fn require_vip(app: &AppHandle) -> Result<(), String> {
    let member = membership(app, false);
    if member.as_ref().is_ok_and(|member| member.vip) {
        return Ok(());
    }
    Err(explain_block(app, "Xuất truyện cần tài khoản VIP.", member))
}

fn usage_key(extension: &str, identity: &str) -> Result<String, String> {
    let mut url =
        Url::parse(identity).map_err(|_| "Không xác định được địa chỉ truyện hoặc video.")?;
    if !crate::shared_browser::is_allowed_web_url(&url) || extension.is_empty() {
        return Err("Không xác định được nguồn của truyện hoặc video.".into());
    }
    url.set_fragment(None);
    let bytes = serde_json::to_vec(&(extension, url.as_str())).map_err(|err| err.to_string())?;
    Ok(novel_studio_core::vbook::package::content_key(&bytes))
}

fn claim(entries: &mut BTreeSet<String>, key: String, kind: Allowance) -> Result<bool, String> {
    if entries.contains(&key) {
        return Ok(false);
    }
    if entries.len() >= DAILY_LIMIT {
        return Err(kind.error().into());
    }
    Ok(entries.insert(key))
}

pub fn record(
    app: &AppHandle,
    kind: Allowance,
    extension: &str,
    identity: &str,
    vip: bool,
) -> Result<(), String> {
    if vip {
        return Ok(());
    }
    let path = ledger_path(app)?;
    let key = usage_key(extension, identity)?;
    let state = app.state::<ReaderAccess>();
    let _guard = state
        .ledger
        .lock()
        .map_err(|_| "Đang cập nhật giới hạn Reader.")?;
    let mut usage = load_usage(&path, day())?;
    match claim(kind.entries(&mut usage), key, kind) {
        Ok(true) => crate::app_storage::write_json(&path, &usage)
            .map_err(|_| "Không lưu được giới hạn Reader hôm nay.")?,
        Ok(false) => {}
        Err(error) => {
            drop(_guard);
            let member = membership(app, false);
            if member.as_ref().is_ok_and(|member| member.vip) {
                return Ok(());
            }
            return Err(explain_block(app, &error, member));
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn reader_access_status(
    app: AppHandle,
    refresh: Option<bool>,
) -> Result<ReaderAccessStatus, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let member = membership(&app, refresh == Some(true))?;
        let state = app.state::<ReaderAccess>();
        let _guard = state
            .ledger
            .lock()
            .map_err(|_| "Đang đọc giới hạn Reader.")?;
        let usage = load_usage(&ledger_path(&app)?, day())?;
        Ok(ReaderAccessStatus {
            available: base().is_some(),
            username: (!member.username.is_empty()).then_some(member.username),
            vip: member.vip,
            downloads: usage.downloads.len(),
            subtitles: usage.subtitles.len(),
            limit: DAILY_LIMIT,
        })
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn reader_access_login(app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let login = base()
            .ok_or("Bản này chưa có máy chủ tài khoản.")?
            .join("/login")
            .map_err(|err| err.to_string())?;
        crate::shared_browser::show_in_shared_browser(
            &app,
            login.as_str(),
            Some("Tài khoản Novel Studio"),
            true,
        )?;
        Ok(())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn daily_quota_counts_distinct_items_and_resets_after_midnight() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("quota.json");
        let mut usage = load_usage(&path, 5).unwrap();
        for token in ["a", "b", "c"] {
            assert!(claim(&mut usage.downloads, token.into(), Allowance::Download).unwrap());
        }
        assert!(!claim(&mut usage.downloads, "b".into(), Allowance::Download).unwrap());
        assert!(claim(&mut usage.downloads, "d".into(), Allowance::Download).is_err());
        assert!(claim(&mut usage.subtitles, "d".into(), Allowance::Subtitle).unwrap());
        crate::app_storage::write_json(&path, &usage).unwrap();
        assert_eq!(load_usage(&path, 5).unwrap().downloads.len(), 3);
        assert!(load_usage(&path, 6).unwrap().downloads.is_empty());
        assert_eq!(
            usage_key("ext", "https://test.invalid/book#start").unwrap(),
            usage_key("ext", "https://test.invalid/book#end").unwrap()
        );
    }
}
