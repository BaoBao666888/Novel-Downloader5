use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, path::BaseDirectory};

const KEY: &[u8; 32] = include_bytes!("release-key.ed25519");
const FORMAT: &str = "novel-studio/windows-x64/v1";
const MANIFEST: &str = "runtime/release-manifest.json";
const SIGNATURE: &str = "runtime/release-manifest.sig";
pub const RUNNER: &str = "runtime/vbook-runner-private.exe";
pub const SEALED_RUNNER: &str = "runtime/vbook-runner.sealed";
pub const FANQIE: &str = "extensions/fanqie-bridge.zip";
pub const RESOURCE_TESSERACT: &str = "runtime/ocr/tesseract.dll";
pub const PYTHON: &str = "runtime/python/python.exe";
const APP: &str = "novel-studio-desktop.exe";
const PYTHON_PREFIX: &str = "runtime/python/";
const MANIFEST_LIMIT: u64 = 64 * 1024;

pub const fn required() -> bool {
    option_env!("NOVEL_STUDIO_REQUIRE_RELEASE_SIGNATURE").is_some()
}

#[derive(Deserialize)]
struct Entry {
    bytes: u64,
    sha256: String,
}

#[derive(Deserialize)]
struct Manifest {
    format: String,
    version: String,
    files: BTreeMap<String, Entry>,
}

enum Mode {
    Development,
    Signed(Manifest),
    Rejected,
}

pub struct ReleaseTrust {
    mode: Mode,
    problem: Mutex<Option<String>>,
}

#[derive(Serialize)]
#[serde(rename_all = "snake_case")]
pub enum IntegrityState {
    Development,
    Verified,
    Failed,
}

#[derive(Serialize)]
pub struct IntegrityStatus {
    state: IntegrityState,
    detail: Option<String>,
}

pub fn resource(app: &AppHandle, path: &str) -> Option<PathBuf> {
    app.path().resolve(path, BaseDirectory::Resource).ok()
}

impl ReleaseTrust {
    pub fn load(app: &AppHandle) -> Self {
        if !required() {
            return Self {
                mode: Mode::Development,
                problem: Mutex::new(None),
            };
        }
        match load_manifest(app) {
            Ok(manifest) => Self {
                mode: Mode::Signed(manifest),
                problem: Mutex::new(None),
            },
            Err(error) => Self {
                mode: Mode::Rejected,
                problem: Mutex::new(Some(error)),
            },
        }
    }

    fn checked(&self, logical: &str, valid: bool) -> bool {
        if !valid
            && let Ok(mut issue) = self.problem.lock()
            && issue.is_none()
        {
            *issue = Some(format!("Tệp đóng gói không khớp chữ ký: {logical}"));
        }
        valid
    }

    pub fn includes(&self, logical: &str) -> bool {
        matches!(&self.mode, Mode::Signed(manifest) if manifest.files.contains_key(logical))
    }

    #[cfg(all(windows, target_arch = "x86_64"))]
    pub fn runner_seal_key(&self, context: &[u8]) -> Option<[u8; 32]> {
        let Mode::Signed(manifest) = &self.mode else {
            return None;
        };
        let mut digest = Sha256::new();
        digest.update(context);
        digest.update(manifest.files.get(APP)?.sha256.as_bytes());
        digest.update(KEY);
        Some(digest.finalize().into())
    }

    pub fn matches_file(&self, logical: &str, path: &Path) -> bool {
        match &self.mode {
            Mode::Development => true,
            Mode::Rejected => false,
            Mode::Signed(manifest) => manifest.files.get(logical)
                .is_some_and(|entry| verify_digest(entry, path).unwrap_or(false)),
        }
    }

    pub fn verify_file(&self, logical: &str, path: &Path) -> bool {
        self.checked(logical, self.matches_file(logical, path))
    }

    pub fn verify_bytes(&self, logical: &str, bytes: &[u8]) -> bool {
        match &self.mode {
            Mode::Development => true,
            Mode::Rejected => false,
            Mode::Signed(manifest) => self.checked(
                logical,
                manifest.files.get(logical).is_some_and(|entry| {
                    bytes.len() as u64 == entry.bytes
                        && format!("{:x}", Sha256::digest(bytes)) == entry.sha256
                }),
            ),
        }
    }

    pub fn python(&self, executable: &Path) -> bool {
        let Mode::Signed(manifest) = &self.mode else {
            return matches!(self.mode, Mode::Development);
        };
        let check = || -> Option<bool> {
            let parent = executable.parent()?;
            let expected = manifest.files.iter().filter_map(|(name, entry)| {
                name.strip_prefix(PYTHON_PREFIX).map(|file| (file, entry))
            });
            for (name, entry) in expected.clone() {
                let path = parent.join(name);
                if !verify_digest(entry, &path).ok()? {
                    return Some(false);
                }
            }
            let actual = fs::read_dir(parent).ok()?;
            let mut count = 0;
            for file in actual {
                let file = file.ok()?;
                let name = file.file_name();
                if !file.file_type().ok()?.is_file()
                    || !expected.clone().any(|(item, _)| name == item)
                {
                    return Some(false);
                }
                count += 1;
            }
            Some(count == expected.count())
        };
        self.checked(PYTHON_PREFIX, check().unwrap_or(false))
    }

