const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const tm = read('TM Translate.user.js');
const core = read('src/novelDownloaderVietSub.core.user.js');
const context = vm.createContext({});
for (const name of ['libNdDetectLanguage', 'libNdReceivedKeys', 'libNdKeepReceivedKeys', 'libNdMergeChapters']) {
    const start = tm.indexOf(`    function ${name}(`);
    assert.notEqual(start, -1, name);
    vm.runInContext(tm.slice(start, tm.indexOf('\n    }', start) + 6), context);
}
const merge = (current, incoming, catalog) => Array.from(
    context.libNdMergeChapters(current.map((ndKey) => ({ ndKey })), incoming.map((ndKey) => ({ ndKey })), catalog),
    (chapter) => `${chapter.order}${chapter.ndKey}`
);

test('both scripts use the same events and protocol', () => {
    for (const name of ['nd5-to-tm-translate', 'tm-translate-to-nd5']) {
        assert.ok(tm.includes(`'${name}'`));
        assert.ok(core.includes(`'${name}'`));
    }
    assert.match(tm, /LIB_ND_PROTOCOL = 1;/);
    assert.match(core, /protocol: 1, \.\.\.message/);
});

test('new chapters land at their place in the site catalog', () => {
    assert.deepEqual(merge(['a', 'b'], ['c', 'd'], ['a', 'b', 'c', 'd']), ['1a', '2b', '3c', '4d']);
    assert.deepEqual(merge(['a', 'd'], ['b', 'c'], ['a', 'b', 'c', 'd']), ['1a', '2b', '3c', '4d']);
    assert.deepEqual(merge(['c'], ['a', 'b'], ['a', 'b', 'c']), ['1a', '2b', '3c']);
});

test('chapters outside the catalog go to the end', () => {
    assert.deepEqual(merge(['a', 'b'], ['x'], ['a', 'b']), ['1a', '2b', '3x']);
    assert.deepEqual(merge(['a', 'b'], ['c'], []), ['1a', '2b', '3c']);
});

test('deleted or split chapters still count as received', () => {
    const next = [{ ndKey: 'a' }, { title: 'split' }];
    context.libNdKeepReceivedKeys([{ ndKey: 'a', ndDroppedKeys: ['z'] }, { ndKey: 'b' }], next);
    assert.deepEqual([...context.libNdReceivedKeys(next)].sort(), ['a', 'b', 'z']);
});

test('language is guessed from the chapters', () => {
    assert.equal(context.libNdDetectLanguage([{ title: '第1章', text: '他走进了房间。' }]), 'zh');
    assert.equal(context.libNdDetectLanguage([{ title: 'Chương 1', text: 'Hắn bước vào phòng.' }]), 'vi');
});

test('Novel Downloader never exposes an API to the page for this link', () => {
    const start = core.indexOf('    const tmTranslateLink = {');
    assert.doesNotMatch(core.slice(start, core.indexOf('\n    };', start)), /unsafeWindow|GM_|window\.\w+ = /);
});
