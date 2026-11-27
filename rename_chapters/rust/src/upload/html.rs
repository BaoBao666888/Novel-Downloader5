use std::fmt::Write as _;

use crate::CoreError;
use crate::upload::protocol::{canonical_wiki_book_path, resolve_wiki_url};
use crate::upload::reconcile::{BookCountObservation, HistoryEntry, parse_history_message};

const VOID_TAGS: &[&str] = &[
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
    "track", "wbr",
];

#[derive(Debug, Clone)]
enum HtmlNode {
    Element(ElementNode),
    Text(String),
}

#[derive(Debug, Clone)]
struct ElementNode {
    tag: String,
    attrs: Vec<(String, String)>,
    children: Vec<HtmlNode>,
}

impl ElementNode {
    fn attr(&self, name: &str) -> Option<&str> {
        self.attrs
            .iter()
            .rev()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.as_str())
    }

    fn has_class(&self, class_name: &str) -> bool {
        self.attr("class")
            .is_some_and(|raw| raw.split_whitespace().any(|c| c == class_name))
    }

    fn has_id(&self, id: &str) -> bool {
        self.attr("id").is_some_and(|v| v == id)
    }

    fn child_elements(&self) -> impl Iterator<Item = &ElementNode> {
        self.children.iter().filter_map(|node| match node {
            HtmlNode::Element(el) => Some(el),
            HtmlNode::Text(_) => None,
        })
    }

    fn find_all<'a>(
        &'a self,
        predicate: &dyn Fn(&ElementNode) -> bool,
        out: &mut Vec<&'a ElementNode>,
    ) {
        if predicate(self) {
            out.push(self);
        }
        for child in self.child_elements() {
            child.find_all(predicate, out);
        }
    }

    fn find_first(&self, predicate: &dyn Fn(&ElementNode) -> bool) -> Option<&ElementNode> {
        if predicate(self) {
            return Some(self);
        }
        for child in self.child_elements() {
            if let Some(found) = child.find_first(predicate) {
                return Some(found);
            }
        }
        None
    }

    fn text_excluding(&self, skip: Option<&ElementNode>) -> String {
        fn collect(node: &ElementNode, skip: Option<&ElementNode>, out: &mut String) {
            if let Some(target) = skip
                && std::ptr::eq(node, target)
            {
                return;
            }
            if node.tag == "script" || node.tag == "style" {
                return;
            }
            for child in &node.children {
                match child {
                    HtmlNode::Text(text) => out.push_str(text),
                    HtmlNode::Element(el) => {
                        if el.tag == "br" {
                            out.push(' ');
                        }
                        collect(el, skip, out);
                    }
                }
            }
        }
        let mut raw = String::new();
        collect(self, skip, &mut raw);
        let decoded = decode_html_entities(&raw);
        decoded.split_whitespace().collect::<Vec<_>>().join(" ")
    }

    fn paragraphs(&self) -> String {
        fn collect(node: &ElementNode, output: &mut String) {
            if matches!(node.tag.as_str(), "script" | "style" | "template") {
                return;
            }
            let block = matches!(node.tag.as_str(), "br" | "p" | "div" | "li" | "blockquote");
            if block {
                output.push('\n');
            }
            for child in &node.children {
                match child {
                    HtmlNode::Text(text) => output.push_str(text),
                    HtmlNode::Element(child) => collect(child, output),
                }
            }
            if block && node.tag != "br" {
                output.push('\n');
            }
        }
        let mut raw = String::new();
        collect(self, &mut raw);
        decode_html_entities(&raw)
            .lines()
            .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
            .filter(|line| !line.is_empty())
            .collect::<Vec<_>>()
            .join("\n")
    }

    fn text(&self) -> String {
        self.text_excluding(None)
    }
}

pub fn decode_html_entities(raw: &str) -> String {
    if !raw.contains('&') {
        return raw.to_owned();
    }
    let mut out = String::with_capacity(raw.len());
    let mut rest = raw;
    while let Some(amp) = rest.find('&') {
        out.push_str(&rest[..amp]);
        let after_amp = &rest[amp + 1..];
        if let Some(semi) = after_amp.find(';')
            && semi <= 12
        {
            let entity = &after_amp[..semi];
            let replacement = match entity {
                "amp" => Some('&'),
                "lt" => Some('<'),
                "gt" => Some('>'),
                "quot" => Some('"'),
                "#39" | "apos" => Some('\''),
                "nbsp" => Some(' '),
                _ if entity.starts_with("#x") || entity.starts_with("#X") => {
                    u32::from_str_radix(&entity[2..], 16)
                        .ok()
                        .and_then(char::from_u32)
                }
                _ if entity.starts_with('#') => {
                    entity[1..].parse::<u32>().ok().and_then(char::from_u32)
                }
                _ => None,
            };
            if let Some(ch) = replacement {
                out.push(ch);
                rest = &after_amp[semi + 1..];
                continue;
            }
        }
        out.push('&');
        rest = after_amp;
    }
    out.push_str(rest);
    out
}

fn parse_attributes(raw: &str) -> (Vec<(String, String)>, bool) {
    let bytes = raw.as_bytes();
    let len = bytes.len();
    let mut pos = 0usize;
    let mut attrs = Vec::new();
    let mut self_closing = false;

    while pos < len {
        while pos < len && bytes[pos].is_ascii_whitespace() {
            pos += 1;
        }
        if pos >= len {
            break;
        }
        if bytes[pos] == b'/' {
            self_closing = true;
            pos += 1;
            continue;
        }
        let name_start = pos;
        while pos < len
            && !bytes[pos].is_ascii_whitespace()
            && bytes[pos] != b'='
            && bytes[pos] != b'/'
        {
            pos += 1;
        }
        if pos == name_start {
            pos += 1;
            continue;
        }
        let name = raw[name_start..pos].to_ascii_lowercase();
        while pos < len && bytes[pos].is_ascii_whitespace() {
            pos += 1;
        }
        let value = if pos < len && bytes[pos] == b'=' {
            pos += 1;
            while pos < len && bytes[pos].is_ascii_whitespace() {
                pos += 1;
            }
            if pos < len && (bytes[pos] == b'"' || bytes[pos] == b'\'') {
                let quote = bytes[pos];
                pos += 1;
                let val_start = pos;
                while pos < len && bytes[pos] != quote {
                    pos += 1;
                }
                let val = decode_html_entities(&raw[val_start..pos]);
                if pos < len {
                    pos += 1;
                }
                val
            } else {
                let val_start = pos;
                while pos < len && !bytes[pos].is_ascii_whitespace() && bytes[pos] != b'>' {
                    pos += 1;
                }
                let slice = raw[val_start..pos].trim_end_matches('/');
                if raw[val_start..pos].ends_with('/') {
                    self_closing = true;
                }
                decode_html_entities(slice)
            }
        } else {
            String::new()
        };
        attrs.push((name, value));
    }

    (attrs, self_closing)
}