    pub(crate) fn accepts_updates(&self) -> bool {
        matches!(self.mode, Mode::Signed(_))
            && self.problem.lock().is_ok_and(|detail| detail.is_none())
    }

    fn status(&self) -> IntegrityStatus {
        let detail = self.problem.lock().ok().and_then(|value| value.clone());
        let state = match self.mode {
            Mode::Development => IntegrityState::Development,
            Mode::Signed(_) if detail.is_none() => IntegrityState::Verified,
            _ => IntegrityState::Failed,
        };
        IntegrityStatus { state, detail }
    }
}

pub(crate) fn read_small(path: &Path, limit: u64) -> Option<Vec<u8>> {
    let meta = fs::symlink_metadata(path).ok()?;
    if !meta.is_file() || !crate::app_storage::regular(&meta) || meta.len() > limit {
        return None;
    }
    let mut bytes = Vec::new();
    File::open(path)
        .ok()?
        .take(limit + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    (bytes.len() as u64 <= limit).then_some(bytes)
}

pub(crate) fn verify_release_signature(payload: &[u8], signature: &[u8]) -> bool {
    Signature::try_from(signature).is_ok_and(|signature| {
        VerifyingKey::from_bytes(KEY)
            .is_ok_and(|key| key.verify_strict(payload, &signature).is_ok())
    })
}

fn load_manifest(app: &AppHandle) -> Result<Manifest, String> {
    let read = |path, limit| resource(app, path).and_then(|file| read_small(&file, limit));
    let bytes = read(MANIFEST, MANIFEST_LIMIT).ok_or("Thiếu danh mục xác minh của bộ cài.")?;
    let signature = read(SIGNATURE, 64).ok_or("Thiếu chữ ký của bộ cài.")?;
    if !verify_release_signature(&bytes, &signature) {
        return Err("Chữ ký bộ cài không hợp lệ.".into());
    }
    let manifest: Manifest =
        serde_json::from_slice(&bytes).map_err(|_| "Danh mục bộ cài không hợp lệ.")?;
    if manifest.format != FORMAT
        || manifest.version != app.package_info().version.to_string()
        || ![APP, RUNNER, FANQIE, PYTHON, RESOURCE_TESSERACT]
            .iter()
            .all(|name| manifest.files.contains_key(*name))
        || manifest.files.keys().any(|name| {
            ![APP, RUNNER, SEALED_RUNNER, FANQIE, RESOURCE_TESSERACT].contains(&name.as_str())
                && !name.strip_prefix(PYTHON_PREFIX).is_some_and(safe_filename)
        })
    {
        return Err("Danh mục xác minh không khớp bản ứng dụng.".into());
    }
    let executable = std::env::current_exe().map_err(|_| "Không xác định được tệp ứng dụng.")?;
    if !verify_digest(&manifest.files[APP], &executable).unwrap_or(false) {
        return Err("Tệp ứng dụng không khớp chữ ký.".into());
    }
    Ok(manifest)
}

fn safe_filename(name: &str) -> bool {
    !name.is_empty()
        && !matches!(name, "." | "..")
        && name
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"._-".contains(&byte))
}

fn verify_digest(entry: &Entry, path: &Path) -> std::io::Result<bool> {
    let meta = fs::symlink_metadata(path)?;
    if !meta.is_file() || !crate::app_storage::regular(&meta) {
        return Ok(false);
    }
    let mut file = File::open(path)?;
    if file.metadata()?.len() != entry.bytes {
        return Ok(false);
    }
    let mut digest = Sha256::new();
    io_copy_digest(&mut file, &mut digest, entry.bytes)?;
    Ok(format!("{:x}", digest.finalize()) == entry.sha256)
}

fn io_copy_digest(file: &mut File, digest: &mut Sha256, size: u64) -> std::io::Result<()> {
    let copied = std::io::copy(
        &mut file.take(size.saturating_add(1)),
        &mut DigestWriter(digest),
    )?;
    if copied != size {
        return Err(std::io::Error::other("Signed file size changed"));
    }
    Ok(())
}

struct DigestWriter<'a>(&'a mut Sha256);
impl Write for DigestWriter<'_> {
    fn write(&mut self, bytes: &[u8]) -> std::io::Result<usize> {
        self.0.update(bytes);
        Ok(bytes.len())
    }
    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

#[tauri::command]
pub fn release_integrity_status(app: AppHandle) -> IntegrityStatus {
    app.state::<ReleaseTrust>().status()
}
