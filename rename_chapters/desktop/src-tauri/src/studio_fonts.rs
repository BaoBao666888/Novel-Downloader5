#[tauri::command]
pub async fn studio_system_fonts() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let mut fonts = system_fonts()?;
        fonts.retain(|name| !name.is_empty() && !name.starts_with('@') && !name.chars().any(char::is_control));
        fonts.sort_by_cached_key(|name| name.to_lowercase());
        fonts.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
        Ok(fonts)
    })
    .await
    .map_err(|error| error.to_string())?
}

#[cfg(windows)]
fn system_fonts() -> Result<Vec<String>, String> {
    use windows_sys::Win32::Graphics::Gdi::{
        DEFAULT_CHARSET, ENUMLOGFONTEXW, EnumFontFamiliesExW, GetDC, LOGFONTW, ReleaseDC, TEXTMETRICW,
    };
    unsafe extern "system" fn collect(
        font: *const LOGFONTW,
        _: *const TEXTMETRICW,
        _: u32,
        data: isize,
    ) -> i32 {
        // With EnumFontFamiliesExW this argument points to an ENUMLOGFONTEXW.
        let names = unsafe { &mut *(data as *mut Vec<String>) };
        let family = unsafe { &(*font.cast::<ENUMLOGFONTEXW>()).elfLogFont.lfFaceName };
        let end = family.iter().position(|&unit| unit == 0).unwrap_or(family.len());
        names.push(String::from_utf16_lossy(&family[..end]));
        1
    }

    let mut names = Vec::new();
    let mut filter: LOGFONTW = unsafe { std::mem::zeroed() };
    filter.lfCharSet = DEFAULT_CHARSET;
    let desktop = std::ptr::null_mut();
    let dc = unsafe { GetDC(desktop) };
    if dc.is_null() {
        return Err("Không đọc được phông chữ của Windows.".into());
    }
    unsafe {
        EnumFontFamiliesExW(dc, &filter, Some(collect), &mut names as *mut Vec<String> as isize, 0);
        ReleaseDC(desktop, dc);
    }
    Ok(names)
}

#[cfg(all(unix, not(any(target_os = "macos", target_os = "android", target_os = "ios"))))]
fn system_fonts() -> Result<Vec<String>, String> {
    let output = std::process::Command::new("fc-list")
        .arg("--format=%{family}\\n")
        .output()
        .map_err(|err| err.to_string())?;
    if !output.status.success() {
        return Err("Không đọc được danh sách phông chữ.".into());
    }
    Ok(String::from_utf8_lossy(&output.stdout)
        .lines()
        .flat_map(|row| row.split(','))
        .map(|name| name.trim().to_owned())
        .collect())
}

#[cfg(not(any(windows, all(unix, not(any(target_os = "macos", target_os = "android", target_os = "ios"))))))]
fn system_fonts() -> Result<Vec<String>, String> {
    Ok(Vec::new())
}
