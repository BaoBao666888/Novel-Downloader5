// @rule-name: WikiCV (Convert / Raw)
// @rule-source: special
(
// @rule-begin
        (() => {
            const SITE_NAME = 'WikiCV (Convert / Raw)';
            const COOKIE_NAME = 'wkdth_bookNameList';
            const MAX_NAME_LISTS = 3;
            const MAX_INDEX_PAGES = 200;
            const DIALOG_HOST_ID = 'nd-wikicv-dialog-host';

            let selection;
            let infoDoc;
            const parseHtml = (html) => Rule.helpers.parseHtml(html);
            const absoluteUrl = (url) => url ? Rule.helpers.absoluteUrl(url, location.origin) : '';

            // Safari userscript managers can misdecode responseText. Read the original
            // bytes for the catalog, reader, APIs and editor in the same session.
            async function requestText(url, { headers, data } = {}) {
                const response = await fetch(url, {
                    mode: 'same-origin',
                    credentials: 'same-origin',
                    cache: 'no-store',
                    method: data ? 'POST' : 'GET',
                    headers,
                    body: data ? new URLSearchParams(data).toString() : undefined,
                });
                const text = new TextDecoder('utf-8', { fatal: true }).decode(await response.arrayBuffer());
                if (response.status === 429 || isAccessLimitResponse(text)) {
                    throw Object.assign(new Error(ndText('WikiCV đã hết lượt truy cập. Hãy thử lại sau.')), { ndAccessLimit: true });
                }
                if (!response.ok) throw new Error(`WikiCV HTTP ${response.status}`);
                return text;
            }

            async function requestDoc(url) {
                return parseHtml(await requestText(url));
            }

            function postWikiForm(path, data) {
                return requestText(location.origin + path, {
                    data,
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                });
            }

            function cleanText(value) {
                return String(value || '').replace(/\s+/g, ' ').trim();
            }

            function normalizeIdentity(value) {
                let result = String(value || '').trim();
                try {
                    result = decodeURIComponent(result);
                } catch (error) {
                    // Keep the original value when it is not URI encoded.
                }
                return result.normalize('NFC').toLocaleLowerCase();
            }

            function escapeHtml(value) {
                return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    '"': '&quot;',
                    "'": '&#39;',
                }[char]));
            }

            function isChapter(url) {
                return url.origin === location.origin && /^\/truyen\/[^/]+\/(?!chinh-sua\/?$)[^/]+\/?$/.test(url.pathname);
            }

            async function getBookPageDoc(doc = document) {
                if (/^\/truyen\/[^/]+\/?$/.test(location.pathname)) return doc;
                const href = doc.querySelector('.top-title a[href*="/truyen/"]')?.getAttribute('href');
                const url = new URL(href || '', location.href);
                if (url.origin !== location.origin || !/^\/truyen\/[^/]+\/?$/.test(url.pathname)) {
                    throw new Error(ndText('WikiCV: Không tìm thấy trang truyện'));
                }
                return requestDoc(url.href);
            }

            function detectManager(bookDoc) {
                const currentUserHref = bookDoc.querySelector('#ddUser a[href*="/user/"]')?.getAttribute('href') || '';
                const currentUser = normalizeIdentity(currentUserHref.split(/[?#]/)[0].split('/').filter(Boolean).pop());
                if (!currentUser) return false;
                const managers = Array.from(bookDoc.querySelectorAll('.book-manager[data-id]'))
                    .map((element) => normalizeIdentity(element.getAttribute('data-id')))
                    .filter(Boolean);
                return managers.includes(currentUser);
            }

            function extractBookContext(bookDoc) {
                const html = bookDoc.documentElement?.outerHTML || '';
                const bookId = bookDoc.querySelector('input#bookId')?.value
                    || bookDoc.querySelector('input[name="bookId"]')?.value
                    || html.match(/\bbookId\s*=\s*["']([^"']+)/)?.[1]
                    || '';
                const size = parseInt(
                    html.match(/loadBookIndex\(\s*0\s*,\s*(\d+)/)?.[1]
                    || html.match(/data-size=["'](\d+)/)?.[1]
                    || '500',
                    10
                ) || 500;
                const signKey = html.match(/\bsignKey\s*=\s*["']([^"']+)/)?.[1] || '';
                const shift = parseInt(
                    html.match(/function\s+fuzzySign\s*\([^)]*\)\s*\{[\s\S]*?\.substring\(\s*(\d+)\s*\)/)?.[1]
                    || '',
                    10
                );

                if (!/^[\w-]+$/.test(bookId) || !signKey) {
                    throw new Error(ndText('{0}: Không tìm thấy bookId hoặc signKey trên trang truyện', SITE_NAME));
                }
                return {
                    bookId,
                    size,
                    signKey,
                    shift: Number.isFinite(shift) ? shift : 0,
                };
            }

            function makeSign(context, suffix) {
                const raw = `${context.signKey}${suffix}`;
                const fuzzyText = context.shift > 0
                    ? raw.slice(context.shift) + raw.slice(0, context.shift)
                    : raw;
                const crypto = typeof CryptoJS !== 'undefined' ? CryptoJS : unsafeWindow.CryptoJS;
                if (crypto?.SHA256) return crypto.SHA256(fuzzyText).toString(crypto.enc.Hex);
                if (typeof unsafeWindow.signFunc === 'function') return unsafeWindow.signFunc(fuzzyText);
                throw new Error(ndText('{0}: Không tìm thấy SHA256 để tạo sign nội dung', SITE_NAME));
            }

            async function fetchChapterList(context) {
                const chapters = [];
                const seenUrls = new Set();
                let start = 0;

                for (let page = 0; page < MAX_INDEX_PAGES; page++) {
                    const sign = makeSign(context, String(start) + context.size);
                    const params = new URLSearchParams({
                        bookId: context.bookId,
                        start: String(start),
                        size: String(context.size),
                        signKey: context.signKey,
                        sign,
                    });
                    const html = await requestText(`${location.origin}/book/index?${params.toString()}`, {
                        headers: { 'X-Requested-With': 'XMLHttpRequest' },
                    });
                    if (!String(html || '').trim()) {
                        throw new Error(ndText('{0}: API mục lục trả về rỗng tại start={1}', SITE_NAME, start));
                    }

                    const pageDoc = parseHtml(`<html><body>${html}</body></html>`);
                    const links = Array.from(pageDoc.querySelectorAll(
                        'li.chapter-name a[href], ul#chapters li a[href], .chapter-name a[href]'
                    ));
                    let added = 0;
                    for (const link of links) {
                        const url = absoluteUrl(link.getAttribute('href'));
                        if (!url || seenUrls.has(url)) continue;
                        if (!isChapter(new URL(url))) continue;
                        seenUrls.add(url);
                        chapters.push({
                            title: cleanText(link.textContent) || ndText('Chương {0}', chapters.length + 1),
                            url,
                        });
                        added++;
                    }

                    if (!added) throw new Error(ndText('WikiCV: Không đọc được trang mục lục'));
                    const starts = Array.from(pageDoc.querySelectorAll('ul.pagination a[data-start]'))
                        .map((link) => parseInt(link.getAttribute('data-start'), 10))
                        .filter((value) => Number.isFinite(value) && value > start)
                        .sort((a, b) => a - b);
                    if (!starts.length) return chapters;
                    start = starts[0];
                }

                throw new Error(ndText('WikiCV: Mục lục vượt quá {0} trang', MAX_INDEX_PAGES));
            }

            function getCookieApi() {
                return unsafeWindow.Cookies || window.Cookies || null;
            }

            function readNameListCookie() {
                const api = getCookieApi();
                if (api?.get) return String(api.get(COOKIE_NAME) || '');
                const item = document.cookie.split(/;\s*/).find((part) => part.startsWith(`${COOKIE_NAME}=`));
                if (!item) return '';
                const raw = item.slice(COOKIE_NAME.length + 1);
                try {
                    return decodeURIComponent(raw);
                } catch (error) {
                    return raw;
                }
            }

            function writeNameListCookie(value) {
                const api = getCookieApi();
                if (api?.set) {
                    api.set(COOKIE_NAME, value, { expires: 90, path: '/' });
                    return;
                }
                const maxAge = 90 * 24 * 60 * 60;
                document.cookie = `${COOKIE_NAME}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
            }
            // Keep the reader's name preferences intact after preview or export.
            async function withNameLists({ bookId, ids }, load) {
                if (!ids.length) return load();
                const original = readNameListCookie();
                const items = original.split('|').filter(Boolean);
                const key = bookId + '=';
                const current = items.find(item => item.startsWith(key)) || key + 'COMMON';
                const chosen = key + ids.join(',');
                if (current === chosen) return load();
                const temporary = items.filter(item => !item.startsWith(key)).slice(-36).concat(chosen).join('|');
                writeNameListCookie(temporary);
                try {
                    if (readNameListCookie() !== temporary) throw new Error(ndText('WikiCV: Không áp dụng được bộ name'));
                    return await load();
                } finally {
                    if (readNameListCookie() === temporary) {
                        if (original) writeNameListCookie(original);
                        else document.cookie = COOKIE_NAME + '=; path=/; max-age=0';
                    }
                }
            }

            async function fetchNameLists(bookId) {
                const html = await requestText(`${location.origin}/book-name-list?${new URLSearchParams({ bookId })}`, {
                    headers: { 'X-Requested-With': 'XMLHttpRequest' },
                });
                const doc = parseHtml(html);
                return Array.from(doc.querySelectorAll('.name-list')).map((item, index) => {
                    const input = item.querySelector('input[name="nameListId"]');
                    return {
                        id: String(input?.value || '').trim(),
                        label: cleanText(item.querySelector('.list-name')?.textContent) || ndText('Bộ name {0}', index + 1),
                        count: parseInt(cleanText(item.querySelector('.list-total')?.textContent).replace(/\D/g, ''), 10) || 0,
                        checked: !!input?.checked,
                    };
                }).filter((item) => /^[\w-]+$/.test(item.id));
            }

            function createDialog(title, bodyHtml) {
                document.getElementById(DIALOG_HOST_ID)?.remove();
                const host = document.createElement('div');
                host.id = DIALOG_HOST_ID;
                host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;display:block;pointer-events:none;';
                const root = host.attachShadow({ mode: 'open' });
                root.innerHTML = `
                    <style>
                        :host{all:initial;display:block;position:fixed;inset:0;z-index:2147483647;pointer-events:none}
                        .backdrop{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.62);font-family:Arial,sans-serif;color:#111827;pointer-events:auto}
                        .dialog{width:min(560px,calc(100vw - 24px));max-height:calc(100vh - 24px);display:flex;flex-direction:column;overflow:hidden;border:1px solid #64748b;border-radius:8px;background:#f8fafc;box-shadow:0 24px 70px rgba(0,0,0,.38)}
                        header{padding:13px 16px;background:#1f2937;color:#fff;font-size:16px;font-weight:700}
                        main{overflow:auto;padding:15px 16px}
                        p{margin:0 0 12px;line-height:1.5;color:#334155;font-size:13px}
                        .choices{display:grid;gap:8px}
                        .mode{min-height:48px;padding:10px 12px;border:1px solid #64748b;border-radius:6px;background:#fff;color:#111827;text-align:left;cursor:pointer;font-size:14px;font-weight:700}
                        .mode:hover{border-color:#2563eb;background:#eff6ff}
                        .name-list{display:grid;grid-template-columns:22px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:44px;padding:7px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer}
                        .name-list:hover{border-color:#2563eb}
                        .name-list input{width:17px;height:17px;margin:0}
                        .name-list strong{min-width:0;overflow-wrap:anywhere;font-size:13px}
                        .name-list span{color:#64748b;font-size:12px;white-space:nowrap}
                        .status{min-height:20px;margin-top:10px;color:#475569;font-size:12px}
                        .status.error{color:#b91c1c;font-weight:700}
                        footer{display:flex;justify-content:flex-end;gap:8px;padding:10px 12px;border-top:1px solid #cbd5e1;background:#fff}
                        footer button{min-height:34px;padding:6px 12px;border:1px solid #64748b;border-radius:6px;background:#fff;color:#111827;cursor:pointer;font-weight:700}
                        footer .primary{border-color:#166534;background:#166534;color:#fff}
                    </style>
                    <div class="backdrop" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
                        <section class="dialog">
                            <header>${escapeHtml(title)}</header>
                            <main>${bodyHtml}</main>
                            <footer></footer>
                        </section>
                    </div>`;
                (document.body || document.documentElement).appendChild(host);
                return { host, root };
            }

            function askManagerMode() {
                return new Promise((resolve) => {
                    const { host, root } = createDialog(
                        ndText('Chọn dữ liệu tải từ WikiCV'),
                        `<p>${ndText('Bạn quản lý truyện này. Bạn muốn tải bản nào?')}</p>
                         <div class="choices">
                            <button type="button" class="mode" data-mode="translated">${ndText('Bản convert tiếng Việt')}</button>
                            <button type="button" class="mode" data-mode="raw">${ndText('Raw tiếng Trung')}</button>
                         </div>`
                    );
                    const finish = (value) => {
                        document.removeEventListener('keydown', onKeyDown, true);
                        host.remove();
                        resolve(value);
                    };
                    const onKeyDown = (event) => {
                        if (event.key === 'Escape') finish('');
                    };
                    root.querySelectorAll('[data-mode]').forEach((button) => {
                        button.addEventListener('click', () => finish(button.dataset.mode));
                    });
                    const cancel = document.createElement('button');
                    cancel.type = 'button';
                    cancel.textContent = ndText('Hủy');
                    cancel.addEventListener('click', () => finish(''));
                    root.querySelector('footer').appendChild(cancel);
                    document.addEventListener('keydown', onKeyDown, true);
                    root.querySelector('[data-mode="translated"]')?.focus();
                });
            }

            function askNameLists(lists) {
                return new Promise((resolve) => {
                    const defaultIds = lists.filter((item) => item.checked).map((item) => item.id).slice(0, MAX_NAME_LISTS);
                    if (!defaultIds.length && lists.some((item) => item.id === 'COMMON')) defaultIds.push('COMMON');
                    const rows = lists.map((item) => `
                        <label class="name-list">
                            <input type="checkbox" value="${escapeHtml(item.id)}"${defaultIds.includes(item.id) ? ' checked' : ''}>
                            <strong>${escapeHtml(item.label)}</strong>
                            <span>${item.count}</span>
                        </label>`).join('');
                    const { host, root } = createDialog(
                        ndText('Chọn bộ name WikiCV'),
                        `<p>${ndText('Chọn từ 1 đến {0} bộ name cho bản convert.', MAX_NAME_LISTS)}</p>
                         <div class="choices">${rows}</div>
                         <div class="status" aria-live="polite"></div>`
                    );
                    const status = root.querySelector('.status');
                    const inputs = Array.from(root.querySelectorAll('input[type="checkbox"]'));
                    const selected = () => inputs.filter((input) => input.checked).map((input) => input.value);
                    const updateStatus = (message = '', error = false) => {
                        status.textContent = message || ndText('Đã chọn {0}/{1} bộ name.', selected().length, MAX_NAME_LISTS);
                        status.classList.toggle('error', error);
                    };
                    const finish = (value) => {
                        document.removeEventListener('keydown', onKeyDown, true);
                        host.remove();
                        resolve(value);
                    };
                    const onKeyDown = (event) => {
                        if (event.key === 'Escape') finish(null);
                    };
                    inputs.forEach((input) => {
                        input.addEventListener('change', () => {
                            if (selected().length > MAX_NAME_LISTS) {
                                input.checked = false;
                                updateStatus(ndText('Chọn từ 1 đến {0} bộ name cho bản convert.', MAX_NAME_LISTS), true);
                                return;
                            }
                            updateStatus();
                        });
                    });

                    const cancel = document.createElement('button');
                    cancel.type = 'button';
                    cancel.textContent = ndText('Hủy');
                    cancel.addEventListener('click', () => finish(null));
                    const apply = document.createElement('button');
                    apply.type = 'button';
                    apply.className = 'primary';
                    apply.textContent = ndText('Áp dụng');
                    apply.addEventListener('click', () => {
                        const ids = selected();
                        if (!ids.length) {
                            updateStatus(ndText('Chọn từ 1 đến {0} bộ name cho bản convert.', MAX_NAME_LISTS), true);
                            return;
                        }
                        finish(ids);
                    });
                    root.querySelector('footer').append(cancel, apply);
                    document.addEventListener('keydown', onKeyDown, true);
                    updateStatus();
                    apply.focus();
                });
            }

            function rawTextToHtml(text) {
                return escapeHtml(String(text || '').replace(/\r\n?/g, '\n')).replace(/\n/g, '<br>\n');
            }

            function isAccessLimitResponse(value) {
                const normalized = String(value || '')
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .replace(/đ/g, 'd')
                    .replace(/Đ/g, 'D')
                    .replace(/\s+/g, ' ')
                    .toLocaleLowerCase();
                return normalized.includes('het luot truy cap');
            }

            function extractChapterContext(doc) {
                const html = doc.documentElement?.outerHTML || '';
                const editNameValue = html.match(/\beditName\s*=\s*(true|false)/)?.[1];
                const shift = parseInt(
                    html.match(/function\s+fuzzySign\s*\([^)]*\)\s*\{[\s\S]*?\.substring\(\s*(\d+)\s*\)/)?.[1]
                    || '',
                    10
                );
                return {
                    chapterId: html.match(/\bchapterId\s*=\s*["']([^"']+)/)?.[1] || '',
                    signKey: html.match(/\bsignKey\s*=\s*["']([^"']+)/)?.[1] || '',
                    transType: html.match(/\btransType\s*=\s*["']([^"']+)/)?.[1] || 'vi',
                    editName: editNameValue === 'true',
                    shift: Number.isFinite(shift) ? shift : 0,
                };
            }

            async function fetchRawChapter(chapter) {
                const editUrl = `${chapter.url.split(/[?#]/)[0].replace(/\/+$/, '')}/chinh-sua`;
                const doc = await requestDoc(editUrl);
                const title = cleanText(doc.querySelector('input#txtNameCn')?.value) || cleanText(chapter.title);
                const content = doc.querySelector('textarea#txtContentCn')?.value;
                if (typeof content !== 'string' || !content.trim()) {
                    throw new Error(ndText('{0}: Không lấy được raw tiếng Trung. Hãy kiểm tra lại quyền quản lý', SITE_NAME));
                }
                const contentLines = content.replace(/\r\n?/g, '\n').split('\n');
                if (title && cleanText(contentLines[0]) === title) contentLines.shift();
                return {
                    title,
                    content: rawTextToHtml(contentLines.join('\n').replace(/^\n+/, '')),
                };
            }

            function extractContent(doc, allowFragment = false) {
                const node = doc.querySelector('#bookContentBody, .book-content-body')
                    || (allowFragment && doc.body?.querySelector(':scope > p') ? doc.body : null);
                if (!node) return null;
                node.querySelectorAll('script, style, iframe, button, .chapter-part').forEach(el => el.remove());
                return cleanText(node.textContent) ? node : null;
            }

            async function readTranslatedContent(doc) {
                const context = extractChapterContext(doc);
                const parts = Array.from(doc.querySelectorAll('.chapter-part[data-pn]'));
                if (parts.length) {
                    const seen = new Set();
                    const contents = [];
                    for (const link of parts) {
                        const pn = link.getAttribute('data-pn').trim();
                        if (seen.has(pn)) continue;
                        seen.add(pn);
                        const type = link.getAttribute('data-type') || context.transType;
                        const id = link.getAttribute('data-id') || context.chapterId;
                        if (!pn || !id || !context.signKey) throw new Error(ndText('WikiCV: Thiếu thông tin phần chương'));
                        const json = JSON.parse(await postWikiForm('/chapters/part', {
                            id, type, pn, en: String(context.editName),
                            signKey: context.signKey,
                            sign: makeSign(context, `${type}${pn}${context.editName}`),
                        }));
                        const html = json?.data?.content ?? json?.content;
                        const node = typeof html === 'string' && extractContent(parseHtml(html), true);
                        if (!node) throw new Error(ndText('WikiCV: Không lấy được nội dung phần {0}', pn));
                        contents.push(node.innerHTML);
                    }
                    return parseHtml(contents.join('<br>')).body;
                }

                const lazy = doc.querySelector('[data-ready][data-id][data-type][data-token]');
                const reader = extractContent(doc);
                if (reader?.querySelector('p') && !lazy && !context.editName) return reader;
                let data;
                if (context.chapterId && context.signKey) {
                    data = {
                        id: context.chapterId, type: context.transType, editName: String(context.editName),
                        signKey: context.signKey,
                        sign: makeSign(context, `${context.transType}${context.editName}`),
                    };
                } else if (lazy) {
                    data = { id: lazy.dataset.id, type: lazy.dataset.type || 'vi', token: lazy.dataset.token };
                } else {
                    return reader;
                }
                const html = await postWikiForm('/chapters/content', data);
                return extractContent(parseHtml(html), true);
            }

            async function fetchTranslatedChapter(chapter) {
                const doc = await requestDoc(chapter.url);
                const content = await readTranslatedContent(doc);
                const title = cleanText(chapter.title) || cleanText(doc.querySelector('a.chapter-name')?.textContent);
                const first = content?.querySelector(':scope > p:first-child');
                if (first && cleanText(first.textContent).toLowerCase() === title.toLowerCase()) first.remove();
                if (!cleanText(content?.textContent)) throw new Error(ndText('Không tìm thấy bản convert WikiCV.'));
                return { title, content: content.innerHTML.trim() };
            }

            function cancelled() {
                throw Object.assign(new Error(ndText('Hủy')), { ndSelectionCancelled: true });
            }

            return {
                siteName: SITE_NAME,
                filter: () => {
                    if (!/(^|\.)wikicv\.org$/i.test(location.hostname)) return 0;
                    if (isChapter(location)) return 2;
                    return /^\/truyen\/[^/]+\/?$/.test(location.pathname) ? 1 : 0;
                },
                infoPage: async (doc) => {
                    infoDoc = null;
                    infoDoc = await getBookPageDoc(doc);
                    return infoDoc;
                },
                title: '.cover-info h2',
                writer: 'p:contains("Tác giả:") > a', // i18n-ignore
                intro: '.book-desc-detail',
                cover: (doc) => absoluteUrl(doc.querySelector('.cover-wrapper img')?.getAttribute('src')),
                thread: 1,
                getChapters: async (doc = document) => {
                    // Reuse the UTF-8 book page just read for metadata, once per refresh.
                    const bookDoc = infoDoc || await getBookPageDoc(doc);
                    infoDoc = null;
                    const context = extractBookContext(bookDoc);
                    const mode = detectManager(bookDoc) ? await askManagerMode() : 'translated';
                    if (mode !== 'raw' && mode !== 'translated') cancelled();
                    let ids = [];
                    if (mode === 'translated') {
                        // Some books offer no name lists. Keep the site's settings if the menu is unavailable.
                        const lists = await fetchNameLists(context.bookId).catch(error => {
                            if (error.ndAccessLimit) throw error;
                            console.warn(ndText('[WikiCV] Không lấy được danh sách bộ name'), error);
                            return [];
                        });
                        ids = lists.length > 1 ? await askNameLists(lists) : lists.map(list => list.id);
                        if (!ids) cancelled();
                    }
                    const chapters = await fetchChapterList(context);
                    const contentVariant = `wikicv:${context.bookId}:${mode}:${ids.join(',')}`;
                    selection = { mode, ids, bookId: context.bookId, contentVariant, urls: new Set(chapters.map(c => c.url)) };
                    return chapters.map(chapter => ({ ...chapter, contentVariant }));
                },
                deal: async (chapter) => {
                    if (!selection?.urls.has(chapter.url) || chapter.contentVariant !== selection.contentVariant) {
                        throw new Error(ndText('Hãy lấy lại danh sách chương WikiCV.'));
                    }
                    return selection.mode === 'raw'
                        ? fetchRawChapter(chapter)
                        : withNameLists(selection, () => fetchTranslatedChapter(chapter));
                },
            };
        })()
// @rule-end
)
