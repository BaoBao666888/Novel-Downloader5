use novel_studio_core::CoreError;
use novel_studio_core::translate::dichngay::{
    LoopbackTranslateTransport, TranslationHttpTransport,
};
use novel_studio_core::upload::engine::{FormRequest, TransportReply};
use novel_studio_core::upload::multipart::MultipartPart;
use novel_studio_core::upload::runner::UploadHttpTransport;
use novel_studio_core::upload::session::{LoopbackHttpTransport, SessionCookieJar};
use novel_studio_core::upload::verifier::{ReadCancellation, VerifierError};
use novel_studio_core::vbook::store::{LoopbackVBookTransport, VBookHttpTransport};

pub const MOCK_BASE_URL_ENV: &str = "NOVEL_STUDIO_UPLOAD_MOCK_BASE_URL";
pub const TRANSLATE_MOCK_URL_ENV: &str = "NOVEL_STUDIO_TRANSLATE_MOCK_URL";
pub const VBOOK_MOCK_BASE_URL_ENV: &str = "NOVEL_STUDIO_VBOOK_MOCK_BASE_URL";

pub enum DesktopTranslateTransport {
    Loopback(LoopbackTranslateTransport),
    #[cfg(windows)]
    WinHttp(win_impl::WinHttpJsonTransport),
}

pub fn open_desktop_translate_transport(
    server_url: &str,
) -> Result<DesktopTranslateTransport, CoreError> {
    if let Ok(mock_url) = std::env::var(TRANSLATE_MOCK_URL_ENV)
        && !mock_url.trim().is_empty()
    {
        return Ok(DesktopTranslateTransport::Loopback(
            LoopbackTranslateTransport::new(mock_url.trim())?,
        ));
    }
    if server_url.trim().starts_with("http://127.0.0.1:") {
        return Ok(DesktopTranslateTransport::Loopback(
            LoopbackTranslateTransport::new(server_url.trim())?,
        ));
    }
    #[cfg(windows)]
    {
        Ok(DesktopTranslateTransport::WinHttp(
            win_impl::WinHttpJsonTransport::new()?,
        ))
    }
    #[cfg(not(windows))]
    {
        Err("WinHTTP translate transport chỉ hỗ trợ trên Windows.".into())
    }
}

impl TranslationHttpTransport for DesktopTranslateTransport {
    fn post_dichngay_json(
        &mut self,
        server_url: &str,
        body_json: &str,
        timeout_sec: u64,
    ) -> Result<String, CoreError> {
        match self {
            Self::Loopback(inner) => inner.post_dichngay_json(server_url, body_json, timeout_sec),
            #[cfg(windows)]
            Self::WinHttp(inner) => inner.post_dichngay_json(server_url, body_json, timeout_sec),
        }
    }
}

pub fn is_mock_transport_enabled() -> bool {
    std::env::var(MOCK_BASE_URL_ENV)
        .ok()
        .is_some_and(|v| !v.trim().is_empty())
}

pub enum DesktopUploadTransport {
    Loopback(LoopbackHttpTransport),
    #[cfg(windows)]
    WinHttp(win_impl::WinHttpTransport),
}

pub fn open_desktop_transport(
    allowed_host: &str,
    cookie_header: Option<&str>,
) -> Result<DesktopUploadTransport, CoreError> {
    let jar = SessionCookieJar::from_cookie_header(cookie_header.unwrap_or(""), allowed_host);
    if let Ok(base_url) = std::env::var(MOCK_BASE_URL_ENV)
        && !base_url.trim().is_empty()
    {
        return Ok(DesktopUploadTransport::Loopback(
            LoopbackHttpTransport::new(base_url.trim(), allowed_host, jar)?,
        ));
    }

    #[cfg(windows)]
    {
        Ok(DesktopUploadTransport::WinHttp(
            win_impl::WinHttpTransport::new(allowed_host, jar)?,
        ))
    }

    #[cfg(not(windows))]
    {
        Err("WinHTTP transport chỉ hỗ trợ trên Windows.".into())
    }
}

impl UploadHttpTransport for DesktopUploadTransport {
    fn get_html(&mut self, url: &str, cancel: &ReadCancellation) -> Result<String, VerifierError> {
        match self {
            Self::Loopback(inner) => inner.get_html(url, cancel),
            #[cfg(windows)]
            Self::WinHttp(inner) => inner.get_html(url, cancel),
        }
    }

    fn post_form(&mut self, req: &FormRequest) -> Result<TransportReply, CoreError> {
        match self {
            Self::Loopback(inner) => inner.post_form(req),
            #[cfg(windows)]
            Self::WinHttp(inner) => inner.post_form(req),
        }
    }

    fn put_chapter_form(&mut self, req: &FormRequest) -> Result<TransportReply, CoreError> {
        match self {
            Self::Loopback(inner) => inner.put_chapter_form(req),
            #[cfg(windows)]
            Self::WinHttp(inner) => inner.put_chapter_form(req),
        }
    }

    fn post_multipart(
        &mut self,
        url: &str,
        boundary: &str,
        parts: &[MultipartPart],
        total_bytes: u64,
        on_progress: &mut dyn FnMut(u64, u64),
    ) -> Result<TransportReply, CoreError> {
        match self {
            Self::Loopback(inner) => {
                inner.post_multipart(url, boundary, parts, total_bytes, on_progress)
            }
            #[cfg(windows)]
            Self::WinHttp(inner) => {
                inner.post_multipart(url, boundary, parts, total_bytes, on_progress)
            }
        }
    }
}

pub enum DesktopVBookTransport {
    Loopback(LoopbackVBookTransport),
    #[cfg(windows)]
    WinHttp(win_impl::WinHttpVBookTransport),
}

