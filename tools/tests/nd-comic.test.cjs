const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
const core = fs.readFileSync(path.join(root, 'src/novelDownloaderVietSub.core.user.js'), 'utf8');
const ndText = (text, ...args) => text.replace(/\{(\d+)\}/g, (_, i) => args[i]);
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);

function loadRule(file, globals) {
    const source = fs.readFileSync(path.join(root, 'src/rules/special', file), 'utf8');
    return vm.runInNewContext(source, { ndText, URL, URLSearchParams, console, ...globals });
}

const getUrls = (html) => [...html.matchAll(/<img data-src="([^"]*)"/g)].map((match) => match[1].replace(/&amp;/g, '&'));

// Run the production image code with a fake network. respond(url) returns bytes or an HTTP status.
function createComic({ rule = {}, config = {}, respond, answers = [], pageFetch }) {
    const start = core.indexOf('    const pageFetchBlockedHosts');
    const end = core.indexOf('    const downloadTo = {', start);
    const log = { requests: [], saved: [], questions: [], running: 0, peak: 0 };
    const context = vm.createContext({
        ndText, URL, Uint8Array, JSON, console: { log() {}, warn() {} }, clearTimeout, Date,
        setTimeout: (callback, ms) => setTimeout(callback, ms / 1000),
        Config: { retry: 2, imageThread: 4, ...config },
        Storage: { rule: { comic: true, ...rule }, book: { title: 'Truyện: A', writer: 'B' } },
        window: { Blob, AbortController, location: { href: 'https://comic.test/' } }, unsafeWindow: { fetch: pageFetch }, xhr: { waitWhilePaused: async () => {} },
        waitInMs: async () => {},
        GM_xmlhttpRequest({ url, headers, onload }) {
            log.requests.push({ url, referer: headers?.Referer });
            log.peak = Math.max(log.peak, ++log.running);
            setImmediate(() => {
                log.running--;
                const result = respond(url);
                if (result === 'stall') return;
                onload(typeof result === 'number' ? { status: result } : { status: 200, response: result.buffer });
            });
        },
        detectImageMime: (bytes) => (bytes[0] === 0xff ? 'image/jpeg' : ''),
        getEpubImageMeta: () => ({ extension: 'jpg' }),
        getChapterImageUrls: getUrls, escapeDownloadXml: String, loadBookCover: async () => null,
        showCustomConfirm: async (message) => { log.questions.push(message); return answers.shift(); },
        JSZip: class {
            constructor() { this.names = []; }
            file(name, data) { this.names.push(name); if (name === 'ComicInfo.xml') log.info = data; }
            async generateAsync() { return this.names; }
        },
        download: async (names, name) => log.saved.push({ name, names: [...names] }),
    });
    vm.runInContext(core.slice(start, end), context);
    return { context, log };
}

const chapter = (number, pages, extra) => ({
    title: `Ch. ${number}`, url: `https://comic.test/${number}`, catalogOrder: number,
    content: pages.map((page) => `<img data-src="https://img.test/${number}/${page}">`).join(''), ...extra,
});

test('images download in parallel within the limit and carry the chapter as referer', async () => {
    const pages = Array.from({ length: 12 }, (_, i) => i + 1);
    const { context, log } = createComic({ config: { imageThread: 3 }, respond: () => JPEG });
    const progress = [];
    const result = await context.exportComic([chapter(1, pages)], { onImageProgress: (...args) => progress.push(args) }, true);
    assert.equal(result.missingImages, 0);
    assert.equal(log.peak, 3);
    assert.ok(log.requests.every((request) => request.referer === 'https://comic.test/1'));
    assert.deepEqual(progress.at(-1), [12, 12, 48]);
});

test('each chapter becomes one CBZ named by its catalog position', async () => {
    const { context, log } = createComic({ respond: () => JPEG });
    await context.exportComic([chapter(7, ['a', 'b']), chapter(8, ['a'], { volume: 'Vol. 2' })], {}, true);
    assert.deepEqual(log.saved, [
        { name: 'Truyện A - 007 Ch. 7.cbz', names: ['001.jpg', '002.jpg', 'ComicInfo.xml'] },
        { name: 'Truyện A - 008 Vol. 2 Ch. 8.cbz', names: ['001.jpg', 'ComicInfo.xml'] },
    ]);
});

