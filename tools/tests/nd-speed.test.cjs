const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const core = fs.readFileSync(path.resolve(__dirname, '../../src/novelDownloaderVietSub.core.user.js'), 'utf8');

function load({ saved = {}, rule, hostname = 'a.test', store = { config: saved } }) {
    const start = core.indexOf('    const speedDefaults');
    const end = core.indexOf('    // ====', start);
    const Rule = { siteName: 'Chung' };
    const context = vm.createContext({
        savedConfig: saved, Rule, Storage: { rule: rule || Rule },
        GM_getValue: (name, fallback) => structuredClone(store[name] ?? fallback),
        GM_setValue: (name, value) => { store[name] = structuredClone({ ...value }); },
        window: { NDUITheme: { setTheme() {} }, location: { hostname } },
    });
    const api = vm.runInContext(`${core.slice(start, end)}\n({ Config, saveConfig, saveRuleSpeed })`, context);
    return { ...api, store };
}

test('a rule limit wins over faster settings and never changes the saved numbers', () => {
    const { Config, saveConfig, store } = load({
        saved: { thread: 8, delayBetweenChapters: 0, imageThread: 9 },
        rule: { siteName: 'A', thread: 1, minDelay: 2000, imageThread: 2 },
    });
    assert.deepEqual([Config.thread, Config.delayBetweenChapters, Config.imageThread], [1, 2000, 2]);
    saveConfig();
    assert.deepEqual([store.config.thread, store.config.delayBetweenChapters, store.config.imageThread], [8, 0, 9]);
});

test('slower settings and rules without limits keep the chosen numbers', () => {
    const slow = load({ saved: { delayBetweenChapters: 5000 }, rule: { siteName: 'A', thread: 3, minDelay: 2000 } }).Config;
    assert.deepEqual([slow.thread, slow.delayBetweenChapters], [1, 5000]);
    const free = load({ saved: { thread: 8, delayBetweenChapters: 0 }, rule: { siteName: 'B' } }).Config;
    assert.deepEqual([free.thread, free.delayBetweenChapters, free.retry, free.timeout], [8, 0, 3, 60000]);
});

test('numbers for one site stay on that site, within its limit, and can be cleared', () => {
    const rule = { siteName: 'A', minDelay: 2000 };
    const site = load({ rule });
    site.saveRuleSpeed({ thread: 4, delayBetweenChapters: 500, retry: 0 });
    assert.deepEqual([site.Config.thread, site.Config.delayBetweenChapters, site.Config.retry], [4, 2000, 0]);
    assert.equal(load({ rule: { siteName: 'B' }, store: site.store }).Config.thread, 1);
    assert.equal(load({ rule, store: site.store }).Config.thread, 4);
    site.saveRuleSpeed({});
    assert.equal(site.Config.thread, 1);
    assert.deepEqual(site.store.ruleSpeeds, {});
});

test('sites without a rule are told apart by domain', () => {
    const first = load({});
    first.saveRuleSpeed({ thread: 2 });
    assert.equal(load({ store: first.store }).Config.thread, 2);
    assert.equal(load({ store: first.store, hostname: 'b.test' }).Config.thread, 1);
});
