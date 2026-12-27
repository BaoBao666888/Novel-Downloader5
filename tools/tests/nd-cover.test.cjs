'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const source = fs.readFileSync(path.resolve(__dirname, '../../src/novelDownloaderVietSub.core.user.js'), 'utf8');

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

function createCoverLoader(book, fetchImage) {
    const start = source.indexOf('    function detectImageMime(');
    const end = source.indexOf('    function getEpubImageMeta(', start);
    assert.ok(start >= 0 && end > start);
    const requests = [];
    const Storage = { book };
    const api = new Function('Storage', 'window', 'ndText', 'ndFetchArrayBuffer', 'ndBase64ToUint8Array',
        `${source.slice(start, end)}\nreturn { detectImageMime, loadBookCover };`)(
        Storage,
        { Blob, location: { href: 'https://site.test/book/1', origin: 'https://site.test' } },
        (text) => text,
        async (url) => {
            requests.push(url);
            return (await fetchImage(url)).buffer;
        },
        (base64) => new Uint8Array(Buffer.from(base64, 'base64'))
    );
    return { ...api, Storage, requests };
}

test('image type comes from the file content', () => {
    const { detectImageMime } = createCoverLoader({});
    const bytes = (text) => Uint8Array.from(Buffer.from(text, 'latin1'));
    assert.equal(detectImageMime(PNG), 'image/png');
    assert.equal(detectImageMime(bytes('\xff\xd8\xff\xe0')), 'image/jpeg');
    assert.equal(detectImageMime(bytes('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp');
    assert.equal(detectImageMime(bytes('\0\0\0\x20ftypavif')), 'image/avif');
    assert.equal(detectImageMime(bytes('<?xml version="1.0"?>\n<svg xmlns="x">')), 'image/svg+xml');
    assert.equal(detectImageMime(bytes('<!DOCTYPE html><html><svg></svg>')), '');
});

test('the cover is downloaded once, from a relative URL too', async () => {
    const { loadBookCover, requests } = createCoverLoader({ cover: '/img/1.jpg' }, async () => PNG);
    const blob = await loadBookCover();
    assert.equal(blob.type, 'image/png');
    assert.equal(await loadBookCover(), blob);
    assert.deepEqual(requests, ['https://site.test/img/1.jpg']);
});

test('an inline cover needs no request', async () => {
    const cover = `data:image/png;base64,${Buffer.from(PNG).toString('base64')}`;
    const { loadBookCover, requests } = createCoverLoader({ cover });
    assert.equal((await loadBookCover()).size, PNG.length);
    assert.deepEqual(requests, []);
});

test('a web page is not kept as the cover', async () => {
    const { loadBookCover, Storage } = createCoverLoader({ cover: 'https://img.test/1' }, async () => new TextEncoder().encode('<html>'));
    await assert.rejects(loadBookCover());
    assert.equal(Storage.book.coverBlob, undefined);
});

test('a slow old cover does not replace a new link', async () => {
    const { loadBookCover, Storage } = createCoverLoader({ cover: 'https://img.test/old' }, async () => {
        Storage.book.cover = 'https://img.test/new';
        return PNG;
    });
    await loadBookCover();
    assert.equal(Storage.book.coverBlob, undefined);
});
