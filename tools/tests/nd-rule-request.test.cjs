const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const core = fs.readFileSync(path.resolve(__dirname, '../../src/novelDownloaderVietSub.core.user.js'), 'utf8');
const source = core.slice(core.indexOf('    const RULE_REQUEST_ISSUES_URL'), core.indexOf('    function getRuleRequestDetection'));
const api = vm.runInNewContext(`${source}
({ detectRuleRequestTarget, redactSensitiveText, cleanRuleRequestUrl, collectRuleRequestLogs, getBrowserLabel, buildRuleRequestIssue, RULE_REQUEST_MAX_URL_LENGTH })`, { URL, GM_info: {}, navigator: {} });

const generic = { siteName: 'Trang chủ web', url: [/index\.html$/] };
const xsw = { siteName: 'xsw', filter: () => location.hostname === 'm.xsw.tw' };
const qidian = { siteName: 'Qidian', url: [/:\/\/www\.qidian\.com\/book\/\d+/] };
const template = { siteName: 'Template', filter: () => 1 };
const base = { genericRule: generic, specialRules: [xsw, qidian, template], templateRules: [template] };
const detect = (href, extra) => {
    const { status, type, ruleName } = api.detectRuleRequestTarget(href, { ...base, activeHref: href, ...extra });
    return [status, type, ruleName];
};

test('the generic and template rules count as a site without a rule (#30, #33, #35)', () => {
    assert.deepEqual(detect('https://new.example/1/', { activeRule: generic }), ['none', 'add', '']);
    assert.deepEqual(detect('https://new.example/1/', { activeRule: template }), ['template', 'add', 'Template']);
});

test('a site with a rule is a fix even when the rule does not match the page', () => {
    assert.deepEqual(detect('https://m.xsw.tw/1/', { activeRule: xsw }), ['matched', 'fix', 'xsw']);
    assert.deepEqual(detect('https://m.xsw.tw/changed', { activeRule: generic }), ['domain', 'fix', 'xsw']);
    assert.deepEqual(detect('https://m.qidian.com/book/1', { activeRule: generic }), ['domain', 'fix', 'Qidian']);
    assert.equal(detect('https://notqidian.com/book/1', { activeRule: generic })[0], 'none');
});

test('another URL typed into the form is not judged by the current page rule', () => {
    assert.equal(detect('https://new.example/1/', { activeRule: xsw, activeHref: 'https://m.xsw.tw/1/' })[0], 'none');
    assert.equal(detect('https://www.qidian.com/book/1', { activeRule: xsw, activeHref: 'https://m.xsw.tw/1/' })[0], 'matched');
});

test('a rule only in the repository list asks for an update', () => {
    const supportedSites = [{ name: 'New', ruleName: 'New', domains: ['www.new.example'] }];
    assert.deepEqual(detect('https://m.new.example/1/', { activeRule: generic, supportedSites }), ['outdated', 'fix', 'New']);
});

test('a custom rule is reported separately', () => {
    const custom = { siteName: 'Mine', __ndCustomRule: true, filter: () => 1 };
    const specialRules = [custom, ...base.specialRules];
    assert.deepEqual(detect('https://m.xsw.tw/1/', { activeRule: custom, specialRules }), ['custom', 'fix', 'Mine']);
    assert.deepEqual(detect('https://new.example/1/', { activeRule: custom, specialRules }), ['custom', 'add', 'Mine']);
});

test('sensitive values are hidden and normal text is kept', () => {
    const text = api.redactSensitiveText('token=abcdef "user_key":"xyz123" Cookie: a=1; b=2\nBearer abc.def me@mail.com 第1章 http://a.com/book?id=12');
    for (const secret of ['abcdef', 'xyz123', 'b=2', 'abc.def', 'me@mail.com']) assert.equal(text.includes(secret), false, secret);
    assert.match(text, /第1章 http:\/\/a\.com\/book\?id=12/);
    assert.equal(api.cleanRuleRequestUrl('https://u:p@a.com/b?id=1&token=x&utm_source=y'), 'https://a.com/b?id=1');
    assert.equal(api.cleanRuleRequestUrl('javascript:alert(1)'), '');
});

test('logs keep recent unique errors without extension ids or page HTML', () => {
    const entry = (type, text) => ({ type, text });
    const logs = api.collectRuleRequestLogs([
        entry('log', 'noise'),
        entry('error', 'Failed\n at run (chrome-extension://abc/userscript.html?name=x&id=1:26769:46)'),
        entry('error', '404 <!DOCTYPE html><html>page'),
        entry('error', '404 <!DOCTYPE html><html>page'),
    ]);
    assert.equal(logs, 'ERROR Failed\n at run (script:26769:46)\nERROR 404 [HTML đã lược bỏ]');
});

test('browser name falls back to the user agent', () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36 Edg/140.0.1.2';
    assert.equal(api.getBrowserLabel({}, { userAgent: ua }), 'Microsoft Edge 140.0.1.2 (Windows NT 10.0)');
    assert.equal(api.getBrowserLabel({ platform: { browserName: 'firefox', browserVersion: '141' } }, {}), 'firefox 141');
});

test('issue drafts name the domain and stay under the GitHub link limit', () => {
    const issue = extra => api.buildRuleRequestIssue({
        isFix: true, siteName: 'xsw', ruleName: 'xsw', storyUrl: 'https://m.xsw.tw/1/', symptom: 'Lỗi khác', diagnostics: ['Nhận diện: x'], environment: ['v1'], ...extra,
    });
    const short = issue({ logs: 'ERROR x' });
    assert.equal(short.title, '[Sửa rule] xsw (m.xsw.tw) - Lỗi khác');
    assert.equal(short.truncated, false);
    assert.equal(issue({ isFix: false, siteName: 'New' }).title, '[Thêm rule] m.xsw.tw - New');
    for (const extra of [{ logs: '错误'.repeat(3000) + 'END' }, { logs: 'x', details: '📚lỗi '.repeat(3000) }]) {
        const long = issue(extra);
        assert.equal(long.truncated, true);
        assert.ok(long.url.length <= api.RULE_REQUEST_MAX_URL_LENGTH, String(long.url.length));
        assert.ok(long.body.length > decodeURIComponent(long.url.split('&body=')[1]).length);
    }
    assert.match(decodeURIComponent(issue({ logs: '错误'.repeat(3000) + 'END' }).url), /END\n```/);
});
