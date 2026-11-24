use std::collections::{BTreeMap, HashMap};
use std::sync::Mutex;
use std::time::Instant;

use tauri::http::{self, Request, Response, StatusCode, header};
use tauri::{AppHandle, Manager, UriSchemeContext, UriSchemeResponder, Wry};

#[derive(Clone)]
struct Track {
    url: String,
    mime: String,
    headers: BTreeMap<String, String>,
    used: Instant,
}

#[derive(Default)]
pub struct TrackMedia(Mutex<HashMap<String, Track>>);

#[tauri::command]
pub fn vbook_register_media(
    app: AppHandle,
    url: String,
    mime: String,
    headers: BTreeMap<String, String>,
) -> Result<(String, String), String> {
    let url = crate::shared_browser::parse_web_url(&url)?;
    if !(url.scheme() == "https" || url.host_str() == Some("127.0.0.1")) {
        return Err("Địa chỉ nguồn phát không hợp lệ.".into());
    }
    let state = app.state::<TrackMedia>();
    let mut assets = state.0.lock().map_err(|_| "Trình phát đang bận.")?;
    if assets.len() >= 24 {
        if let Some(old) = assets
            .iter()
            .min_by_key(|(_, track)| track.used)
            .map(|(key, _)| key.clone())
        {
            assets.remove(&old);
        }
    }
    let mut token = [0u8; 24];
    getrandom::fill(&mut token).map_err(|_| "Không mở được phiên phát.")?;
    let key = novel_studio_core::vbook::package::content_key(&token);
    let endpoint = if cfg!(any(windows, target_os = "android")) {
        format!("http://studio-media.localhost/{key}")
    } else {
        format!("studio-media://localhost/{key}")
    };
    assets.insert(
        key.clone(),
        Track {
            url: url.to_string(),
            mime,
            headers,
            used: Instant::now(),
        },
    );
    Ok((endpoint, key))
}

#[tauri::command]
pub fn vbook_release_media(app: AppHandle, key: String) {
    if let Ok(mut assets) = app.state::<TrackMedia>().0.lock() {
        assets.remove(&key);
    }
}

fn upstream_range(range: Option<&str>) -> Option<String> {
    const CHUNK: u64 = 4 << 20;
    let Some(raw) = range else {
        return Some(format!("bytes=0-{}", CHUNK - 1));
    };
    let (start, end) = raw.strip_prefix("bytes=")?.split_once('-')?;
    if start.is_empty() {
        return Some(format!(
            "bytes=-{}",
            end.parse::<u64>().ok()?.clamp(1, CHUNK)
        ));
    }
    let start: u64 = start.parse().ok()?;
    let limit = start.saturating_add(CHUNK - 1);
    let end = if end.is_empty() {
        limit
    } else {
        end.parse::<u64>().ok()?.min(limit)
    };
    (start <= end).then(|| format!("bytes={start}-{end}"))
}

fn response(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .body(Vec::new())
        .expect("empty media response")
}

pub fn handle(
    context: UriSchemeContext<'_, Wry>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    if request.method() != http::Method::GET {
        responder.respond(response(StatusCode::METHOD_NOT_ALLOWED));
        return;
    }
    let key = request.uri().path().trim_start_matches('/');
    let track = context
        .app_handle()
        .state::<TrackMedia>()
        .0
        .lock()
        .ok()
        .and_then(|mut assets| {
            let track = assets.get_mut(key)?;
            track.used = Instant::now();
            Some(track.clone())
        });
    let Some(track) = track else {
        responder.respond(response(StatusCode::NOT_FOUND));
        return;
    };
    let Some(range) = upstream_range(
        request
            .headers()
            .get(header::RANGE)
            .and_then(|header| header.to_str().ok()),
    ) else {
        responder.respond(response(StatusCode::RANGE_NOT_SATISFIABLE));
        return;
    };
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(reply) =
            crate::winhttp_transport::read_vbook_media_range(&track.url, track.headers, &range)
        else {
            responder.respond(response(StatusCode::BAD_GATEWAY));
            return;
        };
        let status = if reply.status == 206 && reply.content_range.is_some() {
            StatusCode::PARTIAL_CONTENT
        } else {
            StatusCode::OK
        };
        let mime = reply
            .content_type
            .as_deref()
            .filter(|mime| mime.starts_with("audio/") || mime.starts_with("video/"))
            .or_else(|| {
                (track.mime.starts_with("audio/") || track.mime.starts_with("video/"))
                    .then_some(track.mime.as_str())
            })
            .unwrap_or("application/octet-stream");
        let mut builder = Response::builder()
            .status(status)
            .header(header::CONTENT_TYPE, mime)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_LENGTH, reply.body.len().to_string())
            .header(header::CACHE_CONTROL, "no-store");
        if let Some(range) = reply.content_range {
            builder = builder.header(header::CONTENT_RANGE, range);
        }
        responder.respond(
            builder
                .body(reply.body)
                .unwrap_or_else(|_| response(StatusCode::BAD_GATEWAY)),
        );
    });
}
