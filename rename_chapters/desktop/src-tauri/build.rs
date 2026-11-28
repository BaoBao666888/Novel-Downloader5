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

fn main() {
    println!("cargo:rerun-if-env-changed=NOVEL_STUDIO_BUNDLED_RUNNER_SHA256");
    bundle_dich_ngay_dictionary().expect("failed to package the reader Hán–Việt dictionary");
    println!("cargo:rerun-if-changed=../../icon.ico");
    if std::env::var_os("CARGO_FEATURE_CUSTOM_PROTOCOL").is_some() {
        println!("cargo:rerun-if-changed=../dist");
    }
    let windows = tauri_build::WindowsAttributes::new().window_icon_path("../../icon.ico");
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(windows))
        .expect("failed to configure Novel Studio");
}
