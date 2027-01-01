const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const core = fs.readFileSync(path.resolve(__dirname, '../../src/novelDownloaderVietSub.core.user.js'), 'utf8');
const names = ['stripChapterNumber', 'applyTitleTemplate', 'getTitleTemplates', 'saveTitleTemplate'];
const source = names.map((name) => {
    const start = core.indexOf(`    function ${name}(`);
    assert.notEqual(start, -1);
    return core.slice(start, core.indexOf('\n    }', start) + 6);
}).join('\n');

function load(titleRename, store = {}) {
    const context = vm.createContext({
        store,
        Config: { titleRename },
        ndText: (text) => text,
        GM_getValue: (key, fallback) => store[key] ?? fallback,
        GM_setValue: (key, value) => { store[key] = Array.from(value); },
        saveConfig() {},
    });
    vm.runInContext(source, context);
    return context;
}

test('the chapter number is removed only when it really is one', () => {
    const { stripChapterNumber: strip } = load();
    for (const [title, name] of [
        ['第12章 初遇', '初遇'], ['第一百二十章初遇', '初遇'], ['正文 第3章：初遇', '初遇'], ['第3回 初遇', '初遇'],
        ['Chương 12: Sơ ngộ', 'Sơ ngộ'], ['Chapter 7 - Home', 'Home'], ['12. Sơ ngộ', 'Sơ ngộ'], ['第12章', ''],
        ['第三回合的胜利', '第三回合的胜利'], ['1001夜', '1001夜'], ['3.5 năm', '3.5 năm'], ['Chương cuối', 'Chương cuối'], ['', ''],
    ]) assert.equal(strip(title), name, title);
});

test('templates keep the old {order} and {title} behavior', () => {
    const { applyTitleTemplate: apply } = load();
    assert.equal(apply('', '第1章 A', 1), '第1章 A');
    assert.equal(apply(undefined, '第1章 A', 1), '第1章 A');
    assert.equal(apply('#{order} {title} {other}', '$& A', 5), '#5 $& A {other}');
    assert.equal(apply('Chương {order}: {name}', '第12章 初遇', 12), 'Chương 12: 初遇');
    assert.equal(apply('Chương {order}: {name}', '第12章', 12), 'Chương 12');
    assert.equal(apply('{name}', '第12章', 12), '第12章');
});

test('a format saved by an older version becomes the first template', () => {
    const { getTitleTemplates } = load('{order}-{title}');
    assert.deepEqual(Array.from(getTitleTemplates()), ['{order}-{title}', 'Chương {order}: {name}', '#{order} {title}']);
});

test('templates can be added, edited, merged and all deleted', () => {
    const context = load('', { titleTemplates: ['a', 'b'] });
    context.saveTitleTemplate('', 'c');
    assert.deepEqual(context.store.titleTemplates, ['a', 'b', 'c']);
    assert.equal(context.Config.titleRename, 'c');
    context.saveTitleTemplate('c', 'd');
    assert.deepEqual(context.store.titleTemplates, ['a', 'b', 'd']);
    context.saveTitleTemplate('d', 'a');
    assert.deepEqual(context.store.titleTemplates, ['a', 'b']);
    context.saveTitleTemplate('a', '');
    assert.equal(context.Config.titleRename, '');
    context.Config.titleRename = 'b';
    context.saveTitleTemplate('b', '');
    assert.deepEqual(Array.from(context.getTitleTemplates()), []);
});
