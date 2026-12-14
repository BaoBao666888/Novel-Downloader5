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
            intro: '.info-text>.content',
            cover: '.cover>img',
            chapterTitle: '.title>.name',
            deal: async (chapter) => {
                const url = new URL(chapter.url, window.location.href);
                if (url.origin !== window.location.origin || !/^\/read-(?:\d+-)?\d+\.html$/.test(url.pathname)) {
                    throw new Error('Chang Pei: link chương không hợp lệ hoặc khác tên miền đang mở.');
                }
                // Let the official reader render the chapter in the current session.
                // Never fetch alternate content when the official reader shows a paywall.
                const readChapter = (doc) => {
                    const reader = doc?.querySelector('.cp-reader .content');
                    if (!reader) return null;
                    if (reader.classList.contains('unpaid')) {
                        return { error: 'Chang Pei: tài khoản hiện tại chưa có quyền đọc chương này.' };
                    }
                    const title = doc.querySelector('.cp-reader .title > .name')?.textContent?.trim()
                        || doc.querySelector('.title > .name')?.textContent?.trim();
                    if (!title || !Array.from(reader.querySelectorAll('p:not(.watermark):not(.cp-hidden)'))
                        .some(p => p.textContent.trim())) return null;
                    return { title, content: reader.innerHTML };
                };

                const currentPath = window.location.pathname.replace(/^\/read-\d+-(\d+)\.html$/, '/read-$1.html');
                let result = currentPath === url.pathname ? readChapter(document) : null;
                if (!result) {
                    const readerWindow = window.open(url.href, '_blank', 'popup,width=900,height=740');
                    if (!readerWindow) {
                        const error = new Error('Chang Pei: trình duyệt chặn cửa sổ đọc. Mở chương trực tiếp rồi xuất TXT tại đó.');
                        error.ndVerificationCancelled = true;
                        throw error;
                    }
                    await waitFor(() => {
                        if (readerWindow.closed) return true;
                        try {
                            if (readerWindow.location.origin !== url.origin || readerWindow.location.pathname !== url.pathname) {
                                return false;
                            }
                            return Boolean(result = readChapter(readerWindow.document));
                        } catch {
                            return false;
                        }
                    }, 25000);
                    // Keep the official reader open on timeout so the user can finish any
                    // sign-in or verification there, then export from that chapter tab.
                    if (result && !readerWindow.closed) readerWindow.close();
                }
                if (result?.error || !result) {
                    const error = new Error(result?.error || 'Chang Pei: trình đọc chưa hiện nội dung. Mở chương trên web, đăng nhập hoặc xác minh nếu trang yêu cầu, rồi thử lại.');
                    error.ndVerificationCancelled = true; // Avoid repeating a request the reader did not authorize or render.
                    throw error;
                }
                return result;
            },
            content: '.cp-reader .content',
            elementRemove: '.cp-hidden,.watermark',
            thread: 1,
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
                        if (!/^\d+$/.test(novelId)) throw new Error('Không tìm thấy mã truyện từ trang chương');
                    }

                    const catalog = await request(`chapterGetList?nid=${novelId}`);
                    if (!Array.isArray(catalog?.list)) throw new Error('API không trả danh sách chương');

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
                    console.warn('[Novel Downloader] Chang Pei: Không tải được mục lục.', error);
                    return [];
                }
            },
        }
// @rule-end
)