fn find_tag_end(html: &str, start: usize) -> Option<usize> {
    let bytes = html.as_bytes();
    let mut i = start;
    let mut quote: Option<u8> = None;
    while i < bytes.len() {
        let b = bytes[i];
        match quote {
            Some(q) if b == q => quote = None,
            Some(_) => {}
            None if b == b'"' || b == b'\'' => quote = Some(b),
            None if b == b'>' => return Some(i),
            None => {}
        }
        i += 1;
    }
    None
}

fn find_ci_substr(haystack: &str, start: usize, needle_lower: &str) -> Option<usize> {
    let slice = &haystack[start..];
    let n_len = needle_lower.len();
    if n_len == 0 {
        return Some(start);
    }
    let h_bytes = slice.as_bytes();
    let n_bytes = needle_lower.as_bytes();
    if h_bytes.len() < n_len {
        return None;
    }
    for idx in 0..=h_bytes.len() - n_len {
        if h_bytes[idx..idx + n_len].eq_ignore_ascii_case(n_bytes) {
            return Some(start + idx);
        }
    }
    None
}

fn parse_html(html: &str) -> ElementNode {
    let mut stack = vec![ElementNode {
        tag: "__root__".to_owned(),
        attrs: Vec::new(),
        children: Vec::new(),
    }];

    let mut pos = 0usize;
    let len = html.len();
    while pos < len {
        let Some(rel_lt) = html[pos..].find('<') else {
            if pos < len {
                stack
                    .last_mut()
                    .expect("root")
                    .children
                    .push(HtmlNode::Text(html[pos..].to_owned()));
            }
            break;
        };
        let lt = pos + rel_lt;
        if lt > pos {
            stack
                .last_mut()
                .expect("root")
                .children
                .push(HtmlNode::Text(html[pos..lt].to_owned()));
        }

        if html[lt..].starts_with("<!--") {
            if let Some(rel_end) = html[lt + 4..].find("-->") {
                pos = lt + 4 + rel_end + 3;
                continue;
            }
            break;
        }

        if html[lt..].starts_with("<!") || html[lt..].starts_with("<?") {
            if let Some(gt) = find_tag_end(html, lt + 2) {
                pos = gt + 1;
                continue;
            }
            break;
        }

        let Some(gt) = find_tag_end(html, lt + 1) else {
            break;
        };
        let inside = html[lt + 1..gt].trim();
        pos = gt + 1;

        if inside.is_empty() {
            continue;
        }

        if let Some(closing) = inside.strip_prefix('/') {
            let tag = closing
                .split_whitespace()
                .next()
                .unwrap_or("")
                .to_ascii_lowercase();
            if let Some(open_idx) = stack
                .iter()
                .rposition(|el| el.tag == tag && el.tag != "__root__")
            {
                while stack.len() > open_idx {
                    let finished = stack.pop().expect("non-empty");
                    stack
                        .last_mut()
                        .expect("parent")
                        .children
                        .push(HtmlNode::Element(finished));
                }
            }
            continue;
        }

        let mut split_at = inside.len();
        for (i, ch) in inside.char_indices() {
            if ch.is_ascii_whitespace() || ch == '/' {
                split_at = i;
                break;
            }
        }
        let tag = inside[..split_at].to_ascii_lowercase();
        if tag.is_empty() || !tag.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
            continue;
        }

        if tag == "li"
            && let Some(open_li) = stack.iter().rposition(|el| el.tag == "li")
            && !stack[open_li + 1..]
                .iter()
                .any(|el| el.tag == "ul" || el.tag == "ol")
        {
            while stack.len() > open_li {
                let finished = stack.pop().expect("non-empty");
                stack
                    .last_mut()
                    .expect("parent")
                    .children
                    .push(HtmlNode::Element(finished));
            }
        }

        let attr_slice = &inside[split_at..];
        let (attrs, mut self_closing) = parse_attributes(attr_slice);
        if VOID_TAGS.contains(&tag.as_str()) {
            self_closing = true;
        }

        if tag == "script" || tag == "style" {
            let close_pat = format!("</{tag}");
            if let Some(close_pos) = find_ci_substr(html, pos, &close_pat)
                && let Some(close_gt) = find_tag_end(html, close_pos + close_pat.len())
            {
                pos = close_gt + 1;
            }
            continue;
        }

        if tag == "textarea" && !self_closing {
            let Some(close) = find_ci_substr(html, pos, "</textarea") else {
                break;
            };
            let Some(end) = find_tag_end(html, close + "</textarea".len()) else {
                break;
            };
            let value = &html[pos..close];
            let value = value
                .strip_prefix("\r\n")
                .or_else(|| value.strip_prefix(['\r', '\n']))
                .unwrap_or(value);
            stack
                .last_mut()
                .expect("root")
                .children
                .push(HtmlNode::Element(ElementNode {
                    tag,
                    attrs,
                    children: vec![HtmlNode::Text(value.to_owned())],
                }));
            pos = end + 1;
            continue;
        }

        let el = ElementNode {
            tag,
            attrs,
            children: Vec::new(),
        };
        if self_closing {
            stack
                .last_mut()
                .expect("parent")
                .children
                .push(HtmlNode::Element(el));
        } else {
            stack.push(el);
        }
    }

    while stack.len() > 1 {
        let finished = stack.pop().expect("non-empty");
        stack
            .last_mut()
            .expect("parent")
            .children
            .push(HtmlNode::Element(finished));
    }

    stack.pop().expect("root")
}

