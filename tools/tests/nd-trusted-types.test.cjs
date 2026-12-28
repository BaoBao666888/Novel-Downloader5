const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'nd-trusted-types.js'), 'utf8');
const ND = 'userscript.html?name=novelDownloaderVietSub.user.js&id=1';

function load(enforced) {
    const policies = {};
    const context = vm.createContext({ console, policies });
    vm.runInContext(`var window = globalThis;
        var trustedTypes = { createPolicy: (name, rules) => { policies[name] = rules; } };
        var document = { createElement: () => ({ set innerHTML(value) { if (${enforced}) throw new TypeError('TrustedHTML'); } }) };`, context);
    // Tampermonkey runs every @require and the script itself as one file.
    vm.runInContext(`${source}\nfunction ndSet(value) { return policies.default.createHTML(value); }`, context, { filename: ND });
    vm.runInContext('function pageSet(value) { return policies.default.createHTML(value); }', context, { filename: 'https://site.test/app.js' });
    return context;
}

test('only code of the userscript may assign HTML on a site with Trusted Types', () => {
    const context = load(true);
    assert.equal(context.ndSet('<b>ok</b>'), '<b>ok</b>');
    assert.equal(context.pageSet('<b>no</b>'), null);
});

test('sites without Trusted Types get no policy', () => {
    assert.deepEqual(Object.keys(load(false).policies), []);
});

test('the policy loads before jQuery', () => {
    const core = fs.readFileSync(path.join(root, 'src/novelDownloaderVietSub.core.user.js'), 'utf8');
    const requires = [...core.matchAll(/@require\s+(\S+)/g)].map((match) => match[1]);
    assert.match(requires[0], /nd-trusted-types\.js/);
});
