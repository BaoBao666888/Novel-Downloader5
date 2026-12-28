#!/usr/bin/env node
'use strict';

// Loads the texts in src/i18n for the build and checks that no UI text is left untranslated.
// Usage: node tools/nd-i18n.js

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const I18N_DIR = path.join(ROOT, 'src', 'i18n');
const LANGUAGES = ['vi', 'en', 'zh'];
const VIETNAMESE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
const LANGUAGE_NAMES = ['Tiếng Việt'];
const TRANSLATE_CALL = /(?:^|[^\w$])(?:ndText|t|translate)(?:\?\.)?\(\s*$/;

function readText(...parts) {
    return fs.readFileSync(path.join(I18N_DIR, ...parts), 'utf8');
}

function loadI18n() {
    const messages = new Map();
    const problems = [];
    for (const [section, entries] of Object.entries(JSON.parse(readText('messages.json')))) {
        for (const [source, entry] of Object.entries(entries)) {
            if (messages.has(source)) problems.push(`Trùng key ở mục "${section}": ${JSON.stringify(source)}`);
            messages.set(source, entry);
        }
    }
    const guide = Object.fromEntries(LANGUAGES.map(language => [language, readText('guide', `${language}.html`).trim()]));
    const changelog = JSON.parse(readText('changelog.json'));
    return { messages, guide, changelog, problems };
}

function placeholders(text) {
    return (text.match(/\{\w+\}|%c/g) || []).sort().join(' ');
}

function checkCatalog({ messages, guide, changelog, problems }) {
    const found = problems.slice();
    for (const [source, entry] of messages) {
        const label = JSON.stringify(source);
        for (const language of ['en', 'zh']) {
            const text = entry[language];
            if (typeof text !== 'string' || !text.trim()) found.push(`Thiếu bản dịch ${language}: ${label}`);
            else if (VIETNAMESE.test(text)) found.push(`Bản dịch ${language} còn tiếng Việt: ${label}`);
        }
        // Tooltips may explain placeholders in another order, but every name must exist in the source.
        for (const text of [entry.en, entry.zh, entry.vi].filter(Boolean)) {
            const allowed = new Set(placeholders(source).split(' '));
            const used = new Set(placeholders(text).split(' '));
            if ([...used].some(name => name && !allowed.has(name)) || [...allowed].some(name => name && !used.has(name))) {
                found.push(`Sai tham số {0}, {1} hoặc %c: ${label}`);
            }
        }
    }
    const tagCount = text => ['<h3>', '<li>', '<code>'].map(tag => text.split(tag).length).join();
    for (const language of LANGUAGES) {
        if (tagCount(guide[language]) !== tagCount(guide.vi)) found.push(`guide/${language}.html không khớp số mục với guide/vi.html`);
        if (language !== 'vi' && VIETNAMESE.test(guide[language])) found.push(`guide/${language}.html còn tiếng Việt`);
        for (const release of changelog) {
            const name = release.version || release.title && release.title.vi;
            if (!Array.isArray(release[language]) || release[language].length !== release.vi.length) {
                found.push(`changelog.json thiếu nội dung ${language} ở "${name}"`);
            } else if (language !== 'vi' && VIETNAMESE.test(release[language].join(' '))) {
                found.push(`changelog.json bản ${language} còn tiếng Việt ở "${name}"`);
            }
        }
    }
    return found;
}

function renderI18n({ messages, guide, changelog }) {
    const lines = [...messages].map(([source, { en, zh, vi }]) => `        ${JSON.stringify([source, vi ? [en, zh, vi] : [en, zh]])},`);
    return [
        '    // Vietnamese source text maps to [English, Simplified Chinese]. Edit src/i18n, not this block.',
        '    const uiMessages = new Map([',
        ...lines,
        '    ]);',
        `    const uiGuide = ${JSON.stringify(guide)};`,
        `    const uiChangelog = ${JSON.stringify(changelog)};`,
    ].join('\n');
}

// Returns every string literal as { text, line, before, after, dynamic }.
function readStrings(source) {
    const strings = [];
    let index = 0;
    const lineAt = position => source.slice(0, position).split('\n').length;
    const unescape = raw => raw.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|\r?\n|([^]))/gi, (_, a, b, c, char) => {
        if (a || b || c) return String.fromCodePoint(parseInt(a || b || c, 16));
        return char === undefined ? '' : ({ n: '\n', r: '\r', t: '\t' }[char] || char);
    });
    const isRegexStart = (position) => {
        const before = source.slice(Math.max(0, position - 40), position).trimEnd();
        return !before || /[({[,:;=!?&|+\-*~^<>%]$/.test(before) || /(?:^|[^\w$.])(?:return|typeof|case|throw|await|in|of)$/.test(before);
    };
    function scan(untilBrace) {
        let depth = 0;
        while (index < source.length) {
            const char = source[index];
            const next = source[index + 1];
            if (char === '/' && next === '/') {
                index = source.indexOf('\n', index);
                if (index === -1) index = source.length;
            } else if (char === '/' && next === '*') {
                index = source.indexOf('*/', index) + 2;
            } else if (char === '\'' || char === '"') {
                const start = index++;
                while (source[index] !== char) index += source[index] === '\\' ? 2 : 1;
                index++;
                strings.push({ text: unescape(source.slice(start + 1, index - 1)), start, end: index, dynamic: false });
            } else if (char === '`') {
                const start = index++;
                let text = '';
                let chunk = index;
                let dynamic = false;
                while (source[index] !== '`') {
                    if (source[index] === '\\') index += 2;
                    else if (source[index] === '$' && source[index + 1] === '{') {
                        text += unescape(source.slice(chunk, index)) + '\0';
                        dynamic = true;
                        index += 2;
                        scan(true);
                        chunk = index;
                    } else index++;
                }
                text += unescape(source.slice(chunk, index++));
                strings.push({ text, start, end: index, dynamic });
            } else if (char === '/' && isRegexStart(index)) {
                let inClass = false;
                index++;
                while (source[index] !== '/' || inClass) {
                    if (source[index] === '\\') index++;
                    else if (source[index] === '[') inClass = true;
                    else if (source[index] === ']') inClass = false;
                    index++;
                }
                index++;
            } else {
                if (char === '{') depth++;
                if (char === '}' && untilBrace && depth-- === 0) {
                    index++;
                    return;
                }
                index++;
            }
        }
    }
    scan(false);
    return strings.map(item => ({
        ...item,
        line: lineAt(item.start),
        before: source.slice(Math.max(0, item.start - 40), item.start),
        after: source.slice(item.end, item.end + 20),
    }));
}

function visibleParts(text) {
    if (!/<[a-z/!]/i.test(text)) return [text];
    const attributes = [...text.matchAll(/\b(?:title|placeholder|aria-label|confirm|value)="([^"]*)"/g)].map(match => match[1]);
    return attributes.concat(text.replace(/<[a-z/!](?:"[^"]*"|[^>"])*>/gi, '\u0001').split(/[\u0001\0]/));
}

