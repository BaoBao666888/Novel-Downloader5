const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const file = path.resolve(__dirname, '../../src/rules/special/0035-fanqienovel-com.rule.js');
const CHAPTER = { title: 'Chương 1', url: 'https://fanqienovel.com/reader/7173216089122439711' };
const full = '<p>' + '字'.repeat(1000) + '</p>';
const page = (text, { locked, words }) => `<div class="muye-reader-content"><p>${text}</p></div>`
    + `<script>{"chapterWordNumber":"${words}","isChapterLock":${locked}}</script>`;

// Models only the few DOM calls the rule makes: p lists, text and the title.
function parse(html) {
    const text = value => value.replace(/<[^>]+>/g, '');
    return {
        body: { textContent: text(html) },
        querySelectorAll: () => [...html.replace(/<\/article>[\s\S]*/, '').matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)]
            .map(match => ({ textContent: text(match[1]) })),
        querySelector: () => null,
    };
}

function load({ respond, apis, state, respondPage = () => '', images = () => false }) {
    const requests = [];
    const context = vm.createContext({
        URL,
        console: { log() {}, warn() {}, error() {} },
        ndText: (text, ...args) => text.replace(/\{(\d+)\}/g, (_, i) => args[i]),
        ndShowToast() {},
        sleep: async () => {},
        Config: { timeout: 1000 },
        location: { origin: 'https://fanqienovel.com' },
        window: {
            location: { pathname: '/page/7143038691944959011', origin: 'https://fanqienovel.com', href: '' },
            fetch: async url => ({ text: async () => respondPage(url) }),
        },
        setTimeout: () => 0,
        Image: class {
            naturalWidth = 1000;
            set src(url) { (images(url) ? this.onload : this.onerror)(); }
        },
        unsafeWindow: { __INITIAL_STATE__: state, tokenOptions: { Fanqie: apis } },
        validateContent: content => (Buffer.byteLength(content) < 2048 ? null : content),
        DOMParser: class { parseFromString(html) { return parse(html); } },
        document: {
            createElement: () => ({ textContent: '', get outerHTML() { return `<p>${this.textContent}</p>`; } }),
        },
        $: () => ({ length: 0, toArray: () => [], text: () => '', first() { return this; }, prop: () => '' }),
        xhr: {
            sync: async (url) => {
                requests.push(url);
                const body = respond(url);
                if (body instanceof Error) throw body;
                return { responseText: typeof body === 'string' ? body : JSON.stringify(body) };
            },
        },
        Rule: { special: [] },
    });
    const rule = vm.runInContext(fs.readFileSync(file, 'utf8'), context);
    context.Rule.special.push(rule);
    return { rule, requests };
}
const apiChapter = (content, words) => ({ code: 0, data: { title: 'T', content, novel_data: { word_number: String(words) } } });
const apis = [{ url: 'http://192.168.1.2:8888/content?item_id={chapter_id}' }];
const isUserApi = url => url.includes('192.168');

test('uses the user API first and drops the text it adds after the article', async () => {
    const { rule, requests } = load({ apis, respond: () => apiChapter(`<article>${full}</article>\n广告`, 1000) });
    assert.equal((await rule.deal(CHAPTER)).content, full);
    assert.deepEqual(requests, ['http://192.168.1.2:8888/content?item_id=7173216089122439711']);
});

test('keeps a short chapter when its word count matches', async () => {
    const { rule } = load({ apis, respond: () => apiChapter('<article><p>请假一天</p></article>', 4) });
    assert.equal((await rule.deal(CHAPTER)).content, '<p>请假一天</p>');
});

test('decodes the web page when the user API fails or is not set', async () => {
    for (const config of [apis, undefined]) {
        const { rule } = load({
            apis: config,
            respond: url => (isUserApi(url) ? new Error('down') : page('\uE3E9'.repeat(10), { locked: false, words: 10 })),
        });
        assert.equal((await rule.deal(CHAPTER)).content, `<p>${'在'.repeat(10)}</p>`);
    }
});

test('a locked chapter fails on a preview and loads when the account can open it', async () => {
    const web = text => load({ respond: () => page(text, { locked: true, words: 100 }) }).rule;
    const preview = await web('字'.repeat(10)).deal(CHAPTER);
    assert.equal(preview.content, '');
    assert.match(preview.error, /SVIP/);
    assert.equal((await web('字'.repeat(100)).deal(CHAPTER)).content, `<p>${'字'.repeat(100)}</p>`);
});

test('pauses a dead API instead of waiting for it on every chapter', async () => {
    const { rule, requests } = load({ apis, respond: url => (isUserApi(url) ? new Error('down') : page('字', { locked: false, words: 1 })) });
    for (let i = 0; i < 5; i++) await rule.deal(CHAPTER);
    assert.equal(requests.filter(isUserApi).length, 3);
});

test('reads a mobile page, which keeps the chapter only in its state', async () => {
    const html = `<div id="app"></div><script>{"chapterData":{"title":"T","chapterWordNumber":"10","isChapterLock":false,`
        + `"content":"\\u003Cp\\u003E${'\uE3E9'.repeat(10)}\\u003C\\u002Fp\\u003E"}}</script>`;
    const { rule } = load({ respond: () => html });
    assert.equal((await rule.deal(CHAPTER)).content, `<p>${'在'.repeat(10)}</p>`);
});

test('retries a blank page through the page itself and reports what came back', async () => {
    const good = page('字'.repeat(10), { locked: false, words: 10 });
    const viaPage = load({ respond: () => '', respondPage: () => good });
    assert.equal((await viaPage.rule.deal(CHAPTER)).content, `<p>${'字'.repeat(10)}</p>`);
    assert.equal(viaPage.requests.length, 1);
    const blank = load({ respond: () => '' });
    assert.match((await blank.rule.deal(CHAPTER)).error, /nhận 0\/\? chữ, trang dài 0/);
});

test('a mobile book page gets the full chapter list from the site API', async () => {
    const chapterListWithVolume = [[{ itemId: '1', title: 'A', isChapterLock: false }], [{ itemId: '2', title: 'B', isChapterLock: true }]];
    const { rule } = load({ respond: () => ({ data: { chapterListWithVolume } }) });
    assert.deepEqual(JSON.parse(JSON.stringify(await rule.getChapters())), [
        { title: 'A', url: 'https://fanqienovel.com/reader/1', vip: false },
        { title: 'B', url: 'https://fanqienovel.com/reader/2', vip: true },
    ]);
});

test('the synopsis has no cover link and the cover uses the original image when it loads', async () => {
    const small = 'https://p3-novel-sign.byteimg.com/novel-pic/abc~tplv-resize:225:300.image?x=1';
    const state = { page: { bookId: '7143038691944959011', abstract: '简介', thumbUri: small } };
    const { rule } = load({ state, images: url => url.includes('p6-') });
    assert.equal(rule.intro(), '简介');
    assert.equal(await rule.cover(), 'https://p6-novel.byteimg.com/origin/novel-pic/abc');
    assert.equal(await load({ state }).rule.cover(), small);
});
