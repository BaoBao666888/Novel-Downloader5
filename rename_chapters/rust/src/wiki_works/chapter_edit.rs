use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::CoreError;
use crate::upload::engine::FormRequest;
use crate::upload::html::{WikiChapterFields, wiki_chapter_fields, wiki_chapter_url};
use crate::upload::protocol::{DEFAULT_WIKI_HOST, WriteReplyError, parse_write_response};
use crate::upload::runner::UploadHttpTransport;
use crate::upload::session::{SessionExchange, encode_wiki_form};
use crate::upload::verifier::ReadCancellation;

use super::WorksStore;

#[derive(Debug, Serialize)]
pub struct WikiChapterEdit {
    pub title: String,
    pub content: String,
    pub revision: String,
}

#[derive(Debug, Deserialize)]
pub struct WikiChapterSave {
    pub account: String,
    pub book_id: String,
    pub chapter_url: String,
    pub revision: String,
    pub title: String,
    pub content: String,
}

impl WorksStore {
    fn edit_url(
        &self,
        account: &str,
        book_id: &str,
        chapter_url: &str,
    ) -> Result<String, CoreError> {
        let path = self.saved_book_path(account, book_id)?;
        let url = format!(
            "{}/chinh-sua",
            wiki_chapter_url(chapter_url, &path, DEFAULT_WIKI_HOST)?
        );
        SessionExchange::validate_request_url(&url, "PUT", DEFAULT_WIKI_HOST)?;
        Ok(url)
    }

    pub fn load_chapter_edit(
        &self,
        account: &str,
        book_id: &str,
        chapter_url: &str,
        http: &mut impl UploadHttpTransport,
        cancel: &ReadCancellation,
    ) -> Result<WikiChapterEdit, CoreError> {
        let url = self.edit_url(account, book_id, chapter_url)?;
        read_edit(account, &url, http, cancel)
    }

    pub fn save_chapter_edit(
        &self,
        draft: WikiChapterSave,
        http: &mut impl UploadHttpTransport,
        cancel: &ReadCancellation,
    ) -> Result<(), CoreError> {
        if draft.revision.len() != 64
            || !draft.revision.bytes().all(|byte| byte.is_ascii_hexdigit())
        {
            return Err("Hãy tải bản hiện tại của chương trước khi lưu.".into());
        }
        if draft.title.trim().is_empty() || draft.content.trim().is_empty() {
            return Err("Hãy nhập tên và nội dung chương.".into());
        }
        let url = self.edit_url(&draft.account, &draft.book_id, &draft.chapter_url)?;
        let current = read_edit(&draft.account, &url, http, cancel)?;
        let content = draft.content.replace("\r\n", "\n").replace('\r', "\n");
        if current.title == draft.title && current.content == content {
            return Ok(());
        }
        if current.revision != draft.revision {
            return Err(
                "Chương đã thay đổi trên Wikidich. Hãy đối chiếu với bản mới trước khi lưu.".into(),
            );
        }
        let request = FormRequest {
            url,
            fields: vec![
                ("nameCn".into(), draft.title),
                ("contentCn".into(), content),
            ],
        };
        encode_wiki_form(&request)?;
        cancel.check()?;
        let uncertain = "Chưa xác nhận được kết quả lưu. Hãy mở trang Wikidich để kiểm tra.";
        let reply = http.put_chapter_form(&request).map_err(|_| uncertain)?;
        match parse_write_response(reply.status, &reply.body) {
            Ok(_) => Ok(()),
            Err(error @ WriteReplyError::ServerRejected { .. }) => Err(error.into()),
            Err(WriteReplyError::Uncertain(_)) => Err(uncertain.into()),
        }
    }
}

fn read_edit(
    account: &str,
    url: &str,
    http: &mut impl UploadHttpTransport,
    cancel: &ReadCancellation,
) -> Result<WikiChapterEdit, CoreError> {
    cancel.check()?;
    let html = http.get_html(url, cancel)?;
    cancel.check()?;
    let WikiChapterFields { title, content } =
        wiki_chapter_fields(&html, account, DEFAULT_WIKI_HOST)?;
    let hash = Sha256::digest(serde_json::to_vec(&(account, url, &title, &content))?);
    Ok(WikiChapterEdit {
        title,
        content,
        revision: format!("{hash:x}"),
    })
}

#[cfg(test)]
mod tests {
    use std::collections::VecDeque;

    use super::*;
    use crate::upload::engine::TransportReply;
    use crate::upload::multipart::MultipartPart;
    use crate::upload::verifier::VerifierError;

    const CHAPTER: &str = "https://wikicv.org/truyen/truyen-mau/chuong-1-ab";
    const EDIT: &str = "https://wikicv.org/truyen/truyen-mau/chuong-1-ab/chinh-sua";

    struct Fixture {
        pages: VecDeque<String>,
        write: Option<FormRequest>,
    }

