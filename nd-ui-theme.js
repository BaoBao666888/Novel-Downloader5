// ==UserScript==
// @name        nd-ui-theme
// @version     1.0.0
// @include     *
// ==/UserScript==
/* eslint-env browser */
// Style chung cho mọi UI của Novel Downloader. Muốn đổi màu, bo góc, cỡ chữ hoặc
// thứ tự lớp thì sửa biến --nd-ui-* bên dưới, không viết màu trực tiếp trong từng UI.
(function (window) {
    'use strict';

    if (window.NDUITheme && window.NDUITheme.__installed) return;

    const VERSION = '1.0.0';
    const STYLE_ID = 'ndUiThemeStyle';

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
    `;

    const BASE = `
        :host{all:initial;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none;color:var(--nd-ui-text);font:13px/1.5 var(--nd-ui-font);}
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
        button.primary:hover,input[type="button"].primary:hover{border-color:var(--nd-ui-accent-hover);background:var(--nd-ui-accent-hover);}
        button.danger{border-color:var(--nd-ui-danger);color:var(--nd-ui-danger);}
        button.danger:hover{background:var(--nd-ui-danger-soft);}
        button.ghost,input[type="button"].ghost{border-color:transparent;background:transparent;color:var(--nd-ui-accent);}
        button.ghost:hover,input[type="button"].ghost:hover{background:var(--nd-ui-accent-soft);}
        button:disabled,input[type="button"]:disabled{border-color:var(--nd-ui-line);background:var(--nd-ui-bg-soft);color:var(--nd-ui-muted);cursor:not-allowed;opacity:.7;}

        input:not([type="checkbox"]):not([type="radio"]):not([type="button"]),select,textarea{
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
            input:not([type="checkbox"]):not([type="radio"]):not([type="button"]),select,textarea{font-size:16px;}
        }
    `;

    // Cùng hình với Logo.png, vẽ bằng SVG để ăn theo màu chữ xung quanh.
    const LOGO = '<svg class="nd-logo" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M7 8l2.4 2.4M9.4 8L7 10.4M14.6 8L17 10.4M17 8l-2.4 2.4M7.5 14.5h9M12.5 14.5v2a1.7 1.7 0 0 0 3.4 0v-2"/></svg>';

    function ensure(root) {
        // Chỉ gắn vào Shadow Root: CSS theo tên thẻ sẽ làm hỏng trang nếu lọt ra ngoài.
        if (!root || !root.host) return null;
        let style = root.querySelector(`#${STYLE_ID}`);
        if (!style) {
            style = document.createElement('style');
            style.id = STYLE_ID;
            style.textContent = TOKENS + BASE + COMPONENTS;
            root.prepend(style);
        }
        return style;
    }

    const api = { __installed: true, VERSION, LOGO, ensure };
    window.NDUITheme = api;
    if (typeof unsafeWindow !== 'undefined') unsafeWindow.NDUITheme = api;
})(window);
