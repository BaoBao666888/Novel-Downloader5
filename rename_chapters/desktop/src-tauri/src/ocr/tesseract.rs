use super::native::{Bounds, Image, Line, STOPPED, StripResult};
use libloading::Library;
use std::{
    ffi::{CStr, CString, c_char, c_int, c_void},
    path::Path,
    ptr::{self, NonNull},
    sync::atomic::{AtomicBool, Ordering},
};

type Api = *mut c_void;
type Monitor = *mut c_void;

struct Functions {
    _library: Library,
    create: unsafe extern "C" fn() -> Api,
    delete: unsafe extern "C" fn(Api),
    init: unsafe extern "C" fn(
        Api,
        *const c_char,
        c_int,
        *const c_char,
        c_int,
        *mut *mut c_char,
        c_int,
        *mut *mut c_char,
        *mut *mut c_char,
        usize,
        c_int,
    ) -> c_int,
    variable: unsafe extern "C" fn(Api, *const c_char, *const c_char) -> c_int,
    page_mode: unsafe extern "C" fn(Api, c_int),
    image: unsafe extern "C" fn(Api, *const u8, c_int, c_int, c_int, c_int),
    recognize: unsafe extern "C" fn(Api, Monitor) -> c_int,
    text: unsafe extern "C" fn(Api) -> *mut c_char,
    tsv: unsafe extern "C" fn(Api, c_int) -> *mut c_char,
    free_text: unsafe extern "C" fn(*const c_char),
    clear: unsafe extern "C" fn(Api),
    monitor_create: unsafe extern "C" fn() -> Monitor,
    monitor_delete: unsafe extern "C" fn(Monitor),
    monitor_cancel: unsafe extern "C" fn(Monitor, unsafe extern "C" fn(*mut c_void, c_int) -> bool),
    monitor_data: unsafe extern "C" fn(Monitor, *mut c_void),
}

impl Functions {
    fn load(path: Option<&Path>) -> Result<Self, String> {
        let library =
            open_library(path).map_err(|_| "Không mở được bộ nhận chữ Tesseract trên máy này.")?;
        // The symbols and signatures below match the Tesseract 5 C API. Keep the library alive for every call.
        unsafe {
            macro_rules! symbol {
                ($name:literal) => {
                    *library
                        .get(concat!($name, "\0").as_bytes())
                        .map_err(|_| "Bộ nhận chữ Tesseract không tương thích.")?
                };
            }
            Ok(Self {
                create: symbol!("TessBaseAPICreate"),
                delete: symbol!("TessBaseAPIDelete"),
                init: symbol!("TessBaseAPIInit5"),
                variable: symbol!("TessBaseAPISetVariable"),
                page_mode: symbol!("TessBaseAPISetPageSegMode"),
                image: symbol!("TessBaseAPISetImage"),
                recognize: symbol!("TessBaseAPIRecognize"),
                text: symbol!("TessBaseAPIGetUTF8Text"),
                tsv: symbol!("TessBaseAPIGetTsvText"),
                free_text: symbol!("TessDeleteText"),
                clear: symbol!("TessBaseAPIClear"),
                monitor_create: symbol!("TessMonitorCreate"),
                monitor_delete: symbol!("TessMonitorDelete"),
                monitor_cancel: symbol!("TessMonitorSetCancelFunc"),
                monitor_data: symbol!("TessMonitorSetCancelThis"),
                _library: library,
            })
        }
    }

    fn take_text(&self, text: *mut c_char) -> String {
        if text.is_null() {
            return String::new();
        }
        // Each Get*Text function returns an owned NUL-terminated allocation from Tesseract.
        unsafe {
            let output = CStr::from_ptr(text).to_string_lossy().trim().to_owned();
            (self.free_text)(text);
            output
        }
    }
}

#[cfg(windows)]
fn open_library(path: Option<&Path>) -> Result<Library, String> {
    use libloading::os::windows::{
        LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR, LOAD_LIBRARY_SEARCH_SYSTEM32, Library as WindowsLibrary,
    };
    let path = path
        .filter(|p| p.is_absolute())
        .ok_or("missing OCR resource")?;
    // The packaged DLL is verified against the release manifest before the worker sees it.
    unsafe {
        WindowsLibrary::load_with_flags(
            path,
            LOAD_LIBRARY_SEARCH_DLL_LOAD_DIR | LOAD_LIBRARY_SEARCH_SYSTEM32,
        )
    }
    .map(Into::into)
    .map_err(|err| err.to_string())
}

#[cfg(not(windows))]
fn open_library(path: Option<&Path>) -> Result<Library, String> {
    let system = if cfg!(target_os = "macos") {
        "libtesseract.5.dylib"
    } else if cfg!(target_os = "android") {
        "libtesseract.so"
    } else {
        "libtesseract.so.5"
    };
    // Resolve the platform Tesseract 5 library through its native loader.
    unsafe { Library::new(path.unwrap_or_else(|| Path::new(system))) }
        .map_err(|err| err.to_string())
}

pub(super) struct Engine {
    functions: Functions,
    handle: NonNull<c_void>,
    vertical: bool,
}

