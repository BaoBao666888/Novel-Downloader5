use super::discovery::{
    ItemAction, ListSource, PressListMeta, list_source, list_sources, parse_items,
};
use std::collections::BTreeMap;
use std::env;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use super::browser_bridge::VBookBrowserScope;
use crate::CoreError;
use crate::vbook::catalog::resolve_relative_url;
use crate::vbook::model::{ExtensionType, InstalledExtension};
use crate::vbook::package::encode_base64;
use crate::vbook::store::VBookExtensionStore;

pub const ENV_JAVA_BIN: &str = "NOVEL_STUDIO_JAVA_BIN";
pub const ENV_VBOOK_RUNNER_JAR: &str = "NOVEL_STUDIO_VBOOK_RUNNER_JAR";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookSearchItem {
    pub name: String,
    pub link: String,
    pub cover: String,
    pub description: String,
    pub host: String,
    pub item_type: String,
    #[serde(default)]
    pub tag: String,
    #[serde(default)]
    pub action: Option<ItemAction>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub press: Option<PressListMeta>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookSearchPage {
    pub items: Vec<VBookSearchItem>,
    pub next: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookDetail {
    pub name: String,
    pub cover: String,
    pub host: String,
    pub author: String,
    #[serde(default)]
    pub language: String,
    pub description: String,
    pub detail_html: String,
    pub detail_text: String,
    pub ongoing: Option<bool>,
    pub genres: Vec<String>,
    #[serde(default)]
    pub genre_sources: Vec<ListSource>,
    #[serde(default)]
    pub suggestions: Vec<ListSource>,
    #[serde(default)]
    pub reviews: Vec<ListSource>,
    #[serde(default)]
    pub comments: Vec<ListSource>,
    pub detail_type: String,
    pub format: String,
    pub url: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookTocItem {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub words: Option<u32>,
    pub name: String,
    #[serde(default)]
    pub description: String,
    pub url: String,
    pub host: String,
    pub pay: bool,
    pub item_type: String,
    pub index: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookMediaImage {
    pub url: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
    #[serde(default)]
    pub fallback: Vec<String>,
    #[serde(default)]
    pub referrer_policy: String,
    #[serde(default)]
    pub script: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct VBookTrackEntry {
    pub title: String,
    pub data: String,
    pub quality: String,
    pub track_type: String,
    #[serde(default)]
    pub subtitles: Vec<Value>,
    pub raw: Value,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum VBookChapterContent {
    Novel {
        html: String,
        text: String,
        title: String,
    },
    Comic {
        images: Vec<VBookMediaImage>,
    },
    MediaTracks {
        media_kind: String,
        tracks: Vec<VBookTrackEntry>,
    },
    Raw {
        data: Value,
    },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct VBookResolvedTrack {
    pub data: String,
    pub title: String,
    pub track_type: String,
    pub mime_type: String,
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
    #[serde(default)]
    pub subtitles: Vec<Value>,
    #[serde(default)]
    pub audios: Vec<Value>,
    #[serde(default)]
    pub lyrics: Vec<Value>,
    #[serde(default)]
    pub time_skip: Vec<Value>,
    pub raw: Value,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookTtsVoice {
    pub id: String,
    pub name: String,
    pub language: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookTtsAudio {
    pub base64_data: String,
    pub mime_type: String,
    pub byte_len: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookTranslateOption {
    pub id: String,
    pub name: String,
    pub direction: String,
    pub description: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookTranslateMeta {
    pub languages: Vec<VBookTranslateOption>,
    pub models: Vec<VBookTranslateOption>,
    pub styles: Vec<VBookTranslateOption>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct VBookTranslateResult {
    pub text: String,
    #[serde(default)]
    pub segments: Vec<Value>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookAiReply {
    pub text: String,
    pub model: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct VBookChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RunnerStatus {
    pub ready: bool,
    pub mock_mode: bool,
    #[serde(default)]
    pub browser_bridge_ready: bool,
    pub java_path: Option<String>,
    pub jar_path: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct RunnerRuntimeConfig {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_java_path: Option<String>,
    #[serde(default)]
    pub prefer_rust: bool,
}

pub const RUNTIME_CONFIG_FILENAME: &str = "runtime-config.json";

pub fn load_runtime_config(dir: &Path) -> Result<RunnerRuntimeConfig, CoreError> {
    let path = dir.join(RUNTIME_CONFIG_FILENAME);
    match std::fs::read_to_string(&path) {
        Ok(raw) => Ok(serde_json::from_str(&raw)?),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            Ok(RunnerRuntimeConfig::default())
        }
        Err(err) => Err(err.into()),
    }
}

pub fn save_runtime_config(
    dir: &Path,
    config: &RunnerRuntimeConfig,
) -> Result<RunnerRuntimeConfig, CoreError> {
    std::fs::create_dir_all(dir)?;
    let normalized = RunnerRuntimeConfig {
        prefer_rust: config.prefer_rust,
        custom_java_path: config
            .custom_java_path
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(ToOwned::to_owned),
    };
    let mut tmp = tempfile::NamedTempFile::new_in(dir)?;
    serde_json::to_writer_pretty(&mut tmp, &normalized)?;
    std::io::Write::flush(&mut tmp)?;
    tmp.as_file().sync_all()?;
    tmp.persist(dir.join(RUNTIME_CONFIG_FILENAME))?;
    Ok(normalized)
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RunnerExecConfig {
    pub storage_path: String,
    #[serde(skip)]
    pub source_url: String,
    pub plugin_config: BTreeMap<String, Value>,
    #[serde(default)]
    pub dynamic_config: BTreeMap<String, Value>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub browser_bridge_url: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub browser_bridge_token: String,
}

pub trait VBookScriptExecutor {
    fn run_script(
        &mut self,
        plugin_dir: &Path,
        script_key: &str,
        args: &[Value],
        config: &RunnerExecConfig,
    ) -> Result<Value, CoreError>;
}

pub struct SourceWebContext {
    pub origin: String,
    pub cookie: String,
    pub user_agent: Option<String>,
}

type SourceWebProvider = Arc<dyn Fn(&Path, &str) -> Option<SourceWebContext> + Send + Sync>;

#[derive(Default, Clone)]
struct ProcessWebContext {
    source_web: Option<SourceWebProvider>,
    browser_bridge_url: Option<String>,
    browser_bridge_token: Option<String>,
}

impl ProcessWebContext {
    fn merge(&self, config: &RunnerExecConfig) -> RunnerExecConfig {
        let mut merged = config.clone();
        if merged.browser_bridge_url.is_empty()
            && let Some(url) = &self.browser_bridge_url
        {
            merged.browser_bridge_url = url.clone();
        }
        if merged.browser_bridge_token.is_empty()
            && let Some(token) = &self.browser_bridge_token
        {
            merged.browser_bridge_token = token.clone();
        }
        merged
    }

    fn request(
        &self,
        plugin: &str,
        script: &str,
        args: &[Value],
        config: &RunnerExecConfig,
        scope: Option<&VBookBrowserScope>,
    ) -> Result<Value, CoreError> {
        let mut request_config = serde_json::to_value(config)?;
        if let Some(scope) = scope {
            request_config["browser_api_v2"] = json!(true);
            if scope.bind_source(&config.source_url)? {
                request_config["source_cookie_bridge"] = json!(true);
            }
        }
        if let Some(provider) = &self.source_web
            && let Some(context) = provider(Path::new(&config.storage_path), &config.source_url)
        {
            if !context.cookie.is_empty() {
                request_config["scoped_cookie_origin"] = json!(context.origin);
                request_config["scoped_cookie"] = json!(context.cookie);
            }
            if let Some(agent) = context.user_agent {
                request_config["default_user_agent"] = json!(agent);
            }
        }
        Ok(json!({
            "plugin": plugin,
            "script": script,
            "args": args,
            "config": request_config,
        }))
    }
}

#[derive(Default, Clone)]
pub struct JavaVBookRunnerExecutor {
    custom_java_path: Option<PathBuf>,
    local_runner_dir: Option<PathBuf>,
    web: ProcessWebContext,
}

pub enum VBookChatEvent {
    Token(String),
    Status(Value),
}

type ChatEventHandler = dyn Fn(VBookChatEvent) + Send + Sync;

type ScriptQuickTranslate = dyn Fn(&Value) -> Result<Value, CoreError> + Send + Sync;

pub struct SidecarVBookRunnerExecutor {
    binary: Option<PathBuf>,
    chat_events: Option<Box<ChatEventHandler>>,
    ai_tools: Option<Arc<super::ai_tools::AiToolSet>>,
    quick_translate: Option<Arc<ScriptQuickTranslate>>,
    cancelled: Option<Arc<AtomicBool>>,
    web: ProcessWebContext,
    open_browser_scope: Box<dyn Fn() -> Result<Option<VBookBrowserScope>, CoreError> + Send + Sync>,
}

impl JavaVBookRunnerExecutor {
    pub fn discover() -> Self {
        Self::with_runtime(None, None, None)
    }

    pub fn with_custom_java(custom_java: Option<PathBuf>) -> Self {
        Self::with_runtime(custom_java, None, None)
    }

    pub fn with_runtime(
        custom_java: Option<PathBuf>,
        browser_bridge_url: Option<String>,
        browser_bridge_token: Option<String>,
    ) -> Self {
        Self {
            custom_java_path: custom_java,
            local_runner_dir: None,
            web: ProcessWebContext {
                source_web: None,
                browser_bridge_url: browser_bridge_url
                    .map(|s| s.trim().to_owned())
                    .filter(|s| !s.is_empty()),
                browser_bridge_token: browser_bridge_token
                    .map(|s| s.trim().to_owned())
                    .filter(|s| !s.is_empty()),
            },
        }
    }

    pub fn probe_status() -> RunnerStatus {
        Self::probe_status_with_runtime(None, false)
    }

    pub fn probe_status_with_java(custom_java: Option<&Path>) -> RunnerStatus {
        Self::probe_status_with_runtime(custom_java, false)
    }

    pub fn probe_status_with_runtime(
        custom_java: Option<&Path>,
        browser_bridge_ready: bool,
    ) -> RunnerStatus {
        Self::with_custom_java(custom_java.map(Path::to_path_buf)).status(browser_bridge_ready)
    }

    fn status(&self, browser_bridge_ready: bool) -> RunnerStatus {
        let jar = find_runner_jar_in(self.local_runner_dir.as_deref());
        let java = find_java_bin_with_custom(jar.as_deref(), self.custom_java_path.as_deref());
        let ready = jar.is_some() && java.is_some();
        let message = match (&java, &jar) {
            (Some(_), Some(_)) => "Java 21 & vbook_runner sẵn sàng.".to_owned(),
            (None, Some(_)) => {
                "Chưa tìm thấy Java 21+ (hãy chọn đường dẫn java.exe trong Cài đặt hoặc tải JRE)."
                    .to_owned()
            }
            (_, None) => "Cần thêm bộ chạy vBook để mở nguồn.".to_owned(),
        };
        RunnerStatus {
            ready,
            mock_mode: false,
            browser_bridge_ready,
            java_path: java.map(|p| p.display().to_string()),
            jar_path: jar.map(|p| p.display().to_string()),
            message,
        }
    }
}

impl VBookScriptExecutor for JavaVBookRunnerExecutor {
    fn run_script(
        &mut self,
        plugin_dir: &Path,
        script_key: &str,
        args: &[Value],
        config: &RunnerExecConfig,
    ) -> Result<Value, CoreError> {
        let jar = find_runner_jar_in(self.local_runner_dir.as_deref())
            .ok_or("Cần thêm bộ chạy vBook để mở nguồn.")?;
        let java = find_java_bin_with_custom(Some(&jar), self.custom_java_path.as_deref())
            .ok_or("Không tìm thấy Java 21+ (kiểm tra tools/jre/bin/java.exe hoặc Cài đặt).")?;

        let merged_config = self.web.merge(config);
        let plugin_dir = std::path::absolute(plugin_dir)?;
        let plugin_path = plugin_dir.to_str().ok_or("Đường dẫn nguồn không hợp lệ.")?;
        let jar = std::path::absolute(jar)?;

        let mut cmd = Command::new(std::path::absolute(java)?);
        cmd.arg("-Dfile.encoding=UTF-8").arg("-jar");
        if let Some(parent) = jar.parent()
            && let Some(name) = jar
                .file_name()
                .filter(|name| name.to_string_lossy().is_ascii())
        {
            cmd.current_dir(parent).arg(name);
        } else {
            cmd.arg(&jar);
        }
        let request = if supports_stdin_request(&jar) {
            cmd.arg("run-stdin").stdin(Stdio::piped());
            Some(serde_json::to_vec(&self.web.request(
                plugin_path,
                script_key,
                args,
                &merged_config,
                None,
            )?)?)
        } else {
            let args_b64 = encode_base64(&serde_json::to_vec(args)?);
            let config_b64 = encode_base64(&serde_json::to_vec(&merged_config)?);
            let plugin_b64 = encode_base64(plugin_path.as_bytes());
            if cfg!(windows) && args_b64.len() + config_b64.len() + plugin_b64.len() > 30_000 {
                return Err(
                    "Dữ liệu của nguồn quá dài cho bộ chạy vBook cũ. Hãy cập nhật bộ chạy đi kèm."
                        .into(),
                );
            }
            cmd.arg("run")
                .stdin(Stdio::null())
                .arg("--plugin")
                .arg(plugin_path)
                .arg("--plugin-base64")
                .arg(plugin_b64)
                .arg("--script")
                .arg(script_key)
                .arg("--args-base64")
                .arg(args_b64)
                .arg("--config-base64")
                .arg(config_b64);
            None
        };
        run_process(cmd, request, None, None)
    }
}

impl VBookScriptExecutor for SidecarVBookRunnerExecutor {
    fn run_script(
        &mut self,
        plugin_dir: &Path,
        script_key: &str,
        args: &[Value],
        config: &RunnerExecConfig,
    ) -> Result<Value, CoreError> {
        if self
            .cancelled
            .as_ref()
            .is_some_and(|flag| flag.load(Ordering::Acquire))
        {
            return Err("Đã dừng lượt dịch.".into());
        }
        let binary = std::path::absolute(
            self.binary
                .as_ref()
                .ok_or("Bộ chạy vBook Rust chưa được cài.")?,
        )?;
        if !binary.is_file() {
            return Err("Bộ chạy vBook Rust chưa được cài.".into());
        }
        let plugin = std::path::absolute(plugin_dir)?;
        let plugin = plugin.to_str().ok_or("Đường dẫn nguồn không hợp lệ.")?;
        let scope = (self.open_browser_scope)()?;
        let mut config = config.clone();
        config.browser_bridge_url = scope
            .as_ref()
            .map_or("", VBookBrowserScope::endpoint_url)
            .to_owned();
        config.browser_bridge_token = scope
            .as_ref()
            .map_or("", VBookBrowserScope::token)
            .to_owned();
        let mut request = self
            .web
            .request(plugin, script_key, args, &config, scope.as_ref())?;
        if let (Some(scope), Some(translate)) = (&scope, &self.quick_translate) {
            scope.bind_translation(Arc::clone(translate))?;
            request["config"]["quick_translate"] = json!(true);
        }
        if matches!(script_key, "chat" | "chatStream")
            && let (Some(scope), Some(tools)) = (&scope, &self.ai_tools)
        {
            scope.bind_ai_tools(Arc::clone(tools))?;
            request["config"]["reader_ai_tools"] = json!(true);
        }
        let on_event = self
            .chat_events
            .as_deref()
            .filter(|_| script_key == "chatStream");
        if on_event.is_some() {
            request["config"]["emit_chat_tokens"] = json!(true);
        }
        let mut command = Command::new(binary);
        command.arg("run-stdin").stdin(Stdio::piped());
        run_process(
            command,
            Some(serde_json::to_vec(&request)?),
            on_event,
            self.cancelled.as_deref(),
        )
    }
}

fn run_process(
    mut cmd: Command,
    request: Option<Vec<u8>>,
    on_event: Option<&ChatEventHandler>,
    cancelled: Option<&AtomicBool>,
) -> Result<Value, CoreError> {
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd
        .spawn()
        .map_err(|err| format!("Không khởi chạy được vbook_runner: {err}"))?;
    let send = request.map(|input| {
        child
            .stdin
            .take()
            .expect("piped vBook stdin")
            .write_all(&input)
    });
    if let Some(on_event) = on_event {
        return read_chat_response(child, on_event);
    }
    let output = if let Some(cancelled) = cancelled {
        wait_cancellable(child, cancelled)?
    } else {
        child.wait_with_output()?
    };
    if output.stdout.is_empty()
        && let Some(Err(error)) = send
    {
        return Err(format!("Không gửi được dữ liệu cho vBook: {error}").into());
    }
    let stdout = String::from_utf8_lossy(&output.stdout).trim().to_owned();
    if stdout.is_empty() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_owned();
        return Err(format!("vbook_runner không trả dữ liệu ({stderr}).").into());
    }
    let parsed: Value = serde_json::from_str(&stdout)
        .map_err(|err| format!("Phản hồi JSON từ vbook_runner không hợp lệ: {err}"))?;
    unwrap_runner_result(parsed)
}

fn wait_cancellable(
    mut child: Child,
    cancelled: &AtomicBool,
) -> Result<std::process::Output, CoreError> {
    let mut stdout = child
        .stdout
        .take()
        .expect("piped vBook stdout")
        .take(32 * 1024 * 1024);
    let mut stderr = child.stderr.take().expect("piped vBook stderr");
    std::thread::scope(|scope| {
        let out = scope.spawn(move || {
            let mut bytes = Vec::new();
            stdout.read_to_end(&mut bytes)?;
            std::io::copy(&mut stdout.into_inner(), &mut std::io::sink())?;
            Ok::<_, std::io::Error>(bytes)
        });
        let err = scope.spawn(move || {
            let mut bytes = Vec::new();
            stderr.by_ref().take(8192).read_to_end(&mut bytes)?;
            std::io::copy(&mut stderr, &mut std::io::sink())?;
            Ok::<_, std::io::Error>(bytes)
        });
        let status = loop {
            if cancelled.load(Ordering::Acquire) {
                let _ = child.kill();
                let _ = child.wait();
                return Err("Đã dừng lượt dịch.".into());
            }
            match child.try_wait() {
                Ok(Some(status)) => break status,
                Ok(None) => std::thread::sleep(std::time::Duration::from_millis(35)),
                Err(error) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return Err(error.into());
                }
            }
        };
        Ok(std::process::Output {
            status,
            stdout: out.join().map_err(|_| "Không đọc được kết quả dịch.")??,
            stderr: err.join().map_err(|_| "Không đọc được kết quả dịch.")??,
        })
    })
}

fn read_chat_response(mut child: Child, on_event: &ChatEventHandler) -> Result<Value, CoreError> {
    // Drain stderr while we relay stdout to the frontend and retain the final reply.
    let stdout = child.stdout.take().expect("piped vBook stdout");
    let mut stderr = child.stderr.take().expect("piped vBook stderr");
    std::thread::scope(|scope| {
        let drain = scope.spawn(move || std::io::copy(&mut stderr, &mut std::io::sink()));
        let limit = 32 * 1024 * 1024;
        let response = read_chat_packets(BufReader::new(stdout.take(limit)), on_event);
        if response.is_err() {
            let _ = child.kill();
        }
        child.wait()?;
        let _ = drain.join();
        unwrap_runner_result(response?)
    })
}

fn read_chat_packets(
    mut stream: impl BufRead,
    on_event: &dyn Fn(VBookChatEvent),
) -> Result<Value, CoreError> {
    let mut line = String::new();
    let mut result = None;
    while stream.read_line(&mut line)? != 0 {
        let packet: Value = serde_json::from_str(line.trim())
            .map_err(|_| "Phản hồi AI từ bộ chạy vBook không hợp lệ.")?;
        if packet["event"] == "chat_token" {
            if let Some(text) = packet["text"].as_str() {
                on_event(VBookChatEvent::Token(text.to_owned()));
            }
        } else if packet["event"] == "chat_status" {
            if packet["status"].is_object() {
                on_event(VBookChatEvent::Status(packet["status"].clone()));
            }
        } else {
            result = Some(packet);
        }
        line.clear();
    }
    result.ok_or_else(|| "Bộ chạy vBook chưa trả lời AI.".into())
}

fn unwrap_runner_result(parsed: Value) -> Result<Value, CoreError> {
    if !parsed.get("ok").and_then(Value::as_bool).unwrap_or(false) {
        let msg = parsed
            .get("error")
            .and_then(|e| e.get("message"))
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .unwrap_or("Script extension chạy thất bại.");
        return Err(msg.into());
    }
    Ok(parsed.get("result").cloned().unwrap_or(Value::Null))
}

fn supports_stdin_request(jar: &Path) -> bool {
    let Ok(file) = std::fs::File::open(jar) else {
        return false;
    };
    let Ok(mut archive) = zip::ZipArchive::new(file) else {
        return false;
    };
    let Ok(manifest) = archive.by_name("META-INF/MANIFEST.MF") else {
        return false;
    };
    let mut text = String::new();
    manifest.take(16_384).read_to_string(&mut text).is_ok()
        && text
            .lines()
            .any(|line| line == "Novel-Studio-Request-Protocol: stdin-json-v1")
}

pub fn find_runner_jar() -> Option<PathBuf> {
    find_runner_jar_in(None)
}

fn find_runner_jar_in(local_dir: Option<&Path>) -> Option<PathBuf> {
    if let Ok(raw) = env::var(ENV_VBOOK_RUNNER_JAR) {
        let path = PathBuf::from(raw.trim());
        if path.is_file() {
            return Some(path);
        }
    }

    if let Some(dir) = local_dir {
        let runner = dir.join("vbook_runner.jar");
        if runner.is_file() {
            return Some(runner);
        }
    }

    let mut search_roots = Vec::new();
    if let Ok(exe) = env::current_exe()
        && let Some(dir) = exe.parent()
    {
        push_ancestor_dirs(&mut search_roots, dir, 5);
    }
    if let Ok(cwd) = env::current_dir() {
        push_ancestor_dirs(&mut search_roots, &cwd, 6);
    }
    // Hỗ trợ cấu trúc worktree nằm cạnh checkout gốc `Novel-Downloader5\rename_chapters\tools\...`
    for root in search_roots.clone() {
        let sibling = root.join("Novel-Downloader5");
        if sibling.is_dir() {
            search_roots.push(sibling);
        }
    }

    let rel_candidates = [
        "vbook_runner.jar",
        "vbook_runner/vbook_runner.jar",
        "tools/vbook_runner/vbook_runner.jar",
        "rename_chapters/tools/vbook_runner/vbook_runner.jar",
    ];
    for base in search_roots {
        for rel in rel_candidates {
            let candidate = base.join(rel);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

pub fn find_java_bin(jar_hint: Option<&Path>) -> Option<PathBuf> {
    find_java_bin_with_custom(jar_hint, None)
}

pub fn find_java_bin_with_custom(
    jar_hint: Option<&Path>,
    custom_java: Option<&Path>,
) -> Option<PathBuf> {
    let java_name = if cfg!(windows) { "java.exe" } else { "java" };
    if let Some(custom) = custom_java {
        if custom.is_file() {
            return Some(custom.to_path_buf());
        }
        let nested = custom.join("bin").join(java_name);
        if nested.is_file() {
            return Some(nested);
        }
    }
    if let Ok(raw) = env::var(ENV_JAVA_BIN) {
        let path = PathBuf::from(raw.trim());
        if path.is_file() {
            return Some(path);
        }
    }

    let mut candidate_bins: Vec<PathBuf> = Vec::new();
    if let Some(jar) = jar_hint
        && let Some(vbook_runner_dir) = jar.parent()
        && let Some(tools_dir) = vbook_runner_dir.parent()
    {
        candidate_bins.push(tools_dir.join("jre").join("bin").join(java_name));
    }

    let mut roots = Vec::new();
    if let Ok(exe) = env::current_exe()
        && let Some(dir) = exe.parent()
    {
        push_ancestor_dirs(&mut roots, dir, 5);
    }
    if let Ok(cwd) = env::current_dir() {
        push_ancestor_dirs(&mut roots, &cwd, 6);
    }
    for root in roots.clone() {
        let sibling = root.join("Novel-Downloader5");
        if sibling.is_dir() {
            roots.push(sibling);
        }
    }
    for base in roots {
        candidate_bins.push(base.join("jre").join("bin").join(java_name));
        candidate_bins.push(base.join("tools").join("jre").join("bin").join(java_name));
        candidate_bins.push(
            base.join("rename_chapters")
                .join("tools")
                .join("jre")
                .join("bin")
                .join(java_name),
        );
    }

    if let Ok(java_home) = env::var("JAVA_HOME")
        && !java_home.trim().is_empty()
    {
        candidate_bins.push(PathBuf::from(java_home.trim()).join("bin").join(java_name));
    }

    #[cfg(windows)]
    {
        candidate_bins.push(PathBuf::from(r"C:\Program Files\Java\jdk-21\bin\java.exe"));
    }

    for candidate in candidate_bins {
        if candidate.is_file() {
            return Some(candidate);
        }
    }

    if let Ok(path_var) = env::var("PATH") {
        for entry in env::split_paths(&path_var) {
            let candidate = entry.join(java_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn push_ancestor_dirs(out: &mut Vec<PathBuf>, start: &Path, max_depth: usize) {
    let mut cur = Some(start);
    for _ in 0..max_depth {
        let Some(dir) = cur else {
            break;
        };
        let owned = dir.to_path_buf();
        if !out.contains(&owned) {
            out.push(owned);
        }
        cur = dir.parent();
    }
}

pub struct VBookRunnerService<'a> {
    store: &'a VBookExtensionStore,
}

impl<'a> VBookRunnerService<'a> {
    pub fn new(store: &'a VBookExtensionStore) -> Self {
        Self { store }
    }

    pub(super) fn extension(&self, id: &str) -> Result<InstalledExtension, CoreError> {
        self.store.get_installed(id)
    }

    pub(super) fn exec_for(
        &self,
        installed_id: &str,
        script_key: &str,
        args: &[Value],
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<(InstalledExtension, Value), CoreError> {
        let ext = self.store.get_installed(installed_id)?;
        let raw = self.run_for_extension(&ext, script_key, args, executor)?;
        Ok((ext, raw))
    }

    pub(super) fn run_for_extension(
        &self,
        extension: &InstalledExtension,
        script_key: &str,
        args: &[Value],
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<Value, CoreError> {
        let pkg_dir = self.store.package_dir(&extension.id);
        let storage = self.store.storage_file(&extension.id)?;
        let exec_cfg = build_exec_config(extension, &storage);
        executor.run_script(&pkg_dir, script_key, args, &exec_cfg)
    }

    pub fn search(
        &self,
        installed_id: &str,
        query: &str,
        page: Option<&str>,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookSearchPage, CoreError> {
        let ext = self.store.get_installed(installed_id)?;
        if !ext.scripts.contains_key("search") {
            return Err("Nguồn này không khai báo script tìm kiếm (`search`).".into());
        }
        let (_, raw) = self.exec_for(
            installed_id,
            "search",
            &[json!(query.trim()), json!(page.unwrap_or_default())],
            executor,
        )?;
        let (data, next) = unwrap_vbook_response(&raw)?;
        if !data.is_array() {
            return Err("Nguồn không trả danh sách kết quả.".into());
        }
        Ok(VBookSearchPage {
            items: parse_items(&data, &ext.source, ext.ext_type.as_str(), true),
            next: next.filter(|s| !s.is_empty()),
        })
    }

    pub fn detail(
        &self,
        installed_id: &str,
        url: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookDetail, CoreError> {
        let clean_url = strip_trailing_slash_http(url);
        let (ext, raw) = self.exec_for(
            installed_id,
            "detail",
            &[json!(clean_url.clone())],
            executor,
        )?;
        let (data, _) = unwrap_vbook_response(&raw)?;
        let obj = data
            .as_object()
            .ok_or("Chi tiết truyện phải là JSON object.")?;
        let host = first_non_empty(&[read_str_any(obj, &["host"]), ext.source.clone()]);
        let cover = super::catalog::cover_url(
            &host,
            &read_str_any(obj, &["cover"]),
            &read_str_any(obj, &["referrerpolicy"]),
        );
        let detail_html = read_str_any(obj, &["detail", "description"]);
        let description = first_non_empty(&[
            read_str_any(obj, &["description"]),
            html_to_plain_text(&detail_html),
        ]);
        let genres = match obj.get("genres") {
            Some(Value::Array(arr)) => arr
                .iter()
                .filter_map(|g| {
                    g.as_str().map(|s| s.trim().to_owned()).or_else(|| {
                        g.get("title")
                            .and_then(Value::as_str)
                            .map(|s| s.trim().to_owned())
                    })
                })
                .filter(|s| !s.is_empty())
                .collect(),
            _ => Vec::new(),
        };
        Ok(VBookDetail {
            name: read_str_any(obj, &["name", "title"]),
            cover,
            host: host.clone(),
            author: read_str_any(obj, &["author"]),
            language: read_str_any(obj, &["language", "lang"]),
            description: html_to_plain_text(&description),
            detail_html: detail_html.clone(),
            detail_text: html_to_plain_text(&detail_html),
            ongoing: obj.get("ongoing").and_then(Value::as_bool),
            genres,
            genre_sources: list_sources(&data["genres"]),
            suggestions: list_sources(&data["suggests"]),
            reviews: list_sources(&data["reviews"]),
            comments: list_source(&data["comment"])
                .into_iter()
                .chain(list_sources(&data["comments"]))
                .collect(),
            detail_type: first_non_empty(&[
                read_str_any(obj, &["type"]),
                ext.ext_type.as_str().to_owned(),
            ]),
            format: read_str_any(obj, &["format"]),
            url: obj
                .get("url")
                .and_then(Value::as_str)
                .map(|url| normalize_vbook_link(&host, url))
                .filter(|url| !url.is_empty())
                .unwrap_or(clean_url),
        })
    }

    pub fn toc(
        &self,
        installed_id: &str,
        book_url: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<Vec<VBookTocItem>, CoreError> {
        let clean_url = strip_trailing_slash_http(book_url);
        let ext = self.store.get_installed(installed_id)?;
        let page_urls = if ext.scripts.contains_key("page") {
            let (_, page_raw) =
                self.exec_for(installed_id, "page", &[json!(clean_url.clone())], executor)?;
            let (page_data, _) = unwrap_vbook_response(&page_raw)?;
            let mut list: Vec<String> = page_data
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                .map(strip_trailing_slash_http)
                .filter(|s| !s.is_empty())
                .collect();
            if list.is_empty() {
                list.push(clean_url.clone());
            }
            list
        } else {
            vec![clean_url]
        };

        let mut items = Vec::new();
        for toc_url in page_urls {
            let (_, raw) = self.exec_for(installed_id, "toc", &[json!(toc_url)], executor)?;
            let (data, _) = unwrap_vbook_response(&raw)?;
            let Some(arr) = data.as_array() else {
                continue;
            };
            for entry in arr {
                let Some(obj) = entry.as_object() else {
                    continue;
                };
                let name = read_str_any(obj, &["name", "title"]);
                let host = if obj.contains_key("host") {
                    read_str_any(obj, &["host"])
                } else {
                    ext.source.clone()
                };
                let raw_ch_url = read_str_any(obj, &["url", "link"]);
                let ch_url = if raw_ch_url.is_empty() {
                    String::new()
                } else if host.is_empty() {
                    raw_ch_url
                } else {
                    resolve_relative_url(&host, &raw_ch_url)
                };
                items.push(VBookTocItem {
                    words: ["words", "word_count", "wordCount"].iter().find_map(|key| {
                        let value = obj.get(*key)?;
                        value.as_u64().and_then(|n| u32::try_from(n).ok()).or_else(|| value.as_str()?.parse().ok())
                    }),
                    name,
                    description: html_to_plain_text(&read_str_any(obj, &["description"])),
                    url: ch_url,
                    host,
                    pay: obj.get("pay").and_then(Value::as_bool).unwrap_or(false),
                    item_type: first_non_empty(&[
                        read_str_any(obj, &["type"]),
                        "chapter".to_owned(),
                    ]),
                    index: items.len(),
                });
            }
        }
        Ok(items)
    }

    pub fn chap_batch(
        &self,
        installed_id: &str,
        requests: &[Value],
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<BTreeMap<usize, Result<String, String>>, CoreError> {
        let argument = serde_json::to_string(requests)?;
        let (_, raw) = self.exec_for(installed_id, "chap", &[json!(argument)], executor)?;
        let (data, _) = unwrap_vbook_response(&raw)?;
        let rows = match data {
            Value::String(raw) => serde_json::from_str::<Vec<Value>>(&raw)?,
            Value::Array(rows) => rows,
            _ => return Err("Nguồn trả sai dạng danh sách chương.".into()),
        };
        let mut results = BTreeMap::new();
        for row in rows {
            let id = row["id"]
                .as_u64()
                .or_else(|| row["id"].as_str()?.parse().ok());
            let Some(id) = id.and_then(|id| usize::try_from(id).ok()) else {
                continue;
            };
            let result = row["content"]
                .as_str()
                .map(html_to_plain_text)
                .filter(|text| !text.trim().is_empty())
                .ok_or_else(|| row["error"].as_str().unwrap_or("Chương trống.").to_owned());
            if results.insert(id, result).is_some() {
                return Err("Nguồn trả trùng ID chương.".into());
            }
        }
        Ok(results)
    }

    pub fn chap(
        &self,
        installed_id: &str,
        chapter_url: &str,
        content_type_hint: Option<&str>,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookChapterContent, CoreError> {
        let clean_url = strip_trailing_slash_http(chapter_url);
        let (ext, raw) = self.exec_for(installed_id, "chap", &[json!(clean_url)], executor)?;
        let (data, data2) = unwrap_vbook_response(&raw)?;
        let resolved_type = content_type_hint
            .filter(|s| !s.trim().is_empty())
            .map(ExtensionType::from_raw)
            .unwrap_or(ext.ext_type);

        match resolved_type {
            ExtensionType::Comic => {
                let images = data
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|entry| {
                        let link = entry.as_str().map(str::to_owned).or_else(|| {
                            entry
                                .as_object()
                                .map(|obj| read_str_any(obj, &["link", "url", "data"]))
                        })?;
                        if link.trim().is_empty() {
                            return None;
                        }
                        let (link, fragment_policy) = link
                            .split_once("#referrerpolicy=")
                            .map_or((link.as_str(), ""), |(url, policy)| (url, policy));
                        let referrer_policy = entry["referrerpolicy"]
                            .as_str()
                            .unwrap_or(fragment_policy)
                            .to_owned();
                        Some(VBookMediaImage {
                            url: normalize_vbook_link(&ext.source, link),
                            width: entry["width"]
                                .as_u64()
                                .and_then(|n| u32::try_from(n).ok())
                                .filter(|n| *n > 0),
                            height: entry["height"]
                                .as_u64()
                                .and_then(|n| u32::try_from(n).ok())
                                .filter(|n| *n > 0),
                            headers: parse_header_map(entry.get("headers")),
                            fallback: entry["fallback"]
                                .as_array()
                                .into_iter()
                                .flatten()
                                .filter_map(Value::as_str)
                                .filter(|url| !url.trim().is_empty())
                                .map(|url| normalize_vbook_link(&ext.source, url))
                                .collect(),
                            referrer_policy,
                            script: entry["script"].as_str().unwrap_or_default().to_owned(),
                        })
                    })
                    .collect();
                Ok(VBookChapterContent::Comic { images })
            }
            ExtensionType::Video | ExtensionType::Audio => {
                let tracks = parse_track_list(&data);
                Ok(VBookChapterContent::MediaTracks {
                    media_kind: resolved_type.as_str().to_owned(),
                    tracks,
                })
            }
            ExtensionType::Novel
            | ExtensionType::ChineseNovel
            | ExtensionType::Forum
            | ExtensionType::News => {
                if let Some(html) = data.as_str() {
                    Ok(VBookChapterContent::Novel {
                        html: html.to_owned(),
                        text: html_to_plain_text(html),
                        title: data2.unwrap_or_default(),
                    })
                } else {
                    Ok(VBookChapterContent::Raw { data })
                }
            }
            ExtensionType::Tts
            | ExtensionType::Translate
            | ExtensionType::Ai
            | ExtensionType::Unknown => {
                if let Some(html) = data.as_str() {
                    Ok(VBookChapterContent::Novel {
                        html: html.to_owned(),
                        text: html_to_plain_text(html),
                        title: data2.unwrap_or_default(),
                    })
                } else if data.as_array().is_some_and(|arr| {
                    arr.first()
                        .and_then(|v| v.as_object())
                        .is_some_and(|o| o.contains_key("data"))
                }) {
                    Ok(VBookChapterContent::MediaTracks {
                        media_kind: "media".to_owned(),
                        tracks: parse_track_list(&data),
                    })
                } else {
                    Ok(VBookChapterContent::Raw { data })
                }
            }
        }
    }

    pub fn resolve_track(
        &self,
        installed_id: &str,
        track_data: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookResolvedTrack, CoreError> {
        let arg = strip_trailing_slash_http(track_data);
        let (_, raw) = self.exec_for(installed_id, "track", &[json!(arg)], executor)?;
        let (data, _) = unwrap_vbook_response(&raw)?;
        let obj = data
            .as_object()
            .ok_or("Dữ liệu resolve track phải là JSON object.")?;
        let track_type = first_non_empty(&[read_str_any(obj, &["type"]), "auto".to_owned()]);
        let mut url_or_payload = read_str_any(obj, &["data", "url"]);
        if url_or_payload.is_empty() && track_type.eq_ignore_ascii_case("webview") {
            if let Some(payload) = obj.get("data").filter(|value| value.is_object()) {
                url_or_payload = serde_json::to_string(payload)?;
            } else if obj.get("embed").is_some_and(Value::is_string) {
                url_or_payload = serde_json::to_string(obj)?;
            }
        }
        if url_or_payload.is_empty() {
            return Err("track.js trả về rỗng.".into());
        }
        Ok(VBookResolvedTrack {
            data: url_or_payload,
            title: read_str_any(obj, &["title"]),
            track_type,
            mime_type: read_str_any(obj, &["mimeType", "mime_type"]),
            headers: parse_header_map(obj.get("headers")),
            subtitles: track_subtitles(obj),
            audios: as_vec(obj.get("audios")),
            lyrics: as_vec(obj.get("lyrics")),
            time_skip: as_vec(obj.get("timeSkip")),
            raw: data,
        })
    }

    pub fn tts_voices(
        &self,
        installed_id: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<Vec<VBookTtsVoice>, CoreError> {
        let (_, raw) = self.exec_for(installed_id, "voice", &[], executor)?;
        let (data, _) = unwrap_vbook_response(&raw)?;
        let arr = data
            .as_array()
            .ok_or("voice.js phải trả về danh sách giọng đọc.")?;
        let mut voices = Vec::with_capacity(arr.len());
        for entry in arr {
            let Some(obj) = entry.as_object() else {
                continue;
            };
            let id = read_str_any(obj, &["id"]);
            let language = read_str_any(obj, &["language", "locale"]);
            if id.is_empty() || language.is_empty() {
                continue;
            }
            let name = first_non_empty(&[read_str_any(obj, &["name"]), id.clone()]);
            voices.push(VBookTtsVoice { id, name, language });
        }
        Ok(voices)
    }

    pub fn tts_synthesize(
        &self,
        installed_id: &str,
        text: &str,
        voice_id: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookTtsAudio, CoreError> {
        let (_, raw) = self.exec_for(
            installed_id,
            "tts",
            &[json!(text), json!(voice_id)],
            executor,
        )?;
        let (data, data2) = unwrap_vbook_response(&raw)?;
        let raw_b64 = data
            .as_str()
            .ok_or("tts.js phải trả về chuỗi âm thanh base64.")?
            .trim()
            .to_owned();
        if raw_b64.is_empty() {
            return Err("tts.js trả về dữ liệu âm thanh rỗng.".into());
        }
        let mime = data2
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "audio/mpeg".to_owned());
        let byte_len = raw_b64.len() * 3 / 4;
        Ok(VBookTtsAudio {
            base64_data: raw_b64,
            mime_type: mime,
            byte_len,
        })
    }

    pub fn translate_meta(
        &self,
        installed_id: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookTranslateMeta, CoreError> {
        let ext = self.store.get_installed(installed_id)?;
        let languages = self.load_translate_options(installed_id, "language", executor)?;
        let models = if ext.scripts.contains_key("model") {
            self.load_translate_options(installed_id, "model", executor)
                .unwrap_or_default()
        } else {
            Vec::new()
        };
        let styles = if ext.scripts.contains_key("style") {
            self.load_translate_options(installed_id, "style", executor)
                .unwrap_or_default()
        } else {
            Vec::new()
        };
        Ok(VBookTranslateMeta {
            languages,
            models,
            styles,
        })
    }

    fn load_translate_options(
        &self,
        installed_id: &str,
        script_key: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<Vec<VBookTranslateOption>, CoreError> {
        let (_, raw) = self.exec_for(installed_id, script_key, &[], executor)?;
        let (data, _) = unwrap_vbook_response(&raw)?;
        let Some(arr) = data.as_array() else {
            return Ok(Vec::new());
        };
        let mut out = Vec::with_capacity(arr.len());
        for entry in arr {
            let Some(obj) = entry.as_object() else {
                continue;
            };
            let id = read_str_any(obj, &["id"]);
            if id.is_empty() {
                continue;
            }
            out.push(VBookTranslateOption {
                name: first_non_empty(&[read_str_any(obj, &["name"]), id.clone()]),
                direction: read_str_any(obj, &["type"]),
                description: read_str_any(obj, &["description"]),
                id,
            });
        }
        Ok(out)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn translate_text(
        &self,
        installed_id: &str,
        text: &str,
        from: &str,
        to: &str,
        source: &str,
        model: &str,
        style: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookTranslateResult, CoreError> {
        let (_, raw) = self.exec_for(
            installed_id,
            "translate",
            &[
                json!(text),
                json!(from),
                json!(to),
                json!(source),
                json!(model),
                json!(style),
            ],
            executor,
        )?;
        let (data, _) = unwrap_vbook_response(&raw)?;
        if let Some(s) = data.as_str() {
            return Ok(VBookTranslateResult {
                text: s.to_owned(),
                segments: Vec::new(),
            });
        }
        if let Some(obj) = data.as_object() {
            let translated = read_str_any(obj, &["text", "translated"]);
            return Ok(VBookTranslateResult {
                text: translated,
                segments: as_vec(obj.get("segments")),
            });
        }
        Err("Định dạng kết quả translate.js không hợp lệ.".into())
    }

    pub fn ai_chat(
        &self,
        installed_id: &str,
        messages: &[Value],
        selected_model: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookAiReply, CoreError> {
        let ext = self.store.get_installed(installed_id)?;
        let script_key = if ext.scripts.contains_key("chatStream") {
            "chatStream"
        } else if ext.scripts.contains_key("chat") {
            "chat"
        } else {
            return Err("Extension AI không khai báo script `chatStream` hay `chat`.".into());
        };
        let messages_json = serde_json::to_string(messages)?;
        let (_, raw) = self.exec_for(
            installed_id,
            script_key,
            &[json!(messages_json), json!(selected_model)],
            executor,
        )?;
        let (data, _) = unwrap_vbook_response(&raw)?;
        let text = data
            .as_str()
            .map(ToOwned::to_owned)
            .unwrap_or_else(|| data.to_string());
        Ok(VBookAiReply {
            text,
            model: selected_model.to_owned(),
        })
    }

    pub fn ai_chat_messages(
        &self,
        installed_id: &str,
        messages: &[VBookChatMessage],
        selected_model: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<VBookAiReply, CoreError> {
        let vals: Vec<Value> = messages
            .iter()
            .map(|m| json!({ "role": m.role, "content": m.content }))
            .collect();
        self.ai_chat(installed_id, &vals, selected_model, executor)
    }
}

/// Executor giả lập dùng cho kiểm thử offline/smoke trên exe thật khi bật `NOVEL_STUDIO_VBOOK_MOCK_RUNNER=1`.
#[derive(Debug, Default)]
pub struct MockVBookRunnerExecutor;

impl VBookScriptExecutor for MockVBookRunnerExecutor {
    fn run_script(
        &mut self,
        plugin_dir: &Path,
        script_key: &str,
        args: &[Value],
        _config: &RunnerExecConfig,
    ) -> Result<Value, CoreError> {
        let plugin_raw =
            std::fs::read_to_string(plugin_dir.join("plugin.json")).unwrap_or_default();
        let plugin_val: Value = serde_json::from_str(&plugin_raw).unwrap_or(Value::Null);
        let meta = plugin_val.get("metadata").and_then(Value::as_object);
        let ext_name = meta
            .and_then(|m| m.get("name"))
            .and_then(Value::as_str)
            .unwrap_or("Nguồn vBook")
            .to_owned();
        let ext_type = meta
            .and_then(|m| m.get("type"))
            .and_then(Value::as_str)
            .unwrap_or("novel")
            .to_ascii_lowercase();
        let source = meta
            .and_then(|m| m.get("source"))
            .and_then(Value::as_str)
            .filter(|s| !s.is_empty())
            .unwrap_or("https://mock.example")
            .trim_end_matches('/')
            .to_owned();

        let resp = match script_key {
            "search" => {
                let query = args.first().and_then(Value::as_str).unwrap_or("").trim();
                let prefix = if query.is_empty() {
                    ext_name.clone()
                } else {
                    format!("{query} · {ext_name}")
                };
                json!({
                    "code": 0,
                    "data": [
                        {
                            "name": format!("{prefix} - Mẫu 1"),
                            "link": format!("{source}/item/1"),
                            "description": format!("Kết quả mẫu ({ext_type})"),
                            "host": source,
                            "type": ext_type
                        },
                        {
                            "name": format!("{prefix} - Mẫu 2"),
                            "link": format!("{source}/item/2"),
                            "description": "Mục mẫu thứ hai",
                            "host": source,
                            "type": ext_type
                        }
                    ],
                    "data2": "2"
                })
            }
            "detail" => {
                let target = args.first().and_then(Value::as_str).unwrap_or("");
                json!({
                    "code": 0,
                    "data": {
                        "name": format!("{ext_name} · Chi tiết"),
                        "author": "Tác giả Mẫu",
                        "host": source,
                        "detail": format!("<p>Chi tiết mẫu cho <b>{target}</b> (loại <i>{ext_type}</i>).</p>"),
                        "ongoing": true,
                        "genres": [ext_type, "Mock Loopback"],
                        "type": ext_type
                    }
                })
            }
            "page" => {
                let target = args.first().and_then(Value::as_str).unwrap_or("");
                json!({"code": 0, "data": [target]})
            }
            "toc" => json!({
                "code": 0,
                "data": [
                    { "name": "Mục 1: Khởi đầu", "url": format!("{source}/ep/1"), "host": source },
                    { "name": "Mục 2: Tiếp diễn", "url": format!("{source}/ep/2"), "host": source }
                ]
            }),
            "chap" => match ext_type.as_str() {
                "comic" => json!({
                    "code": 0,
                    "data": [
                        format!("{source}/pages/01.webp"),
                        { "link": format!("{source}/pages/02.webp"), "headers": { "Referer": source } }
                    ]
                }),
                "video" | "audio" => json!({
                    "code": 0,
                    "data": [
                        {
                            "title": if ext_type == "audio" { "Audio MP3 320k" } else { "Server HD 1080p" },
                            "data": format!("{source}/stream/1"),
                            "quality": if ext_type == "audio" { "320kbps" } else { "1080p" },
                            "type": ext_type
                        },
                        {
                            "title": "Server Dự Phòng",
                            "data": format!("{source}/stream/2"),
                            "quality": "720p",
                            "type": ext_type
                        }
                    ]
                }),
                _ => json!({
                    "code": 0,
                    "data": format!("<p>Nội dung đọc thử từ <b>{ext_name}</b> (loại {ext_type}).</p><p>Mọi định dạng nội dung chuẩn đều chạy qua một pipeline Rust thống nhất.</p>"),
                    "data2": "Mục 1: Khởi đầu"
                }),
            },
            "track" => {
                if ext_type == "audio" {
                    json!({
                        "code": 0,
                        "data": {
                            "type": "native",
                            "title": "Track âm thanh mẫu",
                            "data": format!("{source}/cdn/audio-1.mp3"),
                            "mimeType": "audio/mpeg",
                            "headers": { "Referer": source }
                        }
                    })
                } else {
                    json!({
                        "code": 0,
                        "data": {
                            "type": "native",
                            "title": "Luồng HLS 1080p",
                            "data": format!("{source}/cdn/master.m3u8"),
                            "mimeType": "application/x-mpegURL",
                            "headers": { "Referer": source },
                            "subtitles": [
                                { "data": format!("{source}/sub/vi.vtt"), "type": "vtt", "label": "Tiếng Việt", "language": "vi" }
                            ]
                        }
                    })
                }
            }
            "voice" => json!({
                "code": 0,
                "data": [
                    { "id": "vi-VN-Standard-A", "name": "Giọng Nữ Chuẩn", "language": "vi-VN" },
                    { "id": "vi-VN-Wavenet-B", "name": "Giọng Nam Ấm", "language": "vi-VN" }
                ]
            }),
            "tts" => {
                json!({
                    "code": 0,
                    "data": "UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=",
                    "data2": "audio/wav"
                })
            }
            "language" => json!({
                "code": 0,
                "data": [
                    { "id": "zh", "name": "Tiếng Trung", "type": "from" },
                    { "id": "vi", "name": "Tiếng Việt", "type": "to" },
                    { "id": "en", "name": "English" }
                ]
            }),
            "model" => json!({
                "code": 0,
                "data": [
                    { "id": "fast", "name": "Nhanh (Fast)" },
                    { "id": "quality", "name": "Chất lượng cao" }
                ]
            }),
            "style" => json!({
                "code": 0,
                "data": [
                    { "id": "hanviet", "name": "Hán Việt / Tiên hiệp" },
                    { "id": "natural", "name": "Tự nhiên" }
                ]
            }),
            "translate" => {
                let text = args.first().and_then(Value::as_str).unwrap_or("");
                let from = args.get(1).and_then(Value::as_str).unwrap_or("auto");
                let to = args.get(2).and_then(Value::as_str).unwrap_or("vi");
                json!({
                    "code": 0,
                    "data": {
                        "text": format!("[Dịch {from}->{to}] {text}"),
                        "segments": []
                    }
                })
            }
            "chatStream" | "chat" => {
                let model = args.get(1).and_then(Value::as_str).unwrap_or("default");
                let raw_msgs = args.first().and_then(Value::as_str).unwrap_or("[]");
                let msgs: Vec<Value> = serde_json::from_str(raw_msgs).unwrap_or_default();
                let last = msgs
                    .last()
                    .and_then(|m| m.get("content"))
                    .and_then(Value::as_str)
                    .unwrap_or("");
                json!({
                    "code": 0,
                    "data": format!("[AI Mock · {model}] Đã nhận: {last}")
                })
            }
            other => {
                return Err(
                    format!("MockVBookRunnerExecutor không hỗ trợ script `{other}`.").into(),
                );
            }
        };
        Ok(resp)
    }
}

pub enum CoreVBookExecutor {
    Mock(MockVBookRunnerExecutor),
    Java(JavaVBookRunnerExecutor),
    Sidecar(SidecarVBookRunnerExecutor),
}

impl CoreVBookExecutor {
    pub fn open(mock_mode: bool) -> Self {
        Self::open_with_runtime(mock_mode, None, None, None)
    }

    pub fn open_with_java(mock_mode: bool, custom_java: Option<PathBuf>) -> Self {
        Self::open_with_runtime(mock_mode, custom_java, None, None)
    }

    pub fn open_with_runtime(
        mock_mode: bool,
        custom_java: Option<PathBuf>,
        browser_bridge_url: Option<String>,
        browser_bridge_token: Option<String>,
    ) -> Self {
        if mock_mode {
            Self::Mock(MockVBookRunnerExecutor)
        } else {
            Self::Java(JavaVBookRunnerExecutor::with_runtime(
                custom_java,
                browser_bridge_url,
                browser_bridge_token,
            ))
        }
    }

    pub fn probe_status(mock_mode: bool) -> RunnerStatus {
        Self::probe_status_with_runtime(mock_mode, None, false)
    }

    pub fn probe_status_with_java(mock_mode: bool, custom_java: Option<&Path>) -> RunnerStatus {
        Self::probe_status_with_runtime(mock_mode, custom_java, false)
    }

    pub fn probe_status_with_runtime(
        mock_mode: bool,
        custom_java: Option<&Path>,
        browser_bridge_ready: bool,
    ) -> RunnerStatus {
        Self::open_with_java(mock_mode, custom_java.map(Path::to_path_buf))
            .status(browser_bridge_ready)
    }

    pub fn with_local_runner_dir(mut self, local_runner_dir: Option<PathBuf>) -> Self {
        if let Self::Java(runner) = &mut self {
            runner.local_runner_dir = local_runner_dir;
        }
        self
    }

    pub fn open_sidecar(
        mock_mode: bool,
        binary: Option<PathBuf>,
        open_browser_scope: impl Fn() -> Result<Option<VBookBrowserScope>, CoreError>
        + Send
        + Sync
        + 'static,
    ) -> Self {
        if mock_mode {
            return Self::Mock(MockVBookRunnerExecutor);
        }
        Self::Sidecar(SidecarVBookRunnerExecutor {
            binary,
            chat_events: None,
            ai_tools: None,
            quick_translate: None,
            cancelled: None,
            web: Default::default(),
            open_browser_scope: Box::new(open_browser_scope),
        })
    }

    pub fn with_cancellation(mut self, cancelled: Option<Arc<AtomicBool>>) -> Self {
        if let Self::Sidecar(runner) = &mut self {
            runner.cancelled = cancelled;
        }
        self
    }

    pub fn with_quick_translate(mut self, handler: impl Fn(&Value) -> Result<Value, CoreError> + Send + Sync + 'static) -> Self {
        if let Self::Sidecar(runner) = &mut self {
            runner.quick_translate = Some(Arc::new(handler));
        }
        self
    }

    pub fn with_reader_ai_tools(mut self, tools: super::ai_tools::AiToolSet) -> Self {
        if let Self::Sidecar(runner) = &mut self {
            runner.ai_tools = Some(Arc::new(tools));
        }
        self
    }

    pub fn with_chat_events(
        mut self,
        on_event: impl Fn(VBookChatEvent) + Send + Sync + 'static,
    ) -> Self {
        if let Self::Sidecar(runner) = &mut self {
            runner.chat_events = Some(Box::new(on_event));
        }
        self
    }

    pub fn with_source_web<F>(mut self, provider: F) -> Self
    where
        F: Fn(&Path, &str) -> Option<SourceWebContext> + Send + Sync + 'static,
    {
        match &mut self {
            Self::Java(runner) => runner.web.source_web = Some(Arc::new(provider)),
            Self::Sidecar(runner) => runner.web.source_web = Some(Arc::new(provider)),
            Self::Mock(_) => {}
        }
        self
    }

    pub fn status(&self, browser_bridge_ready: bool) -> RunnerStatus {
        match self {
            Self::Mock(_) => RunnerStatus {
                ready: true,
                mock_mode: true,
                browser_bridge_ready,
                java_path: None,
                jar_path: None,
                message:
                    "Đang chạy vbook_runner ở chế độ giả lập (NOVEL_STUDIO_VBOOK_MOCK_RUNNER=1)."
                        .to_owned(),
            },
            Self::Java(runner) => runner.status(browser_bridge_ready),
            Self::Sidecar(runner) => {
                let ready = runner.binary.as_ref().is_some_and(|path| path.is_file());
                RunnerStatus {
                    ready,
                    mock_mode: false,
                    browser_bridge_ready,
                    java_path: None,
                    jar_path: None,
                    message: if ready {
                        "Đang dùng bộ chạy vBook Rust."
                    } else {
                        "Bộ chạy vBook Rust chưa được cài."
                    }
                    .to_owned(),
                }
            }
        }
    }
}

impl VBookScriptExecutor for CoreVBookExecutor {
    fn run_script(
        &mut self,
        plugin_dir: &Path,
        script_key: &str,
        args: &[Value],
        config: &RunnerExecConfig,
    ) -> Result<Value, CoreError> {
        match self {
            Self::Mock(inner) => inner.run_script(plugin_dir, script_key, args, config),
            Self::Java(inner) => inner.run_script(plugin_dir, script_key, args, config),
            Self::Sidecar(inner) => inner.run_script(plugin_dir, script_key, args, config),
        }
    }
}

pub fn build_exec_config(ext: &InstalledExtension, storage_path: &Path) -> RunnerExecConfig {
    let mut plugin_config = BTreeMap::new();
    for (k, raw_schema) in &ext.config_schema {
        if let Some(obj) = raw_schema.as_object() {
            let mode = obj.get("mode").and_then(Value::as_str).unwrap_or("");
            if mode == "database" {
                continue;
            }
            let val = ext
                .user_config
                .get(k)
                .cloned()
                .or_else(|| obj.get("default").cloned())
                .unwrap_or(Value::String(String::new()));
            plugin_config.insert(k.clone(), val);
        } else {
            let val = ext
                .user_config
                .get(k)
                .cloned()
                .unwrap_or_else(|| raw_schema.clone());
            plugin_config.insert(k.clone(), val);
        }
    }
    for (k, v) in &ext.user_config {
        plugin_config.entry(k.clone()).or_insert_with(|| v.clone());
    }
    RunnerExecConfig {
        storage_path: std::path::absolute(storage_path)
            .unwrap_or_else(|_| storage_path.to_path_buf())
            .display()
            .to_string(),
        source_url: ext.source.clone(),
        plugin_config,
        dynamic_config: ext.dynamic_config.clone(),
        browser_bridge_url: String::new(),
        browser_bridge_token: String::new(),
    }
}

pub fn encode_json_string(value: &str) -> Result<String, CoreError> {
    Ok(serde_json::to_string(value)?)
}

pub fn unwrap_vbook_response(raw: &Value) -> Result<(Value, Option<String>), CoreError> {
    let decoded = raw
        .as_str()
        .and_then(|text| serde_json::from_str::<Value>(text).ok())
        .filter(|value| value.get("code").is_some() || value.get("isSuccess").is_some());
    let raw = decoded.as_ref().unwrap_or(raw);
    let Some(obj) = raw.as_object() else {
        return Ok((raw.clone(), None));
    };
    let is_code_error = obj
        .get("code")
        .and_then(|v| v.as_i64().or_else(|| v.as_f64().map(|f| f as i64)))
        .is_some_and(|code| code != 0);
    let is_flag_error = obj
        .get("isSuccess")
        .or_else(|| obj.get("success"))
        .and_then(Value::as_bool)
        .is_some_and(|ok| !ok);

    if is_code_error || is_flag_error {
        let msg = first_non_empty(&[
            read_str_any(obj, &["data", "data2", "error", "message"]),
            "Extension trả về Response.error không kèm mô tả.".to_owned(),
        ]);
        return Err(msg.into());
    }
    if obj.contains_key("data") {
        let data = obj.get("data").cloned().unwrap_or(Value::Null);
        let data2 = obj.get("data2").and_then(|v| {
            v.as_str()
                .map(ToOwned::to_owned)
                .or_else(|| (!v.is_null()).then(|| v.to_string()))
        });
        return Ok((data, data2));
    }
    Ok((raw.clone(), None))
}

fn parse_track_list(data: &Value) -> Vec<VBookTrackEntry> {
    let Some(arr) = data.as_array() else {
        return Vec::new();
    };
    let mut tracks = Vec::with_capacity(arr.len());
    for entry in arr {
        let Some(obj) = entry.as_object() else {
            continue;
        };
        let track_data = read_str_any(obj, &["data", "url"]);
        if track_data.is_empty() {
            continue;
        }
        tracks.push(VBookTrackEntry {
            title: first_non_empty(&[
                read_str_any(obj, &["title", "name"]),
                format!("Server {}", tracks.len() + 1),
            ]),
            data: track_data,
            quality: read_str_any(obj, &["quality"]),
            track_type: read_str_any(obj, &["type"]),
            subtitles: track_subtitles(obj),
            raw: entry.clone(),
        });
    }
    tracks
}

pub(super) fn normalize_vbook_link(host: &str, raw_link: &str) -> String {
    let resolved = if host.is_empty() {
        raw_link.trim().to_owned()
    } else {
        resolve_relative_url(host, raw_link)
    };
    strip_trailing_slash_http(&resolved)
}

pub fn strip_trailing_slash_http(url: &str) -> String {
    let trimmed = url.trim();
    if trimmed.starts_with("https://") || trimmed.starts_with("http://") {
        trimmed.trim_end_matches('/').to_owned()
    } else {
        trimmed.to_owned()
    }
}

pub fn html_to_plain_text(html: &str) -> String {
    let with_breaks = html
        .replace("<br>", "\n")
        .replace("<br/>", "\n")
        .replace("<br />", "\n")
        .replace("</p>", "\n\n")
        .replace("</div>", "\n")
        .replace("</li>", "\n");
    let mut out = String::with_capacity(with_breaks.len());
    let mut in_tag = false;
    for ch in with_breaks.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    let decoded = out
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'");
    let mut cleaned = Vec::new();
    let mut prev_blank = false;
    for line in decoded.lines() {
        let t = line.trim();
        if t.is_empty() {
            if !prev_blank && !cleaned.is_empty() {
                cleaned.push(String::new());
                prev_blank = true;
            }
        } else {
            cleaned.push(t.to_owned());
            prev_blank = false;
        }
    }
    cleaned.join("\n").trim().to_owned()
}

fn read_str_any(obj: &Map<String, Value>, keys: &[&str]) -> String {
    for key in keys {
        if let Some(val) = obj.get(*key) {
            if let Some(s) = val.as_str() {
                let t = s.trim();
                if !t.is_empty() {
                    return t.to_owned();
                }
            } else if val.is_number() || val.is_boolean() {
                return val.to_string();
            }
        }
    }
    String::new()
}

fn first_non_empty(candidates: &[String]) -> String {
    candidates
        .iter()
        .find(|s| !s.trim().is_empty())
        .cloned()
        .unwrap_or_default()
}

fn track_subtitles(track: &Map<String, Value>) -> Vec<Value> {
    let mut subtitles = as_vec(track.get("subtitles"));
    if let Some(data) = track.get("subtitle").and_then(Value::as_str)
        && !data.trim().is_empty()
        && !subtitles.iter().any(|entry| {
            entry
                .as_str()
                .or_else(|| entry.get("data").and_then(Value::as_str))
                == Some(data)
        })
    {
        subtitles.push(json!({ "data": data, "type": track.get("subtitleType") }));
    }
    subtitles
}

fn parse_header_map(value: Option<&Value>) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    let Some(obj) = value.and_then(Value::as_object) else {
        return out;
    };
    for (k, v) in obj {
        if let Some(s) = v.as_str() {
            out.insert(k.clone(), s.to_owned());
        }
    }
    out
}

fn as_vec(value: Option<&Value>) -> Vec<Value> {
    value.and_then(Value::as_array).cloned().unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vbook::model::ExtensionCategory;
    use crate::vbook::package::build_test_zip;

    struct MockExecutor {
        calls: Vec<(String, Vec<Value>, BTreeMap<String, Value>)>,
    }

    impl MockExecutor {
        fn new() -> Self {
            Self { calls: Vec::new() }
        }
    }

    impl VBookScriptExecutor for MockExecutor {
        fn run_script(
            &mut self,
            _plugin_dir: &Path,
            script_key: &str,
            args: &[Value],
            config: &RunnerExecConfig,
        ) -> Result<Value, CoreError> {
            self.calls.push((
                script_key.to_owned(),
                args.to_vec(),
                config.plugin_config.clone(),
            ));
            let res = match script_key {
                "search" => json!({
                    "code": 0,
                    "data": [{
                        "name": "Phàm Nhân Tu Tiên",
                        "link": "/phim/pham-nhan",
                        "cover": "/img/pn.jpg",
                        "description": "Hoạt hình 3D"
                    }],
                    "data2": "2"
                }),
                "detail" => json!({
                    "code": 0,
                    "data": {
                        "name": "Phàm Nhân Tu Tiên",
                        "author": "Vong Ngữ",
                        "detail": "<p>Hàn Lập <b>tu tiên</b>.</p>",
                        "ongoing": true,
                        "genres": ["Tiên hiệp", "3D"],
                        "type": "video"
                    }
                }),
                "page" => json!({
                    "code": 0,
                    "data": ["https://video.example/list?p=1", "https://video.example/list?p=2/"]
                }),
                "toc" => {
                    let u = args.first().and_then(Value::as_str).unwrap_or("");
                    if u.ends_with("p=1") {
                        json!({"code": 0, "data": [{"name": "Tập 1", "url": "/tap-1"}]})
                    } else {
                        json!({"code": 0, "data": [{"name": "Tập 2", "url": "/tap-2"}]})
                    }
                }
                "chap" => json!({
                    "code": 0,
                    "data": [{"title": "Server VIP", "data": "https://video.example/embed/1/"}]
                }),
                "track" => json!({
                    "code": 0,
                    "data": {
                        "type": "native",
                        "data": "https://cdn.example/master.m3u8",
                        "mimeType": "application/x-mpegURL",
                        "headers": {"Referer": "https://video.example"}
                    }
                }),
                "voice" => json!({
                    "code": 0,
                    "data": [{"id": "vi-A", "name": "Nữ Miền Bắc", "language": "vi-VN"}]
                }),
                "tts" => json!({"code": 0, "data": "UklGRgAA"}),
                "language" => {
                    json!({"code": 0, "data": [{"id": "zh", "name": "Trung", "type": "from"}, {"id": "vi", "name": "Việt"}]})
                }
                "model" => json!({"code": 0, "data": [{"id": "fast", "name": "Nhanh"}]}),
                "style" => json!({"code": 0, "data": [{"id": "hanviet", "name": "Kiếm hiệp"}]}),
                "translate" => {
                    json!({"code": 0, "data": {"text": "Xin chào", "segments": [{"src_start": 0}]}})
                }
                "chatStream" => json!({"code": 0, "data": "Chào đạo hữu!"}),
                _ => json!({"code": 1, "data2": "Unknown script"}),
            };
            Ok(res)
        }
    }

    #[test]
    fn chat_packet_stream_relays_tokens_and_returns_final_reply() {
        let data = r#"{"event":"chat_token","text":"Mây"}
{"event":"chat_token","text":" 原文"}
{"event":"chat_status","status":{"type":"thinking","text":"Suy nghĩ"}}
{"ok":true,"result":{"code":0,"data":"Mây 原文"}}
"#;
        let tokens = std::cell::RefCell::new(String::new());
        let statuses = std::cell::RefCell::new(Vec::new());
        let final_reply = read_chat_packets(data.as_bytes(), &|event| match event {
            VBookChatEvent::Token(token) => tokens.borrow_mut().push_str(&token),
            VBookChatEvent::Status(status) => statuses.borrow_mut().push(status),
        })
        .unwrap();
        assert_eq!(statuses.into_inner()[0]["text"], "Suy nghĩ");
        assert_eq!(tokens.into_inner(), "Mây 原文");
        assert_eq!(
            unwrap_runner_result(final_reply).unwrap()["data"],
            "Mây 原文"
        );
        assert!(
            read_chat_packets(
                br#"{"event":"chat_token","text":"partial"}"#.as_slice(),
                &|_| {}
            )
            .is_err()
        );
    }

    #[test]
    fn track_subtitles_accepts_legacy_single_value_without_duplicating_it() {
        let track = json!({
            "subtitles": [{ "data": "en.vtt", "language": "en" }],
            "subtitle": "vi.srt",
            "subtitleType": "srt"
        });
        assert_eq!(
            track_subtitles(track.as_object().unwrap()),
            vec![
                json!({ "data": "en.vtt", "language": "en" }),
                json!({ "data": "vi.srt", "type": "srt" })
            ]
        );
        let duplicate = json!({ "subtitles": ["vi.vtt"], "subtitle": "vi.vtt" });
        assert_eq!(
            track_subtitles(duplicate.as_object().unwrap()),
            vec![json!("vi.vtt")]
        );
    }

    #[test]
    fn parses_all_extension_types_and_categories() {
        for (raw, expected, cat) in [
            ("novel", ExtensionType::Novel, ExtensionCategory::Content),
            (
                "chinese_novel",
                ExtensionType::ChineseNovel,
                ExtensionCategory::Content,
            ),
            ("comic", ExtensionType::Comic, ExtensionCategory::Content),
            ("video", ExtensionType::Video, ExtensionCategory::Content),
            ("audio", ExtensionType::Audio, ExtensionCategory::Content),
            ("podcast", ExtensionType::Audio, ExtensionCategory::Content),
            ("forum", ExtensionType::Forum, ExtensionCategory::Content),
            ("news", ExtensionType::News, ExtensionCategory::Content),
            ("tts", ExtensionType::Tts, ExtensionCategory::Engine),
            (
                "translate",
                ExtensionType::Translate,
                ExtensionCategory::Engine,
            ),
            ("ai", ExtensionType::Ai, ExtensionCategory::Engine),
        ] {
            let parsed = ExtensionType::from_raw(raw);
            assert_eq!(parsed, expected);
            assert_eq!(parsed.category(), cat);
        }
    }

    #[test]
    fn runner_service_handles_video_page_toc_track_and_engine_scripts() {
        let dir = tempfile::tempdir().expect("tempdir");
        let store = VBookExtensionStore::new(dir.path()).expect("store");

        let video_pjson = r#"{
            "metadata": {"name": "Video Demo", "author": "Dev", "version": 1, "source": "https://video.example", "type": "video"},
            "script": {"search": "search.js", "detail": "detail.js", "page": "page.js", "toc": "toc.js", "chap": "chap.js", "track": "track.js"},
            "config": {"quality": {"title": "Chất lượng", "mode": "select", "default": "1080p", "values": ["720p", "1080p"]}}
        }"#;
        let video_zip = build_test_zip(&[("plugin.json", video_pjson.as_bytes())], false);
        let video_ext = store
            .install_from_local_zip("video.zip", &video_zip)
            .expect("install video");
        let caps = video_ext.capabilities();
        assert!(caps.has_search && caps.has_page && caps.has_track && !caps.has_tts);

        let mut cfg = BTreeMap::new();
        cfg.insert("quality".to_owned(), json!("720p"));
        store
            .save_extension_config(&video_ext.id, cfg)
            .expect("save cfg");

        let mut exec = MockExecutor::new();
        let svc = VBookRunnerService::new(&store);
        let found = svc
            .search(&video_ext.id, "pham nhan", None, &mut exec)
            .expect("search");
        assert_eq!(found.items.len(), 1);
        assert_eq!(found.items[0].link, "https://video.example/phim/pham-nhan");
        assert_eq!(found.next.as_deref(), Some("2"));

        let detail = svc
            .detail(
                &video_ext.id,
                "https://video.example/phim/pham-nhan/",
                &mut exec,
            )
            .expect("detail");
        assert_eq!(detail.detail_text, "Hàn Lập tu tiên.");
        assert_eq!(detail.url, "https://video.example/phim/pham-nhan");

        let toc = svc
            .toc(
                &video_ext.id,
                "https://video.example/phim/pham-nhan/",
                &mut exec,
            )
            .expect("toc");
        assert_eq!(toc.len(), 2);
        assert_eq!(toc[0].url, "https://video.example/tap-1");
        assert_eq!(toc[1].url, "https://video.example/tap-2");

        let chap = svc
            .chap(&video_ext.id, &toc[0].url, None, &mut exec)
            .expect("chap");
        let VBookChapterContent::MediaTracks { tracks, .. } = chap else {
            panic!("expected MediaTracks");
        };
        assert_eq!(tracks.len(), 1);
        let resolved = svc
            .resolve_track(&video_ext.id, &tracks[0].data, &mut exec)
            .expect("resolve track");
        assert_eq!(resolved.data, "https://cdn.example/master.m3u8");
        assert_eq!(resolved.track_type, "native");
        assert_eq!(
            exec.calls[0].2.get("quality"),
            Some(&json!("720p")),
            "user_config must override default in RunnerExecConfig"
        );

        // Engine extensions: TTS, Translate, AI
        for (fname, pjson) in [
            (
                "tts.zip",
                r#"{"metadata":{"name":"TTS","type":"tts","version":1},"script":{"voice":"voice.js","tts":"tts.js"}}"#,
            ),
            (
                "tr.zip",
                r#"{"metadata":{"name":"TR","type":"translate","version":1},"script":{"language":"language.js","model":"model.js","style":"style.js","translate":"translate.js"}}"#,
            ),
            (
                "ai.zip",
                r#"{"metadata":{"name":"AI","type":"ai","version":1},"script":{"chatStream":"chat.js"}}"#,
            ),
        ] {
            let z = build_test_zip(&[("plugin.json", pjson.as_bytes())], false);
            let inst = store
                .install_from_local_zip(fname, &z)
                .expect("install engine");
            match inst.ext_type {
                ExtensionType::Tts => {
                    let voices = svc.tts_voices(&inst.id, &mut exec).expect("voices");
                    assert_eq!(voices[0].id, "vi-A");
                    let audio = svc
                        .tts_synthesize(&inst.id, "Xin chào", "vi-A", &mut exec)
                        .expect("tts");
                    assert_eq!(audio.base64_data, "UklGRgAA");
                }
                ExtensionType::Translate => {
                    let meta = svc.translate_meta(&inst.id, &mut exec).expect("meta");
                    assert_eq!(meta.languages.len(), 2);
                    assert_eq!(meta.models[0].id, "fast");
                    assert_eq!(meta.styles[0].id, "hanviet");
                    let tr = svc
                        .translate_text(
                            &inst.id,
                            "你好",
                            "zh",
                            "vi",
                            "chapterContent",
                            "fast",
                            "hanviet",
                            &mut exec,
                        )
                        .expect("tr");
                    assert_eq!(tr.text, "Xin chào");
                }
                ExtensionType::Ai => {
                    let reply = svc
                        .ai_chat(
                            &inst.id,
                            &[json!({"role":"user","content":"Hi"})],
                            "gpt-4o",
                            &mut exec,
                        )
                        .expect("ai");
                    assert_eq!(reply.text, "Chào đạo hữu!");
                }
                _ => unreachable!(),
            }
        }
    }

    #[test]
    fn runtime_config_persists_and_custom_java_path_takes_priority() {
        let dir = tempfile::tempdir().expect("tempdir");
        let empty = load_runtime_config(dir.path()).expect("default load");
        assert_eq!(empty.custom_java_path, None);
        assert!(!empty.prefer_rust);

        let fake_java = dir
            .path()
            .join(if cfg!(windows) { "java.exe" } else { "java" });
        std::fs::write(&fake_java, b"stub").expect("write stub");

        let saved = save_runtime_config(
            dir.path(),
            &RunnerRuntimeConfig {
                custom_java_path: Some(format!("  {}  ", fake_java.display())),
                prefer_rust: true,
            },
        )
        .expect("save cfg");
        assert_eq!(
            saved.custom_java_path.as_deref(),
            Some(fake_java.to_string_lossy().as_ref())
        );

        let reloaded = load_runtime_config(dir.path()).expect("reload cfg");
        assert_eq!(reloaded, saved);

        let chosen = find_java_bin_with_custom(None, Some(&fake_java));
        assert_eq!(chosen.as_deref(), Some(fake_java.as_path()));

        let status = CoreVBookExecutor::probe_status_with_java(false, Some(&fake_java));
        assert_eq!(
            status.java_path.as_deref(),
            Some(fake_java.to_string_lossy().as_ref())
        );
    }

    #[test]
    fn local_runner_laid_down_after_startup_is_detected() {
        let dir = tempfile::tempdir().expect("tempdir");
        let java = dir.path().join("test-java");
        std::fs::write(&java, b"java fixture").expect("write Java fixture");
        let executor = CoreVBookExecutor::open_with_java(false, Some(java))
            .with_local_runner_dir(Some(dir.path().to_path_buf()));
        let before = executor.status(false);

        let jar = dir.path().join("vbook_runner.jar");
        std::fs::write(&jar, b"JAR fixture").expect("write JAR fixture");
        let path_override = env::var(ENV_VBOOK_RUNNER_JAR)
            .ok()
            .map(|raw| PathBuf::from(raw.trim()))
            .filter(|path| path.is_file());
        let expected = path_override.as_deref().unwrap_or(&jar);
        let after = executor.status(false);
        assert!(after.ready);
        assert_eq!(
            after.jar_path.as_deref(),
            Some(expected.to_string_lossy().as_ref())
        );

        std::fs::remove_file(jar).expect("remove JAR fixture");
        assert_eq!(executor.status(false), before);
    }
}
