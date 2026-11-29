use std::collections::{BTreeMap, HashSet};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use novel_studio_core::translate::quick::{
    PACK_LIMIT, QuickDictionary, QuickPolicy, QuickSelection, WordKind, WordPack, build_pack,
    first_meaning, parse_entries, read_entries,
};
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
    personal_first: bool,
    by_sentence: bool,
    simplify: bool,
    short: bool,
    max_phrase: usize,
    use_pronouns: bool,
    use_rules: bool,
}

impl Default for QuickOptions {
    fn default() -> Self {
        Self {
            names_first: true,
            personal_first: true,
            by_sentence: false,
            simplify: true,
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
    hidden_entries_restored: bool,
    disabled_defaults: HashSet<String>,
    packs: BTreeMap<String, String>,
    counts: BTreeMap<String, usize>,
    edits: BTreeMap<String, BTreeMap<String, Option<String>>>,
    book_edits: BTreeMap<String, BTreeMap<String, BTreeMap<String, String>>>,
}

#[derive(Serialize)]
pub struct QuickConfig {
    available_defaults: Vec<&'static str>,
    using_defaults: Vec<String>,
    files: BTreeMap<String, Vec<PathBuf>>,
    counts: BTreeMap<String, usize>,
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

fn pack_path(config: &Path, id: &str) -> Result<PathBuf, String> {
    if id.len() != 64 || !id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("Tệp từ điển QT đã xử lý không hợp lệ.".into());
    }
    Ok(config
        .with_file_name("quick-dictionaries")
        .join(format!("{id}.qtd")))
}

fn bundled_bytes(kind: &str) -> &'static [u8] {
    match kind {
        "hanviet" => include_bytes!(concat!(env!("OUT_DIR"), "/hanviet.qtd")),
        "phrases" => include_bytes!(concat!(env!("OUT_DIR"), "/phrases.qtd")),
        "pronouns" => include_bytes!(concat!(env!("OUT_DIR"), "/pronouns.qtd")),
        "rules" => include_bytes!(concat!(env!("OUT_DIR"), "/rules.qtd")),
        _ => &[],
    }
}

fn uses_default(settings: &Settings, kind: &str) -> bool {
    !bundled_bytes(kind).is_empty()
        && !settings.packs.contains_key(kind)
        && !settings.disabled_defaults.contains(kind)
}

fn read_pack(config: &Path, settings: &Settings, kind: &str) -> Result<WordPack, String> {
    let Some(id) = settings.packs.get(kind) else {
        return if uses_default(settings, kind) {
            WordPack::decode(bundled_bytes(kind)).map_err(|err| err.to_string())
        } else {
            Ok(WordPack::default())
        };
    };
    let path = pack_path(config, id)?;
    let meta = std::fs::metadata(&path).map_err(|err| err.to_string())?;
    if meta.len() > PACK_LIMIT as u64 + 9 {
        return Err("Tệp từ điển QT quá lớn.".into());
    }
    let bytes = std::fs::read(path).map_err(|err| err.to_string())?;
    if novel_studio_core::vbook::package::content_key(&bytes) != *id {
        return Err("Tệp từ điển QT không còn nguyên vẹn.".into());
    }
    WordPack::decode(&bytes).map_err(|err| err.to_string())
}

fn store_pack(config: &Path, pack: &WordPack) -> Result<String, String> {
    let bytes = pack.encode();
    let id = novel_studio_core::vbook::package::content_key(&bytes);
    let path = pack_path(config, &id)?;
    if !path.is_file() {
        let parent = path.parent().ok_or("Thiếu thư mục QT.")?;
        std::fs::create_dir_all(parent).map_err(|err| err.to_string())?;
        let mut temp = tempfile::NamedTempFile::new_in(parent).map_err(|err| err.to_string())?;
        temp.write_all(&bytes).map_err(|err| err.to_string())?;
        temp.as_file().sync_all().map_err(|err| err.to_string())?;
        temp.persist(path).map_err(|err| err.to_string())?;
    }
    Ok(id)
}

fn recount(settings: &mut Settings, kind: &str, pack: &WordPack) {
    let mut count = pack.count();
    if let Some(edits) = settings.edits.get(kind) {
        let present: HashSet<_> = pack
            .entries()
            .filter_map(|(word, _)| edits.contains_key(word).then_some(word))
            .collect();
        for (word, edit) in edits {
            if present.contains(word.as_str()) && edit.is_none() {
                count = count.saturating_sub(1);
            }
            if !present.contains(word.as_str()) && edit.is_some() {
                count += 1;
            }
        }
    }
    settings.counts.insert(kind.to_owned(), count);
}

fn save_settings(path: &Path, settings: &Settings) -> Result<(), String> {
    std::fs::create_dir_all(path.parent().ok_or("Thiếu thư mục dữ liệu.")?)
        .map_err(|err| err.to_string())?;
    crate::app_storage::write_json(path, settings).map_err(|err| err.to_string())
}

pub(crate) fn purge_book(app: &AppHandle, book: &str) -> Result<(), String> {
    let state = app.state::<QuickTranslation>();
    let _guard = state.0.lock().map_err(|err| err.to_string())?;
    let path = settings_path(app)?;
    let mut settings = load(&path)?;
    if settings.book_edits.remove(book).is_some() {
        save_settings(&path, &settings)?;
    }
    Ok(())
}

fn restore_hidden_entries(
    path: &Path,
    settings: &Settings,
    kind: &str,
) -> Result<Option<WordPack>, String> {
    let mut hidden = HashSet::new();
    let mut complete = true;
    for file in settings.files.get(kind).into_iter().flatten() {
        // Recovery is best effort when an original TXT has since been moved or changed.
        let Ok(text) = read_entries(file) else {
            complete = false;
            continue;
        };
        for (word, value) in parse_entries(&text) {
            if value.is_empty() {
                hidden.insert(word.to_owned());
            } else {
                hidden.remove(word);
            }
        }
    }
    if hidden.is_empty() {
        return Ok(None);
    }
    let previous = read_pack(path, settings, kind)?;
    for (word, value) in previous.entries() {
        if !complete || value.is_empty() {
            hidden.remove(word);
        }
    }
    if hidden.is_empty() {
        return Ok(None);
    }
    let mut words: BTreeMap<_, _> = previous.entries().collect();
    words.extend(hidden.iter().map(|word| (word.as_str(), "")));
    WordPack::build(words)
        .map(Some)
        .map_err(|err| err.to_string())
}

fn prepared_settings(path: &Path) -> Result<Settings, String> {
    let mut settings = load(path)?;
    let previous = settings.packs.clone();
    let mut changed = !settings.hidden_entries_restored && path.is_file();
    for kind in KINDS {
        if settings.packs.contains_key(kind) {
            if !settings.hidden_entries_restored
                && kind != "rules"
                && let Some(pack) = restore_hidden_entries(path, &settings, kind)?
            {
                settings
                    .packs
                    .insert(kind.to_owned(), store_pack(path, &pack)?);
                recount(&mut settings, kind, &pack);
                changed = true;
            }
            continue;
        }
        let paths = settings.files.get(kind).into_iter().flatten();
        let mut pack = WordPack::default();
        for file in paths.filter(|path| path.is_file()) {
            let text = read_entries(file).map_err(|err| err.to_string())?;
            pack = build_pack(&pack, [text.as_str()]).map_err(|err| err.to_string())?;
        }
        if pack.count() > 0 {
            settings
                .packs
                .insert(kind.to_owned(), store_pack(path, &pack)?);
            recount(&mut settings, kind, &pack);
            changed = true;
        } else if uses_default(&settings, kind) {
            if settings
                .edits
                .get(kind)
                .is_some_and(|edits| !edits.is_empty())
            {
                if !settings.counts.get(kind).is_some_and(|count| *count > 0) {
                    let bundled = read_pack(path, &settings, kind)?;
                    recount(&mut settings, kind, &bundled);
                    changed = true;
                }
            } else {
                settings.counts.insert(kind.to_owned(), default_count(kind));
            }
        } else if settings.edits.contains_key(kind) && !settings.counts.contains_key(kind) {
            recount(&mut settings, kind, &pack);
            changed = true;
        }
    }
    settings.hidden_entries_restored = true;
    if changed {
        save_settings(path, &settings)?;
        remove_unused_packs(path, &previous, &settings.packs);
    }
    Ok(settings)
}

fn remove_unused_packs(
    path: &Path,
    previous: &BTreeMap<String, String>,
    current: &BTreeMap<String, String>,
) {
    for id in previous
        .values()
        .filter(|id| !current.values().any(|entry| entry == *id))
    {
        if let Ok(path) = pack_path(path, id) {
            let _ = std::fs::remove_file(path);
        }
    }
}

fn default_count(kind: &str) -> usize {
    bundled_bytes(kind)
        .get(5..9)
        .and_then(|data| data.try_into().ok())
        .map_or(0, |data| u32::from_le_bytes(data) as usize)
}

impl From<Settings> for QuickConfig {
    fn from(settings: Settings) -> Self {
        Self {
            available_defaults: KINDS
                .into_iter()
                .filter(|kind| default_count(kind) > 0)
                .collect(),
            using_defaults: KINDS
                .into_iter()
                .filter(|kind| uses_default(&settings, kind))
                .map(String::from)
                .collect(),
            files: settings.files,
            counts: settings.counts,
            options: settings.options,
        }
    }
}

fn update(
    app: &AppHandle,
    invalidate_base: bool,
    change: impl FnOnce(&Path, &mut Settings) -> Result<(), String>,
) -> Result<QuickConfig, String> {
    let state = app.state::<QuickTranslation>();
    let mut cache = state.0.lock().map_err(|err| err.to_string())?;
    let path = settings_path(app)?;
    let mut settings = prepared_settings(&path)?;
    let previous = settings.packs.clone();
    change(&path, &mut settings)?;
    save_settings(&path, &settings)?;
    remove_unused_packs(&path, &previous, &settings.packs);
    if invalidate_base {
        *cache = None;
    }
    Ok(settings.into())
}

fn check_kind(kind: &str) -> Result<(), String> {
    if KINDS.contains(&kind) {
        Ok(())
    } else {
        Err("Nhóm từ điển không hợp lệ.".into())
    }
}

#[tauri::command]
pub async fn quick_translate_config(app: AppHandle) -> Result<QuickConfig, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<QuickTranslation>();
        let _guard = state.0.lock().map_err(|err| err.to_string())?;
        Ok(prepared_settings(&settings_path(&app)?)?.into())
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn choose_quick_translate_file(
    window: Window,
    kind: String,
    merge: Option<bool>,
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
        let text = read_entries(&path).map_err(|err| err.to_string())?;
        if parse_entries(&text).next().is_none() {
            return Err("Tệp chưa có dòng từ khóa = nghĩa.".into());
        }
        update(window.app_handle(), true, |config, settings| {
            let previous = if merge == Some(true) {
                read_pack(config, settings, &kind)?
            } else {
                WordPack::default()
            };
            let pack = build_pack(&previous, [text.as_str()]).map_err(|err| err.to_string())?;
            drop(previous);
            drop(text);
            let files = settings.files.entry(kind.clone()).or_default();
            if merge != Some(true) {
                files.clear();
            }
            files.retain(|file| file != &path);
            files.push(path);
            settings
                .packs
                .insert(kind.clone(), store_pack(config, &pack)?);
            recount(settings, &kind, &pack);
            Ok(())
        })
        .map(Some)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn quick_translate_clear_file(
    app: AppHandle,
    kind: String,
) -> Result<QuickConfig, String> {
    check_kind(&kind)?;
    tauri::async_runtime::spawn_blocking(move || {
        update(&app, true, |_, settings| {
            settings.files.remove(&kind);
            settings.packs.remove(&kind);
            settings.edits.remove(&kind);
            settings.disabled_defaults.insert(kind.clone());
            recount(settings, &kind, &WordPack::default());
            Ok(())
        })
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn quick_translate_restore_default(
    app: AppHandle,
    kind: String,
) -> Result<QuickConfig, String> {
    check_kind(&kind)?;
    if default_count(&kind) == 0 {
        return Err("Bản này chưa có từ điển mặc định cho nhóm đó.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        update(&app, true, |_, settings| {
            settings.files.remove(&kind);
            settings.packs.remove(&kind);
            settings.edits.remove(&kind);
            settings.disabled_defaults.remove(&kind);
            settings.counts.insert(kind.clone(), default_count(&kind));
            Ok(())
        })
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn quick_translate_export(window: Window, kind: String) -> Result<bool, String> {
    check_kind(&kind)?;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = window
            .dialog()
            .file()
            .set_parent(&window)
            .set_title("Xuất từ điển QT")
            .set_file_name(format!("{kind}.txt"))
            .add_filter("Tệp TXT", &["txt"])
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let destination = file.into_path().map_err(|err| err.to_string())?;
        let path = settings_path(window.app_handle())?;
        let state = window.state::<QuickTranslation>();
        let _guard = state.0.lock().map_err(|err| err.to_string())?;
        let settings = prepared_settings(&path)?;
        let pack = read_pack(&path, &settings, &kind)?;
        let edits = settings.edits.get(&kind);
        let mut file =
            tempfile::NamedTempFile::new_in(destination.parent().ok_or("Thiếu thư mục xuất.")?)
                .map_err(|err| err.to_string())?;
        {
            let mut writer = std::io::BufWriter::new(file.as_file_mut());
            for (source, target) in
                pack.entries()
                    .filter(|(word, _)| !edits.is_some_and(|map| map.contains_key(*word)))
                    .chain(
                        edits.into_iter().flatten().filter_map(|(source, target)| {
                            Some((source.as_str(), target.as_deref()?))
                        }),
                    )
            {
                writeln!(writer, "{source}={target}").map_err(|err| err.to_string())?;
            }
            writer.flush().map_err(|err| err.to_string())?;
        }
        file.persist(destination).map_err(|err| err.to_string())?;
        Ok(true)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn quick_translate_options(
    app: AppHandle,
    mut options: QuickOptions,
) -> Result<QuickConfig, String> {
    options.max_phrase = options.max_phrase.clamp(1, 80);
    tauri::async_runtime::spawn_blocking(move || {
        update(&app, true, |_, settings| {
            settings.options = options;
            Ok(())
        })
    })
    .await
    .map_err(|err| err.to_string())?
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
        let state = app.state::<QuickTranslation>();
        let _guard = state.0.lock().map_err(|err| err.to_string())?;
        let path = settings_path(&app)?;
        let settings = prepared_settings(&path)?;
        let edits = settings.edits.get(&kind);
        let needle = query.trim().to_lowercase();
        let matches = |word: &str, value: &str| {
            needle.is_empty()
                || word.to_lowercase().contains(&needle)
                || value.to_lowercase().contains(&needle)
        };
        let mut results = Vec::new();
        for (source, target) in edits.into_iter().flatten() {
            if let Some(target) = target
                && matches(source, target)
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
        for (source, target) in read_pack(&path, &settings, &kind)?.entries() {
            if matches(source, target) && !edits.is_some_and(|edits| edits.contains_key(source)) {
                results.push(QuickEntry {
                    source: source.to_owned(),
                    target: target.to_owned(),
                });
                if results.len() == 50 {
                    return Ok(results);
                }
            }
        }
        Ok(results)
    })
    .await
    .map_err(|err| err.to_string())?
}

#[tauri::command]
pub async fn quick_translate_edit(
    app: AppHandle,
    kind: String,
    source: String,
    target: Option<String>,
    book: Option<String>,
) -> Result<QuickConfig, String> {
    check_kind(&kind)?;
    let source = source.trim().to_owned();
    if source.is_empty()
        || source.chars().count() > 80
        || source.contains(['=', '\n', '\r'])
        || source.starts_with('#')
        || target.as_ref().is_some_and(|text| {
            (kind == "rules" && text.trim().is_empty())
                || text.len() > 1024
                || text.contains(['\n', '\r'])
        })
    {
        return Err("Từ khóa hoặc nghĩa dịch không hợp lệ.".into());
    }
    if book
        .as_ref()
        .is_some_and(|book| book.trim().is_empty() || book.len() > 1800)
    {
        return Err("Truyện không hợp lệ.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        update(&app, book.is_none(), |path, settings| {
            if let Some(book) = book {
                if settings.book_edits.len() >= 500 && !settings.book_edits.contains_key(&book) {
                    return Err("Đã dùng từ điển riêng cho 500 truyện.".into());
                }
                let entries = settings.book_edits.entry(book.clone()).or_default();
                let words = entries.entry(kind.clone()).or_default();
                if let Some(target) = target {
                    if words.len() >= 400 && !words.contains_key(&source) {
                        return Err("Nhóm này đã có 400 mục riêng cho truyện.".into());
                    }
                    words.insert(source, target.trim().to_owned());
                } else {
                    words.remove(&source);
                }
                if words.is_empty() {
                    entries.remove(&kind);
                }
                if entries.is_empty() {
                    settings.book_edits.remove(&book);
                }
                return Ok(());
            }
            let edits = settings.edits.entry(kind.clone()).or_default();
            if edits.len() >= 4000 && !edits.contains_key(&source) {
                return Err("Nhóm này đã có 4.000 chỉnh sửa cá nhân.".into());
            }
            edits.insert(source, target.map(|text| text.trim().to_owned()));
            let pack = read_pack(path, settings, &kind)?;
            recount(settings, &kind, &pack);
            Ok(())
        })
    })
    .await
    .map_err(|err| err.to_string())?
}

fn word_kind(kind: &str) -> WordKind {
    match kind {
        "names" => WordKind::Name,
        "phrases" => WordKind::Phrase,
        "pronouns" => WordKind::Pronoun,
        "hanviet" => WordKind::HanViet,
        "rules" => WordKind::Rule,
        _ => unreachable!(),
    }
}

fn dictionary(path: &Path, settings: &Settings) -> Result<QuickDictionary, String> {
    let mut dictionary = QuickDictionary::default();
    let options = &settings.options;
    for kind in KINDS {
        if (kind == "pronouns" && !options.use_pronouns) || (kind == "rules" && !options.use_rules)
        {
            continue;
        }
        let edits = settings.edits.get(kind);
        let category = word_kind(kind);
        for (source, target) in read_pack(path, settings, kind)?.entries() {
            if !edits.is_some_and(|edits| edits.contains_key(source)) {
                dictionary
                    .add_entry(category, source, target, options.short, options.simplify)
                    .map_err(|err| err.to_string())?;
            }
        }
        for (source, target) in edits.into_iter().flatten() {
            if let Some(target) = target {
                dictionary
                    .add_entry(category, source, target, options.short, options.simplify)
                    .map_err(|err| err.to_string())?;
            }
        }
    }
    if options.use_rules && !dictionary.is_empty() {
        dictionary
            .add_builtin_rules()
            .map_err(|err| err.to_string())?;
    }
    Ok(dictionary)
}
fn quick_context(
    app: &AppHandle,
    book: Option<&str>,
) -> Result<(Arc<QuickDictionary>, QuickPolicy, QuickDictionary), String> {
    let state = app.state::<QuickTranslation>();
    let mut cache = state.0.lock().map_err(|err| err.to_string())?;
    let path = settings_path(app)?;
    let settings = prepared_settings(&path)?;
    if cache.is_none() {
        *cache = Some(Arc::new(dictionary(&path, &settings)?));
    }
    let options = &settings.options;
    let mut overlay = QuickDictionary::default();
    if let Some(entries) = book.and_then(|key| settings.book_edits.get(key)) {
        for kind in KINDS {
            if (kind == "rules" && !options.use_rules)
                || (kind == "pronouns" && !options.use_pronouns)
            {
                continue;
            }
            for (word, value) in entries.get(kind).into_iter().flatten() {
                overlay
                    .add_entry(
                        word_kind(kind),
                        word,
                        value,
                        options.short,
                        options.simplify,
                    )
                    .map_err(|err| err.to_string())?;
            }
        }
    }
    let base = Arc::clone(cache.as_ref().ok_or("Thiếu từ điển QT.")?);
    if base.is_empty() && overlay.is_empty() {
        return Err("Thêm từ điển QT trong Cài đặt → Đọc truyện.".into());
    }
    if base.is_empty() && options.use_rules {
        overlay.add_builtin_rules().map_err(|err| err.to_string())?;
    }
    let policy = QuickPolicy {
        names_first: options.names_first,
        personal_first: options.personal_first,
        by_sentence: options.by_sentence,
        simplify: options.simplify,
        use_rules: options.use_rules,
        han_viet_only: false,
        max_phrase: options.max_phrase,
    };
    Ok((base, policy, overlay))
}

#[tauri::command]
pub async fn quick_selection_match(
    app: AppHandle,
    paragraph: String,
    displayed: String,
    start: usize,
    end: usize,
    book: String,
) -> Result<Option<QuickSelection>, String> {
    if paragraph.len() > 256 * 1024 || displayed.len() > 512 * 1024 || end <= start {
        return Ok(None);
    }
    tauri::async_runtime::spawn_blocking(move || {
        let (base, policy, overlay) = quick_context(&app, Some(&book))?;
        base.selection_match(
            &paragraph,
            &displayed,
            start..end,
            policy,
            (!overlay.is_empty()).then_some(&overlay),
        )
        .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn quick_term_meanings(
    app: AppHandle,
    term: String,
    book: Option<String>,
) -> Result<Vec<String>, String> {
    let term = term.trim().to_owned();
    if term.is_empty() || term.chars().count() > 80 {
        return Ok(Vec::new());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let (base, policy, overlay) = quick_context(&app, book.as_deref())?;
        let scoped = (!overlay.is_empty()).then_some(&overlay);
        let preferred = base.translate_scoped(&term, policy, scoped).map_err(|error| error.to_string())?;
        let mut values = base.meanings(&term, policy, scoped);
        values.retain(|value| value != &preferred);
        values.insert(0, preferred);
        Ok(values)
    })
    .await
    .map_err(|error| error.to_string())?
}

pub(crate) fn runner_translate(
    app: &AppHandle, book: Option<&str>, args: &serde_json::Value,
) -> Result<serde_json::Value, novel_studio_core::CoreError> {
    let Some(text) = args["text"].as_str().filter(|s| s.len() <= 256 * 1024) else {
        return Ok(serde_json::Value::Null);
    };
    if text.is_empty() {
        return Ok(serde_json::json!({"translateText": ""}));
    }
    let extras = &args["extras"];
    let (dictionary, mut policy, overlay) = quick_context(app, book)?;
    let person = extras["person_name"] == true;
    // Immersive Translate uses ner:true to match names from the QT dictionary.
    let legacy_ner = extras["ner"] == true && args["to"] == "hv";
    let name_lookup = legacy_ner || extras["ner"].as_i64() == Some(0);
    if extras["convert_simplified"] == true && !legacy_ner {
        let converted = if policy.simplify {
            novel_studio_core::translate::quick::simplified_chinese(text)
        } else {
            text.to_owned()
        };
        return Ok(serde_json::json!({"translateText": converted}));
    }
    if extras["convert_simplified"] == false {
        policy.simplify = false;
    }
    if extras.get("ner").is_some() && !name_lookup {
        return Ok(serde_json::Value::Null);
    }
    if name_lookup {
        policy.names_first = true;
    }
    policy.han_viet_only = person || (!name_lookup && args["to"] == "hv");
    if extras["chapter_name"] == true {
        policy.by_sentence = false;
    }
    let first = extras["first_capitalize"].as_bool()
        .unwrap_or(extras["chapter_name"] == true || extras["first_line_chapter_name"] == true);
    let (translated, segments) = dictionary.translate_with_segments(
        text, policy, (!overlay.is_empty()).then_some(&overlay), first, person,
    )?;
    Ok(serde_json::json!({"translateText": translated, "translated": translated, "segments": segments}))
}

pub(crate) fn runner_dictionary(
    app: &AppHandle, book: Option<&str>, name: &str, args: &serde_json::Value,
) -> Result<serde_json::Value, novel_studio_core::CoreError> {
    if name == "qt_translate" {
        return runner_translate(app, book, &serde_json::json!({
            "text": args["text"], "to": args["to"], "extras": args
        }));
    }
    let kind = match name {
        "get_qt_names" => "names",
        "get_qt_viet_phrases" => "phrases",
        _ => return Ok(serde_json::json!({"error":"tool_unavailable"})),
    };
    let settings = prepared_settings(&settings_path(app)?)?;
    let query = args["query"].as_str().or_else(|| args["keyword"].as_str()).unwrap_or_default();
    let offset = args["offset"].as_u64().unwrap_or(0).min(100_000) as usize;
    let limit = args["limit"].as_u64().unwrap_or(50).clamp(1, 100) as usize;
    let rows = book.and_then(|key| settings.book_edits.get(key)).and_then(|entry| entry.get(kind));
    let mut matches = rows.into_iter().flat_map(|entries| entries.iter())
        .filter(|(word, trans)| word.contains(query) || trans.contains(query)).skip(offset);
    let items: Vec<_> = matches.by_ref().take(limit).map(|(word, trans)| serde_json::json!({"word":word,"trans":trans})).collect();
    let next = matches.next().map(|_| offset + items.len());
    let entries: std::collections::BTreeMap<_, _> = items.iter()
        .filter_map(|item| Some((item["word"].as_str()?, item["trans"].as_str()?)))
        .collect();
    let mut response = serde_json::json!({"items":items,"next_offset":next});
    response[kind] = serde_json::to_value(entries)?;
    Ok(response)
}

pub(crate) struct QuickExportContext {
    dictionary: Arc<QuickDictionary>,
    policy: QuickPolicy,
    overlay: QuickDictionary,
}

impl QuickExportContext {
    pub(crate) fn load(app: &AppHandle, book: &str, han_viet: bool) -> Result<Self, String> {
        let (dictionary, mut policy, overlay) = quick_context(app, Some(book))?;
        policy.han_viet_only = han_viet;
        Ok(Self { dictionary, policy, overlay })
    }

    pub(crate) fn translate(&self, text: &str) -> Result<String, String> {
        if text.len() > 8 * 1024 * 1024 {
            return Err("Đoạn văn quá dài để dịch một lần.".into());
        }
        let result = self.dictionary
            .translate_scoped(text, self.policy, (!self.overlay.is_empty()).then_some(&self.overlay))
            .map_err(|err| err.to_string())?;
        if result.len() > 32 * 1024 * 1024 {
            return Err("Bản dịch QT vượt quá dung lượng cho phép.".into());
        }
        Ok(result)
    }
}

#[tauri::command]
pub async fn quick_translate_text(
    app: AppHandle,
    text: String,
    book: Option<String>,
) -> Result<String, String> {
    let mut values = quick_translate_batch(app, vec![text], book, None).await?;
    Ok(values.pop().unwrap_or_default())
}

#[tauri::command]
pub async fn quick_translate_batch(
    app: AppHandle,
    values: Vec<String>,
    book: Option<String>,
    han_viet: Option<String>,
) -> Result<Vec<String>, String> {
    if values.len() > 512 || values.iter().map(String::len).sum::<usize>() > 8 * 1024 * 1024 {
        return Err("Đoạn văn quá dài để dịch một lần.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let (dictionary, policy, overlay) = if han_viet.as_deref() == Some("dichngay") {
            static DICTIONARY: std::sync::OnceLock<Result<Arc<QuickDictionary>, String>> =
                std::sync::OnceLock::new();
            let dictionary = DICTIONARY
                .get_or_init(|| {
                    let mut dictionary = QuickDictionary::default();
                    for (source, target) in crate::translate_commands::dich_ngay_readings() {
                        if !source.is_empty() {
                            dictionary
                                .add_entry(WordKind::HanViet, source, target, true, false)
                                .map_err(|err| err.to_string())?;
                        }
                    }
                    Ok(Arc::new(dictionary))
                })
                .as_ref()
                .map_err(Clone::clone)?;
            (
                Arc::clone(dictionary),
                QuickPolicy { han_viet_only: true, ..QuickPolicy::default() },
                QuickDictionary::default(),
            )
        } else {
            let (dictionary, mut policy, overlay) = quick_context(&app, book.as_deref())?;
            policy.han_viet_only = han_viet.as_deref() == Some("qt");
            (dictionary, policy, overlay)
        };
        let mut bytes = 0;
        values
            .into_iter()
            .map(|text| {
                let translated = dictionary
                    .translate_scoped(&text, policy, (!overlay.is_empty()).then_some(&overlay))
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
        if let Some(reading) = reading.map(first_meaning) {
            if reading.is_empty() {
                continue;
            }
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
        let state = app.state::<QuickTranslation>();
        let _guard = state.0.lock().map_err(|err| err.to_string())?;
        let path = settings_path(&app)?;
        let settings = prepared_settings(&path)?;
        let mut local: BTreeMap<_, _> = read_pack(&path, &settings, "hanviet")?
            .entries()
            .filter(|(source, _)| source.chars().count() == 1)
            .map(|(source, target)| (source.to_owned(), target.to_owned()))
            .collect();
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