test('ZIP keeps every chapter in its own folder', async () => {
    const { context, log } = createComic({ respond: () => JPEG });
    await context.exportComic([chapter(1, ['a']), chapter(2, ['a'])], {}, false);
    assert.deepEqual(log.saved, [{
        name: 'Truyện A__B.zip',
        names: ['001 Ch. 1/001.jpg', '001 Ch. 1/ComicInfo.xml', '002 Ch. 2/001.jpg', '002 Ch. 2/ComicInfo.xml'],
    }]);
});

test('merged CBZ holds every chapter in reading order with a bookmark at each start', async () => {
    const { context, log } = createComic({ respond: (url) => (url.endsWith('/4/a') ? 404 : JPEG), answers: ['lưu bản thiếu ảnh'] });
    await context.exportComic([chapter(3, ['a', 'b']), chapter(4, ['a', 'b', 'c'], { volume: 'Vol. 2' })], {}, false, true);
    assert.deepEqual(log.saved, [{
        name: 'Truyện A - 003-004.cbz',
        names: ['001-001.jpg', '001-002.jpg', '002-002.jpg', '002-003.jpg', 'thieu-anh.txt', 'ComicInfo.xml'],
    }]);
    assert.match(log.info, /<PageCount>4<\/PageCount><Pages><Page Image="0" Bookmark="Ch\. 3"\/><Page Image="2" Bookmark="Vol\. 2 Ch\. 4"\/><\/Pages>/);
});

test('server errors and non-image replies are retried', async () => {
    const replies = [500, Uint8Array.from([60, 104]), JPEG];
    const { context, log } = createComic({ respond: () => replies.shift() });
    assert.equal((await context.exportComic([chapter(1, ['a'])], {}, true)).missingImages, 0);
    assert.equal(log.requests.length, 3);
    assert.equal(log.questions.length, 0);
});

test('refused links are replaced once by fresh ones, without repeating the old link', async () => {
    const { context, log } = createComic({
        rule: { refreshImages: async () => '<img data-src="https://new.test/a"><img data-src="https://new.test/b">' },
        respond: (url) => (url === 'https://img.test/1/b' ? 403 : JPEG),
    });
    assert.equal((await context.exportComic([chapter(1, ['a', 'b'])], {}, true)).missingImages, 0);
    assert.deepEqual(log.requests.map((request) => request.url), ['https://img.test/1/a', 'https://img.test/1/b', 'https://new.test/b']);
});

test('a hung connection is dropped, reopened once, then replaced by a link from another server', async () => {
    const { context, log } = createComic({
        rule: { refreshImages: async () => '<img data-src="https://new.test/a">' },
        config: { retry: 5 },
        respond: (url) => (url.startsWith('https://img.test') ? 'stall' : JPEG),
    });
    assert.equal((await context.exportComic([chapter(1, ['a'])], {}, true)).missingImages, 0);
    assert.deepEqual(log.requests.map((request) => request.url), ['https://img.test/1/a', 'https://img.test/1/a', 'https://new.test/a']);
});

test('page fetch skips the userscript manager, and a host that refuses it is asked only once', async () => {
    const fetched = [];
    const pageFetch = async (url) => {
        fetched.push(url);
        if (url.includes('/2/')) throw new TypeError('Failed to fetch');
        return new Response(JPEG);
    };
    const run = async (number, pages) => {
        const { context, log } = createComic({ rule: { pageFetch: true }, config: { imageThread: 1 }, respond: () => JPEG, pageFetch });
        assert.equal((await context.exportComic([chapter(number, pages)], {}, true)).missingImages, 0);
        return log.requests.length;
    };
    assert.equal(await run(1, ['a', 'b']), 0);
    assert.equal(await run(2, ['a', 'b']), 2);
    assert.equal(fetched.length, 3);
});

test('a hung page fetch is aborted and retried', async () => {
    let calls = 0;
    const { context, log } = createComic({
        rule: { pageFetch: true }, respond: () => JPEG,
        pageFetch: (url, { signal }) => (++calls > 1 ? Promise.resolve(new Response(JPEG)) : new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason));
        })),
    });
    assert.equal((await context.exportComic([chapter(1, ['a'])], {}, true)).missingImages, 0);
    assert.deepEqual([calls, log.requests.length], [2, 0]);
});