    impl UploadHttpTransport for Fixture {
        fn get_html(&mut self, url: &str, _: &ReadCancellation) -> Result<String, VerifierError> {
            assert_eq!(url, EDIT);
            Ok(self.pages.pop_front().expect("fixture GET"))
        }

        fn put_chapter_form(&mut self, req: &FormRequest) -> Result<TransportReply, CoreError> {
            assert!(self.write.replace(req.clone()).is_none());
            Ok(TransportReply {
                status: 200,
                body: r#"{"err":0}"#.into(),
            })
        }

        fn post_form(&mut self, _: &FormRequest) -> Result<TransportReply, CoreError> {
            panic!("chapter edit uses PUT")
        }

        fn post_multipart(
            &mut self,
            _: &str,
            _: &str,
            _: &[MultipartPart],
            _: u64,
            _: &mut dyn FnMut(u64, u64),
        ) -> Result<TransportReply, CoreError> {
            panic!("chapter edit uses a URL-encoded form")
        }
    }

    fn chapter_form(account: &str, content: &str) -> String {
        format!(
            r#"<nav><a href="/user/{account}">Hồ sơ của tôi</a></nav>
            <form><input id="txtNameCn" value="Một &amp; hai">
            <textarea id="txtContentCn">
{content}</textarea></form>"#
        )
    }

    #[test]
    fn edit_preserves_source_and_stops_on_stale_or_wrong_account() {
        let tmp = tempfile::tempdir().unwrap();
        let cache = tmp.path().join("legacy.json");
        std::fs::write(&cache, r#"{"username":"beta","book_ids":["b1"],"books":{"b1":{"title":"Mẫu","url":"https://wikicv.org/truyen/truyen-mau"}}}"#).unwrap();
        let store = WorksStore::new(tmp.path().join("works"));
        store.import_legacy(&cache).unwrap();
        let initial = chapter_form(
            "beta",
            "第一行 &lt;br&gt; &amp;nbsp;\r\n\r\n第二行&nbsp;&gt;",
        );
        let mut http = Fixture {
            pages: VecDeque::from([
                initial.clone(),
                chapter_form("other", "Bản nơi khác"),
                chapter_form("beta", "Một bản mới hơn"),
                initial,
                chapter_form("beta", "Nội dung mới"),
            ]),
            write: None,
        };
        let cancel = ReadCancellation::new();
        let edit = store
            .load_chapter_edit("beta", "b1", CHAPTER, &mut http, &cancel)
            .unwrap();
        assert_eq!(edit.title, "Một & hai");
        assert_eq!(edit.content, "第一行 <br> &nbsp;\n\n第二行\u{a0}>");
        let draft = |chapter_url: &str, title: &str| WikiChapterSave {
            account: "beta".into(),
            book_id: "b1".into(),
            chapter_url: chapter_url.into(),
            revision: edit.revision.clone(),
            title: title.into(),
            content: "Nội dung mới".into(),
        };
        assert!(
            store
                .save_chapter_edit(
                    draft("https://another.test/chuong-1", "Hai"),
                    &mut http,
                    &cancel
                )
                .is_err()
        );
        assert!(
            store
                .save_chapter_edit(draft(CHAPTER, "Hai"), &mut http, &cancel)
                .is_err()
        );
        assert!(
            store
                .save_chapter_edit(draft(CHAPTER, "Hai"), &mut http, &cancel)
                .is_err()
        );
        assert!(http.write.is_none());
        store
            .save_chapter_edit(draft(CHAPTER, "Hai"), &mut http, &cancel)
            .unwrap();
        assert_eq!(
            http.write.as_ref().unwrap().fields,
            [
                ("nameCn".into(), "Hai".into()),
                ("contentCn".into(), "Nội dung mới".into()),
            ]
        );
        // A retry whose complete draft already matches the server performs no write.
        store
            .save_chapter_edit(draft(CHAPTER, "Một & hai"), &mut http, &cancel)
            .unwrap();
        assert!(http.pages.is_empty());
    }

    #[test]
    fn chapter_edit_write_route_and_form_redirect_are_scoped() {
        assert!(SessionExchange::validate_request_url(EDIT, "PUT", DEFAULT_WIKI_HOST).is_ok());
        for path in [
            "/truyen/truyen-mau/chinh-sua",
            "/truyen/truyen-mau/../chuong-1/chinh-sua",
            "/truyen/truyen-mau/chuong-1/chinh-sua?q=other",
        ] {
            assert!(
                SessionExchange::validate_request_url(
                    &format!("https://{DEFAULT_WIKI_HOST}{path}"),
                    "PUT",
                    DEFAULT_WIKI_HOST
                )
                .is_err()
            );
        }
        assert!(SessionExchange::verify_chapter_form_url(EDIT, CHAPTER).is_err());
        assert!(
            SessionExchange::validate_redirect(EDIT, "/dang-nhap", "PUT", DEFAULT_WIKI_HOST)
                .is_err()
        );
    }
}
