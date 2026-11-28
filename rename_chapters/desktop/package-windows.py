"""Build a Windows installer from the shared WSL build tree."""

import fcntl
import hashlib
import io
import json
import os
import shutil
from pathlib import Path
import struct
import subprocess
from tempfile import TemporaryDirectory
import urllib.request
from zipfile import ZipFile


VERSION = "3.14.10"
SHA256 = "90905e64a840557d8c1bc4f5b74db3d7ee85e3ffb217611cac1c7813acea4159"
ARCHIVE = f"python-{VERSION}-embed-amd64.zip"
URL = f"https://www.python.org/ftp/python/{VERSION}/{ARCHIVE}"
TAURI = Path(__file__).resolve().parent / "src-tauri"
TARGET = "x86_64-pc-windows-msvc"
RUST_RUNNER_RESOURCE = "runtime/vbook-runner-private.exe"
FANQIE_RESOURCE = "runtime/fanqie-bridge.zip"


def verified_archive(cache):
    if cache.is_file():
        data = cache.read_bytes()
    else:
        with urllib.request.urlopen(URL, timeout=90) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise RuntimeError(f"SHA-256 mismatch for {ARCHIVE}")
    if not cache.is_file():
        with TemporaryDirectory(dir=cache.parent) as temp:
            archive = Path(temp) / ARCHIVE
            archive.write_bytes(data)
            archive.replace(cache)
    return data


def stage_runtime():
    relative_path = f"runtime/python-{VERSION}/"
    options = json.loads((TAURI / "tauri.nsis.conf.json").read_text(encoding="utf-8"))
    if options["bundle"]["resources"].get(relative_path) != "runtime/python/":
        raise RuntimeError("The NSIS resource mapping must match the verified Python version")

    destination = TAURI / relative_path
    cache = destination.parent / "downloads" / ARCHIVE
    cache.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(io.BytesIO(verified_archive(cache))) as source:
        files = source.namelist()
        if destination.is_dir():
            if {path.name for path in destination.iterdir()} != set(files) or any(
                (destination / name).read_bytes() != source.read(name) for name in files
            ):
                raise RuntimeError(f"Staged runtime differs from the official archive in {relative_path}")
        else:
            with TemporaryDirectory(dir=destination.parent) as temp:
                staged = Path(temp) / "python"
                source.extractall(staged)
                staged.rename(destination)
    print(f"CPython {VERSION} x64 verified and staged for NSIS.")


def bundled_rust_runner():
    runner = TAURI / RUST_RUNNER_RESOURCE
    if not runner.is_file():
        raise RuntimeError("Stage the local Rust runner with sync-wsl-build.py --runner-exe.")
    with runner.open("rb") as binary:
        header = binary.read(64)
        if len(header) != 64 or not header.startswith(b"MZ"):
            raise RuntimeError("The staged vBook Rust runner is not a Windows executable.")
        binary.seek(struct.unpack_from("<I", header, 60)[0])
        if binary.read(6) != b"PE\0\0\x64\x86":
            raise RuntimeError("The staged vBook Rust runner must be Windows x64.")
    return {RUST_RUNNER_RESOURCE: RUST_RUNNER_RESOURCE}


def file_entry(path):
    digest = hashlib.sha256()
    size = 0
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
            size += len(chunk)
    return {"bytes": size, "sha256": digest.hexdigest()}


class ReleaseSigner:
    def __init__(self):
        default = Path.home() / ".local/share/novel-studio-signing"
        directory = Path(os.environ.get("NOVEL_STUDIO_SIGNING_DIR", default))
        self.key = directory / "ed25519-private.pem"
        self.secret = directory / "signing-passphrase.txt"
        self.public = directory / "ed25519-public.pem"
        if not all(path.is_file() for path in (self.key, self.secret, self.public)):
            raise RuntimeError("The local Ed25519 signing files are missing. See SECURITY.md.")
        der = subprocess.check_output(["openssl", "pkey", "-pubin", "-in", self.public,
                                       "-outform", "DER"])
        pinned = (TAURI / "src/release-key.ed25519").read_bytes()
        if der != bytes.fromhex("302a300506032b6570032100") + pinned:
            raise RuntimeError("The signing public key does not match the release trust root.")

    def sign(self, path, signature):
        subprocess.run(["openssl", "pkeyutl", "-sign", "-rawin", "-inkey", self.key,
                        "-passin", f"file:{self.secret}", "-in", path, "-out", signature], check=True)
        subprocess.run(["openssl", "pkeyutl", "-verify", "-rawin", "-pubin", "-inkey",
                        self.public, "-in", path, "-sigfile", signature],
                       stdout=subprocess.DEVNULL, check=True)


