use std::{
    fs,
    io::{self, Write},
    path::{Path, PathBuf},
    sync::Mutex,
};

use aes_gcm::{
    Aes256Gcm, KeyInit, Nonce,
    aead::{AeadInPlace, Tag},
};
use tauri::AppHandle;

use crate::release_trust::{RUNNER, ReleaseTrust, SEALED_RUNNER, read_small, resource};

const KEY: &str = "runner-update.key";
const STARTER_KEY: &str = "runtime/runner-update.key";
const CONTEXT: &[u8] = b"novel-studio/windows-runner/v1";
const NONCE_BYTES: usize = 12;
const TAG_BYTES: usize = 16;
const RUNNER_LIMIT: u64 = 64 * 1024 * 1024;
static PREPARING: Mutex<()> = Mutex::new(());

fn read_key(path: &Path) -> Option<[u8; 32]> {
    read_small(path, 32)?.try_into().ok()
}

pub(crate) fn preserve_starter_key(app: &AppHandle) -> io::Result<()> {
    let Some(key) = resource(app, STARTER_KEY).and_then(|path| read_key(&path)) else {
        return Ok(());
    };
    let config = crate::app_storage::config_dir(app).map_err(io::Error::other)?;
    let path = config.join(KEY);
    if read_key(&path).is_some_and(|saved| saved == key) {
        return Ok(());
    }
    persist(&path, &key)
}

fn persist(path: &Path, bytes: &[u8]) -> io::Result<()> {
    if fs::symlink_metadata(path)
        .is_ok_and(|meta| !meta.is_file() || !crate::app_storage::regular(&meta))
    {
        return Err(io::Error::other("Invalid runner file"));
    }
    let dir = path
        .parent()
        .ok_or_else(|| io::Error::other("Missing runner folder"))?;
    let mut tmp = tempfile::NamedTempFile::new_in(dir)?;
    tmp.write_all(bytes)?;
    tmp.as_file().sync_all()?;
    tmp.persist(path).map_err(|error| error.error)?;
    Ok(())
}

fn decrypt(key: &[u8; 32], mut sealed: Vec<u8>) -> Option<Vec<u8>> {
    let len = sealed.len().checked_sub(TAG_BYTES)?;
    if len <= NONCE_BYTES {
        return None;
    }
    let (body, tag) = sealed.split_at_mut(len);
    let (nonce, ciphertext) = body.split_at_mut(NONCE_BYTES);
    Aes256Gcm::new_from_slice(key)
        .ok()?
        .decrypt_in_place_detached(
            Nonce::from_slice(nonce),
            CONTEXT,
            ciphertext,
            Tag::<Aes256Gcm>::from_slice(tag),
        )
        .ok()?;
    sealed.copy_within(NONCE_BYTES..len, 0);
    sealed.truncate(len - NONCE_BYTES);
    Some(sealed)
}

pub(crate) fn open(app: &AppHandle, trust: &ReleaseTrust) -> Option<PathBuf> {
    let _preparing = PREPARING.lock().ok()?;
    // A starter can already contain the same runner, validated against this release.
    if let Some(path) = resource(app, RUNNER)
        && trust.matches_file(RUNNER, &path)
    {
        return Some(path);
    }
    let root = crate::app_storage::config_dir(app).ok()?;
    let dir = root.join("vbook-runner");
    if !crate::reader_cache::safe_subdir(&root, &dir) {
        return None;
    }
    let target = dir.join("vbook-runner-private.exe");
    if trust.matches_file(RUNNER, &target) {
        return Some(target);
    }

    preserve_starter_key(app).ok()?;
    let key = read_key(&root.join(KEY))?;
    let contents = read_small(&resource(app, SEALED_RUNNER)?, RUNNER_LIMIT)?;
    if !trust.verify_bytes(SEALED_RUNNER, &contents) {
        return None;
    }
    let executable = decrypt(&key, contents)?;
    if !trust.verify_bytes(RUNNER, &executable) {
        return None;
    }
    fs::create_dir_all(dir).ok()?;
    persist(&target, &executable).ok()?;
    Some(target)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_wrong_keys_and_modified_ciphertext() {
        let key = [7; 32];
        let nonce = [12; NONCE_BYTES];
        let mut payload = b"test runner".to_vec();
        let tag = Aes256Gcm::new_from_slice(&key)
            .unwrap()
            .encrypt_in_place_detached(Nonce::from_slice(&nonce), CONTEXT, &mut payload)
            .unwrap();
        let mut envelope = [nonce.as_slice(), &payload, &tag].concat();

        assert_eq!(decrypt(&key, envelope.clone()).as_deref(), Some(b"test runner".as_slice()));
        assert!(decrypt(&[9; 32], envelope.clone()).is_none());
        envelope[NONCE_BYTES] ^= 1;
        assert!(decrypt(&key, envelope).is_none());
    }
}
