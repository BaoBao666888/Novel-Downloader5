const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const read = file => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
const core = read('src/novelDownloaderVietSub.core.user.js');
const built = read('novelDownloaderVietSub.user.js');
const ndText = (text, ...args) => text.replace(/\{(\d+)\}/g, (_, i) => args[i]);

function catalog(chapter, next) {
    const link = (textContent, href) => ({ textContent, getAttribute: () => href, matches: () => false });
    return {
        querySelector: () => null,
        querySelectorAll: selector => selector.startsWith('.chapter')
            ? (chapter ? [link('Chapter ' + chapter, chapter + '.html')] : [])
            : (next ? [link('下一頁', 'page-' + next + '.html')] : []),
    };
}

function xsw(requestDoc) {
    return vm.runInNewContext(read('src/rules/special/0190-m-xsw-tw.rule.js'), {
        ndText, URL, location: new URL('https://m.xsw.tw/1760116/page-1.html'),
        Rule: { helpers: { requestDoc, absoluteUrl: (href, base) => new URL(href, base).href } },
    });
}

test('xsw.tw retries the bad cached page once and continues in order (#43)', async () => {
    const requests = [];
    const rule = xsw(async href => {
        const url = new URL(href);
        requests.push(url);
        if (url.pathname.endsWith('page-5.html')) return catalog(81);
        return url.search ? catalog(61, 5) : catalog(null);
    });
    const chapters = await rule.getChapters(catalog(1, 4));
    assert.equal(requests.length, 3);
    assert.equal(requests[0].pathname, requests[1].pathname);
    assert.notEqual(requests[0].search, requests[1].search);
    assert.deepEqual(Array.from(chapters, c => c.title), ['Chapter 1', 'Chapter 61', 'Chapter 81']);
    assert.equal(chapters[1].url, 'https://m.xsw.tw/1760116/61.html');
});

test('xsw.tw rejects an incomplete catalog when the retry also fails', async () => {
    let calls = 0;
    const rule = xsw(async () => { calls++; return catalog(null); });
    await assert.rejects(rule.getChapters(catalog(1, 4)), /page-4\.html$/);
    assert.equal(calls, 2);
});

test('UI language respects manual preference, locale variants and browser priority', () => {
    const source = built.slice(built.indexOf('    function resolveUiLanguage'), built.indexOf('    function localizeTemplate'));
    const context = vm.createContext({ GM_getValue: () => ({ language: 'tc', uiLanguage: 'auto' }), navigator: { languages: ['fr', 'zh-Hant-TW', 'en'] } });
    vm.runInContext(source, context);
    assert.equal(context.ndText('Tất cả {0} chương', 12), '全部 12 章');
    assert.equal(context.resolveUiLanguage('vi'), 'vi');
    assert.equal(context.resolveUiLanguage('en'), 'en');
    assert.equal(context.resolveUiLanguage('auto', { language: 'en-US' }), 'en');
    assert.equal(context.resolveUiLanguage('auto', { language: 'ja' }), 'vi');
    assert.equal(context.ndText('Book title'), 'Book title');
});

test('TXT and ZIP omit only the synopsis when disabled and include it by default', async () => {
    const source = core.slice(core.indexOf('    const downloadTo = {'), core.indexOf('    /** @name getFromRule'));
    const book = { title: 'Title', writer: 'Writer', intro: 'Synopsis' };
    const Config = {};
    let output;
    const exporters = vm.runInNewContext(source + '\ndownloadTo', {
        ndText, applyTitleTemplate: (template, title) => title,
        Storage: { rule: {}, book }, Config, window: { Blob }, getDownloadCredit: () => ({}),
        download: data => { output = data; },
        JSZip: class {
            files = {};
            file(name, data) { this.files[name] = data; }
            async generateAsync() { return this.files; }
        },
    });
    for (const includeIntro of [undefined, false, true]) {
        Config.includeIntro = includeIntro;
        const chapters = [{ title: 'Chapter', content: 'Body' }];
        await exporters.text(chapters);
        const text = await output.text();
        await exporters.zip(chapters);
        for (const info of [text, output['0-Thong-tin-truyen.txt']]) {
            assert.equal(info.includes('Giới thiệu: Synopsis'), includeIntro !== false);
            assert.match(info, /Tên sách: Title\nTác giả: Writer/);
        }
        assert.match(text, /Body/);
        assert.match(output['1-Chapter.txt'], /Body/);
        assert.equal(book.intro, 'Synopsis');
    }
});
