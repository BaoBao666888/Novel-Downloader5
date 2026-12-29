// ==UserScript==
// @name        nd-trusted-types
// @version     1.0.0
// @include     *
// ==/UserScript==
/* eslint-env browser */
// Phải nạp trước jQuery. Một số web (như mangadex.org) bật Trusted Types, cấm gán chuỗi vào innerHTML,
// nên jQuery và mọi bảng của ND đều hỏng.
(function (window, document) {
    'use strict';

    if (typeof window.trustedTypes?.createPolicy !== 'function') return;
    try {
        document.createElement('div').innerHTML = '<i></i>';
        return; // Web không bật, hoặc đã có sẵn policy mặc định cho qua.
    } catch (error) {
        // Web đang chặn.
    }

    const getSource = (frame = '') => frame.trim().replace(/^at (?:async )?/, '').replace(/^.*[(@]/, '').replace(/:\d+:\d+\)?$/, '');

    // Policy mặc định áp dụng cho cả trang, nên chỉ cho qua khi dòng gọi nằm trong chính script này.
    // Code của web vẫn bị chặn như cũ.
    function allowOwnCode(value) {
        const frames = String(new Error().stack).split('\n').filter((line) => /:\d+:\d+\)?$/.test(line));
        const own = getSource(frames[0]);
        return own && own !== '<anonymous>' && frames[1]?.includes(own) ? value : null;
    }

    try {
        window.trustedTypes.createPolicy('default', {
            createHTML: allowOwnCode,
            createScript: allowOwnCode,
            createScriptURL: allowOwnCode
        });
    } catch (error) {
        console.error('[ND] Trusted Types:', error);
    }
})(window, document);