pub fn open_desktop_vbook_transport(_url_hint: &str) -> Result<DesktopVBookTransport, CoreError> {
    if let Ok(mock_url) = std::env::var(VBOOK_MOCK_BASE_URL_ENV)
        && !mock_url.trim().is_empty()
    {
        return Ok(DesktopVBookTransport::Loopback(
            LoopbackVBookTransport::new(Some(mock_url.trim().to_owned())),
        ));
    }
    #[cfg(not(windows))]
    if _url_hint.trim().starts_with("http://127.0.0.1:") {
        return Ok(DesktopVBookTransport::Loopback(
            LoopbackVBookTransport::new(None),
        ));
    }
    #[cfg(windows)]
    {
        Ok(DesktopVBookTransport::WinHttp(
            win_impl::WinHttpVBookTransport::new()?,
        ))
    }
    #[cfg(not(windows))]
    {
        Err("WinHTTP vBook transport chỉ hỗ trợ trên Windows.".into())
    }
}

impl DesktopVBookTransport {
    pub fn with_browser_session(self, _app: &tauri::AppHandle) -> Self {
        match self {
            #[cfg(windows)]
            Self::WinHttp(mut inner) => {
                inner.set_browser_session(_app.clone());
                Self::WinHttp(inner)
            }
            transport => transport,
        }
    }
}

pub(crate) fn download_ocr_model(
    _url: &str,
    _bytes: usize,
    _write: impl FnMut(&[u8]) -> Result<(), CoreError>,
) -> Result<(), CoreError> {
    #[cfg(windows)]
    return win_impl::WinHttpVBookTransport::new()?.fetch_checked(
        _url, 60, None, false,
        |request, _, _, _| win_impl::stream_winhttp_body(request, None, _bytes, _write),
    );
    #[cfg(not(windows))]
    Err("Tải gói OCR hiện hỗ trợ Windows.".into())
}

#[cfg(all(windows, target_arch = "x86_64"))]
pub(crate) fn download_release_asset(
    url: &str,
    max_bytes: usize,
    mut write: impl FnMut(&[u8]) -> Result<(), CoreError>,
) -> Result<(), CoreError> {
    win_impl::WinHttpVBookTransport::new()?.fetch_checked(
        url,
        120,
        None,
        true,
        |request, _, _, _| {
            win_impl::stream_winhttp_body(request, None, max_bytes, &mut write)
        },
    )
}

#[cfg(all(windows, target_arch = "x86_64"))]
pub(crate) fn read_release_range(url: &str, start: usize, len: usize) -> Result<Vec<u8>, CoreError> {
    let end = start.checked_add(len).ok_or("Phạm vi tệp phát hành không hợp lệ.")?;
    let headers = [("Range".to_owned(), format!("bytes={start}-{}", end - 1))];
    win_impl::WinHttpVBookTransport::new()?.fetch_checked(
        url, 120, Some(&headers), true, |request, status, _, range| {
            let expected = format!("bytes {start}-{}/", end - 1);
            let skip = match status {
                206 if range.as_deref().is_some_and(|value| value.starts_with(&expected)) => 0,
                200 => start,
                _ => return Err("Kho phát hành trả phạm vi tệp không hợp lệ.".into()),
            };
            win_impl::read_window(request, skip, len)
        },
    )
}

pub(crate) fn read_browser_suggestions(url: &str) -> Result<Vec<u8>, String> {
    #[cfg(windows)]
    return win_impl::WinHttpVBookTransport::new()
        .and_then(|client| client.fetch_bytes(url, 4, 65536, None))
        .map_err(|err| err.to_string());
    #[cfg(not(windows))]
    {
        let _ = url;
        Ok(Vec::new())
    }
}

pub fn read_vbook_auxiliary(
    url: &str,
    headers: std::collections::BTreeMap<String, String>,
) -> Result<Vec<u8>, CoreError> {
    let url = crate::shared_browser::parse_web_url(url)?;
    #[cfg(windows)]
    {
        let headers = validated_media_headers(headers)?;
        win_impl::WinHttpVBookTransport::new()?.fetch_bytes(
            url.as_str(),
            15,
            8 << 20,
            Some(&headers),
        )
    }
    #[cfg(not(windows))]
    {
        let _ = (url, headers);
        Err("Nguồn media phụ hiện dùng trên Windows.".into())
    }
}

pub fn read_vbook_image(
    _url: &str,
    _headers: std::collections::BTreeMap<String, String>,
) -> Result<Vec<u8>, CoreError> {
    #[cfg(windows)]
    {
        if !_url.starts_with("https://") {
            return Err("Địa chỉ ảnh không hợp lệ.".into());
        }
        let headers = validated_media_headers(_headers)?;
        win_impl::WinHttpVBookTransport::new()?.fetch_bytes(_url, 25, 16 << 20, Some(&headers))
    }
    #[cfg(not(windows))]
    Err("Đọc ảnh của nguồn hiện dùng trên Windows.".into())
}

#[cfg(windows)]
fn validated_media_headers(
    values: std::collections::BTreeMap<String, String>,
) -> Result<Vec<(String, String)>, CoreError> {
    let is_token = |byte: u8| byte.is_ascii_alphanumeric() || b"!#$%&'*+-.^`_|~".contains(&byte);
    let mut headers = Vec::new();
    for (name, value) in values {
        let lower = name.to_ascii_lowercase();
        if matches!(
            lower.as_str(),
            "host" | "content-length" | "transfer-encoding" | "connection" | "upgrade"
        ) || lower.starts_with("proxy-")
        {
            continue;
        }
        if name.is_empty() || !name.bytes().all(is_token) || value.chars().any(char::is_control) {
            return Err("Thông tin truy cập không hợp lệ.".into());
        }
        if !value.is_empty() {
            headers.push((name, value));
        }
    }
    if headers.len() > 32
        || headers
            .iter()
            .map(|(k, v)| k.len() + v.len())
            .sum::<usize>()
            > 32_768
    {
        return Err("Thông tin truy cập quá dài.".into());
    }
    Ok(headers)
}

pub fn read_vbook_subtitle(
    _url: &str,
    _headers: std::collections::BTreeMap<String, String>,
) -> Result<String, CoreError> {
    #[cfg(windows)]
    {
        let url = crate::shared_browser::parse_web_url(_url)?;
        let headers = validated_media_headers(_headers)?;
        let bytes = win_impl::WinHttpVBookTransport::new()?.fetch_bytes(
            url.as_str(),
            20,
            4_000_000,
            Some(&headers),
        )?;
        let text = String::from_utf8(bytes).map_err(|_| "Phụ đề không dùng chữ UTF-8.")?;
        Ok(text.strip_prefix('\u{FEFF}').unwrap_or(&text).to_owned())
    }
    #[cfg(not(windows))]
    Err("Phụ đề cần thông tin truy cập riêng hiện dùng trên Windows.".into())
}

