/// Converts a HEIF cover into an image the WebView can display, using Windows' codec.
#[cfg(windows)]
pub fn decode_heif(bytes: &[u8]) -> Result<Vec<u8>, String> {
    use std::ptr::null;
    use windows::Win32::Graphics::Imaging::{
        CLSID_WICImagingFactory, GUID_WICPixelFormat32bppRGBA, IWICImagingFactory, IWICPalette,
        WICBitmapDitherTypeNone, WICBitmapInterpolationModeFant, WICBitmapPaletteTypeCustom,
        WICDecodeMetadataCacheOnDemand,
    };
    use windows::Win32::System::Com::{
        CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, CoCreateInstance, CoInitializeEx,
        CoUninitialize,
    };

    struct Apartment;
    impl Drop for Apartment {
        fn drop(&mut self) {
            unsafe { CoUninitialize() }
        }
    }

    // The decoder and all of its COM interfaces stay on this blocking thread.
    let pixels = unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED)
            .ok()
            .map_err(|err| err.to_string())?;
        let _apartment = Apartment;
        let factory: IWICImagingFactory =
            CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER)
                .map_err(|err| err.to_string())?;
        let stream = factory.CreateStream().map_err(|err| err.to_string())?;
        stream
            .InitializeFromMemory(bytes)
            .map_err(|err| err.to_string())?;
        let decoder = factory
            .CreateDecoderFromStream(&stream, null(), WICDecodeMetadataCacheOnDemand)
            .map_err(|_| {
                "Windows chưa đọc được bìa HEIC. Kiểm tra tiện ích ảnh HEIF/HEVC.".to_owned()
            })?;
        let frame = decoder.GetFrame(0).map_err(|err| err.to_string())?;
        let (mut width, mut height) = (0u32, 0u32);
        frame
            .GetSize(&mut width, &mut height)
            .map_err(|err| err.to_string())?;
        if width == 0 || height == 0 || u64::from(width) * u64::from(height) > 40_000_000 {
            return Err("Kích thước ảnh bìa không hợp lệ.".into());
        }
        let largest = width.max(height);
        let converter = factory
            .CreateFormatConverter()
            .map_err(|err| err.to_string())?;
        let scaler;
        if largest > 900 {
            width = ((u64::from(width) * 900) / u64::from(largest)).max(1) as u32;
            height = ((u64::from(height) * 900) / u64::from(largest)).max(1) as u32;
            scaler = factory
                .CreateBitmapScaler()
                .map_err(|err| err.to_string())?;
            scaler
                .Initialize(&frame, width, height, WICBitmapInterpolationModeFant)
                .map_err(|err| err.to_string())?;
            converter
                .Initialize(
                    &scaler,
                    &GUID_WICPixelFormat32bppRGBA,
                    WICBitmapDitherTypeNone,
                    None::<&IWICPalette>,
                    0.0,
                    WICBitmapPaletteTypeCustom,
                )
                .map_err(|err| err.to_string())?;
        } else {
            converter
                .Initialize(
                    &frame,
                    &GUID_WICPixelFormat32bppRGBA,
                    WICBitmapDitherTypeNone,
                    None::<&IWICPalette>,
                    0.0,
                    WICBitmapPaletteTypeCustom,
                )
                .map_err(|err| err.to_string())?;
        }
        let mut data = vec![0; (width * height * 4) as usize];
        converter
            .CopyPixels(null(), width * 4, &mut data)
            .map_err(|err| err.to_string())?;
        (data, width, height)
    };

    let (rgba, width, height) = pixels;
    let mut png = Vec::new();
    let mut encoder = png::Encoder::new(&mut png, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut writer = encoder.write_header().map_err(|err| err.to_string())?;
    writer
        .write_image_data(&rgba)
        .map_err(|err| err.to_string())?;
    writer.finish().map_err(|err| err.to_string())?;
    Ok(png)
}
