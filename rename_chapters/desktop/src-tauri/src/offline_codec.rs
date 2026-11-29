use novel_studio_core::{CoreError, vbook::offline::Codec};
#[cfg(all(windows, target_arch = "x86_64"))]
use std::{
    io::{Read, Write},
    process::{Child, ChildStdin, ChildStdout, Command, Stdio},
    sync::Mutex,
};
use tauri::AppHandle;
#[cfg(all(windows, target_arch = "x86_64"))]
use tauri::Manager;

#[derive(Default)]
pub struct OfflineCodecState {
    #[cfg(all(windows, target_arch = "x86_64"))]
    worker: Mutex<Option<Worker>>,
}

pub struct RunnerCodec<'a>(pub &'a AppHandle);

impl Codec for RunnerCodec<'_> {
    fn transform(
        &self,
        seal: bool,
        identity: &[u8; 32],
        bytes: &[u8],
    ) -> Result<Vec<u8>, CoreError> {
        #[cfg(all(windows, target_arch = "x86_64"))]
        {
            let state = self.0.state::<OfflineCodecState>();
            let mut current = state
                .worker
                .lock()
                .map_err(|_| "Không mở được bộ mã hóa chương.")?;
            if current.is_none() {
                *current = Some(Worker::start(self.0)?);
            }
            match current
                .as_mut()
                .expect("worker started")
                .call(seal, identity, bytes)
            {
                Ok(Ok(result)) => Ok(result),
                Ok(Err(())) => Err(if seal {
                    "Không mã hóa được chương tải xuống."
                } else {
                    "Không mở được chương đã mã hóa bằng hồ sơ Windows hiện tại."
                }
                .into()),
                Err(_) => {
                    *current = None;
                    Err("Bộ mã hóa chương đã ngắt. Hãy thử lại.".into())
                }
            }
        }
        #[cfg(not(all(windows, target_arch = "x86_64")))]
        {
            let _ = (self.0, seal, identity, bytes);
            Err("Chưa có bộ mã hóa chương cho nền tảng này.".into())
        }
    }
}

#[cfg(all(windows, target_arch = "x86_64"))]
const LIMIT: usize = (64 << 20) + 8192;

#[cfg(all(windows, target_arch = "x86_64"))]
struct Worker {
    child: Child,
    input: ChildStdin,
    output: ChildStdout,
}

#[cfg(all(windows, target_arch = "x86_64"))]
impl Worker {
    fn start(app: &AppHandle) -> Result<Self, CoreError> {
        use std::os::windows::process::CommandExt;
        let binary = crate::vbook_commands::trusted_rust_runner(app)
            .ok_or("Cần bộ chạy vBook Rust để tải chương ngoại tuyến.")?;
        let mut child = Command::new(binary)
            .arg("offline-codec")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .creation_flags(0x0800_0000)
            .spawn()?;
        let input = child.stdin.take().expect("piped codec input");
        let output = child.stdout.take().expect("piped codec output");
        let mut worker = Self {
            child,
            input,
            output,
        };
        let mut hello = [0; 5];
        if worker.output.read_exact(&mut hello).is_err() || &hello != b"NSOC1" {
            return Err("Hãy cập nhật bộ chạy vBook để lưu chương đã mã hóa.".into());
        }
        Ok(worker)
    }

    fn call(
        &mut self,
        seal: bool,
        identity: &[u8; 32],
        bytes: &[u8],
    ) -> std::io::Result<Result<Vec<u8>, ()>> {
        if bytes.is_empty() || bytes.len() > LIMIT {
            return Ok(Err(()));
        }
        self.input.write_all(&[if seal { 1 } else { 2 }])?;
        self.input.write_all(identity)?;
        self.input.write_all(&(bytes.len() as u32).to_le_bytes())?;
        self.input.write_all(bytes)?;
        self.input.flush()?;

        let mut header = [0; 5];
        self.output.read_exact(&mut header)?;
        let size = u32::from_le_bytes(header[1..].try_into().expect("codec length")) as usize;
        if size > LIMIT || header[0] > 1 {
            return Err(std::io::Error::other("Invalid codec response"));
        }
        let mut result = vec![0; size];
        self.output.read_exact(&mut result)?;
        if header[0] == 0 {
            Ok(Ok(result))
        } else {
            Ok(Err(()))
        }
    }
}

#[cfg(all(windows, target_arch = "x86_64"))]
impl Drop for Worker {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
