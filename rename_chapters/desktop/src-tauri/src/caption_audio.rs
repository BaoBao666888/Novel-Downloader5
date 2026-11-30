use std::collections::BTreeMap;
use std::fs;
use std::io::{Read, Write};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};
use std::time::{Duration, Instant};
use windows::Win32::Media::MediaFoundation as mf;
use windows::Win32::System::Com::{
    COINIT_MULTITHREADED, CoInitializeEx, CoUninitialize, StructuredStorage::PROPVARIANT,
};
use windows::core::{GUID, HSTRING};

const WORKER: &str = "--novel-studio-caption-audio";
pub const SPAN: i64 = 18;
const RATE: usize = 16_000;
const TICKS: i64 = 10_000_000;
const CAPACITY: usize = RATE * SPAN as usize;
const STOPPED: &str = "Đã dừng tạo phụ đề.";

pub fn read_window(
    url: &str,
    headers: BTreeMap<String, String>,
    offset_ms: u64,
    cancelled: &Arc<AtomicBool>,
) -> Result<Vec<u8>, String> {
    if cancelled.load(Ordering::Acquire) {
        return Err(STOPPED.into());
    }
    let proxy = if headers.is_empty() {
        None
    } else {
        Some(RangeProxy::start(url, headers, cancelled.clone())?)
    };
    let url = proxy.as_ref().map_or(url, |proxy| proxy.local.as_str());
    read_worker(url.as_ref(), offset_ms, cancelled, false)
}

pub fn read_local_window(
    path: &Path,
    offset_ms: u64,
    cancelled: &Arc<AtomicBool>,
) -> Result<Vec<u8>, String> {
    read_worker(path.as_os_str(), offset_ms, cancelled, true)
}

fn read_worker(
    source: &std::ffi::OsStr,
    offset_ms: u64,
    cancelled: &Arc<AtomicBool>,
    local: bool,
) -> Result<Vec<u8>, String> {
    if cancelled.load(Ordering::Acquire) {
        return Err(STOPPED.into());
    }
    let dir = tempfile::tempdir().map_err(|err| err.to_string())?;
    let pcm = dir.path().join("clip.pcm");
    let mut command = Command::new(std::env::current_exe().map_err(|err| err.to_string())?);
    command.arg(WORKER).arg(&pcm).arg(offset_ms.to_string());
    if local {
        command.arg(source);
    }
    let mut child = command
        .creation_flags(0x0800_0000)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|err| err.to_string())?;
    let mut stdin = child.stdin.take().expect("piped worker stdin");
    let sent = if local {
        Ok(())
    } else {
        stdin.write_all(source.to_string_lossy().as_bytes())
    };
    drop(stdin);
    let deadline = Instant::now() + Duration::from_secs(35);
    loop {
        match child.try_wait() {
            Ok(Some(status)) if status.success() && sent.is_ok() => break,
            Ok(Some(_)) => {
                return Err(
                    "Không đọc được đoạn âm thanh. Nguồn cần hỗ trợ tua và tải theo đoạn.".into(),
                );
            }
            Ok(None) if !cancelled.load(Ordering::Acquire) && Instant::now() < deadline => {
                std::thread::sleep(Duration::from_millis(30))
            }
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(if cancelled.load(Ordering::Acquire) {
                    STOPPED
                } else {
                    "Tải đoạn âm thanh quá thời gian."
                }
                .into());
            }
        }
    }
    let data = fs::read(pcm).map_err(|err| err.to_string())?;
    if data.len() > CAPACITY * 2 || !data.len().is_multiple_of(2) {
        return Err("Đoạn âm thanh không hợp lệ.".into());
    }
    Ok(data)
}

struct RangeProxy {
    local: String,
    stop: Arc<AtomicBool>,
}

impl Drop for RangeProxy {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Release);
    }
}

