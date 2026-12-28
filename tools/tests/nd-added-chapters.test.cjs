const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const core = fs.readFileSync(path.resolve(__dirname, '../../src/novelDownloaderVietSub.core.user.js'), 'utf8');
const context = vm.createContext({ URL, window: { location: { href: 'https://www.example.org/book/' } } });
for (const name of ['getChapterPathKey', 'isNextPageOfChapter', 'insertAddedChapters']) {
    const start = core.indexOf(`    function ${name}(`);
    vm.runInContext(core.slice(start, core.indexOf('\n    }', start) + 6), context);
}
const both = { addChapterPrev: true, addChapterNext: true };
const urls = (...args) => Array.from(context.insertAddedChapters(...args), (chapter) => chapter.url);

test('a chapter is recognized across protocols, hosts and hashes', () => {
    const key = context.getChapterPathKey('https://www.example.org/book/2.html');
    assert.equal(context.getChapterPathKey('http://m.example.org/book/2.html#top'), key);
    assert.notEqual(context.getChapterPathKey('/book/2.html?page=2'), key);
});

test('added pages return next to their chapter in reading order', () => {
    const added = [
        { url: '1b', addedFrom: '1', addedBefore: false }, { url: '2b', addedFrom: '2', addedBefore: false },
        { url: '1c', addedFrom: '1', addedBefore: false },
        { url: '1y', addedFrom: '1', addedBefore: true }, { url: '1x', addedFrom: '1', addedBefore: true },
    ];
    assert.deepEqual(urls([{ url: '1' }, { url: '2' }], added, both), ['1x', '1y', '1', '1b', '1c', '2', '2b']);
    assert.deepEqual(urls([{ url: '2' }], added, both), ['2', '2b']);
    assert.deepEqual(urls([{ url: '1' }], added, {}), ['1']);
    assert.deepEqual(urls([{ url: '1' }, { url: '1b' }], added, both), ['1x', '1y', '1', '1c', '1b']);
});

test('numbered pages of one chapter are told apart from the next chapter', () => {
    const isPage = (url) => context.isNextPageOfChapter('https://www.example.org/1/123.html', url);
    assert.ok(isPage('http://m.example.org/1/123_2.html'));
    assert.ok(isPage('/1/123-3.html?from=2'));
    assert.ok(!isPage('/1/124.html'));
    assert.ok(!isPage('/1/1234.html'));
    assert.ok(!isPage('/2/123_2.html'));
    assert.ok(!context.isNextPageOfChapter('/9_1.html', '/9_2.html'));
});

test('pages of a chapter stay in the export when adding next chapters is off', () => {
    const added = [
        { url: '/1_2.html', addedFrom: '/1.html', addedBefore: false },
        { url: '/2.html', addedFrom: '/1.html', addedBefore: false },
        { url: '/0.html', addedFrom: '/1.html', addedBefore: true },
    ];
    assert.deepEqual(urls([{ url: '/1.html' }], added, {}), ['/1.html', '/1_2.html']);
});