/// Mã hóa component URL theo RFC 3986 (giữ `[A-Za-z0-9-_.~]`, UTF-8 sang `%XX`).
pub fn percent_encode_component(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for byte in raw.as_bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            out.push(*byte as char);
        } else {
            let _ = write!(out, "%{byte:02X}");
        }
    }
    out
}

pub fn percent_decode_utf8(raw: &str) -> Result<String, CoreError> {
    let bytes = raw.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0usize;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return Err("Chuỗi percent-encoding không hợp lệ.".into());
            }
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3])
                .map_err(|_| "Chuỗi percent-encoding không hợp lệ.")?;
            let decoded =
                u8::from_str_radix(hex, 16).map_err(|_| "Chuỗi percent-encoding không hợp lệ.")?;
            out.push(decoded);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "Chuỗi UTF-8 giải mã từ URL không hợp lệ.".into())
}

pub fn is_cloudflare_challenge(html: &str) -> bool {
    let lower = html.to_ascii_lowercase();
    if lower.contains("cf-chl-") || lower.contains("challenge-platform") {
        return true;
    }
    if let Some(title_start) = lower.find("<title")
        && let Some(gt) = lower[title_start..].find('>')
    {
        let title_body = lower[title_start + gt + 1..].trim_start();
        if title_body.starts_with("just a moment") || title_body.starts_with("attention required") {
            return true;
        }
    }
    false
}

pub(crate) const WIKI_SESSION_EXPIRED: &str = "Phiên đăng nhập đã hết hạn.";
pub(crate) const WIKI_BROWSER_VERIFICATION: &str = "Mở trình duyệt để xác thực.";

pub fn guard_read_html<'a>(status: u16, url: &str, html: &'a str) -> Result<&'a str, CoreError> {
    let lower_url = url.to_ascii_lowercase();
    let has_login_redirect = ["/dang-nhap", "/login"].iter().any(|needle| {
        lower_url.find(needle).is_some_and(|idx| {
            let after = lower_url.as_bytes().get(idx + needle.len()).copied();
            matches!(after, None | Some(b'?') | Some(b'#') | Some(b'/'))
        })
    });
    if status == 401 || has_login_redirect {
        return Err(WIKI_SESSION_EXPIRED.into());
    }
    if status == 403 || is_cloudflare_challenge(html) {
        return Err(WIKI_BROWSER_VERIFICATION.into());
    }
    if !(200..300).contains(&status) {
        return Err(format!("HTTP {status}").into());
    }
    Ok(html)
}

fn user_slug_from_href(href: &str, allowed_host: &str) -> Option<String> {
    let resolved = resolve_wiki_url(href, allowed_host).ok()?;
    let parsed = crate::upload::protocol::parse_https_url(&resolved).ok()?;
    if parsed.port.is_some() || parsed.host != allowed_host.to_ascii_lowercase() {
        return None;
    }
    let trimmed = parsed.path.trim_end_matches('/');
    let encoded_slug = trimmed.strip_prefix("/user/")?;
    if encoded_slug.is_empty() || encoded_slug.contains('/') {
        return None;
    }
    let decoded = percent_decode_utf8(encoded_slug).ok()?;
    if decoded.is_empty()
        || decoded
            .chars()
            .any(|c| matches!(c, '/' | '\\' | '?' | '#') || c.is_control())
    {
        return None;
    }
    Some(decoded)
}

pub fn parse_current_account(html: &str, allowed_host: &str) -> String {
    let root = parse_html(html);

    let mut preferred_containers = Vec::new();
    root.find_all(
        &|el| el.has_id("ddUser") || el.tag == "nav" || el.has_class("side-nav"),
        &mut preferred_containers,
    );

    for container in preferred_containers {
        let mut links = Vec::new();
        container.find_all(&|el| el.tag == "a" && el.attr("href").is_some(), &mut links);
        for link in links {
            if link.text().contains("Hồ sơ của tôi")
                && let Some(href) = link.attr("href")
                && let Some(slug) = user_slug_from_href(href, allowed_host)
            {
                return slug;
            }
        }
    }

    let mut all_links = Vec::new();
    root.find_all(
        &|el| el.tag == "a" && el.attr("href").is_some(),
        &mut all_links,
    );
    for link in all_links {
        if link.text().contains("Hồ sơ của tôi")
            && let Some(href) = link.attr("href")
            && let Some(slug) = user_slug_from_href(href, allowed_host)
        {
            return slug;
        }
    }

    String::new()
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HistoryPage {
    pub rows: Vec<HistoryEntry>,
    pub last: usize,
}

pub fn parse_history_page(html: &str, start: usize) -> Result<HistoryPage, CoreError> {
    let root = parse_html(html);
    let Some(list) = root.find_first(&|el| el.has_class("report-history-list")) else {
        return Err("Chưa đọc được lịch sử truyện.".into());
    };

    let mut rows = Vec::new();
    for item in list.child_elements().filter(|el| el.tag == "li") {
        let body = item.find_first(&|el| el.has_class("report-message"));
        let actor = body.and_then(|msg| {
            msg.find_first(&|el| {
                el.tag == "a"
                    && el
                        .attr("href")
                        .is_some_and(|href| href.starts_with("/user/"))
            })
        });
        let account = actor
            .and_then(|a| a.attr("href"))
            .and_then(|href| {
                let raw = href
                    .strip_prefix("/user/")?
                    .split('?')
                    .next()?
                    .trim_end_matches('/');
                percent_decode_utf8(raw).ok()
            })
            .unwrap_or_default();
        let message = body
            .map(|msg| msg.text_excluding(actor))
            .unwrap_or_default();
        rows.push(parse_history_message(&account, &message));
    }

    let mut pager_nodes = Vec::new();
    root.find_all(
        &|el| el.attr("data-action") == Some("loadBookHistory") && el.attr("data-start").is_some(),
        &mut pager_nodes,
    );
    let max_start = pager_nodes
        .into_iter()
        .filter_map(|el| el.attr("data-start")?.trim().parse::<usize>().ok())
        .max()
        .unwrap_or(start);

    Ok(HistoryPage {
        rows,
        last: start.max(max_start),
    })
}

pub fn parse_chapter_count_text(raw: &str) -> Option<usize> {
    let trimmed = raw.trim();
    if trimmed.starts_with('-') || !trimmed.chars().any(|c| c.is_ascii_digit()) {
        return None;
    }
    let digits: String = trimmed.chars().filter(char::is_ascii_digit).collect();
    let count: i32 = digits.parse().ok()?;
    usize::try_from(count).ok()
}

pub fn parse_abbr_u64(raw: &str) -> Option<u64> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.starts_with('-') {
        return None;
    }
    let upper = trimmed.to_ascii_uppercase();
    let last = upper.as_bytes().last().copied()?;
    let mult = match last {
        b'K' => Some(1_000.0_f64),
        b'M' => Some(1_000_000.0_f64),
        b'B' => Some(1_000_000_000.0_f64),
        _ => None,
    };
    if let Some(scale) = mult {
        let prefix = upper[..upper.len() - 1].trim().replace(',', ".");
        let val: f64 = prefix.parse().ok()?;
        if val.is_finite() && val >= 0.0 {
            return Some((val * scale) as u64);
        }
        return None;
    }
    let digits: String = upper.chars().filter(char::is_ascii_digit).collect();
    if digits.is_empty() {
        return None;
    }
    digits.parse::<u64>().ok()
}

