const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const source = fs.readFileSync(path.resolve(__dirname, '../../nd-download-manager.js'), 'utf8');
const HEAD_KEY = 'nd_manager_resume_';

// One browser tab running the production module on shared storage.
function openTab(store, stats = { written: 0, read: 0 }) {
    const window = { location: { href: 'https://example.org/book' }, setTimeout };
    vm.runInNewContext(source, {
        window, console, URL, setTimeout, clearTimeout,
        document: { getElementById: () => null, addEventListener() {}, querySelector: () => null },
        GM_getValue: async (key) => {
            const text = store.get(key);
            stats.read += text ? text.length : 0;
            return text === undefined ? undefined : JSON.parse(text);
        },
        GM_setValue: async (key, value) => {
            const text = JSON.stringify(value);
            stats.written += text.length;
            store.set(key, text);
        },
        GM_deleteValue: async (key) => { store.delete(key); },
        GM_addValueChangeListener() {},
    });
    return window.NDDownloadManager.TaskManager;
}

const chapterList = (count) => Array.from({ length: count }, (_, i) => (
    { title: 'Chương ' + (i + 1), url: 'https://example.org/' + (i + 1), contentRaw: '', content: '' }
));
const fill = (chapter, text) => Object.assign(chapter, { contentRaw: text, content: text });
const bookData = (chapters) => ({
    version: 2, sourceUrl: 'https://example.org/book', format: 'text', book: { title: 'Sách' }, chapters,
    vipChapters: [], selection: { range: '' },
    progress: { completed: chapters.filter((chapter) => chapter.contentRaw).length, total: chapters.length, failed: 0 },
});
const plain = (value) => JSON.parse(JSON.stringify(value));
const resumeKeys = (store) => [...store.keys()].filter((key) => key.startsWith(HEAD_KEY));

test('saving after every chapter does not rewrite or reread the whole book', async () => {
    const store = new Map();
    const stats = { written: 0, read: 0 };
    const manager = openTab(store, stats);
    const { id } = await manager.createTask({ bookTitle: 'Sách' });
    const chapters = chapterList(200);
    for (const chapter of chapters) {
        fill(chapter, 'x'.repeat(5000));
        await manager.saveResumeData(id, bookData(chapters));
    }
    const bookSize = 200 * 5000;
    assert.ok(stats.written < bookSize * 15, 'written ' + stats.written);
    assert.ok(stats.read < bookSize, 'read ' + stats.read);

    const { taskId, savedAt, ...data } = plain(await openTab(store).getResumeData(id));
    assert.equal(taskId, id);
    assert.ok(savedAt);
    assert.deepEqual(data, bookData(chapters));
    assert.equal((await manager.getState()).queue[0].progress.completed, 200);
});

test('content that differs from the raw content is kept', async () => {
    const manager = openTab(new Map());
    const { id } = await manager.createTask({});
    const chapters = [{ url: 'a', contentRaw: 'raw', content: 'final' }, { url: 'b', contentRaw: 'same', content: 'same' }];
    await manager.saveResumeData(id, bookData(chapters));
    assert.deepEqual(plain((await manager.getResumeData(id)).chapters), chapters);
});

test('a shorter list, another tab and simultaneous saves never leave stale chapters', async () => {
    const store = new Map();
    const first = openTab(store);
    const { id } = await first.createTask({});
    await first.saveResumeData(id, bookData(chapterList(65)));
    await first.saveResumeData(id, bookData(chapterList(21)));
    assert.equal((await first.getResumeData(id)).chapters.length, 21);

    const second = openTab(store);
    const resumed = chapterList(21);
    fill(resumed[20], 'from tab 2');
    await second.saveResumeData(id, bookData(resumed));
    assert.deepEqual(plain((await first.getResumeData(id)).chapters), resumed);

    const chapters = chapterList(45);
    await Promise.all(chapters.map((chapter, i) => {
        fill(chapter, 'text ' + i);
        return first.saveResumeData(id, bookData(plain(chapters)));
    }));
    assert.deepEqual(plain((await second.getResumeData(id)).chapters), chapters);
    assert.equal(resumeKeys(store).length, 1 + 1 + 3); // progress, book info, 45 chapters in parts of 20
});

test('finishing or removing a task deletes everything saved for it', async () => {
    const store = new Map();
    const manager = openTab(store);
    for (const end of [(id) => manager.finishTask(id, 'completed'), (id) => manager.removeTask(id)]) {
        const { id } = await manager.createTask({});
        await manager.saveResumeData(id, bookData(chapterList(50)));
        await end(id);
        assert.deepEqual(resumeKeys(store), []);
        assert.equal(await manager.getResumeData(id), null);
    }
});

test('downloads saved by older versions can be resumed and are converted', async () => {
    const store = new Map();
    const manager = openTab(store);
    const { id } = await manager.createTask({});
    const chapters = chapterList(30);
    fill(chapters[0], 'old text');
    store.set(HEAD_KEY + id, JSON.stringify({ ...bookData(chapters), taskId: id, savedAt: '2026-12-01T00:00:00.000Z' }));
    assert.deepEqual(plain((await manager.getResumeData(id)).chapters), chapters);

    fill(chapters[1], 'new text');
    await manager.saveResumeData(id, bookData(chapters));
    assert.equal(JSON.parse(store.get(HEAD_KEY + id)).chapters, undefined);
    assert.deepEqual(plain((await openTab(store).getResumeData(id)).chapters), chapters);
});
