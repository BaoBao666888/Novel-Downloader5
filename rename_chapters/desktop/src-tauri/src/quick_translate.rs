use std::collections::{BTreeMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use novel_studio_core::translate::quick::{QuickDictionary, parse_entries, read_entries};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, Window};
use tauri_plugin_dialog::DialogExt;

const KINDS: [&str; 5] = ["hanviet", "phrases", "names", "pronouns", "rules"];

#[derive(Default)]
pub struct QuickTranslation(Mutex<Option<Arc<QuickDictionary>>>);

#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct QuickOptions {
    names_first: bool,
    short: bool,
    max_phrase: usize,
    use_pronouns: bool,
    use_rules: bool,
}

impl Default for QuickOptions {
    fn default() -> Self {
        Self {
            names_first: true,
            short: true,
            max_phrase: 12,
            use_pronouns: true,
            use_rules: true,
        }
    }
}

#[derive(Default, Serialize, Deserialize)]
#[serde(default)]
struct Settings {
    files: BTreeMap<String, Vec<PathBuf>>,
    options: QuickOptions,
    edits: BTreeMap<String, BTreeMap<String, Option<String>>>,
}

#[derive(Serialize)]
pub struct QuickConfig {
    files: BTreeMap<String, Vec<PathBuf>>,
    options: QuickOptions,
}

#[derive(Serialize)]
pub struct QuickEntry {
    source: String,
    target: String,
}

fn settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(crate::app_storage::root(app)?.join("translate-workspace/quick-dictionary.json"))
}

fn load(path: &Path) -> Result<Settings, String> {
    let text = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(Settings::default()),
        Err(err) => return Err(err.to_string()),
    };
    if let Ok(directory) = serde_json::from_slice::<PathBuf>(&text) {
        let folder = if directory.join("root").is_dir() {
            directory.join("root")
        } else {
            directory
        };
        let phrases: &[&str] = if folder.join("VietPhrase.txt").is_file() {
            &["VietPhrase.txt"]
        } else {
            &["VP-Tu_dien-Basic.txt", "VietPhrase_Chung.txt"]
        };
        let files = [
            ("hanviet", &["ChinesePhienAmWords.txt"][..]),
            ("phrases", phrases),
            ("names", &["Names.txt", "Name2.txt"]),
            ("pronouns", &["Pronouns 2.txt", "Pronouns.txt"]),
            ("rules", &["LuatNhan.txt", "LuatNhan_2.txt"]),
        ]
        .into_iter()
        .map(|(kind, names)| {
            (
                kind.to_owned(),
                names
                    .iter()
                    .map(|name| folder.join(name))
                    .filter(|path| path.is_file())
                    .collect(),
            )
        })
        .collect();
        return Ok(Settings {
            files,
            ..Settings::default()
        });
    }
    serde_json::from_slice(&text).map_err(|err| err.to_string())
}

fn update(
    app: &AppHandle,
    change: impl FnOnce(&mut Settings) -> Result<(), String>,
) -> Result<QuickConfig, String> {
    let state = app.state::<QuickTranslation>();
    let mut cache = state.0.lock().map_err(|err| err.to_string())?;
    let path = settings_path(app)?;
    let mut settings = load(&path)?;
    change(&mut settings)?;
    std::fs::create_dir_all(path.parent().ok_or("Thiếu thư mục dữ liệu.")?)
        .map_err(|err| err.to_string())?;
    crate::app_storage::write_json(&path, &settings).map_err(|err| err.to_string())?;
    *cache = None;
    Ok(QuickConfig {
        files: settings.files,
        options: settings.options,
    })
}

fn check_kind(kind: &str) -> Result<(), String> {
    if KINDS.contains(&kind) {
        Ok(())
    } else {
        Err("Nhóm từ điển không hợp lệ.".into())
    }
}

#[tauri::command]
pub fn quick_translate_config(app: AppHandle) -> Result<QuickConfig, String> {
    let Settings { files, options, .. } = load(&settings_path(&app)?)?;
    Ok(QuickConfig { files, options })
}