impl Engine {
    pub fn new(path: Option<&Path>, data: &[u8], language: &str) -> Result<Self, String> {
        let functions = Functions::load(path)?;
        let language_code = CString::new(language).map_err(|_| "Ngôn ngữ không hợp lệ.")?;
        // This instance and all its calls stay on the OCR worker thread.
        let handle =
            NonNull::new(unsafe { (functions.create)() }).ok_or("Không mở được bộ nhận chữ.")?;
        let this = Self {
            functions,
            handle,
            vertical: language.ends_with("_vert"),
        };
        const OEM_LSTM_ONLY: c_int = 1;
        let initialized = unsafe {
            (this.functions.init)(
                handle.as_ptr(),
                data.as_ptr().cast(),
                data.len() as c_int,
                language_code.as_ptr(),
                OEM_LSTM_ONLY,
                ptr::null_mut(),
                0,
                ptr::null_mut(),
                ptr::null_mut(),
                0,
                0,
            )
        };
        if initialized != 0 {
            return Err("Không mở được gói ngôn ngữ Tesseract.".into());
        }
        Ok(this)
    }

    pub fn recognize(
        &mut self,
        image: &Image<'_>,
        comic: bool,
        cancel: &AtomicBool,
    ) -> Result<StripResult, String> {
        const PSM_AUTO: c_int = 3;
        const PSM_SINGLE_BLOCK_VERT_TEXT: c_int = 5;
        const PSM_SPARSE_TEXT: c_int = 11;
        let api = self.handle.as_ptr();
        let f = &self.functions;
        // Raw packed RGBA is valid for SetImage with four bytes per pixel. It copies it into a Pix.
        // Recognition and the monitor callback finish synchronously before either input is dropped.
        let (text, tsv) = unsafe {
            (f.variable)(
                api,
                c"thresholding_method".as_ptr(),
                if comic { c"2" } else { c"0" }.as_ptr(),
            );
            let mode = if self.vertical {
                PSM_SINGLE_BLOCK_VERT_TEXT
            } else if comic {
                PSM_SPARSE_TEXT
            } else {
                PSM_AUTO
            };
            (f.page_mode)(api, mode);
            let monitor = (f.monitor_create)();
            if monitor.is_null() {
                return Err("Không mở được bộ nhận chữ.".into());
            }
            (f.monitor_data)(monitor, ptr::from_ref(cancel).cast_mut().cast());
            (f.monitor_cancel)(monitor, cancelled);
            (f.image)(
                api,
                image.pixels.as_ptr(),
                image.width as c_int,
                image.height as c_int,
                4,
                (image.width * 4) as c_int,
            );
            let status = (f.recognize)(api, monitor);
            (f.monitor_delete)(monitor);
            if status != 0 || cancel.load(Ordering::Relaxed) {
                (f.clear)(api);
                return Err(if cancel.load(Ordering::Relaxed) {
                    STOPPED
                } else {
                    "Không nhận diện được ảnh."
                }
                .into());
            }
            let text = f.take_text((f.text)(api));
            let tsv = f.take_text((f.tsv)(api, 0));
            (f.clear)(api);
            (text, tsv)
        };
        Ok(StripResult {
            text,
            lines: parse_lines(&tsv, image),
        })
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        // Delete the owned API object before Functions unloads the DLL.
        unsafe {
            (self.functions.delete)(self.handle.as_ptr());
        }
    }
}

unsafe extern "C" fn cancelled(state: *mut c_void, _words: c_int) -> bool {
    // Tesseract passes back the AtomicBool pointer set for this synchronous call.
    unsafe { (&*state.cast::<AtomicBool>()).load(Ordering::Relaxed) }
}

struct TextLine<'a> {
    key: [&'a str; 4],
    rect: Bounds,
    words: Vec<&'a str>,
}

fn parse_lines(tsv: &str, image: &Image<'_>) -> Vec<Line> {
    let mut lines: Vec<TextLine<'_>> = Vec::new();
    for row in tsv.lines() {
        let cells: Vec<_> = row.splitn(12, '\t').collect();
        let [
            "5",
            page,
            block,
            paragraph,
            line,
            _,
            x,
            y,
            width,
            height,
            score,
            word,
        ] = cells.as_slice()
        else {
            continue;
        };
        let word = word.trim();
        if word.is_empty() || !score.parse::<f32>().is_ok_and(|value| value >= 0.0) {
            continue;
        }
        let (Ok(x), Ok(y), Ok(width), Ok(height)) = (
            x.parse::<usize>(),
            y.parse::<usize>(),
            width.parse::<usize>(),
            height.parse::<usize>(),
        ) else {
            continue;
        };
        if width == 0
            || height == 0
            || x.saturating_add(width) > image.width
            || y.saturating_add(height) > image.height
        {
            continue;
        }
        let key = [*page, *block, *paragraph, *line];
        if let Some(previous) = lines.last_mut().filter(|entry| entry.key == key) {
            let rect = &mut previous.rect;
            let right = (rect.x + rect.width).max(x + width);
            let bottom = (rect.y + rect.height).max(y + height);
            rect.x = rect.x.min(x);
            rect.y = rect.y.min(y);
            rect.width = right - rect.x;
            rect.height = bottom - rect.y;
            previous.words.push(word);
        } else {
            lines.push(TextLine {
                key,
                rect: Bounds {
                    x,
                    y,
                    width,
                    height,
                },
                words: vec![word],
            });
        }
    }
    lines
        .into_iter()
        .map(|entry| {
            Line::new(
                entry.rect,
                entry.words.join(" "),
                image,
                Some(entry.key[1].into()),
            )
        })
        .collect()
}
