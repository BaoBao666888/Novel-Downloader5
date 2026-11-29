"""Prepare signed update assets for a release, locally."""
import argparse
import base64
import hashlib
import importlib.util
import json
import re
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

CHANNEL = "novel-studio/update/windows-x64/v1"
MANIFEST = "novel-studio-update.json"
MAX_BYTES = 256 * 1024 * 1024


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("installer", type=Path, help="Signed NSIS setup produced by package:windows")
    parser.add_argument("output", type=Path, help="Local directory for the versioned release assets")
    args = parser.parse_args()

    script = Path(__file__).with_name("package-windows.py")
    spec = importlib.util.spec_from_file_location("package_windows", script)
    packaging = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(packaging)
    signer = packaging.ReleaseSigner()
    version = json.loads((packaging.TAURI / "tauri.conf.json").read_text(encoding="utf-8"))["version"]
    if not re.fullmatch(r"(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8})){2}", version):
        raise SystemExit("Expected a numeric major.minor.patch version.")
    if args.installer.name != f"Novel Studio_{version}_x64-setup.exe":
        raise SystemExit("Installer filename must match the current desktop release version.")
    if not 1 <= args.installer.stat().st_size <= MAX_BYTES:
        raise SystemExit("Installer size is outside the supported range.")
    detached = args.installer.with_suffix(".exe.sig")
    name = f"Novel-Studio-{version}-x64-setup.exe"
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.output) as stage:
        stage = Path(stage)
        installer = stage / name
        shutil.copyfile(args.installer, installer)
        subprocess.run([
            "openssl", "pkeyutl", "-verify", "-pubin", "-inkey", signer.public,
            "-rawin", "-in", installer, "-sigfile", detached,
        ], check=True)
        for filename in ("release-manifest.json", "release-manifest.sig"):
            data = subprocess.check_output(["7z", "x", "-so", installer, f"runtime/{filename}"])
            (stage / filename).write_bytes(data)
        subprocess.run([
            "openssl", "pkeyutl", "-verify", "-pubin", "-inkey", signer.public, "-rawin",
            "-in", stage / "release-manifest.json", "-sigfile", stage / "release-manifest.sig",
        ], check=True)
        embedded = json.loads((stage / "release-manifest.json").read_bytes())
        if embedded.get("format") != "novel-studio/windows-x64/v1" or embedded.get("version") != version:
            raise SystemExit("The signed version inside the installer does not match this release.")
        listing = subprocess.check_output(["7z", "l", "-slt", installer], text=True)
        filenames = {line.removeprefix("Path = ").replace("\\", "/").casefold()
                     for line in listing.splitlines() if line.startswith("Path = ")}
        if (packaging.SEALED_RUNNER_RESOURCE not in filenames
                or packaging.SEALED_RUNNER_RESOURCE not in embedded["files"]
                or any(name.rsplit("/", 1)[-1] in {
                    "runner-update.key", "vbook-runner-private.exe", "fanqie-bridge.exe", "fanqie bridge.exe",
                } for name in filenames)):
            raise SystemExit("The public update must contain only the encrypted runner and no key or Fanqie Bridge EXE.")
        size = installer.stat().st_size
        digest = hashlib.sha256()
        with installer.open("rb") as file:
            for chunk in iter(lambda: file.read(1024 * 1024), b""):
                digest.update(chunk)
        payload = json.dumps({
            "channel": CHANNEL, "version": version, "asset": name,
            "bytes": size, "sha256": digest.hexdigest(),
        }, separators=(",", ":")).encode()
        (stage / "payload").write_bytes(payload)
        signer.sign(stage / "payload", stage / "signature")
        manifest = stage / MANIFEST
        manifest.write_text(json.dumps({
            "payload": base64.b64encode(payload).decode("ascii"),
            "signature": base64.b64encode((stage / "signature").read_bytes()).decode("ascii"),
        }) + "\n", encoding="utf-8")
        shutil.copyfile(detached, stage / f"{name}.sig")
        for asset in (installer, stage / f"{name}.sig", manifest):
            asset.replace(args.output / asset.name)
            print(args.output / asset.name)


if __name__ == "__main__":
    main()