impl RangeProxy {
    fn start(
        url: &str,
        headers: BTreeMap<String, String>,
        cancelled: Arc<AtomicBool>,
    ) -> Result<Self, String> {
        let sample =
            crate::winhttp_transport::read_vbook_media_range(url, headers.clone(), "bytes=0-0")
                .map_err(|err| err.to_string())?;
        let total = sample
            .content_range
            .as_deref()
            .and_then(|text| {
                let (window, total) = text.rsplit_once('/')?;
                (sample.status == 206 && window == "bytes 0-0")
                    .then(|| total.parse::<u64>().ok())
                    .flatten()
            })
            .filter(|total| *total > 0)
            .ok_or("Nguồn âm thanh này chưa hỗ trợ tải theo đoạn.")?;
        let mime = crate::vbook_media::infer_media_mime(
            "",
            sample.content_type.as_deref(),
            url,
            &sample.body,
        );
        let suffix = match mime {
            "audio/mpeg" => "mp3",
            "audio/mp4" => "m4a",
            "audio/aac" => "aac",
            "audio/wav" => "wav",
            "audio/flac" => "flac",
            "video/webm" | "audio/webm" => "webm",
            _ => "mp4",
        };
        let server = tiny_http::Server::http("127.0.0.1:0").map_err(|err| err.to_string())?;
        let address = server
            .server_addr()
            .to_ip()
            .ok_or("Không mở được cổng đọc âm thanh.")?;
        let mut random = [0u8; 24];
        getrandom::fill(&mut random).map_err(|err| err.to_string())?;
        let path = format!(
            "/{}.{}",
            novel_studio_core::vbook::package::content_key(&random),
            suffix
        );
        let local = format!("http://{address}{path}");
        let stop = Arc::new(AtomicBool::new(false));
        let ended = stop.clone();
        let url = url.to_owned();
        std::thread::spawn(move || {
            while !ended.load(Ordering::Acquire) && !cancelled.load(Ordering::Acquire) {
                let request = match server.recv_timeout(Duration::from_millis(100)) {
                    Ok(Some(request)) => request,
                    Ok(None) => continue,
                    Err(_) => break,
                };
                if request.url() != path
                    || !matches!(
                        request.method(),
                        tiny_http::Method::Get | tiny_http::Method::Head
                    )
                {
                    let _ = request.respond(tiny_http::Response::empty(404));
                    continue;
                }
                let range = request
                    .headers()
                    .iter()
                    .find(|header| header.field.equiv("Range"));
                let Some((start, end, status)) =
                    request_range(range.map(|header| header.value.as_str()), total)
                else {
                    let _ = request.respond(tiny_http::Response::empty(416));
                    continue;
                };
                let mut response_headers = vec![
                    header("Content-Type", mime),
                    header("Accept-Ranges", "bytes"),
                ];
                if status == 206 {
                    response_headers.push(header(
                        "Content-Range",
                        &format!("bytes {start}-{end}/{total}"),
                    ));
                }
                let len = usize::try_from(end - start + 1).ok();
                let body = WindowBody {
                    url: &url,
                    headers: &headers,
                    at: start,
                    end,
                    total,
                    data: std::io::Cursor::new(Vec::new()),
                    cancelled: &cancelled,
                    ended: &ended,
                };
                let _ = request.respond(tiny_http::Response::new(
                    status.into(),
                    response_headers,
                    body,
                    len,
                    None,
                ));
            }
        });
        Ok(Self { local, stop })
    }
}

fn header(name: &str, value: &str) -> tiny_http::Header {
    tiny_http::Header::from_bytes(name.as_bytes(), value.as_bytes()).expect("valid proxy header")
}

fn request_range(range: Option<&str>, total: u64) -> Option<(u64, u64, u16)> {
    let last = total.checked_sub(1)?;
    let Some(range) = range else {
        return Some((0, last, 200));
    };
    let (start, end) = range.strip_prefix("bytes=")?.split_once('-')?;
    if start.is_empty() {
        if end.parse::<u64>().ok()? == 0 {
            return None;
        }
        return Some((total.saturating_sub(end.parse::<u64>().ok()?), last, 206));
    }
    let start: u64 = start.parse().ok()?;
    let end = if end.is_empty() {
        last
    } else {
        end.parse::<u64>().ok()?.min(last)
    };
    (start <= end).then_some((start, end, 206))
}

