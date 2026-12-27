const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('no ND API is published to the page', () => {
    const files = [
        'novelDownloaderVietSub.user.js', 'nd-ui-theme.js', 'download-vietnamese.js', 'nd-console-panel.js',
        'nd-download-manager.js', 'nd-file-save.js', 'tools/nd-rule-editor/nd-rule-editor.js',
        'tools/nd-debug-bridge/nd-debug-bridge.js',
    ];
    for (const file of files) {
        assert.doesNotMatch(read(file), /unsafeWindow\.ND\w*/, file);
    }
});

test('the UI root is closed to the page', () => {
    assert.match(read('download-vietnamese.js'), /attachShadow\(\{ mode: 'closed' \}\)/);
});

// Connects like a client and resolves with the role that the server grants, or null when refused.
function connect(port, headers = {}) {
    return new Promise((resolve, reject) => {
        const req = http.get({
            port, host: '127.0.0.1', path: '/ws?client=dashboard&token=t',
            headers: {
                connection: 'Upgrade', upgrade: 'websocket',
                'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', 'sec-websocket-version': '13', ...headers,
            },
        });
        req.on('upgrade', (res, socket, head) => {
            const done = (data) => {
                socket.destroy();
                resolve(data.toString('utf8').match(/"role":"(\w+)"/)[1]);
            };
            if (head.length) done(head);
            else socket.once('data', done);
        });
        req.on('error', (error) => (['ECONNRESET', 'EPIPE'].includes(error.code) ? resolve(null) : reject(error)));
    });
}

test('websites cannot control the debug bridge', async (t) => {
    const port = 20000 + process.pid % 20000;
    const server = spawn(process.execPath, [path.join(root, 'tools/nd-debug-bridge/server.js'), String(port)], {
        env: { ...process.env, ND_DEBUG_PORT: '', ND_DEBUG_HOST: '' },
    });
    t.after(() => server.kill());
    await new Promise((resolve) => server.stdout.once('data', resolve));

    assert.equal(await connect(port), 'dashboard');
    assert.equal(await connect(port, { origin: `http://127.0.0.1:${port}` }), 'dashboard');
    assert.equal(await connect(port, { origin: 'https://evil.example' }), 'userscript');
    assert.equal(await connect(port, { host: `evil.example:${port}`, origin: `http://evil.example:${port}` }), null);
});
