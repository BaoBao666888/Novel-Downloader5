const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
const core = fs.readFileSync(path.join(root, 'src/novelDownloaderVietSub.core.user.js'), 'utf8');
const rules = {
    shuku: 'src/rules/special/0006-52shuku-vip.rule.js',
    wenku: 'src/rules/special/0145-256wenku-com.rule.js',
    ilwxs: 'src/rules/special/0192-ilwxs-com.rule.js',
    sto9: 'src/rules/special/0194-sto9-com.rule.js',
};

const ndText = (text, ...args) => text.replace(/\{(\d+)\}/g, (_, i) => args[i]);
function declaration(name) {
    const start = core.search(new RegExp(`^    (?:async )?function ${name}\\(`, 'm'));
    assert.notEqual(start, -1);
    return core.slice(start, core.indexOf('\n    }', start) + 6);
}

// The selector fixture only models the DOM operations used by the shared reader.
function selection(nodes) {
    return {
        length: nodes.length,
        toArray: () => nodes,
        not: (node) => selection(nodes.filter((item) => typeof node === 'string' ? !item.empty : item !== node)),
        filter: (fn) => selection(nodes.filter((item, index) => fn(index, item))),
        find: (node) => selection(nodes.flatMap((item) => item.descendants || []).filter((item) => item === node)),
        html: () => nodes[0]?.html,
        eq: (index) => selection(nodes[index] ? [nodes[index]] : []),
        text: () => nodes.map((item) => item.text || '').join(''),
    };
}

function readerContext(selectors) {
    const context = vm.createContext({
        ndText,
        console,
        document: { name: 'current-page' },
        $: (value) => selection(typeof value === 'string' ? selectors[value] || [] : [value]),
    });
    vm.runInContext(`${declaration('extractChapterContent')}\n${declaration('getFromRule')}\n${declaration('resolveExportChapterTitle')}`, context);
    return context;
}

