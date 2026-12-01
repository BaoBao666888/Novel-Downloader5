use std::collections::{BTreeMap, HashMap};
use std::io::{Read, Seek, SeekFrom};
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
    let state = app.state::<TrackMedia>();
    let mut assets = state.0.lock().map_err(|_| "Trình phát đang bận.")?;
    if assets.len() >= 24
        && let Some(old) = assets
            .iter()
            .min_by_key(|(_, track)| track.used)
            .map(|(key, _)| key.clone())
    {
        assets.remove(&old);
    }
    let mut token = [0u8; 24];
    getrandom::fill(&mut token).map_err(|_| "Không mở được phiên phát.")?;
    let key = novel_studio_core::vbook::package::content_key(&token);
    let endpoint = endpoint(&key);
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

pub(crate) fn endpoint(key: &str) -> String {
    if cfg!(any(windows, target_os = "android")) {
        format!("http://studio-media.localhost/{key}")
    } else {
        format!("studio-media://localhost/{key}")
    }
}

#[tauri::command]
pub fn vbook_release_media(app: AppHandle, key: String) {
    if let Ok(mut assets) = app.state::<TrackMedia>().0.lock() {
        assets.remove(&key);
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct ParsedRange {
    start: u64,
    end_inclusive: Option<u64>,
    suffix_len: Option<u64>,
}

const CHUNK: u64 = 8 << 20;

fn parse_range_header(raw: &str) -> Option<ParsedRange> {
    let (start, end) = raw.strip_prefix("bytes=")?.split_once('-')?;
    if start.is_empty() {
        let suffix = end.trim().parse::<u64>().ok()?.clamp(1, CHUNK);
        return Some(ParsedRange {
            start: 0,
            end_inclusive: None,
            suffix_len: Some(suffix),
        });
    }
    let start = start.trim().parse::<u64>().ok()?;
    let end_inclusive = if end.trim().is_empty() {
        None
    } else {
        let parsed_end = end.trim().parse::<u64>().ok()?;
        if parsed_end < start {
            return None;
        }
        Some(parsed_end)
    };
    Some(ParsedRange {
        start,
        end_inclusive,
        suffix_len: None,
    })
}

fn upstream_range(range: Option<&str>) -> Option<(String, Option<ParsedRange>)> {
    let Some(raw) = range else {
        return Some((format!("bytes=0-{}", CHUNK - 1), None));
    };
    let parsed = parse_range_header(raw)?;
    if let Some(suffix) = parsed.suffix_len {
        return Some((format!("bytes=-{suffix}"), Some(parsed)));
    }
    let limit = parsed.start.saturating_add(CHUNK - 1);
    let end = parsed.end_inclusive.map_or(limit, |e| e.min(limit));
    Some((format!("bytes={}-{end}", parsed.start), Some(parsed)))
}

fn clean_mime_token(raw: &str) -> &str {
    raw.split(';').next().unwrap_or("").trim()
}

fn is_playable_mime(mime: &str) -> bool {
    let lower = mime.to_ascii_lowercase();
    lower.starts_with("audio/")
        || lower.starts_with("video/")
        || matches!(
            lower.as_str(),
            "application/vnd.apple.mpegurl"
                | "application/x-mpegurl"
                | "application/dash+xml"
                | "application/ogg"
                | "application/mp4"
        )
}

fn canonical_playable_mime(raw: &str) -> Option<&'static str> {
    let lower = clean_mime_token(raw).to_ascii_lowercase();
    match lower.as_str() {
        "video/mp4" | "application/mp4" => Some("video/mp4"),
        "video/webm" => Some("video/webm"),
        "video/x-matroska" | "video/matroska" => Some("video/x-matroska"),
        "video/quicktime" => Some("video/quicktime"),
        "video/ogg" => Some("video/ogg"),
        "video/x-flv" => Some("video/x-flv"),
        "video/mp2t" => Some("video/mp2t"),
        "audio/mpeg" | "audio/mp3" => Some("audio/mpeg"),
        "audio/mp4" | "audio/mp4a-latm" | "audio/m4a" | "audio/x-m4a" => Some("audio/mp4"),
        "audio/aac" | "audio/aacp" => Some("audio/aac"),
        "audio/ogg" | "application/ogg" => Some("audio/ogg"),
        "audio/opus" => Some("audio/opus"),
        "audio/flac" | "audio/x-flac" => Some("audio/flac"),
        "audio/wav" | "audio/x-wav" | "audio/wave" => Some("audio/wav"),
        "audio/webm" => Some("audio/webm"),
        "application/vnd.apple.mpegurl" | "application/x-mpegurl" => {
            Some("application/vnd.apple.mpegurl")
        }
        "application/dash+xml" => Some("application/dash+xml"),
        _ => None,
    }
}

pub fn infer_media_mime(
    declared: &str,
    upstream_ct: Option<&str>,
    url: &str,
    head: &[u8],
) -> &'static str {
    if let Some(ct) = upstream_ct.and_then(canonical_playable_mime) {
        return ct;
    }
    if let Some(ct) = upstream_ct
        .map(clean_mime_token)
        .filter(|m| is_playable_mime(m))
        && let Some(mapped) = canonical_playable_mime(ct)
    {
        return mapped;
    }
    if let Some(decl) = canonical_playable_mime(declared) {
        return decl;
    }

    let path_lower = url
        .split(['?', '#'])
        .next()
        .unwrap_or(url)
        .to_ascii_lowercase();

    // Sniff magic bytes when upstream responds with octet-stream or omitted headers.
    if head.len() >= 12 && &head[4..8] == b"ftyp" {
        let brand = &head[8..12];
        if matches!(brand, b"M4A " | b"M4B " | b"M4P ") || path_lower.ends_with(".m4a") {
            return "audio/mp4";
        }
        return "video/mp4";
    }
    if head.starts_with(b"\x1a\x45\xdf\xa3") {
        if path_lower.ends_with(".mkv") {
            return "video/x-matroska";
        }
        if path_lower.ends_with(".weba") {
            return "audio/webm";
        }
        return "video/webm";
    }
    if head.starts_with(b"fLaC") {
        return "audio/flac";
    }
    if head.len() >= 12 && head.starts_with(b"RIFF") && &head[8..12] == b"WAVE" {
        return "audio/wav";
    }
    if head.starts_with(b"OggS") {
        if path_lower.ends_with(".ogv") {
            return "video/ogg";
        }
        if path_lower.ends_with(".opus") {
            return "audio/opus";
        }
        return "audio/ogg";
    }
    if head.starts_with(b"FLV\x01") {
        return "video/x-flv";
    }
    if head.starts_with(b"#EXTM3U") {
        return "application/vnd.apple.mpegurl";
    }
    if head.starts_with(b"ID3") {
        return "audio/mpeg";
    }
    if head.len() >= 2 && head[0] == 0xFF && (head[1] & 0xE0) == 0xE0 {
        if path_lower.ends_with(".aac") && (head[1] & 0xF6) == 0xF0 {
            return "audio/aac";
        }
        return "audio/mpeg";
    }

    for (ext, mime) in [
        (".m3u8", "application/vnd.apple.mpegurl"),
        (".mpd", "application/dash+xml"),
        (".mp4", "video/mp4"),
        (".m4v", "video/mp4"),
        (".webm", "video/webm"),
        (".mkv", "video/x-matroska"),
        (".mov", "video/quicktime"),
        (".ogv", "video/ogg"),
        (".flv", "video/x-flv"),
        (".ts", "video/mp2t"),
        (".mp3", "audio/mpeg"),
        (".m4a", "audio/mp4"),
        (".aac", "audio/aac"),
        (".flac", "audio/flac"),
        (".wav", "audio/wav"),
        (".ogg", "audio/ogg"),
        (".oga", "audio/ogg"),
        (".opus", "audio/opus"),
        (".weba", "audio/webm"),
    ] {
        if path_lower.ends_with(ext) {
            return mime;
        }
    }

    "application/octet-stream"
}

