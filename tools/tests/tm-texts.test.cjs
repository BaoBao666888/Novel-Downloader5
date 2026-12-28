const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const { TEXTS, VERSION, text, html, doc, mapHtml } = require('../TM_Texts.js');
const { check, SCRIPT_FILE, TEXTS_FILE } = require('../tm-texts.cjs');

const script = fs.readFileSync(SCRIPT_FILE, 'utf8');

test('every TM Translate text is in TM_Texts.js and nothing is left over', () => {
    assert.deepEqual(check(script, { TEXTS, mapHtml }), { missing: [], unwrapped: [], unused: [] });
});

test('each text appears in one section only', () => {
    const keys = Object.values(TEXTS).flatMap(Object.keys);
    assert.deepEqual(keys.filter((key, index) => keys.indexOf(key) !== index), []);
});

test('the userscript loads the current TM_Texts.js', () => {
    assert.ok(script.includes(`tools/TM_Texts.js?v=${VERSION}\n`));
    assert.equal(fs.readFileSync(TEXTS_FILE, 'utf8').match(/@version\s+(\S+)/)[1], VERSION);
});

test('the script version, its constant and the newest changelog entry match', () => {
    const version = script.match(/@version\s+(\S+)/)[1];
    assert.equal(script.match(/CURRENT_VERSION = '([^']+)'/)[1], version);
    assert.equal(doc('changelog', version).match(/^### v(\S+)/)[1], version);
});

test('text fills placeholders and never reads placeholders from user values', () => {
    assert.equal(text('Chương {0}/{1}', '{1}', 9), 'Chương {1}/9');
    assert.equal(text('Chưa có trong danh mục'), 'Chưa có trong danh mục');
});

test('html keeps values, scripts and styles, and reports whole sentences as keys', () => {
    const keys = [];
    const parts = (strings, ...values) => mapHtml(strings, key => { keys.push(key); return key === 'Còn {0} chương' ? '{0} chương nữa' : undefined; })
        .replace(/\0(\d+)\0/g, (_, index) => values[index]);
    const output = parts`<style>b{color:red}</style><b title="Đóng ${1}" data-x="${2}">Còn
        ${'<i>3</i>'} chương</b><script>var a = "Chữ";</script>${'Tên truyện'}`;
    assert.deepEqual(keys, ['Đóng', 'Còn {0} chương']);
    assert.equal(output, '<style>b{color:red}</style><b title="Đóng 1" data-x="2"><i>3</i> chương nữa</b><script>var a = "Chữ";</script>Tên truyện');
    assert.equal(html`<p>Thư viện ${null} ${undefined}</p>`, '<p>Thư viện null undefined</p>');
});

test('edited wording is used in the interface', () => {
    const section = Object.values(TEXTS)[0];
    const source = fs.readFileSync(TEXTS_FILE, 'utf8').replace("'Đóng': 'Đóng'", "'Đóng': 'Tắt \"nhanh\"'");
    const scope = { exports: {} };
    new Function('module', 'globalThis', source)(scope, {});
    assert.ok(section['Đóng']);
    assert.equal(scope.exports.text('Đóng'), 'Tắt "nhanh"');
    assert.equal(scope.exports.html`<b title="Đóng">Đóng</b>`, '<b title="Tắt &quot;nhanh&quot;">Tắt "nhanh"</b>');
    assert.deepEqual(scope.exports.changed(), [['Đóng', 'Tắt "nhanh"']]);
});
