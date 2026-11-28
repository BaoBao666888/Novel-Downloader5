use std::{env, fs::File, io, path::PathBuf};

fn bundle_dich_ngay_dictionary() -> io::Result<()> {
    const DICTIONARY: &str = "../../../han_viet/output.json";
    println!("cargo:rerun-if-changed={DICTIONARY}");
    let output = PathBuf::from(env::var_os("OUT_DIR").expect("Cargo output directory"))
        .join("dich-ngay-han-viet.json.gz");
    let mut encoder =
        flate2::write::GzEncoder::new(File::create(output)?, flate2::Compression::best());
    io::copy(&mut File::open(DICTIONARY)?, &mut encoder)?;
    encoder.finish()?;
    Ok(())
}

fn bundle_qt_dictionaries() -> io::Result<()> {
    println!("cargo:rerun-if-env-changed=NOVEL_STUDIO_QT_PACKS");
    let source = env::var_os("NOVEL_STUDIO_QT_PACKS").map(PathBuf::from);
    let output = PathBuf::from(env::var_os("OUT_DIR").expect("Cargo output directory"));
    for kind in ["hanviet", "phrases", "names", "pronouns", "rules"] {
        let name = format!("{kind}.qtd");
        let dest = output.join(&name);
        if let Some(input) = &source {
            let file = input.join(&name);
            println!("cargo:rerun-if-changed={}", file.display());
            std::fs::copy(file, dest)?;
        } else {
            std::fs::write(dest, [])?;
        }
    }
    Ok(())
}

fn main() {
    println!("cargo:rerun-if-env-changed=NOVEL_STUDIO_BUNDLED_RUNNER_SHA256");
    println!("cargo:rerun-if-env-changed=NOVEL_STUDIO_REQUIRE_RELEASE_SIGNATURE");
    bundle_qt_dictionaries().expect("failed to package default QT packs");
    bundle_dich_ngay_dictionary().expect("failed to package the reader Hán–Việt dictionary");
    println!("cargo:rerun-if-changed=../../icon.ico");
    if std::env::var_os("CARGO_FEATURE_CUSTOM_PROTOCOL").is_some() {
        println!("cargo:rerun-if-changed=../dist");
    }
    // The optional Sherpa library's narrow file APIs read paths in the process code page.
    println!("cargo:rerun-if-changed=windows-app-manifest.xml");
    let windows = tauri_build::WindowsAttributes::new()
        .window_icon_path("../../icon.ico")
        .app_manifest(include_str!("windows-app-manifest.xml"));
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("failed to configure Novel Studio");
}
