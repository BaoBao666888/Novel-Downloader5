const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '../../src/rules/special/0037-wikicv-net.rule.js'), 'utf8');
const bookUrl = 'https://wikicv.org/truyen/test-book';
const chapterPath = '/truyen/test/2-chuong-2';
const attrs = map => ({ getAttribute: key => map[key] || '' });

function fixture({ manager = false, choose = 'translated', reader = '<p>Tiếng Việt có dấu</p>', parts = {} } = {}) {
    const calls = [];
    const location = new URL(bookUrl);
    const document = {
        cookie: '',
        documentElement: { outerHTML: 'bookId="bk"; signKey="key";' },
        querySelector: selector => manager && selector.includes('#ddUser') ? attrs({ href: '/user/Th%C6%B0' }) : null,
        querySelectorAll: selector => selector.includes('book-manager') ? [attrs({ 'data-id': 'thư' })] : [],
    };
    function parseHtml(html) {
        const node = {
            innerHTML: html, textContent: html.replace(/<[^>]*>/g, ''),
            querySelector: selector => selector === 'p' && html.includes('<p>') ? {} : null,
            querySelectorAll: () => [],
        };
        return {
            documentElement: { outerHTML: html },
            body: node,
            querySelector(selector) {
                if (selector.startsWith('#bookContentBody') && html.startsWith('<p>')) return node;
                if (html === 'editor' && selector === 'input#txtNameCn') return { value: '第二章' };
                if (html === 'editor' && selector === 'textarea#txtContentCn') return { value: '第二章\r\n示例 & 文本' };
                return null;
            },
            querySelectorAll(selector) {
                if (selector === '.name-list') return [{ querySelector: s => s.startsWith('input') ? { value: 'COMMON', checked: true } : null }];
                if (selector.includes('li.chapter-name')) return [
                    { textContent: node.textContent, ...attrs({ href: chapterPath }) },
                    attrs({ href: 'https://other.example/truyen/test/abc' }),
                    attrs({ href: chapterPath }),
                ];
                if (selector === '.chapter-part[data-pn]' && html.includes('multipart')) {
                    return ['1', '1', '2'].map(pn => attrs({ 'data-pn': pn }));
                }
                return [];
            },
        };
    }
    const fetch = async (url, options) => {
        const { pathname } = new URL(url);
        calls.push(pathname);
        assert.equal(options.mode, 'same-origin');
        assert.equal(options.credentials, 'same-origin');
        const routes = {
            '/book-name-list': 'COMMON',
            '/book/index': 'Chương 2 • Thử nghiệm',
            [chapterPath]: reader,
            [chapterPath + '/chinh-sua']: 'editor',
            '/chapters/content': '<p>Nội dung tải sau</p>',
            '/chapters/part': JSON.stringify({ data: { content: parts[new URLSearchParams(options.body).get('pn')] } }),
        };
        assert.ok(Object.hasOwn(routes, pathname), pathname);
        // Model a userscript manager that misinterprets UTF-8 as Latin-1.
        const bytes = Buffer.from(routes[pathname], 'utf8');
        return { ok: true, responseText: bytes.toString('latin1'), arrayBuffer: async () => bytes };
    };
    const context = {
        location, document, URL, URLSearchParams, TextDecoder, fetch, window: {}, unsafeWindow: {},
        CryptoJS: { SHA256: () => 'signature', enc: {} },
        ndText: (text, ...args) => text.replace(/\{(\d+)\}/g, (_, i) => args[i]),
        Rule: { helpers: { parseHtml, absoluteUrl: (url, base) => new URL(url, base).href } },
        choose,
    };
    // Replace only the interactive dialog. Keep the rule's own role and selection checks.
    const rule = vm.runInNewContext(source.replace('await askManagerMode()', 'choose'), context);
    return { rule, calls, context };
}

test('WikiCV reads UTF-8 bytes for catalog and preview and never opens the editor for readers', async () => {
    const { rule, calls, context } = fixture({ choose: 'raw' });
    assert.equal(rule.filter(), 1);
    const chapters = await rule.getChapters();
    assert.equal(chapters.length, 1);
    assert.equal(chapters[0].title, 'Chương 2 • Thử nghiệm');
    assert.equal((await rule.deal({ ...chapters[0], wikicvMode: 'raw' })).content, '<p>Tiếng Việt có dấu</p>');
    await assert.rejects(rule.deal({ ...chapters[0], url: 'https://other.example/truyen/a/b' }));
    assert.deepEqual(calls, ['/book-name-list', '/book/index', chapterPath]);
    context.location = new URL(chapters[0].url);
    assert.equal(rule.filter(), 2);
    context.location = new URL('https://wikicv.org.example/truyen/test');
    assert.equal(rule.filter(), 0);
});

test('WikiCV requires explicit manager selection and rejects stale saves on mode changes', async () => {
    const { rule, context, calls } = fixture({ manager: true });
    const [vi] = await rule.getChapters();
    assert.match((await rule.deal(vi)).content, /Tiếng Việt/);
    context.choose = '';
    await assert.rejects(rule.getChapters(), { ndSelectionCancelled: true });
    assert.match((await rule.deal(vi)).content, /Tiếng Việt/);
    context.choose = 'raw';
    const [raw] = await rule.getChapters();
    assert.notEqual(raw.contentVariant, vi.contentVariant);
    await assert.rejects(rule.deal(vi));
    const chapter = await rule.deal(raw);
    assert.equal(chapter.title, '第二章');
    assert.equal(chapter.content, '示例 &amp; 文本');
    assert.equal(calls.at(-1), chapterPath + '/chinh-sua');
});

test('WikiCV reads deferred content and all distinct parts, rejecting incomplete chapters', async () => {
    const reader = 'chapterId="abc"; signKey="key";';
    const single = fixture({ reader });
    assert.equal((await single.rule.deal((await single.rule.getChapters())[0])).content, '<p>Nội dung tải sau</p>');
    const parts = { 1: '<p>Đầu</p>', 2: '<p>Cuối</p>' };
    const { rule, calls } = fixture({ reader: reader + 'multipart', parts });
    const [chapter] = await rule.getChapters();
    assert.equal((await rule.deal(chapter)).content, '<p>Đầu</p><br><p>Cuối</p>');
    assert.equal(calls.filter(p => p === '/chapters/part').length, 2);
    delete parts[2];
    await assert.rejects(rule.deal(chapter), /phần 2/);
});

test('WikiCV does not export access limits or login pages as chapters', async () => {
    for (const reader of ['Hết lượt truy cập', 'Đăng nhập']) {
        const { rule } = fixture({ reader });
        const [chapter] = await rule.getChapters();
        await assert.rejects(rule.deal(chapter), reader.startsWith('Hết') ? { ndAccessLimit: true } : /convert/);
    }
});

test('WikiCV resume requires the same edition and name lists, including for legacy raw downloads', () => {
    const core = fs.readFileSync(path.join(__dirname, '../../src/novelDownloaderVietSub.core.user.js'), 'utf8');
    const fn = core.match(/    function matchesContentVariant\([\s\S]*?\n    }/)[0];
    const matches = vm.runInNewContext(`(${fn})`);
    const vi = { contentVariant: 'wikicv:bk:translated:COMMON' };
    const raw = { contentVariant: 'wikicv:bk:raw:' };
    assert.equal(matches([vi], vi.contentVariant), true);
    assert.equal(matches([vi, raw], vi.contentVariant), false);
    assert.equal(matches([{}], vi.contentVariant), false);
    assert.equal(matches([vi], 'wikicv:bk:translated:OTHER'), false);
    assert.equal(matches([{}], undefined), true);
});
