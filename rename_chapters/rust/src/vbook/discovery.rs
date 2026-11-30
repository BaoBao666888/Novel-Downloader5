use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::runner::{
    VBookRunnerService, VBookScriptExecutor, VBookSearchItem, html_to_plain_text,
    normalize_vbook_link, strip_trailing_slash_http, unwrap_vbook_response,
};
use crate::CoreError;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ListSource {
    pub title: String,
    pub script: String,
    pub input: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum ItemAction {
    List { source: ListSource },
    Detail { url: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PressListMeta {
    pub author: String,
    pub time: String,
    pub avatar: String,
    pub replies: String,
    pub views: String,
    pub board: String,
    pub latest_author: String,
    pub latest_time: String,
    pub pinned: bool,
    pub locked: bool,
    pub hot: bool,
    pub threads: String,
    pub posts: String,
}

impl PressListMeta {
    fn from_item(item: &Value, host: &str) -> Self {
        use super::press::scalar;
        Self {
            author: field(item, "author"),
            time: scalar(&item["time"]),
            avatar: super::catalog::cover_url(
                host,
                &field(item, "avatar"),
                &field(item, "referrerpolicy"),
            ),
            replies: scalar(&item["replies"]),
            views: scalar(&item["views"]),
            board: field(item, "board"),
            latest_author: field(&item["last_post"], "user"),
            latest_time: scalar(&item["last_post"]["time"]),
            pinned: item["pinned"].as_bool().unwrap_or(false),
            locked: item["locked"].as_bool().unwrap_or(false),
            hot: item["hot"].as_bool().unwrap_or(false),
            threads: scalar(&item["threads"]),
            posts: scalar(&item["posts"]),
        }
    }
}

#[derive(Debug, Serialize)]
pub struct ExploreSection {
    pub layout: String,
    pub shape: String,
    pub title: String,
    pub subtitle: String,
    pub items: Vec<VBookSearchItem>,
    pub lazy: Option<ListSource>,
    pub more: Option<ItemAction>,
}

#[derive(Debug, Serialize)]
pub struct Comment {
    pub name: String,
    pub avatar: String,
    pub content: String,
    pub description: String,
    pub reply_count: u64,
    pub replies: Vec<Comment>,
    pub reply: Option<ListSource>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SourceRequest {
    Home,
    Explore,
    Genre,
    List { source: ListSource, page: String },
    Comments { source: ListSource, page: String },
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SourceResponse {
    Groups {
        groups: Vec<ListSource>,
    },
    Explore {
        sections: Vec<ExploreSection>,
    },
    List {
        items: Vec<VBookSearchItem>,
        next: Option<String>,
    },
    Comments {
        comments: Vec<Comment>,
        next: Option<String>,
    },
}

pub(super) fn field(node: &Value, key: &str) -> String {
    node.get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_owned()
}

pub(super) fn script_path(script: &str) -> bool {
    script.len() <= 240
        && script.ends_with(".js")
        && script.split('/').all(|part| {
            !part.is_empty()
                && part != "."
                && part != ".."
                && !part
                    .chars()
                    .any(|c| c.is_control() || matches!(c, '\\' | ':'))
        })
}

pub(super) fn list_source(node: &Value) -> Option<ListSource> {
    let script = field(node, "script");
    script_path(&script).then(|| ListSource {
        title: field(node, "title"),
        script,
        // These are opaque inputs, including whitespace and slashes in comment IDs.
        input: node
            .get("input")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_owned(),
    })
}

pub(super) fn list_sources(nodes: &Value) -> Vec<ListSource> {
    nodes
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(list_source)
        .collect()
}

fn action(node: &Value, host: &str) -> Option<ItemAction> {
    match field(node, "type").as_str() {
        "list" => {
            let mut source = list_source(node)?;
            source.title = field(node, "name");
            Some(ItemAction::List { source })
        }
        "detail" => {
            let url = normalize_vbook_link(host, &field(node, "input"));
            (!url.is_empty()).then_some(ItemAction::Detail { url })
        }
        _ => None,
    }
}

pub(super) fn parse_items(
    nodes: &Value,
    fallback_host: &str,
    fallback_type: &str,
    dedupe: bool,
) -> Vec<VBookSearchItem> {
    let mut seen = HashSet::new();
    nodes
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|node| {
            let name = field(node, "name");
            let name = if name.is_empty() {
                field(node, "title")
            } else {
                name
            };
            let host = field(node, "host");
            let host = if host.is_empty() {
                fallback_host.to_owned()
            } else {
                host
            };
            let link = field(node, "link");
            let link = normalize_vbook_link(
                &host,
                &if link.is_empty() {
                    field(node, "url")
                } else {
                    link
                },
            );
            let action = action(&node["action"], &host);
            if name.is_empty()
                || (link.is_empty() && action.is_none())
                || (dedupe && !link.is_empty() && !seen.insert(link.clone()))
            {
                return None;
            }
            let item_type = field(node, "type").to_ascii_lowercase();
            Some(VBookSearchItem {
                name,
                cover: super::catalog::cover_url(&host, &field(node, "cover"), &field(node, "referrerpolicy")),
                link,
                description: html_to_plain_text(&field(node, "description")),
                tag: field(node, "tag"),
                item_type: if item_type.is_empty() {
                    fallback_type.to_owned()
                } else {
                    item_type
                },
                action,
                press: matches!(fallback_type, "news" | "forum")
                    .then(|| PressListMeta::from_item(node, &host)),
                host,
            })
        })
        .collect()
}

fn sections(data: &Value, host: &str, fallback_type: &str) -> Vec<ExploreSection> {
    data.as_array()
        .into_iter()
        .flatten()
        .filter_map(|node| {
            let layout = field(node, "type").to_ascii_lowercase();
            if !matches!(
                layout.as_str(),
                "banner"
                    | "horizontal_list"
                    | "grid"
                    | "list"
                    | "ranking"
                    | "chip"
                    | "news_hero"
                    | "news_list"
                    | "board_list"
                    | "thread_list"
            ) {
                return None;
            }
            let lazy = (!node["items"].is_array())
                .then(|| list_source(node))
                .flatten();
            let items = parse_items(&node["items"], host, fallback_type, false);
            if lazy.is_none() && items.is_empty() {
                return None;
            }
            Some(ExploreSection {
                layout,
                shape: field(node, "shape"),
                title: field(node, "title"),
                subtitle: field(node, "subtitle"),
                items,
                lazy,
                more: action(&node["more"], host),
            })
        })
        .collect()
}

fn comments(data: &Value, host: &str, depth: u8) -> Vec<Comment> {
    data.as_array()
        .into_iter()
        .flatten()
        .filter(|node| node.is_object())
        .map(|node| Comment {
            name: field(node, "name"),
            avatar: super::catalog::cover_url(
                host,
                &field(node, "avatar"),
                &field(node, "referrerpolicy"),
            ),
            content: html_to_plain_text(&field(node, "content")),
            description: html_to_plain_text(&field(node, "description")),
            reply_count: node["reply_count"]
                .as_u64()
                .or_else(|| node["reply_count"].as_f64().map(|n| n as u64))
                .unwrap_or_default(),
            replies: if depth < 4 {
                comments(&node["replies"], host, depth + 1)
            } else {
                Vec::new()
            },
            reply: list_source(&node["reply"]),
        })
        .collect()
}

impl VBookRunnerService<'_> {
    pub fn image_script(
        &self,
        installed_id: &str,
        script: &str,
        url: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<String, CoreError> {
        if !script_path(script) || !url.starts_with("https://") {
            return Err("Không thể chạy cách tải ảnh của nguồn này.".into());
        }
        let (_, value) = self.exec_for(installed_id, script, &[json!(url)], executor)?;
        let encoded = value.as_str().ok_or("Nguồn không trả về ảnh.")?.trim();
        if encoded.is_empty()
            || encoded.len() > (24 << 20)
            || !encoded
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'+' | b'/' | b'='))
        {
            return Err("Dữ liệu ảnh từ nguồn không hợp lệ.".into());
        }
        Ok(encoded.to_owned())
    }

    pub fn source_screen(
        &self,
        installed_id: &str,
        request: SourceRequest,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<SourceResponse, CoreError> {
        let (script, args) = match &request {
            SourceRequest::Home => ("home", Vec::new()),
            SourceRequest::Genre => ("genre", Vec::new()),
            SourceRequest::Explore => ("explore", Vec::new()),
            SourceRequest::List { source, page } | SourceRequest::Comments { source, page } => {
                if !script_path(&source.script) {
                    return Err("Tệp danh sách của nguồn không hợp lệ.".into());
                }
                let input = match &request {
                    SourceRequest::List { .. }
                        if source.input.starts_with("https://")
                            || source.input.starts_with("http://") =>
                    {
                        strip_trailing_slash_http(&source.input)
                    }
                    _ => source.input.clone(),
                };
                (source.script.as_str(), vec![json!(input), json!(page)])
            }
        };
        let (ext, raw) = self.exec_for(installed_id, script, &args, executor)?;
        let (data, next) = unwrap_vbook_response(&raw)?;
        let next = next.filter(|s| !s.is_empty());
        Ok(match request {
            SourceRequest::Home | SourceRequest::Genre => SourceResponse::Groups {
                groups: list_sources(&data),
            },
            SourceRequest::Explore => SourceResponse::Explore {
                sections: sections(&data, &ext.source, ext.ext_type.as_str()),
            },
            SourceRequest::List { .. } => SourceResponse::List {
                items: parse_items(&data, &ext.source, ext.ext_type.as_str(), true),
                next,
            },
            SourceRequest::Comments { .. } => SourceResponse::Comments {
                comments: comments(&data, &ext.source, 0),
                next,
            },
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vbook::package::build_test_zip;
    use crate::vbook::runner::RunnerExecConfig;
    use crate::vbook::store::VBookExtensionStore;
    use std::path::Path;

    struct CatalogFixture;

    impl VBookScriptExecutor for CatalogFixture {
        fn run_script(
            &mut self,
            _: &Path,
            script: &str,
            args: &[Value],
            _: &RunnerExecConfig,
        ) -> Result<Value, CoreError> {
            let payload = match script {
                "home" | "genre" => json!({"code":0,"data":[
                    {"title":"Truyện mới","script":"catalog/latest.js","input":"https://fixture.invalid/group/"},
                    {"title":"Invalid","script":"../other.js"}
                ]}),
                "explore" => json!({"code":0,"data":[
                    {"type":"grid","title":"Tải sau","script":"catalog/latest.js"},
                    {"type":"list","items":[
                        {"name":"Tác phẩm","action":{"type":"detail","input":"/book/a"}}
                    ]},
                    {"type":"unknown","items":[{"name":"Skip","link":"/book/b"}]}
                ]}),
                "detail" => json!({"code":0,"data":{
                    "name":"Tác phẩm", "url":"/book/a", "genres":[{"title":"Phiêu lưu","script":"catalog/latest.js"}],
                    "suggests":[{"title":"Có thể bạn thích","script":"catalog/latest.js"}],
                    "reviews":[{"title":"Đánh giá","script":"catalog/latest.js"}],
                    "comment":{"title":"Bình luận","script":"comment.js","input":"  pid=中文/  "}
                }}),
                "catalog/latest.js" => {
                    assert_eq!(
                        args,
                        [json!("https://fixture.invalid/group"), json!("cursor /+")]
                    );
                    json!({"code":0,"data":[{"name":"Tác phẩm","link":"/book/a"},{"name":"Duplicate","link":"/book/a"}],"data2":"next"})
                }
                "comment.js" => {
                    assert_eq!(args, [json!("  pid=中文/  "), json!("")]);
                    json!({"code":0,"data":[
                        {"name":"Bạn đọc","content":"<p>Xin chào</p>","reply_count":2,
                         "avatar":"//cdn.fixture.invalid/user.webp#script=cover.js",
                         "referrerpolicy":"no-referrer",
                         "reply":{"script":"reply.js","input":"r0"}}
                    ]})
                }
                other => panic!("unexpected script {other}"),
            };
            // The native vBook helper can produce a JSON string rather than an object.
            Ok(json!(payload.to_string()))
        }
    }

    #[test]
    fn follows_modern_discovery_and_detail_sources_with_opaque_pagination() {
        let temp = tempfile::tempdir().unwrap();
        let store = VBookExtensionStore::new(temp.path()).unwrap();
        let bytes = build_test_zip(&[("plugin.json", br#"{
            "metadata":{"name":"fixture","source":"https://fixture.invalid","type":"novel"},
            "script":{"home":"home.js","genre":"genre.js","explore":"explore.js","detail":"detail.js"}
        }"#)], false);
        let id = store
            .install_from_local_zip("fixture.zip", &bytes)
            .unwrap()
            .id;
        let service = VBookRunnerService::new(&store);
        let mut runner = CatalogFixture;
        for kind in [SourceRequest::Home, SourceRequest::Genre] {
            let SourceResponse::Groups { groups } =
                service.source_screen(&id, kind, &mut runner).unwrap()
            else {
                panic!("expected groups")
            };
            assert_eq!(groups.len(), 1);
            let SourceResponse::List { items, next } = service
                .source_screen(
                    &id,
                    SourceRequest::List {
                        source: groups[0].clone(),
                        page: "cursor /+".into(),
                    },
                    &mut runner,
                )
                .unwrap()
            else {
                panic!("expected items")
            };
            assert_eq!(items.len(), 1);
            assert_eq!(next.as_deref(), Some("next"));
        }
        let SourceResponse::Explore { sections } = service
            .source_screen(&id, SourceRequest::Explore, &mut runner)
            .unwrap()
        else {
            panic!("expected sections")
        };
        assert_eq!(sections.len(), 2);
        assert!(sections[0].lazy.is_some());
        assert_eq!(
            sections[1].items[0].action,
            Some(ItemAction::Detail {
                url: "https://fixture.invalid/book/a".into()
            })
        );

        let detail = service
            .detail(&id, "https://fixture.invalid/book/old", &mut runner)
            .unwrap();
        assert_eq!(detail.url, "https://fixture.invalid/book/a");
        assert_eq!(detail.suggestions.len(), 1);
        assert_eq!(detail.genre_sources.len(), 1);
        assert_eq!(detail.reviews.len(), 1);
        let SourceResponse::Comments { comments, .. } = service
            .source_screen(
                &id,
                SourceRequest::Comments {
                    source: detail.comments[0].clone(),
                    page: String::new(),
                },
                &mut runner,
            )
            .unwrap()
        else {
            panic!("expected comments")
        };
        assert_eq!(comments[0].content, "Xin chào");
        assert_eq!(
            comments[0].avatar,
            "https://cdn.fixture.invalid/user.webp#script=cover.js&referrerpolicy=no-referrer"
        );
        assert_eq!(comments[0].reply.as_ref().unwrap().input, "r0");
    }
}
