# Userscript Regression Tests

Run all offline tests from the repository root:

```bash
node --test tools/tests/*.test.cjs
```

GitHub Actions (`.github/workflows/test.yml`) runs them on every pull request and
on `main`. It also checks the translations and that `novelDownloaderVietSub.user.js`
is the current build.

## Novel Downloader

`nd-reader-rules.test.cjs` covers issue #32, the old/new reader domains,
catalog URL resolution and deduplication, page titles and missing catalogs.
It also tests the production content extraction and download callback to ensure
missing selectors and failed content checks never persist whole error pages.
DOM fixtures do not replace live checks of book metadata, full catalogs and
sample pages through Debug Bridge.

`nd-settings-catalog.test.cjs` covers xsw.tw catalog retries (#43), UI locale
selection, and the optional synopsis in TXT and ZIP.

`nd-speed.test.cjs` covers the shared speed settings, the numbers for one site and the
limits set by a rule.

`nd-epub.test.cjs` checks EPUB 2 and 3 chapter links in the table of contents,
package manifest and EPUB 2 NCX, with and without a synopsis (#45). It also checks
XML escaping. Chapter cleanup needs a real DOM, so check it in a browser.

`nd-cover.test.cjs` covers the book cover shared by the preview, the cover download and
EPUB: image types, relative and inline links, and links that do not return an image.

`nd-comic.test.cjs` covers comic downloads: parallel images, retries, new links after a
refusal, the missing image prompt, one CBZ per chapter, and the page data of
manhuagui.com and MangaDex. Fixtures do not replace a check on the live sites.

`nd-resume-storage.test.cjs` covers unfinished downloads: only changed parts are
written, two tabs do not mix chapters, cleanup is complete and old data still loads.

`nd-i18n.test.cjs` checks that every interface text has English and Chinese
translations with matching placeholders, and that the build is up to date.

`nd-trusted-types.test.cjs` checks that sites with Trusted Types let ND build its UI while
the site's own code stays blocked.

`nd-security.test.cjs` checks that no ND API reaches `unsafeWindow`, the UI root
stays closed, and websites cannot send Debug Bridge commands.

`nd-added-chapters.test.cjs` covers how extra pages of a chapter are recognized
and put back in order on a retry or resume.

`nd-rule-request.test.cjs` covers the rule request form: telling new sites from
sites with a rule, redaction, log cleanup, browser names and the GitHub link
length limit. Page scanning needs a real DOM, so check it in a browser.

## Wikidich Autofill

`wikidich-autofill.test.cjs` checks the JJWXC app and HTML metadata paths,
including partial responses, inline 立意 and an unavailable web page.

## TM Translate

`tm-selection-ocr.test.cjs` covers selection-only replacement, pointer selection
preservation, unchanged surrounding text, stale DOM rejection and OCR message/
image normalization. It also checks the helper's source and release asset manifest.
`tm-mobile-package.test.cjs` covers unsupported screen-capture fallback, pointer
input, single-thread runtime configuration, checksums and safe asset restoration.
The offline suite does not require model/WASM binaries in the Git checkout.

`tm-texts.test.cjs` checks that every interface text is in `tools/TM_Texts.js`, that
placeholders match, and that `tmHtml` keeps escaping and markup intact.
Also test real recognition through
both external messaging and the page/content-script bridge after reloading the
unpacked extension in Chrome.

For OCR without the helper, test actual model inference with extension detection
disabled, including environments without OffscreenCanvas/SharedArrayBuffer.
API simulation and a narrow browser viewport are not real phone/device testing.

Run the focused offline suite from the repository root:

```bash
node --test tools/tests/tm-translate.test.cjs tools/tests/tm-ner-engines.test.cjs
```

These tests do not contact NER services or download models. They cover Name
matching/casing, reader/export parity, engine parsers, Unicode input limits,
BERT windowing/BIO aggregation, HanLP pacing and quota handling, cancellation,
model integrity rejection and transport fallback.

Worker lifecycle tests use fixtures. They are not a substitute for real model
inference in a browser. Before releasing changes to an engine, also verify real
inference, model cache reuse, cancellation/restart, the Name review/save flow
and TXT/EPUB/HTML exports with isolated test data. Do not intentionally exhaust
an online provider's quota. Use fixtures for 429 and authorization failures.