fn slice_full_body_for_range(
    full: Vec<u8>,
    parsed: ParsedRange,
) -> Result<(StatusCode, Option<String>, Vec<u8>), StatusCode> {
    let total = full.len() as u64;
    if total == 0 {
        return Ok((StatusCode::OK, None, full));
    }
    if let Some(suffix) = parsed.suffix_len {
        let take = suffix.min(total);
        let start = (total - take) as usize;
        let end = total - 1;
        return Ok((
            StatusCode::PARTIAL_CONTENT,
            Some(format!("bytes {start}-{end}/{total}")),
            full[start..].to_vec(),
        ));
    }
    if parsed.start >= total {
        return Err(StatusCode::RANGE_NOT_SATISFIABLE);
    }
    let limit = parsed.start.saturating_add(CHUNK - 1).min(total - 1);
    let end = parsed.end_inclusive.map_or(limit, |e| e.min(total - 1));
    let start_idx = parsed.start as usize;
    let end_idx = (end as usize) + 1;
    Ok((
        StatusCode::PARTIAL_CONTENT,
        Some(format!("bytes {}-{end}/{total}", parsed.start)),
        full[start_idx..end_idx].to_vec(),
    ))
}

fn response(status: StatusCode) -> Response<Vec<u8>> {
    Response::builder()
        .status(status)
        .body(Vec::new())
        .expect("empty media response")
}

