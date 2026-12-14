// @rule-name: 长佩文学网
// @rule-source: special
(
// @rule-begin
        { // https://www.gongzicp.com/
            siteName: '长佩文学网',
            url: '://www.gongzicp.com/novel-\\d+\\.html',
            chapterUrl: '://www.gongzicp.com/read-(?:\\d+-)?\\d+\\.html',
            title: '.info-right .name',
            writer: '.author-name',
            intro: '.info-text>.content',
            cover: '.cover>img',
            chapterTitle: '.title>.name',
            popup: async () => waitFor(() => $('.cp-reader .content>p:not(.watermark)').length, 5 * 1000),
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
                                url: `https://www.gongzicp.com/read-${row.id}.html`,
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
