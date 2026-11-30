use std::collections::HashSet;

use serde::Serialize;
use serde_json::{Value, json};

use super::discovery::{ListSource, field, list_sources};
use super::runner::{VBookRunnerService, VBookScriptExecutor, unwrap_vbook_response};
use crate::CoreError;

#[derive(Debug, Serialize)]
pub struct Article {
    name: String,
    author: String,
    cover: String,
    time: String,
    edited_time: String,
    source_name: String,
    tags: Vec<String>,
    content: String,
    content_format: String,
    comments: Vec<ListSource>,
}

#[derive(Debug, Serialize)]
pub struct ForumPage {
    posts: Vec<Value>,
    page: Option<u64>,
    total_pages: Option<u64>,
    next: Option<String>,
}

pub(super) fn scalar(value: &Value) -> String {
    match value {
        Value::String(s) => s.trim().to_owned(),
        Value::Number(n) => n.to_string(),
        _ => String::new(),
    }
}

fn positive_int(value: &Value) -> Option<u64> {
    value
        .as_u64()
        .or_else(|| value.as_str()?.trim().parse().ok())
        .filter(|n| *n > 0)
}

fn parse_article(data: &Value, address: &str) -> Result<Article, CoreError> {
    let content = field(data, "content");
    if content.is_empty() {
        return Err("Nguồn chưa trả về nội dung bài viết.".into());
    }
    let host = field(data, "host");
    Ok(Article {
        name: field(data, "name"),
        author: field(data, "author"),
        cover: super::catalog::cover_url(
            if host.is_empty() { address } else { &host },
            &field(data, "cover"),
            &field(data, "referrerpolicy"),
        ),
        time: scalar(&data["time"]),
        edited_time: scalar(&data["edited_time"]),
        source_name: field(data, "source_name"),
        tags: data["tags"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(str::trim)
            .filter(|tag| !tag.is_empty())
            .map(str::to_owned)
            .collect(),
        content,
        content_format: field(data, "content_format"),
        comments: list_sources(&data["comments"]),
    })
}

fn parse_forum_page(
    data: &Value,
    next: Option<String>,
    requested: &str,
) -> Result<ForumPage, CoreError> {
    let rows = data
        .as_array()
        .or_else(|| data["posts"].as_array())
        .ok_or_else(|| CoreError::from("Nguồn chưa trả về bài đăng."))?;
    let mut seen = HashSet::new();
    let posts = rows
        .iter()
        .filter(|row| row.is_object())
        .filter(|row| {
            let id = scalar(&row["id"]);
            let floor = scalar(&row["floor"]);
            if !id.is_empty() {
                seen.insert(("id", id))
            } else {
                floor.is_empty() || seen.insert(("floor", floor))
            }
        })
        .cloned()
        .collect();
    Ok(ForumPage {
        posts,
        page: positive_int(&data["page"]),
        total_pages: positive_int(&data["total_pages"]),
        next: next.filter(|token| !token.trim().is_empty() && token != requested),
    })
}

impl VBookRunnerService<'_> {
    pub fn article(
        &self,
        installed_id: &str,
        url: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<Article, CoreError> {
        let (_, result) = self.exec_for(installed_id, "article", &[json!(url)], executor)?;
        let (data, _) = unwrap_vbook_response(&result)?;
        parse_article(&data, url)
    }

    pub fn forum_posts(
        &self,
        installed_id: &str,
        url: &str,
        page: &str,
        executor: &mut dyn VBookScriptExecutor,
    ) -> Result<ForumPage, CoreError> {
        let (_, result) =
            self.exec_for(installed_id, "posts", &[json!(url), json!(page)], executor)?;
        let (data, next) = unwrap_vbook_response(&result)?;
        parse_forum_page(&data, next, page)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn article_preserves_markdown_epoch_and_comment_source() {
        let article = parse_article(&json!({
            "content": "## Tin mới", "content_format": "markdown", "time": 1700000000000_u64,
            "cover": "./art.jpg#script=cover.js", "referrerpolicy": "no-referrer",
            "comments": [{"script":"comments.js","input":"id=A "}, {"script":"../outside.js"}]
        }), "https://example.test/news/item")
        .unwrap();
        assert_eq!(article.content, "## Tin mới");
        assert_eq!(article.content_format, "markdown");
        assert_eq!(article.time, "1700000000000");
        assert_eq!(
            article.cover,
            "https://example.test/news/art.jpg#script=cover.js&referrerpolicy=no-referrer"
        );
        assert_eq!(article.comments.len(), 1);
        assert_eq!(article.comments[0].input, "id=A ");
    }

    #[test]
    fn forum_parses_both_paging_contracts_and_stops_repeated_tokens() {
        let posts = json!([{"id": 1}, {"id": "1"}, {"floor": "#2"}, {"floor": "#2"}, {"content":"anonymous"}]);
        let token = parse_forum_page(&posts, Some("next".into()), "").unwrap();
        assert_eq!(token.posts.len(), 3);
        assert_eq!(token.next.as_deref(), Some("next"));
        let numbered = parse_forum_page(
            &json!({"posts":posts,"page":2,"total_pages":"8"}),
            Some("2".into()),
            "2",
        )
        .unwrap();
        assert_eq!(
            (numbered.page, numbered.total_pages, numbered.next),
            (Some(2), Some(8), None)
        );
    }
}