pub struct VBookMediaReply {
    pub status: u32,
    pub content_type: Option<String>,
    pub content_range: Option<String>,
    pub body: Vec<u8>,
}

pub(crate) fn read_reader_access(_url: &str, _cookie: &str) -> Result<VBookMediaReply, CoreError> {
    #[cfg(windows)]
    {
        let headers = [("Cookie".to_owned(), _cookie.to_owned())];
        win_impl::WinHttpVBookTransport::new()?.fetch_reply(_url, 8, 16 * 1024, Some(&headers))
    }
    #[cfg(not(windows))]
    Err("Chưa hỗ trợ kiểm tài khoản trên nền tảng này.".into())
}

pub fn read_vbook_media_range(
    _url: &str,
    mut _headers: std::collections::BTreeMap<String, String>,
    _range: &str,
) -> Result<VBookMediaReply, CoreError> {
    #[cfg(windows)]
    {
        let url = crate::shared_browser::parse_web_url(_url)?;
        _headers.retain(|key, _| !key.eq_ignore_ascii_case("range"));
        _headers.insert("Range".into(), _range.to_owned());
        if !_headers.keys().any(|key| key.eq_ignore_ascii_case("accept-encoding")) {
            _headers.insert("Accept-Encoding".into(), "identity".into());
        }
        let headers = validated_media_headers(_headers)?;
        win_impl::WinHttpVBookTransport::new()?.fetch_reply(
            url.as_str(),
            25,
            24 << 20,
            Some(&headers),
        )
    }
    #[cfg(not(windows))]
    Err("Luồng có thông tin truy cập riêng hiện dùng trên Windows.".into())
}

pub fn read_vbook_media(
    _url: &str,
    _origin: &str,
    mut _headers: std::collections::BTreeMap<String, String>,
    _range: Option<(u64, u64)>,
) -> Result<Vec<u8>, CoreError> {
    #[cfg(windows)]
    {
        const MAX: usize = 24 << 20;
        let url = crate::shared_browser::parse_web_url(_url)?;
        let origin = crate::shared_browser::parse_web_url(_origin)?;
        if url.origin() != origin.origin() {
            _headers.clear();
        }
        _headers.retain(|key, _| !key.eq_ignore_ascii_case("range"));
        if let Some((start, end)) = _range {
            if end < start || end - start >= MAX as u64 {
                return Err("Đoạn phát vượt giới hạn.".into());
            }
            _headers.insert("Range".into(), format!("bytes={start}-{end}"));
        }
        if !_headers.keys().any(|key| key.eq_ignore_ascii_case("accept-encoding")) {
            _headers.insert("Accept-Encoding".into(), "identity".into());
        }
        let headers = validated_media_headers(_headers)?;
        win_impl::WinHttpVBookTransport::new()?.fetch_bytes(_url, 25, MAX, Some(&headers))
    }
    #[cfg(not(windows))]
    Err("Hiện chỉ hỗ trợ luồng cần header trên Windows.".into())
}

impl VBookHttpTransport for DesktopVBookTransport {
    fn get_text(&mut self, url: &str, timeout_sec: u64) -> Result<String, CoreError> {
        match self {
            Self::Loopback(inner) => inner.get_text(url, timeout_sec),
            #[cfg(windows)]
            Self::WinHttp(inner) => inner.get_text(url, timeout_sec),
        }
    }

    fn get_bytes(&mut self, url: &str, timeout_sec: u64) -> Result<Vec<u8>, CoreError> {
        match self {
            Self::Loopback(inner) => inner.get_bytes(url, timeout_sec),
            #[cfg(windows)]
            Self::WinHttp(inner) => inner.get_bytes(url, timeout_sec),
        }
    }
}

#[cfg(windows)]
mod win_impl {
    use std::ffi::c_void;
    use std::io::{self, Write};
    use std::time::Instant;

    use novel_studio_core::CoreError;
    use novel_studio_core::translate::dichngay::{
        DEFAULT_DICHNGAY_REFERER, TranslationHttpTransport,
    };
    use novel_studio_core::upload::engine::{FormRequest, TransportReply};
    use novel_studio_core::upload::html::guard_read_html;
    use novel_studio_core::upload::multipart::{MultipartPart, write_multipart};
    use novel_studio_core::upload::protocol::parse_https_url;
    use novel_studio_core::upload::runner::UploadHttpTransport;
    use novel_studio_core::upload::session::{
        DEFAULT_USER_AGENT, MAX_RESPONSE_BYTES, SessionCookieJar, encode_wiki_form, wiki_form_headers,
        SessionExchange,
    };
    use novel_studio_core::upload::verifier::{ReadCancellation, VerifierError};
    use novel_studio_core::vbook::store::VBookHttpTransport;
    use windows_sys::Win32::Foundation::GetLastError;
    use windows_sys::Win32::Networking::WinHttp::{
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_ADDREQ_FLAG_ADD, WINHTTP_ADDREQ_FLAG_REPLACE,
        WINHTTP_DECOMPRESSION_FLAG_DEFLATE, WINHTTP_DECOMPRESSION_FLAG_GZIP,
        WINHTTP_DISABLE_COOKIES, WINHTTP_DISABLE_REDIRECTS, WINHTTP_FLAG_SECURE,
        WINHTTP_OPTION_DECOMPRESSION, WINHTTP_OPTION_DISABLE_FEATURE, WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_QUERY_RAW_HEADERS_CRLF, WINHTTP_QUERY_STATUS_CODE, WinHttpAddRequestHeaders,
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetOption, WinHttpSetTimeouts, WinHttpWriteData,
    };

    const MAX_REDIRECTS: usize = 5;

    struct HInternet(*mut c_void);