struct WindowBody<'a> {
    url: &'a str,
    headers: &'a BTreeMap<String, String>,
    at: u64,
    end: u64,
    total: u64,
    data: std::io::Cursor<Vec<u8>>,
    cancelled: &'a AtomicBool,
    ended: &'a AtomicBool,
}
impl Read for WindowBody<'_> {
    fn read(&mut self, output: &mut [u8]) -> std::io::Result<usize> {
        if output.is_empty()
            || self.cancelled.load(Ordering::Acquire)
            || self.ended.load(Ordering::Acquire)
        {
            return Ok(0);
        }
        if self.data.position() >= self.data.get_ref().len() as u64 {
            if self.at > self.end {
                return Ok(0);
            }
            let end = self.end.min(self.at.saturating_add(512 * 1024 - 1));
            let reply = crate::winhttp_transport::read_vbook_media_range(
                self.url,
                self.headers.clone(),
                &format!("bytes={}-{}", self.at, end),
            )
            .map_err(|err| std::io::Error::other(err.to_string()))?;
            let expected = format!("bytes {}-{}/{}", self.at, end, self.total);
            if reply.status != 206
                || reply.content_range.as_deref() != Some(expected.as_str())
                || reply.body.len() as u64 != end - self.at + 1
            {
                return Err(std::io::Error::other("Unexpected audio range"));
            }
            self.at = end.saturating_add(1);
            self.data = std::io::Cursor::new(reply.body);
        }
        self.data.read(output)
    }
}

pub fn worker() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    if args.next()?.as_os_str() != WORKER {
        return None;
    }
    let result = (|| {
        let output = args.next()?;
        let offset_ms: u64 = args.next()?.to_str()?.parse().ok()?;
        if let Some(local) = args.next() {
            let local = Path::new(&local);
            if args.next().is_some() || !local.is_absolute() || !local.is_file() {
                return None;
            }
            return decode(
                &HSTRING::from(local.as_os_str()),
                offset_ms,
                Path::new(&output),
            )
            .ok();
        }
        let mut url = String::new();
        std::io::stdin().take(8193).read_to_string(&mut url).ok()?;
        if url.is_empty() || url.len() > 8192 {
            return None;
        }
        let url = crate::shared_browser::parse_web_url(&url).ok()?;
        decode(&HSTRING::from(url.as_str()), offset_ms, Path::new(&output)).ok()
    })();
    Some(if result.is_some() { 0 } else { 1 })
}

struct MediaFoundation;
impl MediaFoundation {
    fn open() -> windows::core::Result<Self> {
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
            if let Err(error) = mf::MFStartup(mf::MF_VERSION, mf::MFSTARTUP_FULL) {
                CoUninitialize();
                return Err(error);
            }
        }
        Ok(Self)
    }
}
impl Drop for MediaFoundation {
    fn drop(&mut self) {
        unsafe {
            let _ = mf::MFShutdown();
            CoUninitialize();
        }
    }
}