test('missing chapter selector rejects instead of returning a verification/error page', () => {
    const context = readerContext({ body: [{ html: '<p>Just a moment...</p>' }] });
    assert.throws(() => context.extractChapterContent('#nr1', {}), /#nr1/);
});

test('chapter extraction excludes a selected ancestor and keeps separate content blocks', () => {
    const first = { html: '<p>First paragraph</p>' };
    const second = { html: '<p>Second paragraph</p>' };
    const ancestor = { html: '<header>Navigation</header>', descendants: [first] };
    const context = readerContext({ '.content': [ancestor, first, second] });
    assert.equal(context.extractChapterContent('.content', {}), `${first.html}\n${second.html}`);
});

test('common rule ignores empty matches without falling back to body', () => {
    const context = readerContext({ '#content': [{ html: '', empty: true }] });
    assert.throws(() => context.extractChapterContent('#content', {}, true), /#content/);
});

test('preview and real download share fail-closed extraction and pass the response document', () => {
    assert.equal((core.match(/=> extractChapterContent\(selector, doc/g) || []).length, 2);
    assert.doesNotMatch(core, /elems\s*=\s*\$\(['"]body['"],\s*doc\)/);
    assert.match(core, /extractChapterContent\(selector, doc\), \{ document: doc \}/);
    assert.match(core, /extractChapterContent\(selector, doc, rule === Rule\), \{ document: doc \}/);
});

test('content and contentCheck callbacks receive the downloaded document, not the open tab', async () => {
    const context = readerContext({});
    const responseDoc = { name: 'chapter-response' };
    const read = Object.assign(() => '', { document: responseDoc });
    const result = await context.getFromRule((doc) => doc.name, read, [], '');
    assert.equal(result, 'chapter-response');
});

function loadRule(kind, url, { links = [], selectors = {}, fetchDoc } = {}) {
    const location = new URL(url);
    const document = {
        querySelector: (selector) => selectors[selector] || null,
        querySelectorAll: () => links,
    };
    const context = vm.createContext({
        ndText,
        location, window: { location }, document, URL,
        $: (selector) => ({
            length: selectors[selector] ? 1 : 0,
            first: () => ({ find: () => ({ attr: () => selectors.breadcrumb }) }),
        }),
        Rule: { helpers: { requestDoc: fetchDoc || (() => { throw new Error('Unexpected network request'); }) } },
    });
    const rule = vm.runInContext(fs.readFileSync(path.join(root, rules[kind]), 'utf8'), context);
    return { rule, context };
}

const anchor = (title, href) => ({ textContent: title, getAttribute: () => href });

test('256 reader recognizes the old and new domains but rejects lookalikes', () => {
    const selectors = { '.catalog > li > a, .list > li > a': true };
    for (const domain of ['256wenku.com', '256wx.org']) {
        assert.equal(loadRule('wenku', `https://www.${domain}/read/6219/`, { selectors }).rule.filter(), 1);
    }
    assert.equal(loadRule('wenku', 'https://www.256wx.org.example/read/6219/', { selectors }).rule.filter(), 0);
    assert.equal(loadRule('wenku', 'https://www.256wx.org/read/6219/1.html', { selectors: { '.book_con': true } }).rule.filter(), 2);
});

test('256 index resolves relative URLs and removes duplicate entries', async () => {
    const { rule } = loadRule('wenku', 'https://www.256wx.org/read/6219/', {
        links: [anchor('First', '1.html'), anchor('First again', '/read/6219/1.html'), anchor('Last', '97.html')],
    });
    const chapters = await rule.getChapters();
    assert.equal(chapters.length, 2);
    assert.equal(chapters[0].url, 'https://www.256wx.org/read/6219/1.html');
    assert.equal(chapters[1].url, 'https://www.256wx.org/read/6219/97.html');
});

test('256 chapter links back to the full catalog without leaking query/hash', async () => {
    let requested;
    const { rule } = loadRule('wenku', 'https://www.256wx.org/read/6219/1.html?view=1#text', {
        fetchDoc: async (url) => {
            requested = url;
            return { querySelectorAll: () => [anchor('First', '1.html'), anchor('Last', '97.html')] };
        },
    });
    assert.equal(rule.infoPage(), 'https://www.256wx.org/read/6219/');
    assert.equal((await rule.getChapters()).length, 2);
    assert.equal(requested, 'https://www.256wx.org/read/6219/');
});

test('52 reader recognizes index/chapter only and keeps old/new content selectors', () => {
    assert.equal(loadRule('shuku', 'https://www.52shuku.net/yanqing/hTI.html', { selectors: { '.list.clearfix': true } }).rule.filter(), 1);
    const chapterSelector = '.book_con, #nr1, article.article-content:has(> .pagination2)';
    const { rule } = loadRule('shuku', 'https://www.52shuku.vip/yanqing/hTI_2.html', { selectors: { [chapterSelector]: true } });
    assert.equal(rule.filter(), 2);
    assert.match(rule.content, /#text\.book_con/);
    assert.match(rule.content, /#nr1:not\(ul\)/);
    assert.match(rule.content, /article\.article-content:has\(> \.pagination2\):not\(:has\(\.list\.clearfix\)\)/);
    assert.equal(rule.contentCheck, rule.content);
    assert.equal(loadRule('shuku', 'https://www.52shuku.net/yanqing/').rule.filter(), 0);
});

test('52 reader fetches the catalog from a chapter and deduplicates entries', async () => {
    let requested;
    const { rule } = loadRule('shuku', 'https://www.52shuku.net/yanqing/hTI_151.html', {
        selectors: { breadcrumb: '/yanqing/hTI.html' },
        fetchDoc: async (url) => {
            requested = url;
            return { querySelectorAll: () => [anchor('First', 'hTI_2.html'), anchor('Same', 'hTI_2.html'), anchor('Last', 'hTI_528.html')] };
        },
    });
    const chapters = await rule.getChapters();
    assert.equal(requested, 'https://www.52shuku.net/yanqing/hTI.html');
    assert.equal(chapters.length, 2);
    assert.equal(chapters[1].url, 'https://www.52shuku.net/yanqing/hTI_528.html');
});

test('both readers reject empty/error catalogs instead of treating them as successful books', async () => {
    const shuku = loadRule('shuku', 'https://www.52shuku.net/yanqing/hTI.html', { selectors: { '.list.clearfix > li > a': true } }).rule;
    const wenku = loadRule('wenku', 'https://www.256wx.org/read/6219/').rule;
    await assert.rejects(shuku.getChapters(), /Không tìm thấy danh sách chương/);
    await assert.rejects(wenku.getChapters(), /Không tìm thấy danh sách chương/);
});

test('supported sites includes the public domains fixed in issue 32', () => {
    const catalog = JSON.parse(fs.readFileSync(path.join(root, 'src/rules/supported-sites.json'), 'utf8'));
    const entries = Array.isArray(catalog) ? catalog : catalog.sites;
    const wenku = entries.find((entry) => entry.file === rules.wenku);
    assert.ok(wenku.domains.includes('www.256wx.org'));
});

test('page titles keep the catalog label instead of leaving an author/status suffix', () => {
    for (const kind of ['shuku', 'wenku']) {
        const { rule } = loadRule(kind, 'https://example.test/');
        assert.equal(rule.chapterTitle({}, {}, { raw: { title: '第150页' } }), '第150页');
    }
});

function chapterLoadContext({ contentCheck } = {}) {
    const context = readerContext({ '#content': [{ html: '<p>Chapter body</p>' }] });
    const rule = { chapterTitle: () => 'Chapter 1', content: '#content', contentCheck };
    Object.assign(context, {
        window: {}, Config: {}, Rule: {},
        Storage: { rule, book: { title: 'Book' }, debug: {} }, assertComicChapter() {},
        vipChapters: [], chaptersDownloaded: [], failedCount: 0,
        progress: 0, persisted: 0,
    });
    const start = core.indexOf('            const originalOnChapterLoad = async (res, request) => {');
    assert.notEqual(start, -1);
    const callback = core.slice(start, core.indexOf('\n            };', start) + 15);
    vm.runInContext(`const updateProgress = () => progress++;
        const persistDownloadResumeData = async () => persisted++;
        const checkRelativeChapter = async () => {};
        ${callback}
        this.readChapter = originalOnChapterLoad;`, context);
    return context;
}

test('download callback persists valid content only after successful extraction', async () => {
    const context = chapterLoadContext();
    const chapter = { url: 'https://example.test/1' };
    await context.readChapter({ response: {}, responseText: '<html>response</html>' }, { raw: chapter });
    assert.equal(chapter.contentRaw, '<p>Chapter body</p>');
    assert.equal(context.persisted, 1);
    assert.equal(context.progress, 1);
});

test('download callback never marks a missing content selector successful', async () => {
    const context = chapterLoadContext();
    context.Storage.rule.content = '#missing';
    const chapter = { url: 'https://example.test/1' };
    await assert.rejects(context.readChapter({ response: {}, responseText: '<body>Error</body>' }, { raw: chapter }), /#missing/);
    assert.equal(chapter.contentRaw, undefined);
    assert.equal(context.persisted, 0);
    assert.equal(context.progress, 0);
});

test('download callback fails a contentCheck against the response document', async () => {
    let checked;
    const context = chapterLoadContext({ contentCheck: (doc) => { checked = doc; return false; } });
    const responseDoc = { name: 'response' };
    const chapter = { url: 'https://example.test/1' };
    await assert.rejects(context.readChapter({ response: responseDoc, responseText: '<body>Error</body>' }, { raw: chapter }), /ContentCheck/);
    assert.equal(checked, responseDoc);
    assert.equal(chapter.contentRaw, '');
    assert.equal(context.persisted, 0);
});

function changPeiReader(state = {}) {
    const location = new URL('https://www.gongzicp.com/novel-1.html');
    let removed = 0;
    const box = {
        classList: { contains: (name) => name === 'unpaid' && state.unpaid },
        querySelectorAll: () => state.body ? [{ textContent: state.body }] : [],
        innerHTML: '<p>Sample paragraph</p>',
    };
    const readerDoc = {
        querySelector(selector) {
            if (selector === '.cp-reader .content') return box;
            if (selector === '.cp-reader .postscript .value') return state.note;
            return state.title ? { textContent: state.title } : null;
        },
    };
    const window = { location };
    const document = {
        body: { append(panel) { panel.isConnected = true; } },
        createElement(tag) {
            return {
                style: {},
                append(stop, message, frame) {
                    readerDoc.location = new URL(frame.src);
                    if (state.cancel) stop.onclick();
                },
                get contentDocument() { return readerDoc; },
                remove() { removed++; },
            };
        },
    };
    const rule = vm.runInNewContext(fs.readFileSync(path.join(root, 'src/rules/special/0076-gongzicp-com.rule.js'), 'utf8'),
        { ndText, window, document, URL, waitFor: async (predicate) => {
            if (!predicate() && state.verify) {
                state.verify();
                predicate();
            }
        } });
    return { rule, readerWindow: readerDoc, removed: () => removed };
}

test('Chang Pei uses the rendered same-origin chapter title and body', async () => {
    const { rule, readerWindow, removed } = changPeiReader({ title: ' Chapter 1 ', body: 'Sample paragraph' });
    for (const host of ['gongzicp.com', 'www.gongzicp.com', 'm.gongzicp.com']) {
        assert.match(`https://${host}/read-1-2.html?view=1`, rule.chapterUrl);
    }
    assert.doesNotMatch('https://www.gongzicp.com.example/read-2.html', rule.chapterUrl);
    const chapter = await rule.deal({ url: '/read-2.html' });
    assert.equal(readerWindow.location.href, 'https://www.gongzicp.com/read-2.html');
    assert.equal(chapter.title, 'Chapter 1');
    assert.equal(chapter.content, '<p>Sample paragraph</p>');
    assert.ok(removed());
    await assert.rejects(rule.deal({ url: 'https://www.gongzicp.com.example/read-2.html' }), /khác tên miền/);
});

test('Chang Pei never exports a locked or empty reader, even if a locked preview has paragraphs', async () => {
    const locked = changPeiReader({ unpaid: true, title: 'Locked', body: 'Preview' });
    await assert.rejects(locked.rule.deal({ url: '/read-2.html' }), /chưa có quyền đọc/);
    assert.ok(locked.removed());
    const empty = changPeiReader({ title: 'Not loaded' });
    await assert.rejects(empty.rule.deal({ url: '/read-2.html' }), /chưa hiện nội dung/);
    assert.equal(empty.removed(), 1);
});

test('Chang Pei continues after verification without popups and cleans up on cancel', async () => {
    const state = { title: 'First', body: 'text' };
    const { rule, removed } = changPeiReader(state);
    await rule.deal({ url: '/read-1.html' });
    state.body = '';
    state.verify = () => {
        state.body = 'verified';
        state.title = 'Second';
        state.note = { textContent: 'Note', innerHTML: '<p>Note</p>' };
    };
    const second = await rule.deal({ url: '/read-2.html' });
    assert.equal(second.title, 'Second');
    assert.match(second.content, /<p>Note<\/p>$/);
    state.cancel = true;
    await assert.rejects(rule.deal({ url: '/read-3.html' }), { ndVerificationCancelled: true });
    assert.equal(removed(), 3);
});

test('Chang Pei selects the full introduction in both toggle states', () => {
    const { rule } = changPeiReader();
    const button = { textContent: '展开' };
    const intro = { dataset: { text: 'full' }, innerHTML: 'short', querySelector: () => button };
    const doc = { querySelector: () => intro };
    assert.equal(rule.intro(doc), 'full');
    button.textContent = '收起';
    intro.innerHTML = 'full';
    intro.dataset.text = 'short';
    assert.equal(rule.intro(doc), 'full');
});

test('TXT prints volume headings once and numbers only chapters', async () => {
    const text = core.slice(core.indexOf('text: async (chapters) =>', core.indexOf('const downloadTo =')), core.indexOf('epub: async (chapters, options'));
    let output;
    const save = vm.runInNewContext(`${declaration('stripChapterNumber')}\n${declaration('applyTitleTemplate')}\n({${text}}).text`, {
        ndText,
        window: { Blob }, Storage: { book: { title: 'Book' } }, Config: { titleRename: '#{order} {title}' },
        download(blob) { output = blob; },
    });
    await save([{ isVolumeHeading: true, title: 'Vol', content: 'Vol' }, { title: 'Chapter', content: 'Body' }]);
    const result = await output.text();
    assert.equal(result.match(/Vol/g).length, 1);
    assert.match(result, /Vol\n\n#1 Chapter/);
});

test('xsw.tw prefers its reader heading, then the paginated catalog title, over the book heading', () => {
    const rule = vm.runInNewContext(fs.readFileSync(path.join(root, 'src/rules/special/0190-m-xsw-tw.rule.js'), 'utf8'), {});
    const fixture = (title) => ({
        querySelector(selector) {
            if (selector === '#nr_title') return title == null ? null : { textContent: title };
            if (selector === 'h1') return { textContent: 'Novel title' };
            if (selector === 'meta[property="og:novel:book_name"]') return { content: 'Novel title' };
            return null;
        },
    });
    const request = { raw: { title: 'Chapter 901' } };
    assert.equal(rule.chapterTitle(fixture('  Chapter 901: Correct title  '), null, request), 'Chapter 901: Correct title');
    for (const title of [null, ' ', 'Novel title']) {
        assert.equal(rule.chapterTitle(fixture(title), null, request), 'Chapter 901');
    }
});

test('stripping the book title for TXT never erases a nonempty chapter title', () => {
    const context = vm.createContext({});
    vm.runInContext(declaration('resolveExportChapterTitle'), context);
    const resolve = context.resolveExportChapterTitle;
    assert.equal(resolve('Novel title', 'Chapter 901', 'Browser title', 'Novel title'), 'Chapter 901');
    assert.equal(resolve('  ', 'Chapter 901', 'Browser title', 'Novel title'), 'Chapter 901');
    assert.equal(resolve('Novel title Chapter 901', 'Alt', 'Browser title', 'Novel title'), 'Chapter 901');
    assert.equal(resolve('Novel title', '', '', 'Novel title'), 'Novel title');
});

test('ilwxs.com recognizes book, catalog and chapter pages on the mobile and desktop hosts only', () => {
    for (const host of ['m.ilwxs.com', 'www.ilwxs.com']) {
        const load = (page) => loadRule('ilwxs', `https://${host}${page}`).rule;
        assert.equal(load('/info-422135.html').filter(), 1);
        assert.equal(load('/shu/422135/').filter(), 1);
        assert.equal(load('/shu/422135_11/').filter(), 1);
        assert.equal(load('/shu/422135/210509633.html').filter(), 2);
        assert.equal(load('/').filter(), 0);
        assert.equal(load('/shu/422135_11/').infoPage(), `https://${host}/info-422135.html`);
        assert.equal(load('/info-422135.html').infoPage(), '');
    }
    assert.equal(loadRule('ilwxs', 'https://m.ilwxs.com.example/shu/422135/').rule.filter(), 0);
});

test('ilwxs.com reads every catalog page in order, including from a chapter or later page', async () => {
    const pages = {
        '/shu/7/': [['第1章', '/shu/7/11.html'], ['第2章', '/shu/7/12.html'], ['Other book', '/shu/8/13.html']],
        '/shu/7_2/': [['第3章', '/shu/7/9.html']],
        '/shu/7_3/': [['第4章', '/shu/7/14.html']],
    };
    const page = (path) => ({
        querySelectorAll: (selector) => selector.includes('option')
            ? ['/shu/7_1/', '/shu/7_2/', '/shu/7_3/'].map((value) => anchor('', value))
            : pages[path].map(([title, href]) => anchor(title, href)),
    });
    for (const start of ['/shu/7_2/', '/shu/7/9.html', '/info-7.html']) {
        const requested = [];
        const { rule } = loadRule('ilwxs', `https://m.ilwxs.com${start}`, {
            fetchDoc: async (url) => {
                requested.push(new URL(url).pathname);
                return page(new URL(url).pathname);
            },
        });
        const chapters = await rule.getChapters(pages[start] ? page(start) : undefined);
        assert.deepEqual(Array.from(chapters, (chapter) => chapter.title), ['第1章', '第2章', '第3章', '第4章']);
        assert.equal(chapters[2].url, 'https://m.ilwxs.com/shu/7/9.html');
        assert.equal(requested.includes(start), false);
    }
});

test('ilwxs.com fails on an empty catalog page and on the "still being typed" notice', async () => {
    const { rule } = loadRule('ilwxs', 'https://m.ilwxs.com/shu/7/');
    await assert.rejects(rule.getChapters(), /Không tìm thấy chương ở trang mục lục/);
    const chapter = (textContent) => ({ querySelector: () => textContent === null ? null : { textContent } });
    assert.equal(rule.contentCheck(chapter('晶莹剔透的露水')), true);
    assert.equal(rule.contentCheck(chapter('本章节内容正在手打中，当您看到这段文字')), false);
    assert.equal(rule.contentCheck(chapter(null)), false);
});

test('sto9.com recognizes book, catalog and chapter pages but not the end page', () => {
    const load = (page, host = 'sto9.com') => loadRule('sto9', `https://${host}${page}`).rule;
    assert.equal(load('/book/2522.html').filter(), 1);
    assert.equal(load('/book/2522/index.html').filter(), 1);
    assert.equal(load('/txt/2522/808538.html').filter(), 2);
    assert.equal(load('/txt/2522/end.html').filter(), 0);
    assert.equal(load('/').filter(), 0);
    assert.equal(load('/book/2522.html', 'sto9.com.example').filter(), 0);
    assert.equal(load('/book/2522.html').infoPage(), '');
    assert.equal(load('/txt/2522/808538.html').infoPage(), 'https://sto9.com/book/2522.html');
});

test('sto9.com reads the full catalog from its list endpoint and rejects an empty one', async () => {
    let requested;
    let links = [anchor(' First ', 'https://sto9.com/txt/7/1.html'), anchor('First again', '/txt/7/1.html'),
        anchor('Other book', '/txt/8/2.html'), anchor('Last', '/txt/7/3.html')];
    const { rule } = loadRule('sto9', 'https://sto9.com/txt/7/3.html', {
        fetchDoc: async (url) => {
            requested = url;
            return { querySelectorAll: () => links };
        },
    });
    const chapters = await rule.getChapters();
    assert.equal(requested, 'https://sto9.com/ajax_novels/chapterlist/7.html');
    assert.deepEqual(Array.from(chapters, ({ title, url }) => [title, url]), [
        ['First', 'https://sto9.com/txt/7/1.html'], ['Last', 'https://sto9.com/txt/7/3.html'],
    ]);
    links = [];
    await assert.rejects(rule.getChapters(), /sto9\.com/);
});
