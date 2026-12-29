// @rule-name: 长佩文学网
// @rule-source: special
(
// @rule-begin
        { // https://www.gongzicp.com/
            siteName: '长佩文学网',
            url: /^https?:\/\/(?:(?:www|m)\.)?gongzicp\.com\/novel-\d+\.html(?:[?#].*)?$/,
            chapterUrl: /^https?:\/\/(?:(?:www|m)\.)?gongzicp\.com\/read-(?:\d+-)?\d+\.html(?:[?#].*)?$/,
            title: '.info-right .name',
            writer: '.author-name',
            intro: (doc) => {
                const intro = doc.querySelector('.info-text > .content');
                if (!intro) return '';
                // Chang Pei swaps the expanded and collapsed HTML on each toggle.
                return intro.querySelector('.cpDotToggleBtn')?.textContent.trim() === '展开'
                    ? intro.dataset.text || intro.innerHTML : intro.innerHTML;
            },
            cover: '.cover>img',
            chapterTitle: '.title>.name',
            deal: async (chapter) => {
                const url = new URL(chapter.url, window.location.href);
                if (url.origin !== window.location.origin || !/^\/read-(?:\d+-)?\d+\.html$/.test(url.pathname)) {
                    throw new Error(ndText('Chang Pei: link chương không hợp lệ hoặc khác tên miền đang mở.'));
                }
                // Let the official reader render the chapter in the current session.
                // Never fetch alternate content when the official reader shows a paywall.
                const readChapter = (doc) => {
                    const reader = doc?.querySelector('.cp-reader .content');
                    if (!reader) return null;
                    if (reader.classList.contains('unpaid')) {
                        return { error: ndText('Chang Pei: tài khoản hiện tại chưa có quyền đọc chương này.') };
                    }
                    const title = doc.querySelector('.cp-reader .title > .name')?.textContent?.trim()
                        || doc.querySelector('.title > .name')?.textContent?.trim();
                    if (!title || !Array.from(reader.querySelectorAll('p:not(.watermark):not(.cp-hidden)'))
                        .some(p => p.textContent.trim())) return null;
                    const note = doc.querySelector('.cp-reader .postscript .value');
                    const content = note?.textContent.trim()
                        ? reader.innerHTML + '<p>作者有话说：</p>' + note.innerHTML : reader.innerHTML;
                    return { title, content };
                };

                const chapterId = path => path.match(/^\/read-(?:\d+-)?(\d+)\.html$/)?.[1];
                const id = chapterId(url.pathname);
                let result = chapterId(window.location.pathname) === id ? readChapter(document) : null;
                if (!result) {
                    // A new popup per chapter loses user activation after the first download.
                    const panel = document.createElement('div');
                    panel.style.cssText = 'position:fixed;inset:3%;z-index:2147483647;background:#fff;color:#20253a;padding:12px;border-radius:12px;box-shadow:0 18px 48px rgba(32,37,58,.26);font:13px/1.5 "Segoe UI",system-ui,Arial,sans-serif;visibility:hidden;pointer-events:auto';
                    const stop = document.createElement('button');
                    stop.textContent = ndText('Dừng tải');
                    stop.style.cssText = 'min-height:32px;margin-right:8px;padding:5px 12px;border:1px solid #b3323a;border-radius:6px;background:#fff;color:#b3323a;font:inherit;font-weight:600;cursor:pointer';
                    let cancelled = false;
                    stop.onclick = () => { cancelled = true; };
                    const frame = document.createElement('iframe');
                    frame.title = 'Chang Pei';
                    frame.style.cssText = 'display:block;width:100%;height:calc(100% - 40px);border:0';
                    frame.src = url.href;
                    panel.append(stop, ` ${ndText('Chang Pei đang tải chương. Nếu được yêu cầu, hãy đăng nhập hoặc xác minh để tải tiếp.')}`, frame);
                    document.body.append(panel);
                    const started = Date.now();
                    try {
                        await waitFor(() => {
                            if (cancelled || !panel.isConnected) return true;
                            if (Date.now() - started >= 6000) panel.style.visibility = 'visible';
                            // A sign-in redirect may temporarily make the frame inaccessible.
                            const doc = frame.contentDocument;
                            if (!doc || doc.location.origin !== url.origin || chapterId(doc.location.pathname) !== id) return false;
                            result = readChapter(doc);
                            return Boolean(result);
                        }, 300000);
                    } finally {
                        panel.remove();
                    }
                    if (cancelled) result = { error: ndText('Chang Pei: đã dừng tải theo yêu cầu.') };
                }
                if (result?.error || !result) {
                    const error = new Error(result?.error || ndText('Chang Pei: trình đọc chưa hiện nội dung. Mở chương trên web, đăng nhập hoặc xác minh nếu trang yêu cầu, rồi thử lại.'));
                    error.ndVerificationCancelled = true; // Avoid repeating a request the reader did not authorize or render.
                    throw error;
                }
                return result;
            },
            content: '.cp-reader .content',
            elementRemove: '.cp-hidden,.watermark,.cpDotToggleBtn',
            thread: 1,
            minDelay: 3000,
            getChapters: async () => {
                const match = window.location.pathname.match(/^\/(?:novel-(\d+)|read-(?:\d+-)?(\d+))\.html$/);
                if (!match) return [];

                const request = async (path) => {
                    const res = await xhr.sync(`https://webapi.gongzicp.com/novel/${path}`, null, { method: 'GET', responseType: 'text', timeout: 15000 });
                    if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
                    const json = JSON.parse(res.responseText);
                    if (Number(json.code) !== 200) throw new Error(`API code ${json.code}`);
                    return json.data;
                };

                try {
                    let novelId = match[1];
                    if (match[2]) {
                        const chapter = await request(`chapterGetInfo?cid=${match[2]}&server=0`);
                        novelId = String(chapter?.novelInfo?.id ?? '');
                        if (!/^\d+$/.test(novelId)) throw new Error(ndText('Không tìm thấy mã truyện từ trang chương'));
                    }

                    const catalog = await request(`chapterGetList?nid=${novelId}`);
                    if (!Array.isArray(catalog?.list)) throw new Error(ndText('API không trả danh sách chương'));

                    const chapters = [];
                    let volume = '';
                    for (const row of catalog.list) {
                        if (row?.type === 'volume') {
                            volume = row.name || '';
                        } else if (row?.type === 'item' && /^\d+$/.test(String(row.id)) && typeof row.name === 'string') {
                            chapters.push({
                                title: row.name,
                                url: `${window.location.origin}/read-${row.id}.html`,
                                vip: row.pay === true || row.pay === 1 || row.pay === '1',
                                volume,
                            });
                        }
                    }
                    return chapters;
                } catch (error) {
                    console.warn(ndText('[Novel Downloader] Chang Pei: Không tải được mục lục.'), error);
                    return [];
                }
            },
        }
// @rule-end
)
