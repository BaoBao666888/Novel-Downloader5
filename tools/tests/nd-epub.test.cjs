const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const core = fs.readFileSync(path.resolve(__dirname, '../../src/novelDownloaderVietSub.core.user.js'), 'utf8');
const start = core.indexOf('epub: async (chapters, options');
const end = core.indexOf('zip: async (chapters)', start);

// Run the production exporter, capturing the archive entries before compression.
async function exportBook(epubVersion, chapters, intro) {
    const files = new Map();
    const { epub } = vm.runInNewContext('({' + core.slice(start, end) + '})', {
        ndText: text => text,
        Storage: { book: { intro, coverBlob: 'cover' } },
        Config: {}, window: { location: { href: 'https://example.org/book' } },
        $: () => ({
            attr: () => 'vi',
            html: content => ({ html: () => content, find: () => ({ toArray: () => [] }) }),
        }),
        getDownloadCredit: () => ({}), getDownloadCreditLines: () => [],
        getEpubImageMeta: () => ({ extension: 'jpg', mime: 'image/jpeg' }),
        ND_EPUB_STYLESHEET: '', escapeDownloadXml: String, serializeEpubFragment: String,
        JSZip: class {
            file(name, content) { files.set(name, content); }
            async generateAsync() {}
        },
        download() {},
    });
    await epub(chapters, { epubVersion });
    return files;
}

for (const version of ['2', '3']) {
    test('EPUB ' + version + ' resolves chapter links relative to each navigation file (#45)', async () => {
        const chapters = Array.from({ length: 65 }, (_, i) => ({ title: 'Phần ' + (i + 1), content: 'Body ' + i }));
        for (const intro of ['', 'Giới thiệu']) {
            const files = await exportBook(version, chapters, intro);
            const sources = ['OEBPS/Text/toc.xhtml', 'OEBPS/content.opf'];
            if (version === '2') sources.push('OEBPS/toc.ncx');
            for (const source of sources) {
                const links = Array.from(files.get(source).matchAll(/(?:href|src)="([^"]+)"/g), m => m[1]);
                const targets = links.map(link => path.posix.join(path.posix.dirname(source), link));
                for (const target of targets) assert.ok(files.has(target), source + ' points to missing ' + target);
                const pages = targets.filter(target => target.includes('/chapter-'));
                assert.equal(pages.length, chapters.length);
                pages.forEach((page, i) => assert.ok(files.get(page).includes('<h3>' + chapters[i].title + '</h3>'), page));
            }
        }
    });
}