test('a chapter is reported complete only after its file is saved', async () => {
    const { context, log } = createComic({ respond: () => JPEG });
    const seen = [];
    await context.exportComic([chapter(1, ['a', 'b']), chapter(2, ['a'])], {
        onGroupProgress: (group, status) => seen.push(`${group.chapter.catalogOrder} ${status} ${log.saved.length}`),
    }, true);
    assert.deepEqual(seen.filter((entry) => entry.includes('load ')), ['1 load 1', '2 load 2']);
    assert.equal(seen.filter((entry) => entry.startsWith('1 downloading')).length, 3);
});

test('missing images are reported, retried on request and listed when saved anyway', async () => {
    let blocked = true;
    const respond = (url) => (url.endsWith('/1/b') && blocked ? 404 : url.endsWith('/2/b') ? 404 : JPEG);
    const answers = { shift: () => (blocked ? (blocked = false, 'thử lại ảnh lỗi') : 'lưu bản thiếu ảnh') };
    const { context, log } = createComic({ respond, answers });
    const { missingImages } = await context.exportComic([chapter(1, ['a', 'b']), chapter(2, ['a', 'b'])], {}, true);
    assert.equal(missingImages, 1);
    assert.equal(log.questions.length, 2);
    assert.deepEqual(log.saved.map((file) => file.names), [
        ['001.jpg', '002.jpg', 'ComicInfo.xml'],
        ['001.jpg', 'thieu-anh.txt', 'ComicInfo.xml'],
    ]);
    // Images that already arrived are not requested again.
    assert.equal(log.requests.filter((request) => request.url.endsWith('/1/a')).length, 1);
});

test('a blocked site stops after two chapters and nothing empty is saved', async () => {
    const { context, log } = createComic({ respond: () => 403, answers: ['lưu bản thiếu ảnh'] });
    const { missingImages } = await context.exportComic([1, 2, 3, 4].map((number) => chapter(number, ['a'])), {}, true);
    assert.equal(log.requests.length, 2);
    assert.equal(missingImages, 4);
    assert.deepEqual(log.saved, []);
});

test('cancelling stops without asking or saving', async () => {
    let cancelled = false;
    const { context, log } = createComic({ respond: () => { cancelled = true; return 500; } });
    await context.exportComic([chapter(1, ['a']), chapter(2, ['a'])], { isCancelled: () => cancelled }, true);
    assert.equal(log.requests.length, 1);
    assert.deepEqual([log.questions.length, log.saved.length], [0, 0]);
});

// Packed the way manhuagui.com does it: words compressed with LZString, joined by "|".
const MANHUAGUI_PAGE = String.raw`<script>window["\x65\x76\x61\x6c"](function(p,a,c,k,e,d){return p}('0.1({"2":3,"4":"测试","5":6,"7":"第8话","9":["3.a.b","%c%d%e.a"],"f":g,"h":"/i/j/3/第8话/","k":{"l":m,"n":"o-p"}}).q();',62,27,'MoWQEgPglgtg5gEQIYBckQEZQCYQIyYB2SMAphAMY4QBMNlxZEADAQGZQA2pAzhAFYAHOBADupDIIgBRAOwQAggGFFS+t0K0Ig1AAttPAgFcIPThHJ4AbAFYALDQDMzZnasQYEACoQjARwB9AA9tACdSAElCKBQgA==='['\x73\x70\x6c\x69\x63']('\x7c'),0,{}))</script>`;

function manhuagui(html, pathname = '/comic/1/22.html') {
    return loadRule('0003-manhuagui-com.rule.js', {
        location: { origin: 'https://www.manhuagui.com', pathname, href: `https://www.manhuagui.com${pathname}` },
        Rule: { helpers: { requestText: async () => html, requestDoc: async () => html } },
    });
}

test('manhuagui: the packed page data becomes image links, with another host after a failure', async () => {
    const rule = manhuagui(MANHUAGUI_PAGE);
    const { title, content } = await rule.deal({ url: 'https://www.manhuagui.com/comic/1/22.html' });
    assert.equal(title, '第01话');
    const query = '?e=1654230046&m=T-uq_x';
    const folder = '/ps1/u/1/%E7%AC%AC01%E8%AF%9D/';
    assert.deepEqual(getUrls(content), [
        `https://i.hamreus.com${folder}1.jpg.webp${query}`,
        `https://i.hamreus.com${folder}%E7%AC%AC2.jpg${query}`,
    ]);
    assert.match(getUrls(await rule.refreshImages({ url: 'x' }))[0], /^https:\/\/eu\.hamreus\.com/);
    await assert.rejects(manhuagui('<html>').deal({ url: 'x' }), /không có danh sách ảnh/);
});

