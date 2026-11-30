"""Build the Windows x64 Tesseract runtime with the existing cargo-xwin SDK."""

import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
import tarfile
from tempfile import TemporaryDirectory
import urllib.request


ROOT = Path(__file__).resolve().parent
CACHE = ROOT.parent.parent / "ocr-native-sources"
TESSERACT = "runtime/ocr/tesseract.dll"
SOURCES = {
    "leptonica-1.87.0": (
        "DanBloomberg/leptonica", "1.87.0",
        "fa2b40c5caea96d1bb93a97486262aed8731b69ce25a84a6bf5d25323e33f631",
    ),
    "tesseract-5.5.2": (
        "tesseract-ocr/tesseract", "5.5.2",
        "6235ea0dae45ea137f59c09320406f5888383741924d98855bd2ce0d16b54f21",
    ),
}


def source(name):
    repository, tag, checksum = SOURCES[name]
    archive = CACHE / f"{name}.tar.gz"
    if not archive.is_file():
        url = f"https://codeload.github.com/{repository}/tar.gz/refs/tags/{tag}"
        with urllib.request.urlopen(url, timeout=90) as response:
            data = response.read(32 * 1024 * 1024)
    else:
        data = archive.read_bytes()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise RuntimeError(f"SHA-256 mismatch for {archive.name}")
    unpacked = CACHE / name
    if not archive.is_file() or not unpacked.is_dir():
        with TemporaryDirectory(dir=CACHE) as temp:
            staged = Path(temp) / archive.name
            staged.write_bytes(data)
            if not unpacked.is_dir():
                with tarfile.open(staged) as files:
                    files.extractall(temp, filter="data")
                (Path(temp) / name).replace(unpacked)
            if not archive.is_file():
                staged.replace(archive)
    return unpacked