fn days_from_civil(year: i64, month: u32, day: u32) -> i64 {
    let y = year - i64::from(month <= 2);
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let m = i64::from(month);
    let d = i64::from(day);
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

pub fn parse_vn_date_ts(raw: &str) -> (String, i64) {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return (String::new(), 0);
    }
    let no_bullet = trimmed.trim_start_matches(['-', '–', '—', ' ']);
    let after_label = match no_bullet.split_once(':') {
        Some((prefix, rest)) if !prefix.chars().any(|c| c.is_ascii_digit()) => rest.trim(),
        _ => no_bullet,
    };
    let normalized = after_label.replace(['.', '-'], "/");
    let date_token = normalized.split_whitespace().next().unwrap_or("");
    let parts: Vec<&str> = date_token.split('/').collect();
    if parts.len() < 3 {
        return (String::new(), 0);
    }
    let parsed = if parts[0].len() == 4 {
        (
            parts[0].parse::<i64>().ok(),
            parts[1].parse::<u32>().ok(),
            parts[2].parse::<u32>().ok(),
        )
    } else {
        (
            parts[2].parse::<i64>().ok(),
            parts[1].parse::<u32>().ok(),
            parts[0].parse::<u32>().ok(),
        )
    };
    let (Some(year), Some(month), Some(day)) = parsed else {
        return (String::new(), 0);
    };
    if !(1970..=2100).contains(&year) || !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return (String::new(), 0);
    }
    let iso = format!("{year:04}-{month:02}-{day:02}");
    let ts_ms = days_from_civil(year, month, day) * 86_400_000;
    (iso, ts_ms)
}

#[derive(Debug, Default)]
struct ParsedWikiMeta {
    author: String,
    status: String,
    tags: Vec<String>,
    views: Option<u64>,
    rating: Option<u64>,
    updated_text: String,
    updated_ts: i64,
    cover_url: Option<String>,
}