test('manhuagui: chapters run oldest first inside each group', async () => {
    const link = (title, id) => ({ getAttribute: (name) => ({ title, href: `/comic/1/${id}.html` })[name] });
    const list = (heading, links) => ({
        previousElementSibling: { tagName: 'DIV', previousElementSibling: { tagName: 'H4', textContent: heading } },
        querySelectorAll: () => links,
    });
    const lists = [
        list('单话', [link('第10话', 30), link('第9.5话', 29), link('第2话', 12), link('番外', 5)]),
        list('单行本', [link('第02卷', 41), link('第01卷', 40)]),
    ];
    const page = { querySelector: (selector) => (selector === '.chapter-list' ? lists[0] : null), querySelectorAll: () => lists };
    const chapters = await manhuagui(page).getChapters({});
    assert.deepEqual(Array.from(chapters, (item) => `${item.volume} ${item.title}`),
        ['单话 番外', '单话 第2话', '单话 第9.5话', '单话 第10话', '单行本 第01卷', '单行本 第02卷']);
});

test('MangaDex: picks one group per chapter, skips external chapters and builds page links', async () => {
    const id = (number) => `00000000-0000-0000-0000-${String(number).padStart(12, '0')}`;
    const item = (number, chapterNumber, group, extra) => ({
        id: id(number), attributes: { volume: '1', chapter: chapterNumber, title: '', pages: 3, externalUrl: null, ...extra },
        relationships: [{ type: 'scanlation_group', attributes: { name: group } }],
    });
    const replies = {
        [`/manga/${id(1)}`]: { data: { id: id(1), attributes: { availableTranslatedLanguages: ['en', 'vi'] }, relationships: [] } },
        [`/manga/${id(1)}/feed`]: { total: 5, data: [
            item(10, '1', 'Small'), item(11, '1', 'Big'), item(12, '2', 'Big'),
            item(13, '3', 'Big', { externalUrl: 'https://x.test' }), item(14, null, 'Big', { title: 'Extra' }),
        ] },
        [`/at-home/server/${id(11)}`]: { baseUrl: 'https://node.test', chapter: { hash: 'h', data: ['1.png', '2.png'], dataSaver: ['a.jpg', 'b.jpg'] } },
    };
    const requests = [];
    const reports = [];
    const config = {};
    const rule = loadRule('0193-mangadex-org.rule.js', {
        Config: config,
        location: { pathname: `/title/${id(1)}/slug` }, uiLanguage: 'vi', Intl,
        showCustomConfirm: async (message, buttons) => buttons[0].toLowerCase(),
        xhr: { sync: async (url) => {
            requests.push(new URL(url));
            return { status: 200, responseText: JSON.stringify(replies[new URL(url).pathname]) };
        } },
        AbortSignal, unsafeWindow: { fetch: async (url, request) => reports.push(JSON.parse(request.body)) },
    });
    const chapters = await rule.getChapters();
    assert.deepEqual(Array.from(chapters, ({ title, url, translator }) => [title, url.slice(-2), translator]),
        [['Ch. 1', '11', 'Big'], ['Ch. 2', '12', 'Big'], ['Extra', '14', 'Big']]);
    assert.equal(requests.at(-1).searchParams.get('translatedLanguage[]'), 'vi');
    const { content } = await rule.deal(chapters[0]);
    assert.deepEqual(getUrls(content), ['https://node.test/data/h/1.png', 'https://node.test/data/h/2.png']);
    config.imageSaver = true;
    assert.deepEqual(getUrls((await rule.deal(chapters[0])).content), ['https://node.test/data-saver/h/a.jpg', 'https://node.test/data-saver/h/b.jpg']);
    const report = { ok: true, bytes: 5, duration: 9, responseHeaders: 'x-cache: HIT' };
    rule.onImage({ url: 'https://uploads.mangadex.org/a', ...report });
    rule.onImage({ url: 'https://node.test/a', ...report });
    assert.deepEqual(reports, [{ url: 'https://node.test/a', success: true, bytes: 5, duration: 9, cached: true }]);
});