fn decode(
    source: &HSTRING,
    offset_ms: u64,
    output: &Path,
) -> Result<(), Box<dyn std::error::Error>> {
    let _platform = MediaFoundation::open()?;
    let reader = unsafe { mf::MFCreateSourceReaderFromURL(source, None::<&mf::IMFAttributes>)? };
    let stream = mf::MF_SOURCE_READER_FIRST_AUDIO_STREAM.0 as u32;
    let start = i64::try_from(offset_ms)?
        .checked_mul(TICKS / 1000)
        .ok_or("invalid caption offset")?;
    let end = start
        .checked_add(SPAN * TICKS)
        .ok_or("invalid caption end")?;
    let mut buffer = vec![0i16; CAPACITY];
    let mut written = 0u32;
    unsafe {
        reader.SetStreamSelection(mf::MF_SOURCE_READER_ALL_STREAMS.0 as u32, false)?;
        reader.SetStreamSelection(stream, true)?;
        // A partial PCM request can negotiate the decoder's default stereo
        // format while the source continues delivering native mono packets.
        let native = reader.GetNativeMediaType(stream, 0)?;
        let channels = native.GetUINT32(&mf::MF_MT_AUDIO_NUM_CHANNELS)?;
        let rate = native.GetUINT32(&mf::MF_MT_AUDIO_SAMPLES_PER_SECOND)?;
        if !(1..=24).contains(&channels) || !(8_000..=192_000).contains(&rate) {
            return Err("unsupported PCM".into());
        }
        let desired = mf::MFCreateMediaType()?;
        desired.SetGUID(&mf::MF_MT_MAJOR_TYPE, &mf::MFMediaType_Audio)?;
        desired.SetGUID(&mf::MF_MT_SUBTYPE, &mf::MFAudioFormat_PCM)?;
        desired.SetUINT32(&mf::MF_MT_AUDIO_BITS_PER_SAMPLE, 16)?;
        desired.SetUINT32(&mf::MF_MT_AUDIO_NUM_CHANNELS, channels)?;
        desired.SetUINT32(&mf::MF_MT_AUDIO_SAMPLES_PER_SECOND, rate)?;
        desired.SetUINT32(&mf::MF_MT_AUDIO_BLOCK_ALIGNMENT, 2 * channels)?;
        desired.SetUINT32(&mf::MF_MT_AUDIO_AVG_BYTES_PER_SECOND, 2 * rate * channels)?;
        reader.SetCurrentMediaType(stream, None, &desired)?;
        let current = reader.GetCurrentMediaType(stream)?;
        if current.GetUINT32(&mf::MF_MT_AUDIO_BITS_PER_SAMPLE)? != 16
            || current.GetUINT32(&mf::MF_MT_AUDIO_SAMPLES_PER_SECOND)? != rate
            || current.GetUINT32(&mf::MF_MT_AUDIO_NUM_CHANNELS)? != channels
        {
            return Err("unexpected PCM format".into());
        }
        let channels = channels as usize;
        let rate = i64::from(rate);
        if start > 0 {
            let position = PROPVARIANT::from(start);
            reader.SetCurrentPosition(&GUID::zeroed(), &position)?;
        }
        let frame_size = 2 * channels;
        let mut prior = 0;
        let mut latest = start;
        loop {
            let mut flags = 0;
            let mut time = 0;
            let mut sample = None;
            reader.ReadSample(
                stream,
                0,
                None,
                Some(&mut flags),
                Some(&mut time),
                Some(&mut sample),
            )?;
            if flags & mf::MF_SOURCE_READERF_ERROR.0 as u32 != 0 {
                return Err("read failed".into());
            }
            if flags & mf::MF_SOURCE_READERF_ENDOFSTREAM.0 as u32 != 0 || time >= end {
                break;
            }
            let Some(sample) = sample else {
                continue;
            };
            let audio = sample.ConvertToContiguousBuffer()?;
            let mut address = std::ptr::null_mut();
            let mut length = 0;
            audio.Lock(&mut address, None, Some(&mut length))?;
            if !address.is_null() && (length as usize) <= 16 * 1024 * 1024 {
                let frames = std::slice::from_raw_parts(address, length as usize);
                let count = frames.len() / frame_size;
                // Work against media timestamps so seeking to a coarse keyframe
                // does not move any cue, including near the end of the file.
                let sample_end = time.saturating_add((count as i64) * TICKS / rate);
                if sample_end > start && time < end {
                    let left =
                        (((time - start) * RATE as i64) / TICKS).max(i64::from(prior)) as usize;
                    let right =
                        (((sample_end.min(end) - start) * RATE as i64) / TICKS).max(0) as usize;
                    for (index, target) in buffer.iter_mut().enumerate().take(right).skip(left) {
                        let at = (((index as i64 * TICKS / RATE as i64 + start - time) * rate)
                            / TICKS)
                            .max(0) as usize;
                        let at = at.min(count.saturating_sub(1)) * frame_size;
                        let Some(frame) = frames.get(at..at + frame_size) else {
                            continue;
                        };
                        let mono: i32 = frame
                            .chunks_exact(2)
                            .map(|channel| i32::from(i16::from_le_bytes([channel[0], channel[1]])))
                            .sum();
                        *target = (mono / channels as i32) as i16;
                    }
                    prior = right.min(CAPACITY) as u32;
                    written = written.max(prior);
                    latest = latest.max(sample_end);
                }
            }
            audio.Unlock()?;
            if latest >= end {
                break;
            }
        }
    }
    let pcm: Vec<u8> = buffer[..written as usize]
        .iter()
        .flat_map(|value| value.to_le_bytes())
        .collect();
    fs::write(output, pcm)?;
    Ok(())
}