// Finds Vietnamese text and ndText() keys that have no entry in messages.json.
function checkSource(source, messages) {
    const ignored = new Set();
    let ignoring = false;
    source.split('\n').forEach((line, index) => {
        if (line.includes('i18n-ignore-start')) ignoring = true;
        if (ignoring || line.includes('i18n-ignore')) ignored.add(index + 1);
        if (line.includes('i18n-ignore-end')) ignoring = false;
    });
    const missing = [];
    for (const item of readStrings(source)) {
        if (ignored.has(item.line)) continue;
        const isKey = /[{,]\s*$/.test(item.before) && /^\s*:/.test(item.after);
        if (isKey) continue;
        const parts = TRANSLATE_CALL.test(item.before) ? [item.text] : visibleParts(item.text).filter(part => VIETNAMESE.test(part));
        for (const part of parts) {
            if (LANGUAGE_NAMES.includes(part.trim())) continue;
            if (!messages.has(part) && !messages.has(part.trim())) missing.push({ line: item.line, text: part.trim().replace(/\0/g, '${…}') });
        }
    }
    return missing;
}

function sourceFiles() {
    const rules = ['special', 'template'].flatMap(kind => fs.readdirSync(path.join(ROOT, 'src/rules', kind))
        .filter(name => name.endsWith('.rule.js')).sort().map(name => `src/rules/${kind}/${name}`));
    return [
        'src/novelDownloaderVietSub.core.user.js',
        'nd-console-panel.js',
        'nd-download-manager.js',
        'nd-file-save.js',
        'download-vietnamese.js',
        'tools/nd-rule-editor/nd-rule-editor.js',
        'tools/nd-debug-bridge/nd-debug-bridge.js',
        ...rules
    ];
}

function checkAll(i18n = loadI18n()) {
    const problems = checkCatalog(i18n);
    for (const file of sourceFiles()) {
        for (const { line, text } of checkSource(fs.readFileSync(path.join(ROOT, file), 'utf8'), i18n.messages)) {
            problems.push(`${file}:${line} chưa có trong messages.json: ${JSON.stringify(text)}`);
        }
    }
    return problems;
}

module.exports = { loadI18n, renderI18n, checkCatalog, checkSource, checkAll, readStrings, VIETNAMESE };

if (require.main === module) {
    const problems = checkAll();
    problems.forEach(problem => console.error(`[nd-i18n] ${problem}`));
    console.log(problems.length ? `[nd-i18n] ${problems.length} chỗ cần sửa.` : '[nd-i18n] Đủ bản dịch cho tiếng Việt, Anh và Trung.');
    process.exitCode = problems.length ? 1 : 0;
}
