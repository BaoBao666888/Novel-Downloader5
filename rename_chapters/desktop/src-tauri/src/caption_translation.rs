use novel_studio_core::CoreError;
use novel_studio_core::translate::dichngay::TranslationHttpTransport;
use std::sync::{
    Arc,
    atomic::{AtomicBool, Ordering},
};

pub(crate) const STOPPED: &str = "Đã dừng dịch phụ đề.";

pub struct CaptionTranslationTransport(pub Arc<AtomicBool>);

impl TranslationHttpTransport for CaptionTranslationTransport {
    fn post_dichngay_json(
        &mut self,
        server_url: &str,
        body_json: &str,
        timeout_sec: u64,
    ) -> Result<String, CoreError> {
        if self.0.load(Ordering::Acquire) {
            return Err(STOPPED.into());
        }
        imp::request(server_url, body_json, timeout_sec, &self.0)
    }

    fn sleep_ms(&mut self, mut ms: u64) {
        while ms > 0 && !self.0.load(Ordering::Acquire) {
            let step = ms.min(30);
            std::thread::sleep(std::time::Duration::from_millis(step));
            ms -= step;
        }
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;

    pub fn request(
        server_url: &str,
        body_json: &str,
        timeout_sec: u64,
        _cancelled: &AtomicBool,
    ) -> Result<String, CoreError> {
        crate::winhttp_transport::open_desktop_translate_transport(server_url)?.post_dichngay_json(
            server_url,
            body_json,
            timeout_sec,
        )
    }
}

#[cfg(windows)]
mod imp {
    use super::*;
    use serde::{Deserialize, Serialize};
    use std::fs;
    use std::io::Read;
    use std::os::windows::process::CommandExt;
    use std::path::Path;
    use std::process::{Command, Stdio};
    use std::time::{Duration, Instant};

    const WORKER: &str = "--novel-studio-caption-translate";
    const MAX_REQUEST: u64 = 4 * 1024 * 1024;

    #[derive(Deserialize, Serialize)]
    struct Request<T> {
        url: T,
        body: T,
        timeout: u64,
    }

    pub fn request(
        url: &str,
        body: &str,
        timeout: u64,
        cancelled: &AtomicBool,
    ) -> Result<String, CoreError> {
        let workspace = tempfile::tempdir()?;
        let payload = serde_json::to_vec(&Request { url, body, timeout })?;
        if payload.len() as u64 > MAX_REQUEST {
            return Err("Đoạn dịch vượt giới hạn.".into());
        }
        let input = workspace.path().join("request.json");
        let output = workspace.path().join("response.json");
        fs::write(&input, payload)?;
        let mut worker = Command::new(std::env::current_exe()?)
            .arg(WORKER)
            .arg(&output)
            .creation_flags(0x0800_0000)
            .stdin(fs::File::open(input)?)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()?;
        let deadline = Instant::now() + Duration::from_secs(timeout.clamp(5, 180) + 40);
        loop {
            match worker.try_wait() {
                Ok(Some(status)) if status.success() && !cancelled.load(Ordering::Acquire) => break,
                Ok(Some(_)) => {
                    return Err(if cancelled.load(Ordering::Acquire) {
                        STOPPED
                    } else {
                        "Không nhận được phản hồi dịch phụ đề."
                    }
                    .into());
                }
                Ok(None) if !cancelled.load(Ordering::Acquire) && Instant::now() < deadline => {
                    std::thread::sleep(Duration::from_millis(30));
                }
                _ => {
                    let _ = worker.kill();
                    let _ = worker.wait();
                    return Err(if cancelled.load(Ordering::Acquire) {
                        STOPPED
                    } else {
                        "Dịch phụ đề quá thời gian."
                    }
                    .into());
                }
            }
        }
        let result: Result<String, String> = serde_json::from_reader(fs::File::open(output)?)?;
        result.map_err(Into::into)
    }

    pub fn worker() -> Option<i32> {
        let mut args = std::env::args_os().skip(1);
        if args.next()?.as_os_str() != WORKER {
            return None;
        }
        let finish = || -> Result<(), CoreError> {
            let output = args.next().ok_or("Thiếu đầu ra dịch phụ đề.")?;
            if args.next().is_some() {
                return Err("Lệnh dịch phụ đề không hợp lệ.".into());
            }
            let request: Request<String> =
                serde_json::from_reader(std::io::stdin().take(MAX_REQUEST))?;
            let reply = crate::winhttp_transport::open_desktop_translate_transport(&request.url)
                .and_then(|mut transport| {
                    transport.post_dichngay_json(&request.url, &request.body, request.timeout)
                })
                .map_err(|err| err.to_string());
            serde_json::to_writer(fs::File::create(Path::new(&output))?, &reply)?;
            Ok(())
        };
        let mut finish = finish;
        Some(i32::from(finish().is_err()))
    }
}

#[cfg(windows)]
pub use imp::worker;
