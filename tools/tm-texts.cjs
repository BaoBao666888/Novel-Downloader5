#!/usr/bin/env node
'use strict';

// Kiểm tra mọi chữ của TM Translate đã nằm trong tools/TM_Texts.js.
//   node tools/tm-texts.cjs         báo câu còn thiếu, câu thừa và câu viết thẳng trong code
//   node tools/tm-texts.cjs --add   thêm câu còn thiếu vào cuối TM_Texts.js

const fs = require('fs');
const path = require('path');
const { readStrings, VIETNAMESE } = require('./nd-i18n.js');

const SCRIPT_FILE = path.join(__dirname, '..', 'TM Translate.user.js');
const TEXTS_FILE = path.join(__dirname, 'TM_Texts.js');
const NEW_MARKER = '        // @tm-texts:new\n';
// Log cho người sửa code và regex không phải chữ của giao diện.
const NOT_UI = /console\.\w+\(|createSafeRegExp\(/;
const NOT_TEXT = /^\(\^\||^\[tm-translate|\{[^}]*:[^}]*;/i;

function check(source, { TEXTS, mapHtml }) {
    const known = new Set(Object.values(TEXTS).flatMap(Object.keys));
    const used = new Set();
    const missing = new Map();
    const unwrapped = [];
    const lines = source.split('\n');
    const use = (key, line) => {
        used.add(key);
        if (!known.has(key)) missing.set(key, line);
    };
    for (const { text, line, before } of readStrings(source)) {
        if (/\btmHtml$/.test(before)) mapHtml(text.split('\0'), key => use(key, line));
        else if (/\btmText\(\s*$/.test(before)) use(text, line);
        else if (VIETNAMESE.test(text) && text !== 'Mặc định' && !NOT_TEXT.test(text)
            && !NOT_UI.test(lines[line - 1]) && !lines[line - 1].includes('i18n-ignore')) unwrapped.push({ line, text });
    }
    const unused = [...known].filter(key => !used.has(key));
    return { missing: [...missing].map(([text, line]) => ({ text, line })), unwrapped, unused };
}

function quote(text) {
    return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
}

module.exports = { check, SCRIPT_FILE, TEXTS_FILE };

if (require.main === module) {
    const source = fs.readFileSync(SCRIPT_FILE, 'utf8');
    let result = check(source, require(TEXTS_FILE));
    if (process.argv.includes('--add') && result.missing.length) {
        const entries = result.missing.map(({ text }) => `            ${quote(text)}: ${quote(text)},\n`).join('');
        const catalog = fs.readFileSync(TEXTS_FILE, 'utf8');
        fs.writeFileSync(TEXTS_FILE, catalog.replace(NEW_MARKER, () => `        ${quote(`Mới thêm ${new Date().toISOString().slice(0, 10)}`)}: {\n${entries}        },\n${NEW_MARKER}`));
        console.log(`[tm-texts] Đã thêm ${result.missing.length} câu vào TM_Texts.js.`);
        result = { ...result, missing: [] };
    }
    result.missing.forEach(({ line, text }) => console.error(`[tm-texts] Dòng ${line}, chưa có trong TM_Texts.js: ${text}`));
    result.unwrapped.forEach(({ line, text }) => console.error(`[tm-texts] Dòng ${line}, cần bọc bằng tmText() hoặc tmHtml: ${text.trim().slice(0, 120)}`));
    result.unused.forEach(text => console.error(`[tm-texts] Không còn dùng: ${text}`));
    const count = result.missing.length + result.unwrapped.length + result.unused.length;
    console.log(count ? `[tm-texts] ${count} chỗ cần sửa.` : '[tm-texts] Mọi chữ đã nằm trong TM_Texts.js.');
    process.exitCode = count ? 1 : 0;
}