    impl Drop for HInternet {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    WinHttpCloseHandle(self.0);
                }
            }
        }
    }

    fn to_wide_null(text: &str) -> Vec<u16> {
        text.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn last_win_err(context: &str) -> String {
        let code = unsafe { GetLastError() };
        format!("{context} (WinHTTP lỗi {code}).")
    }

    pub struct WinHttpTransport {
        session: HInternet,
        allowed_host: String,
        jar: SessionCookieJar,
    }

    impl WinHttpTransport {
        pub fn new(allowed_host: &str, jar: SessionCookieJar) -> Result<Self, CoreError> {
            let ua = to_wide_null(DEFAULT_USER_AGENT);
            let session = unsafe {
                WinHttpOpen(
                    ua.as_ptr(),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    std::ptr::null(),
                    std::ptr::null(),
                    0,
                )
            };
            if session.is_null() {
                return Err(last_win_err("Không khởi tạo được WinHTTP session").into());
            }

            let mut decomp: u32 =
                WINHTTP_DECOMPRESSION_FLAG_GZIP | WINHTTP_DECOMPRESSION_FLAG_DEFLATE;
            let _ = unsafe {
                WinHttpSetOption(
                    session,
                    WINHTTP_OPTION_DECOMPRESSION,
                    (&mut decomp as *mut u32).cast(),
                    std::mem::size_of::<u32>() as u32,
                )
            };

            Ok(Self {
                session: HInternet(session),
                allowed_host: allowed_host.to_ascii_lowercase(),
                jar,
            })
        }

        fn execute_request(
            &self,
            url: &str,
            method: &str,
            supplied: &[(String, String)],
            cancel: Option<&ReadCancellation>,
            total_len: u32,
            stream_body: &mut dyn FnMut(*mut c_void) -> Result<(), CoreError>,
        ) -> Result<(u16, String, Vec<u8>), CoreError> {
            let mut current = url.to_owned();
            for redirect in 0..=MAX_REDIRECTS {
                if let Some(token) = cancel {
                    token.check()?;
                }
                let parsed =
                    SessionExchange::validate_request_url(&current, method, &self.allowed_host)?;
                let headers = SessionExchange::build_request_headers(
                    &current,
                    url,
                    method,
                    supplied,
                    &self.jar,
                    &self.allowed_host,
                    DEFAULT_USER_AGENT,
                )?;
                let timeout_ms =
                    SessionExchange::read_timeout_ms(&current, method, &self.allowed_host)
                        .min(i32::MAX as u64) as i32;

                let host_w = to_wide_null(&parsed.host);
                let conn_raw = unsafe { WinHttpConnect(self.session.0, host_w.as_ptr(), 443, 0) };
                if conn_raw.is_null() {
                    return Err(last_win_err("Không kết nối được tới server HTTPS").into());
                }
                let conn = HInternet(conn_raw);

                let method_w = to_wide_null(&method.to_ascii_uppercase());
                let path_q = format!("{}{}", parsed.path, parsed.suffix);
                let path_w = to_wide_null(&path_q);
                let req_raw = unsafe {
                    WinHttpOpenRequest(
                        conn.0,
                        method_w.as_ptr(),
                        path_w.as_ptr(),
                        std::ptr::null(),
                        std::ptr::null(),
                        std::ptr::null(),
                        WINHTTP_FLAG_SECURE,
                    )
                };
                if req_raw.is_null() {
                    return Err(last_win_err("Không mở được HTTPS request").into());
                }
                let req = HInternet(req_raw);

                let _ = unsafe { WinHttpSetTimeouts(req.0, 15_000, 25_000, 60_000, timeout_ms) };

                let disable_flags: u32 = WINHTTP_DISABLE_REDIRECTS | WINHTTP_DISABLE_COOKIES;
                if unsafe {
                    WinHttpSetOption(
                        req.0,
                        WINHTTP_OPTION_DISABLE_FEATURE,
                        (&disable_flags as *const u32).cast(),
                        std::mem::size_of::<u32>() as u32,
                    )
                } == 0
                {
                    return Err(
                        last_win_err("Không cấu hình được chính sách redirect/cookie").into(),
                    );
                }

                for (k, v) in &headers {
                    let line = to_wide_null(&format!("{k}: {v}\r\n"));
                    if unsafe {
                        WinHttpAddRequestHeaders(
                            req.0,
                            line.as_ptr(),
                            u32::MAX,
                            WINHTTP_ADDREQ_FLAG_ADD | WINHTTP_ADDREQ_FLAG_REPLACE,
                        )
                    } == 0
                    {
                        return Err(last_win_err("Không gắn được HTTP header").into());
                    }
                }

                if unsafe {
                    WinHttpSendRequest(
                        req.0,
                        std::ptr::null(),
                        0,
                        std::ptr::null(),
                        0,
                        total_len,
                        0,
                    )
                } == 0
                {
                    return Err(last_win_err("Không gửi được yêu cầu HTTPS").into());
                }

                if total_len > 0 {
                    stream_body(req.0)?;
                }

                if let Some(token) = cancel {
                    token.check()?;
                }

                if unsafe { WinHttpReceiveResponse(req.0, std::ptr::null_mut()) } == 0 {
                    return Err(last_win_err("Không nhận được phản hồi từ server").into());
                }

                let mut status: u32 = 0;
                let mut status_len = std::mem::size_of::<u32>() as u32;
                let mut idx: u32 = 0;
                if unsafe {
                    WinHttpQueryHeaders(
                        req.0,
                        WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                        std::ptr::null(),
                        (&mut status as *mut u32).cast(),
                        &mut status_len,
                        &mut idx,
                    )
                } == 0
                {
                    return Err(last_win_err("Không đọc được mã HTTP status").into());
                }

                let raw_headers = query_raw_headers(req.0)?;
                let mut location: Option<String> = None;
                for line in raw_headers.lines() {
                    if let Some((k, v)) = line.split_once(':') {
                        let key = k.trim();
                        let val = v.trim();
                        if key.eq_ignore_ascii_case("set-cookie") {
                            self.jar.apply_set_cookie(&parsed.host, val);
                        } else if key.eq_ignore_ascii_case("location") {
                            location = Some(val.to_owned());
                        }
                    }
                }

                if matches!(status, 301 | 302 | 303 | 307 | 308) {
                    if redirect >= MAX_REDIRECTS {
                        return Err("Quá nhiều redirect.".into());
                    }
                    let loc = location.ok_or("Redirect thiếu Location.")?;
                    current = SessionExchange::validate_redirect(
                        &current,
                        &loc,
                        method,
                        &self.allowed_host,
                    )?;
                    continue;
                }

                let body = read_winhttp_body(req.0, cancel)?;
                return Ok((status as u16, current, body));
            }
            Err("Quá nhiều redirect.".into())
        }
    }

    fn query_raw_headers(req: *mut c_void) -> Result<String, CoreError> {
        let mut needed: u32 = 0;
        let mut idx: u32 = 0;
        unsafe {
            WinHttpQueryHeaders(
                req,
                WINHTTP_QUERY_RAW_HEADERS_CRLF,
                std::ptr::null(),
                std::ptr::null_mut(),
                &mut needed,
                &mut idx,
            );
        }
        if needed == 0 {
            return Ok(String::new());
        }
        let words = (needed as usize).div_ceil(2);
        let mut buf = vec![0u16; words];
        let mut actual = needed;
        let mut idx2: u32 = 0;
        if unsafe {
            WinHttpQueryHeaders(
                req,
                WINHTTP_QUERY_RAW_HEADERS_CRLF,
                std::ptr::null(),
                buf.as_mut_ptr().cast(),
                &mut actual,
                &mut idx2,
            )
        } == 0
        {
            return Err(last_win_err("Không đọc được HTTP headers").into());
        }
        let used = (actual as usize / 2).min(buf.len());
        Ok(String::from_utf16_lossy(&buf[..used]))
    }

    fn read_winhttp_body(
        req: *mut c_void,
        cancel: Option<&ReadCancellation>,
    ) -> Result<Vec<u8>, CoreError> {
        read_winhttp_body_limited(req, cancel, MAX_RESPONSE_BYTES)
    }

    fn read_winhttp_body_limited(
        req: *mut c_void,
        cancel: Option<&ReadCancellation>,
        max_bytes: usize,
    ) -> Result<Vec<u8>, CoreError> {
        let mut bytes = Vec::new();
        stream_winhttp_body(req, cancel, max_bytes, |chunk| {
            bytes.extend_from_slice(chunk);
            Ok(())
        })?;
        Ok(bytes)
    }

    pub(super) fn read_window(
        req: *mut c_void, mut skip: usize, len: usize,
    ) -> Result<Vec<u8>, CoreError> {
        let mut output = Vec::with_capacity(len);
        let mut buffer = vec![0u8; 64 * 1024];
        while output.len() < len {
            let max = buffer.len().min(skip + len - output.len()) as u32;
            let mut count = 0u32;
            if unsafe { WinHttpReadData(req, buffer.as_mut_ptr().cast(), max, &mut count) } == 0 {
                return Err(last_win_err("Không đọc được bộ chạy giọng").into());
            }
            if count == 0 {
                return Err("Bộ chạy giọng tải về chưa đủ.".into());
            }
            let consumed = skip.min(count as usize);
            skip -= consumed;
            output.extend_from_slice(&buffer[consumed..count as usize]);
        }
        Ok(output)
    }

    pub(super) fn stream_winhttp_body(
        req: *mut c_void,
        cancel: Option<&ReadCancellation>,
        max_bytes: usize,
        mut write: impl FnMut(&[u8]) -> Result<(), CoreError>,
    ) -> Result<(), CoreError> {
        let mut total = 0usize;
        let mut buffer = vec![0u8; 64 * 1024];
        loop {
            if let Some(token) = cancel {
                token.check()?;
            }
            let mut count = 0u32;
            if unsafe {
                WinHttpReadData(req, buffer.as_mut_ptr().cast(), buffer.len() as u32, &mut count)
            } == 0 {
                return Err(last_win_err("Lỗi đọc phản hồi từ server").into());
            }
            if count == 0 {
                return Ok(());
            }
            total += count as usize;
            if total > max_bytes {
                return Err("Dữ liệu tải về quá lớn.".into());
            }
            write(&buffer[..count as usize])?;
        }
    }

    struct WinHttpBodyWriter {
        req: *mut c_void,
    }

    impl Write for WinHttpBodyWriter {
        fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
            if buf.is_empty() {
                return Ok(0);
            }
            let mut written: u32 = 0;
            let chunk =
                u32::try_from(buf.len()).map_err(|_| io::Error::other("chunk too large"))?;
            let ok =
                unsafe { WinHttpWriteData(self.req, buf.as_ptr().cast(), chunk, &mut written) };
            if ok == 0 {
                return Err(io::Error::other(last_win_err("Lỗi ghi dữ liệu lên server")));
            }
            Ok(written as usize)
        }

        fn flush(&mut self) -> io::Result<()> {
            Ok(())
        }
    }

    impl WinHttpTransport {
        fn send_urlencoded(&mut self, req: &FormRequest, method: &str) -> Result<TransportReply, CoreError> {
            let bytes = encode_wiki_form(req)?;
            let total = u32::try_from(bytes.len()).map_err(|_| "Request quá lớn.")?;
            let (status, _, body) = self.execute_request(&req.url, method, &wiki_form_headers(req, method), None, total, &mut |handle| {
                WinHttpBodyWriter { req: handle }.write_all(&bytes)?;
                Ok(())
            })?;
            Ok(TransportReply {
                status,
                body: String::from_utf8_lossy(&body).into_owned(),
            })
        }
    }

    impl UploadHttpTransport for WinHttpTransport {
        fn get_html(
            &mut self,
            url: &str,
            cancel: &ReadCancellation,
        ) -> Result<String, VerifierError> {
            let supplied = [
                (
                    "Referer".to_owned(),
                    format!("https://{}/", self.allowed_host),
                ),
                ("X-Requested-With".to_owned(), "XMLHttpRequest".to_owned()),
            ];
            let (status, final_url, body) = self
                .execute_request(url, "GET", &supplied, Some(cancel), 0, &mut |_| Ok(()))
                .map_err(|err| VerifierError::Failed(err.to_string()))?;
            cancel.check()?;
            let html = String::from_utf8_lossy(&body).into_owned();
            guard_read_html(status, &final_url, &html)?;
            SessionExchange::verify_chapter_form_url(url, &final_url)?;
            Ok(html)
        }

        fn post_form(&mut self, req: &FormRequest) -> Result<TransportReply, CoreError> {
            self.send_urlencoded(req, "POST")
        }

        fn put_chapter_form(&mut self, req: &FormRequest) -> Result<TransportReply, CoreError> {
            self.send_urlencoded(req, "PUT")
        }

        fn post_multipart(
            &mut self,
            url: &str,
            boundary: &str,
            parts: &[MultipartPart],
            total_bytes: u64,
            on_progress: &mut dyn FnMut(u64, u64),
        ) -> Result<TransportReply, CoreError> {
            let total_u32 = u32::try_from(total_bytes).map_err(|_| "Request upload quá lớn.")?;
            let supplied = [(
                "Content-Type".to_owned(),
                format!("multipart/form-data; boundary={boundary}"),
            )];
            let (status, _, body) =
                self.execute_request(url, "POST", &supplied, None, total_u32, &mut |handle| {
                    let mut writer = WinHttpBodyWriter { req: handle };
                    let mut last_tick = Instant::now();
                    let written = write_multipart(&mut writer, boundary, parts, &mut |sent| {
                        if sent == total_bytes || last_tick.elapsed().as_millis() >= 120 {
                            last_tick = Instant::now();
                            on_progress(sent, total_bytes);
                        }
                    })?;
                    if written != total_bytes {
                        return Err("Kích thước multipart không khớp Content-Length.".into());
                    }
                    Ok(())
                })?;
            Ok(TransportReply {
                status,
                body: String::from_utf8_lossy(&body).into_owned(),
            })
        }
    }

    pub struct WinHttpJsonTransport {
        session: HInternet,
    }

    impl WinHttpJsonTransport {
        pub fn new() -> Result<Self, CoreError> {
            let ua = to_wide_null(DEFAULT_USER_AGENT);
            let session = unsafe {
                WinHttpOpen(
                    ua.as_ptr(),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    std::ptr::null(),
                    std::ptr::null(),
                    0,
                )
            };
            if session.is_null() {
                return Err(
                    last_win_err("Không khởi tạo được WinHTTP session cho dịch thuật").into(),
                );
            }
            let mut decomp: u32 =
                WINHTTP_DECOMPRESSION_FLAG_GZIP | WINHTTP_DECOMPRESSION_FLAG_DEFLATE;
            let _ = unsafe {
                WinHttpSetOption(
                    session,
                    WINHTTP_OPTION_DECOMPRESSION,
                    (&mut decomp as *mut u32).cast(),
                    std::mem::size_of::<u32>() as u32,
                )
            };
            Ok(Self {
                session: HInternet(session),
            })
        }
    }

    impl TranslationHttpTransport for WinHttpJsonTransport {
        fn post_dichngay_json(
            &mut self,
            server_url: &str,
            body_json: &str,
            timeout_sec: u64,
        ) -> Result<String, CoreError> {
            let parsed = parse_https_url(server_url)?;
            let port = parsed.port.unwrap_or(443);
            let host_w = to_wide_null(&parsed.host);
            let conn_raw = unsafe { WinHttpConnect(self.session.0, host_w.as_ptr(), port, 0) };
            if conn_raw.is_null() {
                return Err(last_win_err("Không kết nối được tới server dịch HTTPS").into());
            }
            let conn = HInternet(conn_raw);

            let method_w = to_wide_null("POST");
            let path_q = format!("{}{}", parsed.path, parsed.suffix);
            let path_w = to_wide_null(&path_q);
            let req_raw = unsafe {
                WinHttpOpenRequest(
                    conn.0,
                    method_w.as_ptr(),
                    path_w.as_ptr(),
                    std::ptr::null(),
                    std::ptr::null(),
                    std::ptr::null(),
                    WINHTTP_FLAG_SECURE,
                )
            };
            if req_raw.is_null() {
                return Err(last_win_err("Không mở được HTTPS request cho dịch thuật").into());
            }
            let req = HInternet(req_raw);

            let timeout_ms = (timeout_sec.clamp(5, 180) * 1000) as i32;
            let _ = unsafe { WinHttpSetTimeouts(req.0, 15_000, 20_000, 30_000, timeout_ms) };

            let disable_flags: u32 = WINHTTP_DISABLE_COOKIES;
            let _ = unsafe {
                WinHttpSetOption(
                    req.0,
                    WINHTTP_OPTION_DISABLE_FEATURE,
                    (&disable_flags as *const u32).cast(),
                    std::mem::size_of::<u32>() as u32,
                )
            };

            let headers = [
                ("Content-Type", "application/json; charset=UTF-8"),
                ("Accept", "application/json, text/plain, */*"),
                ("Referer", DEFAULT_DICHNGAY_REFERER),
            ];
            for (k, v) in headers {
                let line = to_wide_null(&format!("{k}: {v}\r\n"));
                if unsafe {
                    WinHttpAddRequestHeaders(
                        req.0,
                        line.as_ptr(),
                        u32::MAX,
                        WINHTTP_ADDREQ_FLAG_ADD | WINHTTP_ADDREQ_FLAG_REPLACE,
                    )
                } == 0
                {
                    return Err(last_win_err("Không gắn được HTTP header dịch thuật").into());
                }
            }

            let bytes = body_json.as_bytes();
            let total_len = u32::try_from(bytes.len()).map_err(|_| "Payload dịch quá lớn.")?;
            if unsafe {
                WinHttpSendRequest(
                    req.0,
                    std::ptr::null(),
                    0,
                    std::ptr::null(),
                    0,
                    total_len,
                    0,
                )
            } == 0
            {
                return Err(last_win_err("Không gửi được yêu cầu dịch HTTPS").into());
            }

            if total_len > 0 {
                let mut writer = WinHttpBodyWriter { req: req.0 };
                writer.write_all(bytes)?;
            }

            if unsafe { WinHttpReceiveResponse(req.0, std::ptr::null_mut()) } == 0 {
                return Err(last_win_err("Không nhận được phản hồi từ server dịch").into());
            }

            let mut status: u32 = 0;
            let mut status_len = std::mem::size_of::<u32>() as u32;
            let mut idx: u32 = 0;
            if unsafe {
                WinHttpQueryHeaders(
                    req.0,
                    WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                    std::ptr::null(),
                    (&mut status as *mut u32).cast(),
                    &mut status_len,
                    &mut idx,
                )
            } == 0
            {
                return Err(last_win_err("Không đọc được mã HTTP status từ server dịch").into());
            }

            if !(200..300).contains(&status) {
                return Err(format!("HTTP Error: {status}").into());
            }

            let body = read_winhttp_body(req.0, None)?;
            Ok(String::from_utf8_lossy(&body).into_owned())
        }
    }

    fn media_redirect_header<'a>(
        name: &str,
        value: &'a str,
        secure: bool,
    ) -> Option<std::borrow::Cow<'a, str>> {
        use std::borrow::Cow;
        if ["range", "user-agent", "accept", "accept-language", "accept-encoding"]
            .iter()
            .any(|header| name.eq_ignore_ascii_case(header))
        {
            return Some(Cow::Borrowed(value));
        }
        // CDNs can require the original public page context, including on a different origin.
        // Never forward credentials or query strings embedded in the referring page.
        if !secure || !(name.eq_ignore_ascii_case("origin") || name.eq_ignore_ascii_case("referer")) {
            return None;
        }
        let mut url = crate::shared_browser::parse_web_url(value).ok()?;
        if url.scheme() != "https" {
            return None;
        }
        if name.eq_ignore_ascii_case("origin") {
            return Some(Cow::Owned(url.origin().ascii_serialization()));
        }
        url.set_query(None);
        url.set_fragment(None);
        Some(Cow::Owned(url.to_string()))
    }

    pub struct WinHttpVBookTransport {
        session: HInternet,
        browser_session: Option<tauri::AppHandle>,
    }

    impl WinHttpVBookTransport {
        pub fn new() -> Result<Self, CoreError> {
            let ua = to_wide_null(DEFAULT_USER_AGENT);
            let session = unsafe {
                WinHttpOpen(
                    ua.as_ptr(),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    std::ptr::null(),
                    std::ptr::null(),
                    0,
                )
            };
            if session.is_null() {
                return Err(last_win_err("Không khởi tạo được WinHTTP session cho vBook").into());
            }
            let mut decomp: u32 =
                WINHTTP_DECOMPRESSION_FLAG_GZIP | WINHTTP_DECOMPRESSION_FLAG_DEFLATE;
            let _ = unsafe {
                WinHttpSetOption(
                    session,
                    WINHTTP_OPTION_DECOMPRESSION,
                    (&mut decomp as *mut u32).cast(),
                    std::mem::size_of::<u32>() as u32,
                )
            };
            Ok(Self {
                session: HInternet(session),
                browser_session: None,
            })
        }

        pub(super) fn set_browser_session(&mut self, app: tauri::AppHandle) {
            self.browser_session = Some(app);
        }

        fn browser_headers(&self, url: &str) -> Result<Vec<(String, String)>, CoreError> {
            let mut headers = std::collections::BTreeMap::new();
            if let Some(app) = &self.browser_session {
                headers.insert("Accept-Encoding".to_owned(), "identity".to_owned());
                let target = crate::shared_browser::parse_web_url(url)?;
                if let Some(agent) = crate::shared_browser::webview_user_agent(app) {
                    headers.insert("User-Agent".to_owned(), agent);
                }
                if let Ok(cookie) = crate::shared_browser::export_cookies_for_url(app, target.as_str())
                    && !cookie.is_empty()
                {
                    headers.insert("Cookie".to_owned(), cookie);
                }
            }
            super::validated_media_headers(headers)
        }

        pub(super) fn fetch_bytes(
            &self,
            url: &str,
            timeout_sec: u64,
            max_bytes: usize,
            media_headers: Option<&[(String, String)]>,
        ) -> Result<Vec<u8>, CoreError> {
            self.fetch_reply(url, timeout_sec, max_bytes, media_headers)
                .map(|reply| reply.body)
        }

        pub(super) fn fetch_reply(
            &self,
            url: &str,
            timeout_sec: u64,
            max_bytes: usize,
            media_headers: Option<&[(String, String)]>,
        ) -> Result<super::VBookMediaReply, CoreError> {
            self.fetch_checked(url, timeout_sec, media_headers, false, |request, status, content_type, content_range| {
                Ok(super::VBookMediaReply {
                    status,
                    content_type,
                    content_range,
                    body: read_winhttp_body_limited(request, None, max_bytes)?,
                })
            })
        }

        pub(super) fn fetch_checked<T>(
            &self,
            url: &str,
            timeout_sec: u64,
            media_headers: Option<&[(String, String)]>,
            release_asset: bool,
            consume: impl FnOnce(*mut c_void, u32, Option<String>, Option<String>) -> Result<T, CoreError>,
        ) -> Result<T, CoreError> {
            use novel_studio_core::vbook::catalog::resolve_relative_url;

            let mut current = url.trim().to_owned();
            let media_url = media_headers
                .map(|_| crate::shared_browser::parse_web_url(&current))
                .transpose()?;
            for _ in 0..=MAX_REDIRECTS {
                if release_asset {
                    let target = crate::shared_browser::parse_web_url(&current)?;
                    if target.scheme() != "https" || !matches!(
                        target.host_str(),
                        Some("github.com" | "release-assets.githubusercontent.com" | "objects.githubusercontent.com")
                    ) || target.port().is_some() {
                        return Err("Máy chủ tải thành phần ứng dụng không hợp lệ.".into());
                    }
                }
                let send_media_headers = if let Some(initial) = &media_url {
                    let target = crate::shared_browser::parse_web_url(&current)?;
                    target.origin() == initial.origin()
                } else {
                    false
                };
                let (is_https, parsed) = if let Some(stripped) = current.strip_prefix("http://") {
                    let rewritten = format!("https://{stripped}");
                    (false, parse_https_url(&rewritten)?)
                } else {
                    (true, parse_https_url(&current)?)
                };
                let port = parsed.port.unwrap_or(if is_https { 443 } else { 80 });
                let host_w = to_wide_null(&parsed.host);
                let conn_raw = unsafe { WinHttpConnect(self.session.0, host_w.as_ptr(), port, 0) };
                if conn_raw.is_null() {
                    return Err(last_win_err("Không kết nối được tới kho vBook").into());
                }
                let conn = HInternet(conn_raw);

                let method_w = to_wide_null("GET");
                let path_q = format!("{}{}", parsed.path, parsed.suffix);
                let path_w = to_wide_null(&path_q);
                let flags = if is_https { WINHTTP_FLAG_SECURE } else { 0 };
                let req_raw = unsafe {
                    WinHttpOpenRequest(
                        conn.0,
                        method_w.as_ptr(),
                        path_w.as_ptr(),
                        std::ptr::null(),
                        std::ptr::null(),
                        std::ptr::null(),
                        flags,
                    )
                };
                if req_raw.is_null() {
                    return Err(last_win_err("Không mở được request tới kho vBook").into());
                }
                let req = HInternet(req_raw);

                let timeout_ms = (timeout_sec.clamp(5, 180) * 1000) as i32;
                let _ = unsafe { WinHttpSetTimeouts(req.0, 15_000, 20_000, 30_000, timeout_ms) };
                let disable_flags: u32 = WINHTTP_DISABLE_REDIRECTS | WINHTTP_DISABLE_COOKIES;
                let _ = unsafe {
                    WinHttpSetOption(
                        req.0,
                        WINHTTP_OPTION_DISABLE_FEATURE,
                        (&disable_flags as *const u32).cast(),
                        std::mem::size_of::<u32>() as u32,
                    )
                };

                let accept = to_wide_null("Accept: application/json, application/zip, */*\r\n");
                let _ = unsafe {
                    WinHttpAddRequestHeaders(
                        req.0,
                        accept.as_ptr(),
                        u32::MAX,
                        WINHTTP_ADDREQ_FLAG_ADD | WINHTTP_ADDREQ_FLAG_REPLACE,
                    )
                };

                let shared_headers = self.browser_headers(&current)?;
                for (name, value) in &shared_headers {
                    let pair = to_wide_null(&format!("{name}: {value}\r\n"));
                    if unsafe {
                        WinHttpAddRequestHeaders(req.0, pair.as_ptr(), u32::MAX, WINHTTP_ADDREQ_FLAG_ADD | WINHTTP_ADDREQ_FLAG_REPLACE)
                    } == 0 {
                        return Err("Không gửi được thông tin truy cập kho nguồn.".into());
                    }
                }
                for (name, value) in media_headers.unwrap_or_default() {
                    let value = if send_media_headers {
                        std::borrow::Cow::Borrowed(value.as_str())
                    } else if let Some(value) = media_redirect_header(name, value, is_https) {
                        value
                    } else {
                        continue;
                    };
                    let pair = to_wide_null(&format!("{name}: {value}\r\n"));
                    if unsafe {
                        WinHttpAddRequestHeaders(
                            req.0,
                            pair.as_ptr(),
                            u32::MAX,
                            WINHTTP_ADDREQ_FLAG_ADD | WINHTTP_ADDREQ_FLAG_REPLACE,
                        )
                    } == 0
                    {
                        return Err("Không gửi được thông tin truy cập ảnh hoặc phụ đề.".into());
                    }
                }

                if unsafe {
                    WinHttpSendRequest(req.0, std::ptr::null(), 0, std::ptr::null(), 0, 0, 0)
                } == 0
                {
                    return Err(last_win_err("Không gửi được yêu cầu tải từ kho vBook").into());
                }
                if unsafe { WinHttpReceiveResponse(req.0, std::ptr::null_mut()) } == 0 {
                    return Err(last_win_err("Không nhận được phản hồi từ kho vBook").into());
                }

                let mut status: u32 = 0;
                let mut status_len = std::mem::size_of::<u32>() as u32;
                let mut idx: u32 = 0;
                if unsafe {
                    WinHttpQueryHeaders(
                        req.0,
                        WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                        std::ptr::null(),
                        (&mut status as *mut u32).cast(),
                        &mut status_len,
                        &mut idx,
                    )
                } == 0
                {
                    return Err(last_win_err("Không đọc được HTTP status từ kho vBook").into());
                }

                if matches!(status, 301 | 302 | 303 | 307 | 308) {
                    let raw_headers = query_raw_headers(req.0)?;
                    let loc = raw_headers
                        .lines()
                        .find_map(|line| {
                            let (k, v) = line.split_once(':')?;
                            k.trim()
                                .eq_ignore_ascii_case("location")
                                .then(|| v.trim().to_owned())
                        })
                        .ok_or("Redirect thiếu header Location.")?;
                    current = resolve_relative_url(&current, &loc);
                    continue;
                }

                if !(200..300).contains(&status) {
                    return Err(format!("Kho vBook trả HTTP {status}.").into());
                }
                let response = query_raw_headers(req.0)?;
                let header = |key: &str| {
                    response.lines().find_map(|line| {
                        let (name, value) = line.split_once(':')?;
                        name.eq_ignore_ascii_case(key)
                            .then(|| value.trim().to_owned())
                    })
                };
                return consume(req.0, status, header("content-type"), header("content-range"));
            }
            Err("Quá nhiều lần chuyển hướng HTTP từ kho vBook.".into())
        }
    }

    impl VBookHttpTransport for WinHttpVBookTransport {
        fn get_text(&mut self, url: &str, timeout_sec: u64) -> Result<String, CoreError> {
            let bytes = self.fetch_bytes(url, timeout_sec, MAX_RESPONSE_BYTES, None)?;
            Ok(String::from_utf8(bytes)?)
        }

        fn get_bytes(&mut self, url: &str, timeout_sec: u64) -> Result<Vec<u8>, CoreError> {
            self.fetch_bytes(
                url,
                timeout_sec,
                novel_studio_core::vbook::package::MAX_PACKAGE_ZIP_BYTES,
                None,
            )
        }
    }
}
