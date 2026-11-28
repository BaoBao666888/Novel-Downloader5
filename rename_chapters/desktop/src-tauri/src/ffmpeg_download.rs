use std::path::{Path, PathBuf};

pub const DIRECTORY: &str = "ffmpeg";

#[cfg(all(windows, target_arch = "x86_64"))]
mod windows_x64 {
    use super::*;
    use sha2::{Digest, Sha256};
    use std::{
        fs::{self, File},
        io::{self, Read, Write},
        sync::Mutex,
        time::{Duration, Instant},
    };
    use tauri::{AppHandle, Emitter};

    const BUILD: &str = "ffmpeg-9.1-essentials_build";
    const URL: &str = "https://github.com/GyanD/codexffmpeg/releases/download/9.1/ffmpeg-9.1-essentials_build.zip";
    const ARCHIVE_HASH: &str = "b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd";
    pub const BYTES: usize = 119_467_219;
    const EXE_BYTES: u64 = 110_590_976;
    const EXE_HASH: &str = "ed8f66cb877087a96f5bbb40a2944f0e764f2ad8870d5cb647360d912e62bc07";
    const EXECUTABLE: &str = "ffmpeg.exe";
    static DOWNLOAD: Mutex<()> = Mutex::new(());

    fn verified(path: &Path) -> bool {
        let check = || -> io::Result<bool> {
            let metadata = fs::symlink_metadata(path)?;
            if !metadata.is_file()
                || !crate::app_storage::regular(&metadata)
                || metadata.len() != EXE_BYTES
            {
                return Ok(false);
            }
            let mut digest = Sha256::new();
            let mut input = File::open(path)?.take(EXE_BYTES + 1);
            let mut buf = [0u8; 64 * 1024];
            loop {
                let size = input.read(&mut buf)?;
                if size == 0 {
                    break;
                }
                digest.update(&buf[..size]);
            }
            Ok(format!("{:x}", digest.finalize()) == EXE_HASH)
        };
        check().unwrap_or(false)
    }

    pub(super) fn executable(root: &Path) -> Option<PathBuf> {
        let file = root.join(DIRECTORY).join(BUILD).join(EXECUTABLE);
        verified(&file).then_some(file)
    }

    fn report(app: &AppHandle, bytes: usize) {
        let _ = app.emit("media-runtime-progress", bytes);
    }

    pub fn install(app: &AppHandle, root: &Path) -> Result<(), String> {
        let _guard = DOWNLOAD.try_lock().map_err(|_| "FFmpeg đang được tải.")?;
        if executable(root).is_some() {
            return Ok(());
        }
        install_files(app, root).map_err(|err| err.to_string())
    }

    fn install_files(app: &AppHandle, root: &Path) -> Result<(), novel_studio_core::CoreError> {
        let folder = root.join(DIRECTORY);
        fs::create_dir_all(&folder)?;
        let stage = tempfile::Builder::new()
            .prefix(".install-")
            .tempdir_in(&folder)?;
        let archive = stage.path().join("ffmpeg.zip");
        let mut file = File::create_new(&archive)?;
        let mut digest = Sha256::new();
        let mut bytes = 0;
        let mut last = Instant::now();
        report(app, bytes);
        crate::winhttp_transport::download_release_asset(URL, BYTES, |chunk| {
            file.write_all(chunk)?;
            digest.update(chunk);
            bytes += chunk.len();
            if last.elapsed() >= Duration::from_millis(160) {
                report(app, bytes);
                last = Instant::now();
            }
            Ok(())
        })?;
        drop(file);
        if bytes != BYTES || format!("{:x}", digest.finalize()) != ARCHIVE_HASH {
            return Err("Gói FFmpeg không khớp mã kiểm tra.".into());
        }
        report(app, bytes);
        let files = stage.path().join("files");
        fs::create_dir(&files)?;
        {
            let mut zip =
                zip::ZipArchive::new(File::open(archive)?).map_err(|err| err.to_string())?;
            for (entry_name, name, limit) in [
                ("bin/ffmpeg.exe", EXECUTABLE, EXE_BYTES),
                ("LICENSE", "LICENSE", 128 * 1024),
                ("README.txt", "README.txt", 128 * 1024),
            ] {
                let entry = zip
                    .by_name(&format!("{BUILD}/{entry_name}"))
                    .map_err(|err| err.to_string())?;
                let size = entry.size();
                if !entry.is_file() || entry.is_symlink() || size == 0 || size > limit {
                    return Err("Tệp trong gói FFmpeg không hợp lệ.".into());
                }
                let mut output = File::create_new(files.join(name))?;
                if io::copy(&mut entry.take(limit + 1), &mut output)? != size {
                    return Err("Tệp trong gói FFmpeg chưa đủ.".into());
                }
            }
        }
        if !verified(&files.join(EXECUTABLE)) {
            return Err("Tệp FFmpeg không khớp mã kiểm tra.".into());
        }
        let target = folder.join(BUILD);
        let backup = stage.path().join("previous");
        let existed = fs::symlink_metadata(&target).is_ok();
        if existed {
            fs::rename(&target, &backup)?;
        }
        if let Err(err) = fs::rename(&files, &target) {
            if existed && fs::rename(&backup, &target).is_err() {
                // Retain the previous directory even if the restore fails.
                let _ = stage.keep();
            }
            return Err(err.into());
        }
        Ok(())
    }
}

pub fn download_bytes() -> Option<usize> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    return Some(windows_x64::BYTES);
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    None
}

pub fn executable(_root: &Path) -> Option<PathBuf> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    return windows_x64::executable(_root);
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    None
}

pub fn install(_app: &tauri::AppHandle, _root: &Path) -> Result<(), String> {
    #[cfg(all(windows, target_arch = "x86_64"))]
    return windows_x64::install(_app, _root);
    #[cfg(not(all(windows, target_arch = "x86_64")))]
    Err("Tự tải FFmpeg hiện hỗ trợ Windows x64.".into())
}
