const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { loadI18n, checkAll, checkSource, checkCatalog } = require('../nd-i18n.js');

const root = path.resolve(__dirname, '../..');

test('every interface text has English and Chinese translations', () => {
    assert.deepEqual(checkAll(), []);
});

test('the built userscript contains the current translations', () => {
    const built = fs.readFileSync(path.join(root, 'novelDownloaderVietSub.user.js'), 'utf8');
    const { messages, guide, changelog } = loadI18n();
    for (const [source, { en, zh, vi }] of messages) {
        assert.ok(built.includes(JSON.stringify([source, vi ? [en, zh, vi] : [en, zh]])), source);
    }
    assert.ok(built.includes(JSON.stringify(guide)));
    assert.ok(built.includes(JSON.stringify(changelog)));
});

test('the newest changelog entry matches the script version', () => {
    const core = fs.readFileSync(path.join(root, 'src/novelDownloaderVietSub.core.user.js'), 'utf8');
    assert.equal(loadI18n().changelog[0].version, core.match(/@version\s+(\S+)/)[1]);
});

test('the source check reports untranslated text, HTML labels and unknown keys', () => {
    const messages = new Map([['Đóng', {}], ['Lỗi: {0}', {}]]);
    const texts = source => checkSource(source, messages).map(item => item.text);
    assert.deepEqual(texts("alert(ndText('Lỗi: {0}', `${ndText('Đóng')}`));"), []);
    assert.deepEqual(texts('el.innerHTML = `<b title="Đóng">Đóng</b>${/[\'"`]/.test(x) ? 1 : 2}`;'), []);
    assert.deepEqual(texts("// Ghi chú tiếng Việt\nconst map = { 'được': '被' };"), []);
    assert.deepEqual(texts("alert('Không tải được');"), ['Không tải được']);
    assert.deepEqual(texts("alert(ok ? 'Đã tải' : '');"), ['Đã tải']);
    assert.deepEqual(texts('alert(`Lỗi: ${error}`);'), ['Lỗi: ${…}']);
    assert.deepEqual(texts("el.innerHTML = '<b>Mở</b>';"), ['Mở']);
    assert.deepEqual(texts("ndText('No accents');"), ['No accents']);
});

test('the catalog check reports missing translations and wrong placeholders', () => {
    const base = { guide: loadI18n().guide, changelog: [], problems: [] };
    const check = entry => checkCatalog({ ...base, messages: new Map([['Lỗi: {0}', entry]]) }).length;
    assert.equal(check({ en: 'Error: {0}', zh: '错误：{0}' }), 0);
    assert.equal(check({ en: 'Error: {0}' }), 1);
    assert.equal(check({ en: 'Error', zh: '错误：{0}' }), 1);
    assert.equal(check({ en: 'Lỗi: {0}', zh: '错误：{0}' }), 1);
});
