use std::borrow::Cow;
use std::collections::HashSet;
use std::time::Duration;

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

pub(super) const MAX_BATCH_CHAPTERS: usize = 50;
pub(super) const MAX_BATCH_BYTES: usize = 16 * 1024 * 1024;

#[derive(Debug, Deserialize, Serialize)]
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

#[derive(Debug, Deserialize)]
pub struct WikiChapterDraft {
    pub chapter_url: String,
    pub revision: String,
    pub title: String,
    pub content: String,
}

#[derive(Debug, Serialize, Default)]
pub struct WikiChapterBatchReport {
    pub saved: Vec<String>,
    pub failure: Option<WikiChapterBatchFailure>,
    pub canceled: bool,
    pub local_warning: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct WikiChapterBatchFailure {
    pub chapter_url: String,
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum WikiChapterCheckStatus {
    Ready,
    AlreadySaved,
    Conflict,
}

#[derive(Debug, Serialize)]
pub struct WikiChapterCheckRow {
    pub chapter_url: String,
    pub status: WikiChapterCheckStatus,
}

#[derive(Debug, Serialize, Default)]
pub struct WikiChapterCheckReport {
    pub rows: Vec<WikiChapterCheckRow>,
    pub failure: Option<WikiChapterBatchFailure>,
    pub canceled: bool,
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

    fn validate_chapter_batch(
        &self,
        account: &str,
        book_id: &str,
        drafts: &[WikiChapterDraft],
    ) -> Result<(), CoreError> {
        if drafts.is_empty() || drafts.len() > MAX_BATCH_CHAPTERS {
            return Err("Chọn từ 1 đến 50 chương cho mỗi đợt lưu.".into());
        }
        let path = self.saved_book_path(account, book_id)?;
        let mut urls = HashSet::new();
        let mut bytes = 0;
        for draft in drafts {
            validate_edit_fields(&draft.revision, &draft.title, &draft.content)?;
            let url = wiki_chapter_url(&draft.chapter_url, &path, DEFAULT_WIKI_HOST)?;
            if !urls.insert(url) {
                return Err("Có chương trùng trong đợt lưu.".into());
            }
            bytes += draft.title.len() + draft.content.len();
            if bytes > MAX_BATCH_BYTES {
                return Err("Đợt lưu quá lớn. Hãy chọn ít chương hơn.".into());
            }
        }
        Ok(())
    }

    pub fn check_chapter_batch(
        &self,
        account: &str,
        book_id: &str,
        drafts: Vec<WikiChapterDraft>,
        http: &mut impl UploadHttpTransport,
        cancel: &ReadCancellation,
        delay: Duration,
    ) -> Result<WikiChapterCheckReport, CoreError> {
        self.validate_chapter_batch(account, book_id, &drafts)?;
        let mut report = WikiChapterCheckReport::default();
        for draft in drafts {
            if cancel.is_canceled()
                || !report.rows.is_empty() && super::wait_between_requests(delay, cancel).is_err()
            {
                report.canceled = true;
                break;
            }
            let url = draft.chapter_url;
            match self.load_chapter_edit(account, book_id, &url, http, cancel) {
                Ok(current) => {
                    let status = chapter_check_status(
                        &current,
                        &draft.revision,
                        &draft.title,
                        &normalized_content(&draft.content),
                    );
                    report.rows.push(WikiChapterCheckRow {
                        chapter_url: url,
                        status,
                    });
                }
                Err(error) => {
                    report.canceled = cancel.is_canceled();
                    if !report.canceled {
                        report.failure = Some(WikiChapterBatchFailure {
                            chapter_url: url,
                            message: error.to_string(),
                        });
                    }
                    break;
                }
            }
        }
        Ok(report)
    }

    pub fn save_chapter_batch(
        &self,
        account: &str,
        book_id: &str,
        drafts: Vec<WikiChapterDraft>,
        http: &mut impl UploadHttpTransport,
        cancel: &ReadCancellation,
        delay: Duration,
    ) -> Result<WikiChapterBatchReport, CoreError> {
        self.validate_chapter_batch(account, book_id, &drafts)?;
        let mut report = WikiChapterBatchReport::default();
        for draft in drafts {
            if cancel.is_canceled()
                || !report.saved.is_empty() && super::wait_between_requests(delay, cancel).is_err()
            {
                report.canceled = true;
                break;
            }
            let url = draft.chapter_url.clone();
            let save = WikiChapterSave {
                account: account.into(),
                book_id: book_id.into(),
                chapter_url: draft.chapter_url,
                revision: draft.revision,
                title: draft.title,
                content: draft.content,
            };
            if let Err(error) = self.save_chapter_edit(save, http, cancel) {
                report.canceled = cancel.is_canceled();
                if !report.canceled {
                    report.failure = Some(WikiChapterBatchFailure {
                        chapter_url: url,
                        message: error.to_string(),
                    });
                }
                break;
            }
            report.saved.push(url);
        }
        Ok(report)
    }

    pub fn save_chapter_edit(
        &self,
        draft: WikiChapterSave,
        http: &mut impl UploadHttpTransport,
        cancel: &ReadCancellation,
    ) -> Result<(), CoreError> {
        validate_edit_fields(&draft.revision, &draft.title, &draft.content)?;
        let url = self.edit_url(&draft.account, &draft.book_id, &draft.chapter_url)?;
        let current = read_edit(&draft.account, &url, http, cancel)?;
        let content = normalized_content(&draft.content);
        match chapter_check_status(&current, &draft.revision, &draft.title, &content) {
            WikiChapterCheckStatus::AlreadySaved => return Ok(()),
            WikiChapterCheckStatus::Conflict => {
                return Err(
                    "Chương đã thay đổi trên Wikidich. Hãy đối chiếu với bản mới trước khi lưu."
                        .into(),
                );
            }
            WikiChapterCheckStatus::Ready => {}
        }
        let request = FormRequest {
            url,
            fields: vec![
                ("nameCn".into(), draft.title),
                ("contentCn".into(), content.into_owned()),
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

fn normalized_content(content: &str) -> Cow<'_, str> {
    if content.contains('\r') {
        Cow::Owned(content.replace("\r\n", "\n").replace('\r', "\n"))
    } else {
        Cow::Borrowed(content)
    }
}

fn chapter_check_status(
    current: &WikiChapterEdit,
    revision: &str,
    title: &str,
    content: &str,
) -> WikiChapterCheckStatus {
    if current.title == title && current.content == content {
        WikiChapterCheckStatus::AlreadySaved
    } else if current.revision == revision {
        WikiChapterCheckStatus::Ready
    } else {
        WikiChapterCheckStatus::Conflict
    }
}

pub(super) fn validate_edit_fields(
    revision: &str,
    title: &str,
    content: &str,
) -> Result<(), CoreError> {
    if revision.len() != 64 || !revision.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("Hãy tải bản hiện tại của chương trước khi lưu.".into());
    }
    if title.trim().is_empty() || content.trim().is_empty() {
        return Err("Hãy nhập tên và nội dung chương.".into());
    }
    Ok(())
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
    const SECOND: &str = "https://wikicv.org/truyen/truyen-mau/chuong-2-cd";
    const SECOND_EDIT: &str = "https://wikicv.org/truyen/truyen-mau/chuong-2-cd/chinh-sua";

    struct Fixture {
        pages: VecDeque<(&'static str, String)>,
        write: Option<FormRequest>,
    }

    impl UploadHttpTransport for Fixture {
        fn get_html(&mut self, url: &str, _: &ReadCancellation) -> Result<String, VerifierError> {
            let (expected, page) = self.pages.pop_front().expect("fixture GET");
            assert_eq!(url, expected);
            Ok(page)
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

    fn fixture_store(tmp: &std::path::Path) -> WorksStore {
        let cache = tmp.join("legacy.json");
        std::fs::write(&cache, r#"{"username":"beta","book_ids":["b1"],"books":{"b1":{"title":"Mẫu","url":"https://wikicv.org/truyen/truyen-mau"}}}"#).unwrap();
        let store = WorksStore::new(tmp.join("works"));
        store.import_legacy(&cache).unwrap();
        store
    }

    #[test]
    fn check_batch_reads_only_and_saves_against_the_latest_remote_version() {
        let tmp = tempfile::tempdir().unwrap();
        let store = fixture_store(tmp.path());
        const THIRD: &str = "https://wikicv.org/truyen/truyen-mau/chuong-3-ef";
        const THIRD_EDIT: &str = "https://wikicv.org/truyen/truyen-mau/chuong-3-ef/chinh-sua";
        let first = chapter_form("beta", "原文 một");
        let mut http = Fixture {
            pages: VecDeque::from([
                (EDIT, first.clone()),
                (EDIT, first),
                (SECOND_EDIT, chapter_form("beta", "Khớp\n原文")),
                (THIRD_EDIT, chapter_form("beta", "Bản mới trên máy chủ")),
                (EDIT, chapter_form("beta", "Vừa đổi sau khi kiểm tra")),
            ]),
            write: None,
        };
        let cancel = ReadCancellation::new();
        let original = store
            .load_chapter_edit("beta", "b1", CHAPTER, &mut http, &cancel)
            .unwrap();
        let drafts = || {
            vec![
                WikiChapterDraft {
                    chapter_url: CHAPTER.into(),
                    revision: original.revision.clone(),
                    title: "Tên mới".into(),
                    content: "Nội dung mới".into(),
                },
                WikiChapterDraft {
                    chapter_url: SECOND.into(),
                    revision: "0".repeat(64),
                    title: "Một & hai".into(),
                    content: "Khớp\r\n原文".into(),
                },
                WikiChapterDraft {
                    chapter_url: THIRD.into(),
                    revision: "0".repeat(64),
                    title: "Tên ba".into(),
                    content: "Bản nháp thứ ba".into(),
                },
            ]
        };

        let stopped = ReadCancellation::new();
        stopped.cancel();
        let report = store
            .check_chapter_batch("beta", "b1", drafts(), &mut http, &stopped, Duration::ZERO)
            .unwrap();
        assert!(report.canceled && report.rows.is_empty());

        let report = store
            .check_chapter_batch("beta", "b1", drafts(), &mut http, &cancel, Duration::ZERO)
            .unwrap();
        let states: Vec<_> = report
            .rows
            .iter()
            .map(|row| (row.chapter_url.as_str(), row.status))
            .collect();
        assert_eq!(
            states,
            [
                (CHAPTER, WikiChapterCheckStatus::Ready),
                (SECOND, WikiChapterCheckStatus::AlreadySaved),
                (THIRD, WikiChapterCheckStatus::Conflict),
            ]
        );
        assert!(report.failure.is_none() && !report.canceled && http.write.is_none());

        let saved = store
            .save_chapter_batch("beta", "b1", drafts(), &mut http, &cancel, Duration::ZERO)
            .unwrap();
        assert_eq!(saved.failure.unwrap().chapter_url, CHAPTER);
        assert!(saved.saved.is_empty() && http.write.is_none() && http.pages.is_empty());
    }

    #[test]
    fn edit_preserves_source_and_stops_on_stale_or_wrong_account() {
        let tmp = tempfile::tempdir().unwrap();
        let store = fixture_store(tmp.path());
        let initial = chapter_form(
            "beta",
            "第一行 &lt;br&gt; &amp;nbsp;\r\n\r\n第二行&nbsp;&gt;",
        );
        let mut http = Fixture {
            pages: VecDeque::from([
                (EDIT, initial.clone()),
                (EDIT, chapter_form("other", "Bản nơi khác")),
                (EDIT, chapter_form("beta", "Một bản mới hơn")),
                (EDIT, initial),
                (EDIT, chapter_form("beta", "Nội dung mới")),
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
    fn chapter_batch_validates_before_writing_and_reports_partial_completion() {
        let tmp = tempfile::tempdir().unwrap();
        let store = fixture_store(tmp.path());
        let form = chapter_form("beta", "Nguyên văn");
        let mut http = Fixture {
            pages: VecDeque::from([
                (EDIT, form.clone()),
                (SECOND_EDIT, form.clone()),
                (EDIT, form),
                (SECOND_EDIT, chapter_form("beta", "Đã đổi trên web")),
            ]),
            write: None,
        };
        let cancel = ReadCancellation::new();
        let first = store
            .load_chapter_edit("beta", "b1", CHAPTER, &mut http, &cancel)
            .unwrap();
        let second = store
            .load_chapter_edit("beta", "b1", SECOND, &mut http, &cancel)
            .unwrap();
        let draft = |url: &str, edit: &WikiChapterEdit| WikiChapterDraft {
            chapter_url: url.into(),
            revision: edit.revision.clone(),
            title: "Tên đã sửa".into(),
            content: "Nội dung đã sửa".into(),
        };
        let duplicate = vec![draft(CHAPTER, &first), draft(CHAPTER, &first)];
        assert!(
            store
                .save_chapter_batch("beta", "b1", duplicate, &mut http, &cancel, Duration::ZERO)
                .is_err()
        );
        let stopped = ReadCancellation::new();
        stopped.cancel();
        let report = store
            .save_chapter_batch(
                "beta",
                "b1",
                vec![draft(CHAPTER, &first)],
                &mut http,
                &stopped,
                Duration::ZERO,
            )
            .unwrap();
        assert!(report.canceled);
        assert!(report.saved.is_empty());
        assert!(http.write.is_none());
        let report = store
            .save_chapter_batch(
                "beta",
                "b1",
                vec![
                    draft(CHAPTER, &first),
                    draft(SECOND, &second),
                    draft("https://wikicv.org/truyen/truyen-mau/chuong-3-ef", &first),
                ],
                &mut http,
                &cancel,
                Duration::ZERO,
            )
            .unwrap();
        assert_eq!(report.saved, [CHAPTER]);
        assert!(!report.canceled);
        let failed = report.failure.unwrap();
        assert_eq!(failed.chapter_url, SECOND);
        assert!(failed.message.contains("đã thay đổi"));
        assert_eq!(http.write.unwrap().url, EDIT);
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