#[tauri::command]
pub async fn choose_quick_translate_file(
    window: Window,
    kind: String,
) -> Result<Option<QuickConfig>, String> {
    check_kind(&kind)?;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Chọn tệp từ điển QT")
            .add_filter("Tệp từ điển", &["txt"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|err| err.to_string())?;
        if !path.is_file()
            || std::fs::metadata(&path)
                .map_err(|err| err.to_string())?
                .len()
                > 48 * 1024 * 1024
        {
            return Err("Chọn tệp TXT dưới 48 MB.".into());
        }
        update(window.app_handle(), |settings| {
            settings.files.insert(kind, vec![path]);
            Ok(())
        })
        .map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub fn quick_translate_clear_file(app: AppHandle, kind: String) -> Result<QuickConfig, String> {
    check_kind(&kind)?;
    update(&app, |settings| {
        settings.files.remove(&kind);
        Ok(())
    })
}

#[tauri::command]
pub fn quick_translate_options(
    app: AppHandle,
    mut options: QuickOptions,
) -> Result<QuickConfig, String> {
    options.max_phrase = options.max_phrase.clamp(1, 80);
    update(&app, |settings| {
        settings.options = options;
        Ok(())
    })
}

#[tauri::command]
pub async fn quick_translate_entries(
    app: AppHandle,
    kind: String,
    query: String,
) -> Result<Vec<QuickEntry>, String> {
    check_kind(&kind)?;
    if query.len() > 320 {
        return Err("Từ khóa quá dài.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let settings = load(&settings_path(&app)?)?;
        let edits = settings.edits.get(&kind);
        let mut seen = HashSet::new();
        let mut results = Vec::new();
        let query = query.trim();
        for (source, target) in edits.into_iter().flatten() {
            if source.contains(query)
                && let Some(target) = target
            {
                results.push(QuickEntry {
                    source: source.clone(),
                    target: target.clone(),
                });
                if results.len() == 50 {
                    return Ok(results);
                }
            }
        }
        for path in settings.files.get(&kind).into_iter().flatten().rev() {
            let text = read_entries(path).map_err(|err| err.to_string())?;
            for (source, target) in parse_entries(&text) {
                if source.contains(query)
                    && !edits.is_some_and(|edits| edits.contains_key(source))
                    && seen.insert(source.to_owned())
                {
                    results.push(QuickEntry {
                        source: source.to_owned(),
                        target: target.to_owned(),
                    });
                    if results.len() == 50 {
                        return Ok(results);
                    }
                }
            }
        }
        Ok(results)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub fn quick_translate_edit(
    app: AppHandle,
    kind: String,
    source: String,
    target: Option<String>,
) -> Result<QuickConfig, String> {
    check_kind(&kind)?;
    let source = source.trim();
    if source.is_empty()
        || source.chars().count() > 80
        || source.contains(['=', '\n', '\r'])
        || source.starts_with('#')
        || target.as_ref().is_some_and(|text| {
            text.trim().is_empty() || text.len() > 1024 || text.contains(['\n', '\r'])
        })
    {
        return Err("Từ khóa hoặc nghĩa dịch không hợp lệ.".into());
    }
    update(&app, |settings| {
        let edits = settings.edits.entry(kind).or_default();
        if edits.len() >= 4000 && !edits.contains_key(source) {
            return Err("Nhóm này đã có 4.000 chỉnh sửa cá nhân.".into());
        }
        edits.insert(source.into(), target.map(|text| text.trim().to_owned()));
        Ok(())
    })
}

fn dictionary(settings: &Settings) -> Result<QuickDictionary, String> {
    let mut dictionary = QuickDictionary::default();
    let options = &settings.options;
    let keys = if options.names_first {
        ["hanviet", "rules", "phrases", "pronouns", "names"]
    } else {
        ["hanviet", "rules", "names", "pronouns", "phrases"]
    };
    for kind in keys {
        if (kind == "pronouns" && !options.use_pronouns) || (kind == "rules" && !options.use_rules)
        {
            continue;
        }
        let edits = settings.edits.get(kind);
        for path in settings.files.get(kind).into_iter().flatten() {
            let text = read_entries(path).map_err(|err| err.to_string())?;
            for (source, target) in parse_entries(&text) {
                if !edits.is_some_and(|edits| edits.contains_key(source)) {
                    dictionary
                        .add_entry(source, target, options.short, kind == "rules")
                        .map_err(|err| err.to_string())?;
                }
            }
        }
        for (source, target) in edits.into_iter().flatten() {
            if let Some(target) = target {
                dictionary
                    .add_entry(source, target, options.short, kind == "rules")
                    .map_err(|err| err.to_string())?;
            }
        }
    }
    if dictionary.is_empty() {
        return Err("Thêm từ điển QT trong Cài đặt → Đọc truyện.".into());
    }
    Ok(dictionary)
}

#[tauri::command]
pub async fn quick_translate_text(app: AppHandle, text: String) -> Result<String, String> {
    let mut values = quick_translate_batch(app, vec![text]).await?;
    Ok(values.pop().unwrap_or_default())
}

#[tauri::command]
pub async fn quick_translate_batch(
    app: AppHandle,
    values: Vec<String>,
) -> Result<Vec<String>, String> {
    if values.len() > 512 || values.iter().map(String::len).sum::<usize>() > 8 * 1024 * 1024 {
        return Err("Đoạn văn quá dài để dịch một lần.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<QuickTranslation>();
        let (dictionary, max_phrase) = {
            let mut cache = state.0.lock().map_err(|err| err.to_string())?;
            let settings = load(&settings_path(&app)?)?;
            if cache.is_none() {
                *cache = Some(Arc::new(dictionary(&settings)?));
            }
            (
                Arc::clone(cache.as_ref().ok_or("Thiếu từ điển QT.")?),
                settings.options.max_phrase,
            )
        };
        let mut bytes = 0;
        values
            .into_iter()
            .map(|text| {
                let translated = dictionary
                    .translate(&text, max_phrase)
                    .map_err(|err| err.to_string())?;
                bytes += translated.len();
                if bytes > 32 * 1024 * 1024 {
                    return Err("Bản dịch QT vượt quá dung lượng cho phép.".into());
                }
                Ok(translated)
            })
            .collect()
    })
    .await
    .map_err(|err| err.to_string())?
}

#[derive(Deserialize)]
struct HanVietEntry {
    val: String,
}

fn bundled_hanviet() -> &'static std::collections::HashMap<String, HanVietEntry> {
    static ENTRIES: std::sync::OnceLock<std::collections::HashMap<String, HanVietEntry>> =
        std::sync::OnceLock::new();
    ENTRIES.get_or_init(|| {
        serde_json::from_str(include_str!("../../../../translate/zh_to_vi/HanViet.json"))
            .expect("Valid bundled Hán Việt dictionary")
    })
}

fn author_hanviet(name: &str, local: &BTreeMap<String, String>) -> String {
    let mut translated = String::new();
    let mut mapped_previous = false;
    for ch in name.chars() {
        let mut buffer = [0; 4];
        let key: &str = ch.encode_utf8(&mut buffer);
        let reading = local
            .get(key)
            .map(String::as_str)
            .or_else(|| bundled_hanviet().get(key).map(|entry| entry.val.as_str()));
        let reading = reading.and_then(|value| {
            value
                .split('/')
                .map(str::trim)
                .find(|part| !part.is_empty())
        });
        if let Some(reading) = reading {
            if translated.ends_with(char::is_alphanumeric) || mapped_previous {
                translated.push(' ');
            }
            let mut chars = reading.chars();
            if let Some(first) = chars.next() {
                translated.extend(first.to_uppercase());
                translated.push_str(chars.as_str());
            }
            mapped_previous = true;
        } else {
            if mapped_previous && ch.is_alphanumeric() {
                translated.push(' ');
            }
            translated.push(ch);
            mapped_previous = false;
        }
    }
    translated
}

#[tauri::command]
pub async fn quick_translate_authors(
    app: AppHandle,
    names: Vec<String>,
) -> Result<Vec<String>, String> {
    if names.len() > 512 || names.iter().map(String::len).sum::<usize>() > 256 * 1024 {
        return Err("Danh sách tác giả quá dài.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let settings = load(&settings_path(&app)?)?;
        let mut local = BTreeMap::new();
        for path in settings
            .files
            .get("hanviet")
            .into_iter()
            .flatten()
            .filter(|path| path.is_file())
        {
            let text = read_entries(path).map_err(|err| err.to_string())?;
            local.extend(
                parse_entries(&text)
                    .filter(|(source, _)| source.chars().count() == 1)
                    .map(|(source, target)| (source.to_owned(), target.to_owned())),
            );
        }
        for (source, target) in settings.edits.get("hanviet").into_iter().flatten() {
            if let Some(target) = target {
                local.insert(source.clone(), target.clone());
            } else {
                local.remove(source);
            }
        }
        Ok(names
            .iter()
            .map(|name| author_hanviet(name, &local))
            .collect())
    })
    .await
    .map_err(|err| err.to_string())?
}
