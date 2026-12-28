// ==UserScript==
// @name        nd-ui-theme
// @version     1.2.0
// @include     *
// ==/UserScript==
/* eslint-env browser */
// Style chung cho mọi UI của Novel Downloader. Muốn đổi màu, bo góc, cỡ chữ hoặc
// thứ tự lớp thì sửa biến --nd-ui-* bên dưới (cả bản sáng lẫn bản tối), không viết màu trực tiếp trong từng UI.
(function (window) {
    'use strict';

    if (window.NDUITheme && window.NDUITheme.__installed) return;

    const VERSION = '1.2.0';
    const STYLE_ID = 'ndUiThemeStyle';
    const THEME_ATTR = 'data-nd-theme';

    const TOKENS = `
        :host{
            --nd-ui-font:"Segoe UI",system-ui,-apple-system,Roboto,"Noto Sans","PingFang SC","Microsoft YaHei",Arial,sans-serif;
            --nd-ui-mono:"Cascadia Mono",Consolas,Menlo,Monaco,"Courier New",monospace;

            --nd-ui-bg:#ffffff;
            --nd-ui-bg-soft:#f5f6fa;
            --nd-ui-bg-hover:#eceef5;
            --nd-ui-line:#dcdfea;
            --nd-ui-line-strong:#a9b0c7;
            --nd-ui-text:#20253a;
            --nd-ui-muted:#5c647f;

            --nd-ui-accent:#4b5a94;
            --nd-ui-accent-hover:#3b4879;
            --nd-ui-accent-soft:#e9ecf6;
            --nd-ui-on-accent:#ffffff;

            --nd-ui-ok:#1f7047;
            --nd-ui-ok-soft:#e6f3ec;
            --nd-ui-warn:#8a5200;
            --nd-ui-warn-soft:#fcf0d9;
            --nd-ui-danger:#b3323a;
            --nd-ui-danger-soft:#fbeaeb;

            --nd-ui-radius:6px;
            --nd-ui-radius-lg:12px;
            --nd-ui-code-comment:#1f7047;
            --nd-ui-code-string:#a03a2c;
            --nd-ui-code-regex:#8a5200;
            --nd-ui-code-keyword:#3949a8;
            --nd-ui-code-number:#7a3a94;
            --nd-ui-code-literal:#1d6680;
            --nd-ui-code-selection:rgba(75,90,148,.28);

            --nd-ui-shadow:0 18px 48px rgba(32,37,58,.26);
            --nd-ui-shadow-sm:0 6px 20px rgba(32,37,58,.2);
            --nd-ui-backdrop:rgba(32,37,58,.5);

            --nd-ui-z-main:1000000;
            --nd-ui-z-dock:1000001;
            --nd-ui-z-console:1000002;
            --nd-ui-z-manager:1000003;
            --nd-ui-z-launcher:1000004;
            --nd-ui-z-modal:1000010;
            --nd-ui-z-modal-top:1000012;
            --nd-ui-z-prompt:1000016;
            --nd-ui-z-toast:1000020;
        }
        :host([${THEME_ATTR}="dark"]){
            color-scheme:dark;

            --nd-ui-bg:#1d2030;
            --nd-ui-bg-soft:#25293b;
            --nd-ui-bg-hover:#30364b;
            --nd-ui-line:#383f56;
            --nd-ui-line-strong:#69728f;
            --nd-ui-text:#e6e8f2;
            --nd-ui-muted:#a5adc7;

            --nd-ui-accent:#a6b4f0;
            --nd-ui-accent-hover:#c1cbf8;
            --nd-ui-accent-soft:#303857;
            --nd-ui-on-accent:#171a28;

            --nd-ui-ok:#83d3a8;
            --nd-ui-ok-soft:#1f3d2f;
            --nd-ui-warn:#f1bf6e;
            --nd-ui-warn-soft:#43341d;
            --nd-ui-danger:#f5a0a5;
            --nd-ui-danger-soft:#4a2a30;

            --nd-ui-code-comment:#83d3a8;
            --nd-ui-code-string:#f2a694;
            --nd-ui-code-regex:#f1bf6e;
            --nd-ui-code-keyword:#a6b4f0;
            --nd-ui-code-number:#d8a5ec;
            --nd-ui-code-literal:#7fcbe4;
            --nd-ui-code-selection:rgba(166,180,240,.32);

            --nd-ui-shadow:0 0 0 1px #383f56,0 18px 48px rgba(0,0,0,.6);
            --nd-ui-shadow-sm:0 0 0 1px #383f56,0 6px 20px rgba(0,0,0,.5);
            --nd-ui-backdrop:rgba(8,9,15,.66);
        }
    `;

    const BASE = `
        :host{all:initial;color-scheme:light;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none;color:var(--nd-ui-text);font:13px/1.5 var(--nd-ui-font);}
        *,*:before,*:after{box-sizing:border-box;}
        [hidden]{display:none!important;}

        button,input,select,textarea{margin:0;font:inherit;color:inherit;}
        button,input[type="button"]{
            display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:32px;padding:5px 12px;
            border:1px solid var(--nd-ui-line-strong);border-radius:var(--nd-ui-radius);
            background:var(--nd-ui-bg);color:var(--nd-ui-text);font-weight:600;line-height:1.35;cursor:pointer;
        }
        button:hover,input[type="button"]:hover{background:var(--nd-ui-bg-hover);}
        button.primary,input[type="button"].primary{border-color:var(--nd-ui-accent);background:var(--nd-ui-accent);color:var(--nd-ui-on-accent);}
        button.primary:hover:enabled,input[type="button"].primary:hover:enabled{border-color:var(--nd-ui-accent-hover);background:var(--nd-ui-accent-hover);}
        button.danger{border-color:var(--nd-ui-danger);color:var(--nd-ui-danger);}
        button.danger:hover{background:var(--nd-ui-danger-soft);}
        button.ghost,input[type="button"].ghost{border-color:transparent;background:transparent;color:var(--nd-ui-accent);}
        button.ghost:hover,input[type="button"].ghost:hover{background:var(--nd-ui-accent-soft);}
        button:disabled,input[type="button"]:disabled{border-color:var(--nd-ui-line);background:var(--nd-ui-bg-soft);color:var(--nd-ui-muted);cursor:not-allowed;opacity:.7;}
        button.ghost:disabled{border-color:transparent;background:transparent;}

        input:where(:not([type="checkbox"],[type="radio"],[type="button"])),select,textarea{
            width:100%;min-height:34px;padding:6px 10px;border:1px solid var(--nd-ui-line-strong);border-radius:var(--nd-ui-radius);
            background:var(--nd-ui-bg);color:var(--nd-ui-text);
        }
        textarea{min-height:64px;line-height:1.5;resize:vertical;}
        ::placeholder{color:var(--nd-ui-muted);opacity:1;}
        input:disabled,select:disabled,textarea:disabled,input[readonly]{background:var(--nd-ui-bg-soft)!important;color:var(--nd-ui-muted);}
        input[type="checkbox"],input[type="radio"]{flex:none;width:16px;height:16px;margin:0;accent-color:var(--nd-ui-accent);cursor:pointer;}
        :is(button,input,select,textarea,a,[tabindex]):focus-visible{outline:2px solid var(--nd-ui-accent);outline-offset:1px;}

        a{color:var(--nd-ui-accent);text-underline-offset:2px;}
        h3{margin:0 0 10px;font-size:14px;font-weight:700;line-height:1.35;}
        code{padding:1px 5px;border-radius:4px;background:var(--nd-ui-bg-hover);font:12px/1.5 var(--nd-ui-mono);overflow-wrap:anywhere;}
        progress{appearance:none;display:block;width:100%;height:8px;border:0;border-radius:99px;background:var(--nd-ui-line);overflow:hidden;}
        progress::-webkit-progress-bar{background:var(--nd-ui-line);}
        progress::-webkit-progress-value{border-radius:99px;background:var(--nd-ui-accent);}
        progress::-moz-progress-bar{border-radius:99px;background:var(--nd-ui-accent);}
    `;

    const COMPONENTS = `
        .nd-modal{position:fixed;inset:0;z-index:var(--nd-ui-z-modal);display:none;align-items:center;justify-content:center;padding:14px;background:var(--nd-ui-backdrop);pointer-events:auto;}
        .nd-modal.is-visible{display:flex;}
        .nd-modal.is-top{z-index:var(--nd-ui-z-modal-top);}
        .nd-modal.is-prompt{z-index:var(--nd-ui-z-prompt);}

        .nd-window{display:flex;flex-direction:column;width:100%;max-width:760px;max-height:100%;border-radius:var(--nd-ui-radius-lg);background:var(--nd-ui-bg);color:var(--nd-ui-text);box-shadow:var(--nd-ui-shadow);overflow:hidden;}
        .nd-window.is-small{max-width:460px;}
        .nd-window.is-large{max-width:960px;}
        .nd-window-head{flex:none;display:flex;align-items:center;gap:10px;min-height:52px;padding:10px 12px 10px 18px;border-bottom:1px solid var(--nd-ui-line);}
        .nd-window-title{flex:1 1 auto;min-width:0;margin:0;font-size:16px;font-weight:700;line-height:1.35;overflow-wrap:anywhere;}
        .nd-window-body{flex:1 1 auto;min-height:0;padding:16px 18px;overflow:auto;}
        .nd-window-body.is-stack{display:grid;gap:14px;align-content:start;}
        .nd-window-foot{flex:none;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid var(--nd-ui-line);background:var(--nd-ui-bg-soft);}
        .nd-close{flex:none;width:32px;padding:0;border-color:transparent;background:transparent;color:var(--nd-ui-muted);font-size:20px;font-weight:400;line-height:1;}
        .nd-close:hover{color:var(--nd-ui-text);}

        .nd-logo{flex:none;}
        .nd-logo-dark,:host([${THEME_ATTR}="dark"]) .nd-logo-light{display:none;}
        :host([${THEME_ATTR}="dark"]) .nd-logo-dark{display:inline;}

        .nd-icon{flex:none;width:18px;height:18px;pointer-events:none;}
        .nd-icon-btn{flex:none;width:34px;min-height:34px;padding:0;}
        .is-loading .nd-icon{animation:nd-spin 1s linear infinite;}
        @keyframes nd-spin{to{transform:rotate(360deg);}}
        @media(prefers-reduced-motion:reduce){.is-loading .nd-icon{animation-duration:4s;}}
        .nd-input-icon{position:relative;display:block;min-width:0;color:var(--nd-ui-muted);}
        .nd-input-icon>.nd-icon{position:absolute;left:10px;top:9px;width:16px;height:16px;}
        .nd-input-icon>:is(input,textarea){padding-left:34px;color:var(--nd-ui-text);}

        .nd-field{display:grid;gap:5px;color:var(--nd-ui-text);font-weight:600;}
        .nd-field :is(input,select,textarea){font-weight:400;}
        .nd-check{display:flex;align-items:flex-start;gap:8px;cursor:pointer;}
        .nd-check input{margin-top:2px;}
        .nd-muted{color:var(--nd-ui-muted);font-size:12px;}

        .nd-note{padding:9px 12px;border-radius:var(--nd-ui-radius);background:var(--nd-ui-accent-soft);color:var(--nd-ui-accent-hover);}
        .nd-note[data-tone="success"]{background:var(--nd-ui-ok-soft);color:var(--nd-ui-ok);}
        .nd-note[data-tone="warning"]{background:var(--nd-ui-warn-soft);color:var(--nd-ui-warn);}
        .nd-note[data-tone="error"]{background:var(--nd-ui-danger-soft);color:var(--nd-ui-danger);}

        .nd-tag{display:inline-flex;align-items:center;padding:1px 8px;border-radius:99px;background:var(--nd-ui-bg-hover);color:var(--nd-ui-text);font-size:12px;}
        .nd-tag[data-tone="info"]{background:var(--nd-ui-accent-soft);color:var(--nd-ui-accent-hover);}
        .nd-tag[data-tone="success"]{background:var(--nd-ui-ok-soft);color:var(--nd-ui-ok);}
        .nd-tag[data-tone="warning"]{background:var(--nd-ui-warn-soft);color:var(--nd-ui-warn);}
        .nd-tag[data-tone="error"]{background:var(--nd-ui-danger-soft);color:var(--nd-ui-danger);}

        .nd-list{display:grid;}
        .nd-list>*{padding:12px 0;border-bottom:1px solid var(--nd-ui-line);}
        .nd-list>:first-child{padding-top:0;}
        .nd-list>:last-child{border-bottom:0;}

        @media(max-width:640px){
            .nd-modal{padding:8px;}
            .nd-window-head{padding-left:14px;}
            .nd-window-body{padding:14px;}
            .nd-window-foot{padding:10px 14px;}
            button,input[type="button"]{min-height:36px;}
            .nd-icon-btn{width:38px;min-height:38px;}
            .nd-input-icon>.nd-icon{top:11px;}
            input:where(:not([type="checkbox"],[type="radio"],[type="button"])),select,textarea{font-size:16px;}
        }
    `;

    // Hai hình cho hai chủ đề, CSS bên trên chọn hình cần hiện. Logo.png là hình mèo.
    const LOGO = '<svg class="nd-logo" viewBox="0 0 64 64" width="24" height="24" aria-hidden="true">'
        + '<g class="nd-logo-light"><path d="M32 6V27M21.5 18L32 28.5L42.5 18" fill="none" stroke="#4b5a94" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 34H54V46H14a6 6 0 0 1 0-12Z" fill="#f3a93c"/><path d="M16 37.5H54V42.5H16a2.5 2.5 0 0 1 0-5Z" fill="#fff"/><path d="M50 47.5H10V60H50a6.25 6.25 0 0 0 0-12.5Z" fill="#4b5a94"/><path d="M48 51.2H10V56.3H48a2.55 2.55 0 0 0 0-5.1Z" fill="#fff"/></g>'
        + '<g class="nd-logo-dark"><path d="M12 8Q13 5 16 7L26 14Q32 12.5 38 14L48 7Q51 5 52 8L55 29Q55 46 32 46Q9 46 9 29Z" fill="#f6a54a"/><path d="M15.5 12.5L22 17L15 22ZM48.5 12.5L42 17L49 22Z" fill="#ffd9b0"/><path d="M32 13.5V20M26 14.5V18.5M38 14.5V18.5" stroke="#d07f29" stroke-width="2.6" stroke-linecap="round"/><ellipse cx="22" cy="28" rx="3.6" ry="4.5" fill="#2a2440"/><ellipse cx="42" cy="28" rx="3.6" ry="4.5" fill="#2a2440"/><circle cx="23.3" cy="26.3" r="1.3" fill="#fff"/><circle cx="43.3" cy="26.3" r="1.3" fill="#fff"/><path d="M29.5 31.5H34.5L32 34.5Z" fill="#d9626b"/><path d="M32 40C25 35.5 15 35 5 36.5V57C15 55.5 25 56 32 60C39 56 49 55.5 59 57V36.5C49 35 39 35.5 32 40Z" fill="#7385cf"/><path d="M32 40V60" stroke="#5262a6" stroke-width="2.5"/><ellipse cx="17" cy="37" rx="5" ry="4" fill="#ffc27a"/><ellipse cx="47" cy="37" rx="5" ry="4" fill="#ffc27a"/></g></svg>';

    // Icon tự vẽ trên lưới 24x24, nét 1.8, ăn theo màu chữ của nút.
    const ICONS = {
        alert: '<path d="M12 4.2L21 19.5H3zM12 10v4.2M12 16.9v.1"/>',
        book: '<path d="M12 6.4C10 4.9 7.2 4.4 3.5 4.6v13.6c3.7-.2 6.5.3 8.5 1.8 2-1.5 4.8-2 8.5-1.8V4.6c-3.7-.2-6.5.3-8.5 1.8zM12 6.4V20"/>',
        chat: '<path d="M4 5h16v11.5h-8.5L7 20.2v-3.7H4zM8 9.2h8M8 12.4h5"/>',
        check: '<path d="M5 12.8l4.6 4.6L19.2 7"/>',
        chevron: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
        code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.4 4.8l-2.8 14.4"/>',
        copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 5.6V4H4v11.5h1.6"/>',
        download: '<path d="M12 3.8v11.4M7 10.4l5 5 5-5M4.5 19.8h15"/>',
        edit: '<path d="M4.5 19.5l1-4.4L16 4.6l3.4 3.4L8.9 18.5zM13.6 7l3.4 3.4"/>',
        expand: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
        eye: '<path d="M2.5 12C4.7 7.9 8 5.9 12 5.9s7.3 2 9.5 6.1c-2.2 4.1-5.5 6.1-9.5 6.1S4.7 16.1 2.5 12z"/><circle cx="12" cy="12" r="2.9"/>',
        flag: '<path d="M5.5 21V3.8M5.5 4.8c4.8-2.6 8 2.4 13 0v9.4c-5 2.4-8.2-2.6-13 0"/>',
        folder: '<path d="M3.5 18.8V5.2h6l2 2.6h9v11z"/>',
        globe: '<circle cx="12" cy="12" r="8.8"/><path d="M3.2 12h17.6M12 3.2c5 5 5 12.6 0 17.6-5-5-5-12.6 0-17.6z"/>',
        history: '<path d="M4 12a8.3 8.3 0 1 0 2.6-6L4 8.4M4 4v4.4h4.4M12 7.6V12l3.2 2"/>',
        image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="8.6" cy="9.4" r="1.6"/><path d="M4 17l5-4.4 3.4 2.8 3.4-3.8 4.4 4.6"/>',
        indent: '<path d="M4 5.5h16M10.5 12H20M10.5 18.5H20M4 9.8l2.8 2.4L4 14.6"/>',
        link: '<path d="M10 14.2a3.7 3.7 0 0 0 5.3 0l3.6-3.6a3.75 3.75 0 0 0-5.3-5.3l-1.4 1.4M14 9.8a3.7 3.7 0 0 0-5.3 0l-3.6 3.6a3.75 3.75 0 0 0 5.3 5.3l1.4-1.4"/>',
        list: '<path d="M3.8 6.2l1.4 1.4 2.6-2.8M3.8 12.8l1.4 1.4 2.6-2.8M4.6 18.6h2.2M11.5 6.2h9M11.5 12.6h9M11.5 18.6h9"/>',
        opacity: '<circle cx="12" cy="12" r="8.6"/><path d="M12 3.4a8.6 8.6 0 0 1 0 17.2z" fill="currentColor"/>',
        play: '<path d="M7 4.6v14.8L19 12z"/>',
        plus: '<circle cx="12" cy="12" r="8.8"/><path d="M12 7.8v8.4M7.8 12h8.4"/>',
        queue: '<path d="M12 3.2v7.6M8.6 7.6L12 11l3.4-3.4M3.8 13.4h4.4l1.4 2.6h4.8l1.4-2.6h4.4v6.4H3.8z"/>',
        refresh: '<path d="M19.6 13.2a7.8 7.8 0 1 1-1.7-6.4l2.1 2.4M20 4.4v4.8h-4.8"/>',
        save: '<path d="M4.5 4.5h11.8l3.2 3.2v11.8h-15zM8 4.5v5h7v-5M7.5 19.5v-6h9v6"/>',
        sliders: '<path d="M3.5 7.5h9M17.5 7.5h3M3.5 16.5h3M11.5 16.5h9"/><circle cx="15" cy="7.5" r="2.4"/><circle cx="9" cy="16.5" r="2.4"/>',
        terminal: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M7 9.2l3 2.8-3 2.8M12.4 15h4.4"/>',
        terminalOff: '<path d="M8.2 4.5H19a2 2 0 0 1 2 2v11M17.6 19.5H5a2 2 0 0 1-2-2v-11M7.4 9.6L10 12l-3 2.8M3.4 3.4l17.2 17.2"/>',
        trash: '<path d="M4 6.6h16M9 6.4V3.8h6v2.6M6.2 6.8l.9 13.4h9.8l.9-13.4M10.2 10.6v5.8M13.8 10.6v5.8"/>',
        user: '<circle cx="12" cy="8" r="4"/><path d="M4.4 20.2c.6-4 3.4-6 7.6-6s7 2 7.6 6"/>',
        x: '<path d="M6 6l12 12M18 6L6 18"/>'
    };

    function icon(name) {
        return `<svg class="nd-icon" data-icon="${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
    }

    // Báo kết quả ngay trên nút rồi trả lại như cũ. Nút chỉ có icon thì chỉ đổi icon khi thành công.
    const flashing = new WeakMap();
    function flash(button, text, ok = true) {
        if (!button) return;
        const running = flashing.get(button);
        if (running) running();
        const nodes = Array.from(button.childNodes);
        const iconOnly = button.classList.contains('nd-icon-btn');
        button.innerHTML = icon(ok ? 'check' : 'alert');
        if (!iconOnly || !ok) button.append(text);
        if (iconOnly && !ok) button.classList.remove('nd-icon-btn');
        const restore = () => {
            window.clearTimeout(timer);
            flashing.delete(button);
            button.replaceChildren(...nodes);
            if (iconOnly) button.classList.add('nd-icon-btn');
        };
        const timer = window.setTimeout(restore, ok ? 1000 : 2000);
        flashing.set(button, restore);
    }

    // 'auto' theo chế độ sáng/tối của trình duyệt và đổi theo ngay khi trình duyệt đổi.
    const darkMedia = window.matchMedia('(prefers-color-scheme: dark)');
    const hosts = new Set();
    let preference = 'auto';
    function applyTheme() {
        const dark = preference === 'dark' || (preference !== 'light' && darkMedia.matches);
        hosts.forEach((host) => host.setAttribute(THEME_ATTR, dark ? 'dark' : 'light'));
    }
    function setTheme(value) {
        preference = value;
        applyTheme();
    }
    darkMedia.addEventListener('change', applyTheme);

    function ensure(root) {
        // Chỉ gắn vào Shadow Root: CSS theo tên thẻ sẽ làm hỏng trang nếu lọt ra ngoài.
        if (!root || !root.host) return null;
        if (!hosts.has(root.host)) {
            hosts.add(root.host);
            applyTheme();
        }
        let style = root.querySelector(`#${STYLE_ID}`);
        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            style.textContent = TOKENS + BASE + COMPONENTS;
            root.prepend(style);
        }
        return style;
    }

    const api = { __installed: true, VERSION, LOGO, icon, flash, ensure, setTheme };
    window.NDUITheme = api;
})(window);