fn read_local(path: &std::path::Path, requested: Option<&str>) -> Response<Vec<u8>> {
    let Ok(mut file) = std::fs::File::open(path) else {
        return response(StatusCode::NOT_FOUND);
    };
    let total = file.metadata().map(|meta| meta.len()).unwrap_or_default();
    if total == 0 {
        return response(StatusCode::NOT_FOUND);
    }
    let (start, end) = match requested {
        Some(raw) => match parse_range_header(raw) {
            Some(range) if range.suffix_len.is_some() => (
                total.saturating_sub(range.suffix_len.unwrap_or(CHUNK)),
                total - 1,
            ),
            Some(range) if range.start < total => {
                let end = range.start.saturating_add(CHUNK - 1).min(total - 1);
                (
                    range.start,
                    range.end_inclusive.map_or(end, |value| value.min(end)),
                )
            }
            _ => {
                return Response::builder()
                    .status(StatusCode::RANGE_NOT_SATISFIABLE)
                    .header(header::CONTENT_RANGE, format!("bytes */{total}"))
                    .body(Vec::new())
                    .expect("range response");
            }
        },
        None => (0, (total - 1).min(CHUNK - 1)),
    };
    let size = end + 1 - start;
    let mut bytes = vec![0; size as usize];
    if file
        .seek(SeekFrom::Start(start))
        .and_then(|_| file.read_exact(&mut bytes))
        .is_err()
    {
        return response(StatusCode::BAD_GATEWAY);
    }
    let mut result = Response::builder()
        .header(header::CONTENT_TYPE, "video/mp4")
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CACHE_CONTROL, "no-store")
        .header(header::CONTENT_LENGTH, size.to_string());
    if requested.is_some() || size != total {
        result = result.status(StatusCode::PARTIAL_CONTENT).header(
            header::CONTENT_RANGE,
            format!("bytes {start}-{end}/{total}"),
        );
    }
    result.body(bytes).expect("local media response")
}