fn extract_wiki_meta(container: &ElementNode, root: &ElementNode, host: &str) -> ParsedWikiMeta {
    let mut meta = ParsedWikiMeta::default();
    let mut author_nodes = Vec::new();
    container.find_all(&|el| el.has_class("book-author"), &mut author_nodes);
    for (idx, p) in author_nodes.into_iter().enumerate() {
        let text = p.text();
        if idx == 0 {
            meta.author = text;
            continue;
        }
        let has_status_link = p
            .find_first(&|el| {
                el.tag == "a"
                    && el
                        .attr("href")
                        .is_some_and(|href| href.to_ascii_lowercase().contains("status="))
            })
            .is_some();
        if has_status_link {
            meta.status = text;
        } else if !text.is_empty() {
            meta.tags.push(text);
        }
    }

    let mut stat_nodes = Vec::new();
    container.find_all(&|el| el.has_class("book-stats"), &mut stat_nodes);
    for span in stat_nodes {
        let icon = span.find_first(&|el| el.tag == "i");
        let ready = span.find_first(&|el| el.attr("data-ready").is_some());
        let raw_val = match ready {
            Some(node) => node.text(),
            None => span.text_excluding(icon),
        };
        let icon_name = match icon {
            Some(ic) if ic.has_class("material-icons") => ic.text(),
            Some(ic) => ic
                .attr("class")
                .and_then(|c| c.split_whitespace().next())
                .unwrap_or("")
                .to_owned(),
            None => String::new(),
        };
        if icon_name == "visibility" {
            meta.views = parse_abbr_u64(&raw_val);
        } else if icon_name == "star" {
            meta.rating = parse_abbr_u64(&raw_val);
        }
    }

    if let Some(upd) = container.find_first(&|el| el.has_class("book-last-update")) {
        let raw = upd.text();
        let cleaned = match raw.split_once(':') {
            Some((label, rest)) if !label.chars().any(|c| c.is_ascii_digit()) => rest.trim(),
            _ => raw.trim(),
        };
        meta.updated_text = cleaned.to_owned();
        let (iso, ts) = parse_vn_date_ts(cleaned);
        if meta.updated_text.is_empty() {
            meta.updated_text = iso;
        }
        meta.updated_ts = ts;
    }

    let cover = container
        .find_first(&|el| el.has_class("book-cover"))
        .or_else(|| root.find_first(&|el| el.has_class("book-cover")))
        .and_then(|box_el| box_el.find_first(&|el| el.tag == "img"))
        .and_then(|img| img.attr("src").or_else(|| img.attr("data-src")))
        .map(str::trim)
        .filter(|src| !src.is_empty());
    if let Some(src) = cover {
        meta.cover_url = resolve_wiki_url(src, host).ok();
    }

    meta
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorksBookMatch {
    pub url: Option<String>,
    pub count: Option<BookCountObservation>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorksPageResult {
    pub matched: Option<WorksBookMatch>,
    pub next_cursor: usize,
}

fn find_pagination_starts(root: &ElementNode) -> Vec<usize> {
    let mut pagers = Vec::new();
    root.find_all(
        &|el| el.tag == "ul" && el.has_class("pagination"),
        &mut pagers,
    );
    let mut starts = Vec::new();
    for pager in pagers {
        let mut anchors = Vec::new();
        pager.find_all(
            &|el| el.tag == "a" && el.attr("data-start").is_some(),
            &mut anchors,
        );
        for a in anchors {
            if let Some(n) = a
                .attr("data-start")
                .and_then(|s| s.trim().parse::<usize>().ok())
            {
                starts.push(n);
            }
        }
    }
    starts
}

fn works_book_nodes(list: &ElementNode) -> Vec<&ElementNode> {
    let mut infos: Vec<_> = list
        .child_elements()
        .filter(|child| child.has_class("book-info"))
        .collect();
    if infos.is_empty() {
        list.find_all(&|el| el.has_class("book-info"), &mut infos);
    }
    infos
}

pub(crate) fn parse_works_catalog_page(
    html: &str,
    host: &str,
) -> Result<(Option<usize>, Vec<crate::wiki_works::WorkRow>), CoreError> {
    let root = parse_html(html);
    let total = root
        .find_first(&|el| el.has_class("book-count"))
        .and_then(|node| parse_chapter_count_text(&node.text()));
    let list = root
        .find_first(&|el| el.has_class("book-list"))
        .ok_or("Trang không có danh sách Works.")?;
    let rows = works_book_nodes(list)
        .into_iter()
        .map(|info| {
            let id = info
                .find_first(&|el| el.tag == "input" && el.attr("name") == Some("bookId"))
                .and_then(|node| node.attr("value"))
                .filter(|id| !id.trim().is_empty())
                .ok_or("Một mục Works thiếu ID truyện.")?;
            let title = info
                .find_first(&|el| el.has_class("book-title"))
                .ok_or("Một mục Works thiếu tên truyện.")?;
            let url = resolve_wiki_url(title.attr("href").unwrap_or_default(), host)?;
            canonical_wiki_book_path(&url, host)?;
            let chapter_count = info
                .find_first(&|el| el.has_class("book-chapter-count"))
                .and_then(|el| parse_chapter_count_text(&el.text()));
            let meta = extract_wiki_meta(info, &root, host);
            Ok(crate::wiki_works::WorkRow {
                id: id.to_owned(),
                title: title.text(),
                url: Some(url),
                chapter_count,
                checked_chapters: None,
                local_only: false,
                author: meta.author,
                status: meta.status,
                updated_text: meta.updated_text,
                updated_ts: meta.updated_ts,
                views: meta.views,
                rating: meta.rating,
                tags: meta.tags,
                notes: String::new(),
                extra_links: Vec::new(),
                cover_url: meta.cover_url,
                new_chapters: None,
                summary: String::new(),
                volumes: Vec::new(),
                volumes_checked: false,
            })
        })
        .collect::<Result<_, CoreError>>()?;
    Ok((total, rows))
}

pub fn parse_works_page(
    html: &str,
    book_id: &str,
    current_cursor: usize,
    allowed_host: &str,
) -> Result<WorksPageResult, CoreError> {
    let root = parse_html(html);
    let Some(list) = root.find_first(&|el| el.has_class("book-list")) else {
        return Err("Chưa đọc được Works.".into());
    };

    let next_cursor = find_pagination_starts(&root)
        .into_iter()
        .filter(|&n| n > current_cursor)
        .min()
        .unwrap_or(0);

    let infos = works_book_nodes(list);

    let matched = infos.into_iter().find_map(|info| {
        info.find_first(&|el| {
            el.tag == "input"
                && el.attr("name") == Some("bookId")
                && el.attr("value") == Some(book_id)
        })?;
        let title_node = info.find_first(&|el| el.has_class("book-title"))?;
        let title_text = title_node.text();
        let url = title_node.attr("href").and_then(|href| {
            let resolved = resolve_wiki_url(href, allowed_host).ok()?;
            canonical_wiki_book_path(&resolved, allowed_host).ok()?;
            Some(resolved)
        });
        let count = info
            .find_first(&|el| el.has_class("book-chapter-count"))
            .and_then(|el| parse_chapter_count_text(&el.text()))
            .map(|n| BookCountObservation {
                book_id: book_id.to_owned(),
                title: title_text,
                count: n,
                source: "works".to_owned(),
            });
        Some(WorksBookMatch { url, count })
    });

    Ok(WorksPageResult {
        matched,
        next_cursor,
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CountDetail {
    pub id: String,
    pub title: String,
    pub count: Option<usize>,
    pub key: String,
    pub rotate: usize,
}

fn is_ident_char(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || byte == b'_'
}

fn parse_js_string_var(html: &str, key: &str) -> String {
    let bytes = html.as_bytes();
    let mut search_from = 0usize;
    while let Some(rel) = html[search_from..].find(key) {
        let start = search_from + rel;
        let end = start + key.len();
        search_from = end;

        if start > 0 && is_ident_char(bytes[start - 1]) {
            continue;
        }
        if end < bytes.len() && is_ident_char(bytes[end]) {
            continue;
        }
        let mut cursor = end;
        while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
            cursor += 1;
        }
        if cursor >= bytes.len() || bytes[cursor] != b'=' {
            continue;
        }
        cursor += 1;
        while cursor < bytes.len() && bytes[cursor].is_ascii_whitespace() {
            cursor += 1;
        }
        if cursor >= bytes.len() || (bytes[cursor] != b'"' && bytes[cursor] != b'\'') {
            continue;
        }
        let quote = bytes[cursor];
        cursor += 1;
        let val_start = cursor;
        while cursor < bytes.len() && bytes[cursor] != quote && bytes[cursor] != b'\n' {
            cursor += 1;
        }
        if cursor < bytes.len() && bytes[cursor] == quote && cursor > val_start {
            return html[val_start..cursor].to_owned();
        }
    }
    String::new()
}

fn parse_fuzzy_sign_rotate(html: &str) -> Result<usize, CoreError> {
    let Some(fn_pos) = html.find("function") else {
        return Ok(0);
    };
    let mut scan = fn_pos;
    while let Some(pos) = html[scan..].find("function") {
        let abs = scan + pos;
        let after_fn = html[abs + "function".len()..].trim_start();
        if let Some(after_name) = after_fn.strip_prefix("fuzzySign") {
            let trimmed = after_name.trim_start();
            if trimmed.starts_with('(')
                && let Some(open_brace) = trimmed.find('{')
                && let Some(close_brace) = trimmed[open_brace + 1..].find('}')
            {
                let body = &trimmed[open_brace + 1..open_brace + 1 + close_brace];
                let compact: String = body.chars().filter(|c| !c.is_whitespace()).collect();
                if let Some(first_sub) = compact.find("text.substring(")
                    && let Some(first_end) = compact[first_sub + 15..].find(')')
                {
                    let n_str = &compact[first_sub + 15..first_sub + 15 + first_end];
                    if let Ok(n) = n_str.parse::<usize>() {
                        let after_first = &compact[first_sub + 15 + first_end + 1..];
                        if let Some(after_plus) = after_first.strip_prefix("+text.substring(")
                            && let Some(second_end) = after_plus.find(')')
                        {
                            let arg = &after_plus[..second_end];
                            let valid =
                                arg == "0" || arg == format!("0,{n}") || arg == format!("0{n}");
                            if valid {
                                return Ok(n);
                            }
                        }
                    }
                }
                return Err("Cách ký mục lục đã đổi.".into());
            }
        }
        scan = abs + "function".len();
    }
    Ok(0)
}

fn detail_id(root: &ElementNode, html: &str) -> String {
    root.find_first(&|el| el.tag == "input" && el.attr("name") == Some("bookId"))
        .and_then(|el| el.attr("value"))
        .filter(|s| !s.is_empty())
        .map(str::to_owned)
        .unwrap_or_else(|| parse_js_string_var(html, "bookId"))
}

fn detail_identity(root: &ElementNode, html: &str) -> (String, String, Option<usize>) {
    let info = root
        .find_first(&|el| el.has_class("cover-info"))
        .unwrap_or(root);
    let id = detail_id(root, html);
    let title = info
        .find_first(&|el| el.tag == "h2")
        .map(ElementNode::text)
        .or_else(|| root.find_first(&|el| el.tag == "h1").map(ElementNode::text))
        .unwrap_or_default();

    let count = info
        .find_first(&|el| el.has_class("book-chapter-count"))
        .and_then(|el| parse_chapter_count_text(&el.text()));

    (id, title, count)
}

pub fn parse_detail_page(html: &str) -> Result<CountDetail, CoreError> {
    let (id, title, count) = detail_identity(&parse_html(html), html);
    Ok(CountDetail {
        id,
        title,
        count,
        key: parse_js_string_var(html, "signKey"),
        rotate: parse_fuzzy_sign_rotate(html)?,
    })
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WikiBookDetail {
    pub id: String,
    pub title: String,
    pub author: String,
    pub status: String,
    pub chapter_count: Option<usize>,
    pub views: Option<u64>,
    pub rating: Option<u64>,
    pub updated_text: String,
    pub updated_ts: i64,
    pub tags: Vec<String>,
    pub cover_url: Option<String>,
    pub volumes: Vec<String>,
    pub summary: Option<String>,
}

pub fn parse_wiki_book_detail(html: &str, host: &str) -> Result<WikiBookDetail, CoreError> {
    let root = parse_html(html);
    let (id, title, chapter_count) = detail_identity(&root, html);
    let info = root
        .find_first(&|el| el.has_class("cover-info"))
        .unwrap_or(&root);
    let mut meta = extract_wiki_meta(info, &root, host);
    let mut paragraphs = Vec::new();
    info.find_all(&|el| el.tag == "p", &mut paragraphs);
    for paragraph in paragraphs {
        let text = paragraph.text();
        if let Some((label, value)) = text.split_once(':') {
            match label.trim().to_lowercase().as_str() {
                "tác giả" if !value.trim().is_empty() => meta.author = value.trim().to_owned(),
                "tình trạng" if !value.trim().is_empty() => {
                    meta.status = value.trim().to_owned()
                }
                _ => {}
            }
        }
    }
    if let Some(genres) = root
        .find_first(&|el| el.has_class("book-desc"))
        .and_then(|desc| desc.find_first(&|el| el.tag == "p" && el.text().starts_with("Thể loại")))
    {
        let mut links = Vec::new();
        genres.find_all(&|node| node.tag == "a", &mut links);
        let tags: Vec<_> = links
            .into_iter()
            .map(ElementNode::text)
            .filter(|tag| !tag.is_empty())
            .collect();
        if !tags.is_empty() {
            meta.tags = tags;
        }
    }
    if meta.cover_url.is_none() {
        meta.cover_url = root
            .find_first(&|el| el.has_class("cover-wrapper"))
            .and_then(|el| el.find_first(&|node| node.tag == "img"))
            .and_then(|img| img.attr("src").or_else(|| img.attr("data-src")))
            .and_then(|src| resolve_wiki_url(src, host).ok());
    }
    let mut volumes = Vec::new();
    let mut vol_nodes = Vec::new();
    root.find_all(&|el| el.has_class("volume-title"), &mut vol_nodes);
    for v in vol_nodes {
        let txt = v.text();
        if !txt.is_empty() && !volumes.contains(&txt) {
            volumes.push(txt);
        }
    }
    Ok(WikiBookDetail {
        id,
        title,
        author: meta.author,
        status: meta.status,
        chapter_count,
        views: meta.views,
        rating: meta.rating,
        updated_text: meta.updated_text,
        updated_ts: meta.updated_ts,
        tags: meta.tags,
        cover_url: meta.cover_url,
        volumes,
        summary: root
            .find_first(&|el| el.has_class("book-desc-detail"))
            .map(|el| el.paragraphs().chars().take(32_000).collect()),
    })
}

pub(crate) fn wiki_detail_count(html: &str, book_id: &str) -> Result<usize, CoreError> {
    let (id, _, count) = detail_identity(&parse_html(html), html);
    if id != book_id {
        return Err("Trang Wikidich trả về tác phẩm khác.".into());
    }
    count.ok_or_else(|| "Wikidich chưa hiển thị số chương của tác phẩm.".into())
}

pub(crate) fn wiki_edit_volume_names(html: &str, book_id: &str) -> Result<Vec<String>, CoreError> {
    let root = parse_html(html);
    if detail_id(&root, html) != book_id {
        return Err("Trang chỉnh sửa không khớp tác phẩm đang chọn.".into());
    }
    let mut wrappers = Vec::new();
    root.find_all(&|el| el.has_class("volume-info-wrapper"), &mut wrappers);
    if wrappers.is_empty() {
        return Err("Wikidich chưa trả danh sách quyển trên trang chỉnh sửa.".into());
    }
    let mut names = Vec::new();
    for wrapper in wrappers {
        let name = wrapper
            .find_first(&|el| el.tag == "input" && el.attr("name") == Some("nameCn"))
            .and_then(|input| input.attr("value"))
            .unwrap_or_default();
        let name = name.trim();
        if !name.is_empty() && !names.iter().any(|previous| previous == name) {
            names.push(name.to_owned());
        }
    }
    Ok(names)
}

fn index_links(root: &ElementNode) -> Vec<&ElementNode> {
    let mut containers = Vec::new();
    root.find_all(
        &|el| el.tag == "li" && el.has_class("chapter-name"),
        &mut containers,
    );
    let mut links = Vec::new();
    for item in containers {
        item.find_all(&|el| el.tag == "a", &mut links);
    }
    if links.is_empty() {
        let mut lists = Vec::new();
        root.find_all(&|el| el.tag == "ul" && el.has_id("chapters"), &mut lists);
        for list in lists {
            let mut items = Vec::new();
            list.find_all(&|el| el.tag == "li", &mut items);
            for item in items {
                item.find_all(&|el| el.tag == "a", &mut links);
            }
        }
    }
    if links.is_empty() {
        let mut fallback = Vec::new();
        root.find_all(&|el| el.has_class("chapter-name"), &mut fallback);
        for item in fallback {
            item.find_all(&|el| el.tag == "a", &mut links);
        }
    }
    links
}

fn index_last(root: &ElementNode, start: usize) -> usize {
    find_pagination_starts(root)
        .into_iter()
        .max()
        .map_or(start, |last| start.max(last))
}

pub fn parse_index_page(html: &str, start: usize) -> (usize, usize) {
    let root = parse_html(html);
    (index_links(&root).len(), index_last(&root, start))
}

#[derive(Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct WikiChapterLink {
    pub number: usize,
    pub title: String,
    pub url: String,
}

#[derive(Debug, PartialEq, Eq, serde::Serialize)]
pub struct WikiChapterPage {
    pub start: usize,
    pub last: usize,
    pub page_size: usize,
    #[serde(skip)]
    pub(crate) link_count: usize,
    pub rows: Vec<WikiChapterLink>,
}

pub(crate) fn wiki_chapter_url(
    raw: &str,
    book_path: &str,
    host: &str,
) -> Result<String, CoreError> {
    let url = resolve_wiki_url(raw, host)?;
    let parsed = crate::upload::protocol::parse_https_url(&url)?;
    let prefix = format!("{book_path}/chuong-");
    let slug = parsed
        .path
        .trim_end_matches('/')
        .strip_prefix(&prefix)
        .unwrap_or_default();
    if slug.is_empty()
        || !slug
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"-_".contains(&byte))
    {
        return Err("Liên kết chương không thuộc tác phẩm đang chọn.".into());
    }
    Ok(format!("https://{host}{prefix}{slug}"))
}

pub(crate) fn wiki_chapter_page(
    html: &str,
    start: usize,
    book_path: &str,
    host: &str,
) -> Result<WikiChapterPage, CoreError> {
    let root = parse_html(html);
    let last = index_last(&root, start);
    let links = index_links(&root);
    if links.is_empty()
        && (start != 0 || last != 0 || root.find_first(&|el| el.has_id("chapters")).is_none())
    {
        return Err("Wikidich chưa trả danh sách chương.".into());
    }
    let link_count = links.len();
    let mut seen = std::collections::HashSet::new();
    let mut rows = Vec::new();
    for link in links {
        let Some(href) = link.attr("href") else {
            continue;
        };
        let Ok(url) = wiki_chapter_url(href, book_path, host) else {
            continue;
        };
        if seen.insert(url.clone()) {
            rows.push(WikiChapterLink {
                number: start + rows.len() + 1,
                title: link.text(),
                url,
            });
        }
    }
    if rows.is_empty() && link_count != 0 {
        return Err("Wikidich không trả liên kết chương thuộc tác phẩm này.".into());
    }
    Ok(WikiChapterPage {
        start,
        last,
        page_size: crate::upload::protocol::BOOK_INDEX_PAGE_SIZE,
        link_count,
        rows,
    })
}

pub(crate) struct WikiChapterFields {
    pub title: String,
    pub content: String,
}

pub(crate) fn wiki_chapter_fields(
    html: &str,
    account: &str,
    host: &str,
) -> Result<WikiChapterFields, CoreError> {
    if parse_current_account(html, host) != account {
        return Err(WIKI_SESSION_EXPIRED.into());
    }
    let root = parse_html(html);
    let enabled = |element: &ElementNode| {
        element.attr("disabled").is_none() && element.attr("readonly").is_none()
    };
    let form = root.find_first(&|el| {
        el.tag == "form"
            && el.find_first(&|input| input.has_id("txtNameCn")).is_some()
            && el
                .find_first(&|input| input.has_id("txtContentCn"))
                .is_some()
    });
    let read = || {
        let form = form?;
        let title =
            form.find_first(&|el| el.tag == "input" && el.has_id("txtNameCn") && enabled(el))?;
        let content = form
            .find_first(&|el| el.tag == "textarea" && el.has_id("txtContentCn") && enabled(el))?;
        let [HtmlNode::Text(raw)] = content.children.as_slice() else {
            return None;
        };
        Some(WikiChapterFields {
            title: title.attr("value").unwrap_or_default().to_owned(),
            content: decode_html_entities(&raw.replace("&nbsp;", "&#160;"))
                .replace("\r\n", "\n")
                .replace('\r', "\n"),
        })
    };
    read().ok_or_else(|| "Trang Wikidich này không có form sửa chương.".into())
}

#[derive(Debug, PartialEq, Eq, serde::Serialize)]
pub struct WikiChapterPreview {
    pub text: String,
    pub partial: bool,
}

pub(crate) fn wiki_chapter_preview(html: &str) -> Result<WikiChapterPreview, CoreError> {
    let root = parse_html(html);
    let body = root
        .find_first(&|el| el.has_id("bookContentBody") || el.has_class("book-content-body"))
        .ok_or("Wikidich chưa hiển thị nội dung chương.")?;
    let full = body.paragraphs();
    let mut parts = Vec::new();
    root.find_all(&|el| el.has_class("chapter-part"), &mut parts);
    let mut chars = full.chars();
    let text: String = chars.by_ref().take(80_000).collect();
    if text.trim().is_empty() {
        return Err("Wikidich chưa hiển thị nội dung chương.".into());
    }
    Ok(WikiChapterPreview {
        text,
        partial: parts.len() > 1 || chars.next().is_some(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::upload::protocol::{BOOK_INDEX_PAGE_SIZE, DEFAULT_WIKI_HOST, sign_book_index};
    use crate::upload::reconcile::HistoryEntryType;

    #[test]
    fn works_accepts_zero_and_grouped_numbers_and_rejects_invalid() {
        let id = "a".repeat(24);
        let make_works = |count: &str| {
            format!(
                "<div class='book-list'><div class='book-info'><input name='bookId' value='{id}'><a class='book-title'>Tên truyện</a><span class='book-chapter-count'>{count}</span></div></div>"
            )
        };

        assert_eq!(
            parse_works_page(&make_works("0"), &id, 0, DEFAULT_WIKI_HOST)
                .expect("ok")
                .matched
                .and_then(|m| m.count)
                .map(|c| c.count),
            Some(0)
        );
        assert_eq!(
            parse_works_page(&make_works("12.345 chương"), &id, 0, DEFAULT_WIKI_HOST)
                .expect("ok")
                .matched
                .and_then(|m| m.count)
                .map(|c| c.count),
            Some(12345)
        );

        for invalid in ["…", "-1", "999999999999999"] {
            assert!(
                parse_works_page(&make_works(invalid), &id, 0, DEFAULT_WIKI_HOST)
                    .expect("ok")
                    .matched
                    .and_then(|m| m.count)
                    .is_none()
            );
        }
        assert!(
            parse_works_page(&make_works("10"), &"b".repeat(24), 0, DEFAULT_WIKI_HOST)
                .expect("ok")
                .matched
                .is_none()
        );
    }

    #[test]
    fn detail_ignores_small_page_size_and_parses_fuzzy_signing() {
        let id = "a".repeat(24);
        let html = format!(
            "<script>var bookId='{id}';var signKey='abc';function fuzzySign(text){{return text.substring(1)+text.substring(0,1)}};loadBookIndex(0,99)</script><div class='cover-info'><h2>Tên</h2></div>"
        );
        let d = parse_detail_page(&html).expect("detail");
        assert_eq!(d.id, id);
        assert_eq!(d.title, "Tên");
        assert_eq!(d.count, None);
        assert_eq!(d.rotate, 1);
        assert_eq!(BOOK_INDEX_PAGE_SIZE, 501);
        assert_eq!(
            sign_book_index(&d.key, 0, BOOK_INDEX_PAGE_SIZE, d.rotate),
            sign_book_index("abc", 0, 501, 1)
        );

        let changed_sign =
            "<script>function fuzzySign(text){return text.split('').reverse().join('')}</script>";
        assert!(parse_detail_page(changed_sign).is_err());
    }

    #[test]
    fn index_counts_only_chapter_links_and_finds_last_offset() {
        let html = "<a>Other</a><li class='chapter-name'><a>Chương 1</a></li><li class='chapter-name'><a>Chương 2</a></li><ul class='pagination'><a data-start='9519'>Cuối</a></ul>";
        assert_eq!(parse_index_page(html, 0), (2, 9519));
        assert_eq!(parse_index_page("<ul id='chapters'></ul>", 501), (0, 501));

        let mut list_255 = String::from("<div class=\"row\"><ul>");
        for i in 1..=255 {
            let _ = write!(
                list_255,
                "<li class=\"chapter-name\"><a href=\"/truyen/local-test/chuong-{i}\">Chương {i}</a></li>"
            );
        }
        list_255.push_str("</ul></div>");
        assert_eq!(parse_index_page(&list_255, 0), (255, 0));
    }

    #[test]
    fn account_history_and_guards_handle_unicode_and_challenges() {
        let encoded = percent_encode_component("người-đọc233");
        let html = format!("<nav><a href=\"/user/{encoded}\">Hồ sơ của tôi</a></nav>");
        assert_eq!(
            parse_current_account(&html, DEFAULT_WIKI_HOST),
            "người-đọc233"
        );
        assert_eq!(
            parse_current_account(
                "<a href=\"https://evil.org/user/other\">Hồ sơ của tôi</a>",
                DEFAULT_WIKI_HOST
            ),
            ""
        );

        let hist_html = "<ul class='report-history-list'><li><div class='report-time'>16-10-2026</div><div class='report-message'><a href='/user/reader'>Tên</a> đã thêm file bổ sung (10-20) vào quyển Một</div></li></ul><a data-action='loadBookHistory' data-start='10'></a>";
        let page = parse_history_page(hist_html, 0).expect("history");
        assert_eq!(page.last, 10);
        assert_eq!(page.rows.len(), 1);
        assert_eq!(page.rows[0].account, "reader");
        assert_eq!(page.rows[0].kind, HistoryEntryType::Append);
        assert_eq!(page.rows[0].note, "10-20");
        assert_eq!(page.rows[0].volume, "Một");

        assert!(
            guard_read_html(
                200,
                "https://wikicv.org/",
                "<title>Just a moment...</title>"
            )
            .is_err()
        );
        assert!(guard_read_html(401, "https://wikicv.org/works", "ok").is_err());
        assert!(guard_read_html(200, "https://wikicv.org/login?next=/", "ok").is_err());
        assert!(guard_read_html(200, "https://wikicv.org/works", "ok").is_ok());
    }
}