def stage():
    CACHE.mkdir(parents=True, exist_ok=True)
    sdk_cache = Path(os.environ.get("XWIN_CACHE_DIR", Path.home() / ".cache/cargo-xwin"))
    sdk = sdk_cache / "xwin"
    local_llvm = Path.home() / ".local/novel-studio-tools/llvm-19"
    llvm = Path(os.environ.get("NOVEL_STUDIO_OCR_LLVM", local_llvm))
    tool_bin = llvm / "usr/lib/llvm-19/bin"
    compiler = tool_bin / "clang-cl"
    linker = tool_bin / "lld-link"
    environment = os.environ.copy()
    if compiler.is_file():
        paths = [str(llvm / "usr/lib/x86_64-linux-gnu"), str(llvm / "usr/lib/llvm-19/lib")]
        environment["LD_LIBRARY_PATH"] = os.pathsep.join(paths + ([environment["LD_LIBRARY_PATH"]]
            if environment.get("LD_LIBRARY_PATH") else []))
    else:
        compiler = shutil.which("clang-cl")
        linker = shutil.which("lld-link")
    resource = shutil.which("llvm-rc")
    librarian = shutil.which("llvm-lib")
    if not sdk.is_dir() or not all((compiler, linker, resource, librarian)):
        raise RuntimeError("Building native OCR requires cargo-xwin SDK and LLVM tools in WSL.")
    version = subprocess.check_output([compiler, "--version"], env=environment, text=True)
    major = re.search(r"clang version (\d+)", version)
    if not major or int(major.group(1)) < 19:
        raise RuntimeError("Use clang-cl 19 or newer for the cargo-xwin MSVC headers.")

    environment["INCLUDE"] = ";".join(str(sdk / path) for path in
        ("crt/include", "sdk/include/ucrt", "sdk/include/um", "sdk/include/shared"))
    environment["LIB"] = ";".join(str(sdk / path) for path in
        ("crt/lib/x86_64", "sdk/lib/ucrt/x86_64", "sdk/lib/um/x86_64"))
    prefix = CACHE / "prefix"
    common = ["-G", "Ninja", "-DCMAKE_BUILD_TYPE=Release", "-DCMAKE_TRY_COMPILE_CONFIGURATION=Release",
        "-DCMAKE_POLICY_DEFAULT_CMP0091=NEW", "-DCMAKE_TRY_COMPILE_TARGET_TYPE=STATIC_LIBRARY",
        "-DCMAKE_SYSTEM_NAME=Windows", "-DCMAKE_SYSTEM_PROCESSOR=AMD64", "-DSW_BUILD=OFF",
        f"-DCMAKE_C_COMPILER={compiler}", f"-DCMAKE_CXX_COMPILER={compiler}",
        f"-DCMAKE_RC_COMPILER={resource}", f"-DCMAKE_LINKER={linker}", f"-DCMAKE_AR={librarian}",
        "-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded", f"-DCMAKE_INSTALL_PREFIX={prefix}"]

    def cmake(*args):
        subprocess.run(["cmake", *args], env=environment, check=True)

    leptonica = CACHE / "leptonica-win"
    cmake("-S", source("leptonica-1.87.0"), "-B", leptonica, *common, "-DBUILD_SHARED_LIBS=OFF",
        "-DHAVE_FMEMOPEN=0", "-DHAVE_FSTATAT=0", *[f"-DENABLE_{lib}=OFF" for lib in
        ("ZLIB", "PNG", "GIF", "JPEG", "TIFF", "WEBP", "OPENJPEG")])
    cmake("--build", leptonica, "--parallel", "4")
    cmake("--install", leptonica)
    tesseract = CACHE / "tesseract-win"
    cmake("-S", source("tesseract-5.5.2"), "-B", tesseract, *common, f"-DCMAKE_PREFIX_PATH={prefix}",
        "-DBUILD_SHARED_LIBS=OFF", "-DBUILD_TRAINING_TOOLS=OFF", "-DOPENMP_BUILD=OFF",
        "-DGRAPHICS_DISABLED=ON", "-DDISABLED_LEGACY_ENGINE=OFF", "-DDISABLE_TIFF=ON",
        "-DDISABLE_ARCHIVE=ON", "-DDISABLE_CURL=ON", "-DINSTALL_CONFIGS=OFF",
        "-DENABLE_PRECOMPILED_HEADERS=OFF", "-DENABLE_NATIVE=OFF")
    cmake("--build", tesseract, "--parallel", "4", "--target", "libtesseract")
    tess_lib = tesseract / "tesseract55.lib"
    lept_lib = next((prefix / "lib").glob("leptonica*.lib"))
    # Export the C ABI used by Studio without exporting compiler-specific C++ types.
    exports = tesseract / "studio-exports.def"
    exports.write_text("EXPORTS\n" + "\n".join((
        "TessVersion", "TessBaseAPICreate", "TessBaseAPIDelete", "TessBaseAPIInit5",
        "TessBaseAPISetVariable", "TessBaseAPISetPageSegMode", "TessBaseAPISetImage",
        "TessBaseAPIRecognize", "TessBaseAPIGetUTF8Text", "TessBaseAPIGetTsvText",
        "TessBaseAPIClear", "TessDeleteText", "TessMonitorCreate", "TessMonitorDelete",
        "TessMonitorSetCancelFunc", "TessMonitorSetCancelThis",
    )) + "\n", encoding="ascii")
    library = tesseract / "tesseract.dll"
    subprocess.run([linker, "/DLL", "/Brepro", "/MACHINE:X64", f"/DEF:{exports}", f"/OUT:{library}",
        f"/IMPLIB:{tesseract / 'studio-ocr-import.lib'}", tess_lib, lept_lib, "kernel32.lib", "user32.lib", "advapi32.lib", "ws2_32.lib"],
        env=environment, check=True)
    destination = ROOT / "src-tauri" / TESSERACT
    destination.parent.mkdir(parents=True, exist_ok=True)
    if not destination.is_file() or destination.read_bytes() != library.read_bytes():
        with TemporaryDirectory(dir=destination.parent) as temp:
            staged = Path(temp) / destination.name
            shutil.copyfile(library, staged)
            staged.replace(destination)
    return destination


if __name__ == "__main__":
    print(stage())