pub fn handle(
    context: UriSchemeContext<'_, Wry>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let origin = request.headers().get(header::ORIGIN).filter(|value| {
        matches!(value.to_str().unwrap_or(""), "http://tauri.localhost" | "https://tauri.localhost" | "tauri://localhost")
    }).cloned();
    let preflight = origin.is_some() && request.method() == http::Method::OPTIONS;
    let respond = move |mut data: Response<Vec<u8>>| {
        if let Some(origin) = origin {
            data.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, origin);
            data.headers_mut().insert(header::VARY, http::HeaderValue::from_static("Origin"));
            if preflight {
                data.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_METHODS, http::HeaderValue::from_static("GET"));
                data.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_HEADERS, http::HeaderValue::from_static("Range"));
            }
        }
        responder.respond(data);
    };
    if preflight {
        respond(response(StatusCode::NO_CONTENT));
        return;
    }
    if request.method() != http::Method::GET {
        respond(response(StatusCode::METHOD_NOT_ALLOWED));
        return;
    }
    let key = request.uri().path().trim_start_matches('/');
    if let Some(local) = crate::media_compat::lookup(context.app_handle(), key) {
        let range = request
            .headers()
            .get(header::RANGE)
            .and_then(|value| value.to_str().ok())
            .map(str::to_owned);
        tauri::async_runtime::spawn_blocking(move || {
            let data = local.output().map_or_else(
                || response(StatusCode::NOT_FOUND),
                |path| read_local(&path, range.as_deref()),
            );
            respond(data);
        });
        return;
    }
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
        respond(response(StatusCode::NOT_FOUND));
        return;
    };
    let Some((range, parsed_range)) = upstream_range(
        request
            .headers()
            .get(header::RANGE)
            .and_then(|header| header.to_str().ok()),
    ) else {
        respond(response(StatusCode::RANGE_NOT_SATISFIABLE));
        return;
    };
    tauri::async_runtime::spawn_blocking(move || {
        let Ok(reply) =
            crate::winhttp_transport::read_vbook_media_range(&track.url, track.headers, &range)
        else {
            respond(response(StatusCode::BAD_GATEWAY));
            return;
        };
        let mime = infer_media_mime(
            &track.mime,
            reply.content_type.as_deref(),
            &track.url,
            &reply.body,
        );
        let (status, content_range, body) = if reply.status == 206 && reply.content_range.is_some()
        {
            (StatusCode::PARTIAL_CONTENT, reply.content_range, reply.body)
        } else if reply.status == 200
            && let Some(parsed) = parsed_range
        {
            match slice_full_body_for_range(reply.body, parsed) {
                Ok(sliced) => sliced,
                Err(code) => {
                    respond(response(code));
                    return;
                }
            }
        } else {
            (StatusCode::OK, reply.content_range, reply.body)
        };

        let mut builder = Response::builder()
            .status(status)
            .header(header::CONTENT_TYPE, mime)
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_LENGTH, body.len().to_string())
            .header(header::CACHE_CONTROL, "no-store");
        if let Some(range) = content_range {
            builder = builder.header(header::CONTENT_RANGE, range);
        }
        respond(
            builder
                .body(body)
                .unwrap_or_else(|_| response(StatusCode::BAD_GATEWAY)),
        );
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn infers_media_mime_from_magic_bytes_and_extensions() {
        let mp4_head = b"\x00\x00\x00\x20ftypisom\x00\x00\x02\x00";
        assert_eq!(
            infer_media_mime(
                "",
                Some("application/octet-stream"),
                "https://cdn.example/video/1",
                mp4_head
            ),
            "video/mp4"
        );
        let m4a_head = b"\x00\x00\x00\x20ftypM4A \x00\x00\x00\x00";
        assert_eq!(
            infer_media_mime("", None, "http://cdn.example/stream", m4a_head),
            "audio/mp4"
        );
        assert_eq!(
            infer_media_mime(
                "",
                Some("application/octet-stream"),
                "http://cdn.example/track?token=1",
                b"fLaC\x00\x00\x00\x22"
            ),
            "audio/flac"
        );
        assert_eq!(
            infer_media_mime("", None, "http://cdn.example/ep1.webm?a=1", b""),
            "video/webm"
        );
        assert_eq!(
            infer_media_mime("audio/mpeg; charset=utf-8", None, "https://x/y", b""),
            "audio/mpeg"
        );
    }

    #[test]
    fn slices_full_200_response_into_206_range_for_seeking() {
        let payload = b"0123456789".to_vec();
        let parsed = parse_range_header("bytes=2-5").unwrap();
        let (status, content_range, sliced) = slice_full_body_for_range(payload, parsed).unwrap();
        assert_eq!(status, StatusCode::PARTIAL_CONTENT);
        assert_eq!(content_range.as_deref(), Some("bytes 2-5/10"));
        assert_eq!(sliced, b"2345");
    }
}