def bundled_ffmpeg(work):
    root = os.environ.get("NOVEL_STUDIO_FFMPEG_ROOT")
    if not root:
        return {}
    distribution = Path(root).resolve(strict=True)
    files = {"ffmpeg.exe": distribution / "bin/ffmpeg.exe",
             "LICENSE": distribution / "LICENSE", "README.txt": distribution / "README.txt"}
    if not all(path.is_file() for path in files.values()):
        raise RuntimeError("FFmpeg requires the Windows distribution, with license and README.")
    target = work / "ffmpeg"
    target.mkdir()
    output = {}
    for name, path in files.items():
        local = target / name
        shutil.copyfile(path, local)
        output[str(local.relative_to(TAURI))] = "runtime/ffmpeg/" + name
    return output


def write_release_manifest(signer, work, version, executable, extra_files):
    files = {
        "novel-studio-desktop.exe": executable,
        RUST_RUNNER_RESOURCE: TAURI / RUST_RUNNER_RESOURCE,
        "extensions/fanqie-bridge.zip": TAURI / FANQIE_RESOURCE,
    }
    for path in (TAURI / f"runtime/python-{VERSION}").iterdir():
        files["runtime/python/" + path.name] = path
    files.update({name: TAURI / source for source, name in extra_files.items()})
    manifest = work / "release-manifest.json"
    signature = work / "release-manifest.sig"
    manifest.write_text(json.dumps({
        "format": "novel-studio/windows-x64/v1",
        "version": version,
        "files": {name: file_entry(path) for name, path in sorted(files.items())},
    }, separators=(",", ":")) + "\n", encoding="utf-8")
    signer.sign(manifest, signature)
    return {str(path.relative_to(TAURI)): "runtime/" + path.name
            for path in (manifest, signature)}


def package_windows():
    metadata = json.loads(subprocess.check_output(
        ["cargo", "metadata", "--locked", "--no-deps", "--format-version", "1"],
        cwd=TAURI,
    ))
    target_dir = Path(metadata["target_directory"])
    target_dir.mkdir(parents=True, exist_ok=True)
    # Tauri uses a single NSIS output file for this build tree.
    with (target_dir / ".novel-studio-package.lock").open("a+b") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        build_installer(target_dir / TARGET / "release")


def build_installer(release):
    signer = ReleaseSigner()
    rust_runner = bundled_rust_runner()
    fanqie = TAURI / FANQIE_RESOURCE
    if not fanqie.is_file():
        raise RuntimeError("Stage the Fanqie extension using sync-wsl-build.py --fanqie-extension.")
    with ZipFile(fanqie) as extension:
        metadata = json.loads(extension.read("plugin.json"))
        scripts = metadata["script"]
        if set(scripts) != {"detail", "toc", "chap"} or any(
            f"src/{name}" not in extension.namelist() for name in scripts.values()
        ):
            raise RuntimeError("The packaged Fanqie extension must declare detail, toc and chap.")
    stage_runtime()

    app = json.loads((TAURI / "tauri.conf.json").read_text(encoding="utf-8"))
    base_name = f'{app["productName"]}_{app["version"]}_x64'
    common = ["--target", TARGET, "--config", "src-tauri/tauri.nsis.conf.json"]
    subprocess.run(
        ["tauri", "build", *common, "--runner", "cargo-xwin", "--no-bundle", "--", "--locked"],
        cwd=TAURI.parent,
        env={**os.environ, "NOVEL_STUDIO_REQUIRE_RELEASE_SIGNATURE": "1"},
        check=True,
    )

    artifact = release / "bundle/nsis" / f"{base_name}-setup.exe"
    with TemporaryDirectory(dir=TAURI / "runtime", prefix=".release-sign-") as temp:
        work = Path(temp)
        ffmpeg = bundled_ffmpeg(work)
        signed = write_release_manifest(signer, work, app["version"], release / "novel-studio-desktop.exe", ffmpeg)
        overlay = {"bundle": {"resources": {
            FANQIE_RESOURCE: "extensions/fanqie-bridge.zip",
            **rust_runner,
            **ffmpeg,
            **signed,
        }}}
        bundle = ["tauri", "bundle", *common, "--no-binary-patching", "--config", json.dumps(overlay)]
        subprocess.run(bundle, cwd=TAURI.parent, check=True)
        if not artifact.is_file():
            raise RuntimeError("The Windows installer was not produced")
        detached = artifact.with_suffix(".exe.sig")
        with TemporaryDirectory(dir=artifact.parent) as signing_temp:
            temporary = Path(signing_temp) / detached.name
            signer.sign(artifact, temporary)
            temporary.replace(detached)
    print(f"Installer: {artifact}")
    print(f"Signature: {detached}")


if __name__ == "__main__":
    package_windows()
