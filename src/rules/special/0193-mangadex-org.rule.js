// @rule-name: MangaDex
// @rule-source: special
(
// @rule-begin
        (() => { // https://mangadex.org/ - API: https://api.mangadex.org/docs/
            const API = 'https://api.mangadex.org';
            const RATINGS = ['safe', 'suggestive', 'erotica', 'pornographic'];
            const mangaCache = new Map();

            const getPageId = (type) => location.pathname.match(new RegExp(`^/${type}/([\\da-f-]{36})`))?.[1];

            async function api(path, params = {}) {
                const query = new URLSearchParams();
                for (const [name, value] of Object.entries(params)) [].concat(value).forEach((item) => query.append(name, item));
                const response = await xhr.sync(`${API}${path}?${query}`, null, { method: 'GET', responseType: 'text' });
                if (response.status === 429) throw new Error(ndText('MangaDex: Gọi quá nhanh, hãy chờ vài phút rồi thử lại.'));
                if (response.status !== 200) throw new Error(ndText('HTTP {0} khi tải {1}', response.status, API + path));
                return JSON.parse(response.responseText);
            }

            async function getPageChapter() {
                const id = getPageId('chapter');
                return id ? (await api(`/chapter/${id}`)).data : null;
            }

            async function getManga() {
                const id = getPageId('title') || (await getPageChapter()).relationships.find((item) => item.type === 'manga').id;
                if (!mangaCache.has(id)) {
                    mangaCache.set(id, (await api(`/manga/${id}`, { 'includes[]': ['author', 'artist', 'cover_art'] })).data);
                }
                return mangaCache.get(id);
            }

            const languageOrder = () => [...new Set([uiLanguage, 'vi', 'en', 'zh', 'zh-hk'])];
            const pickText = (texts = {}) => languageOrder().map((language) => texts[language]).find(Boolean) || Object.values(texts)[0] || '';

            async function chooseLanguage(languages) {
                const pageChapter = await getPageChapter();
                if (pageChapter) return pageChapter.attributes.translatedLanguage;
                if (languages.length < 2) return languages[0];
                const names = new Intl.DisplayNames([uiLanguage], { type: 'language' });
                const order = languageOrder();
                const rank = (language) => (order.includes(language) ? order.indexOf(language) : order.length);
                const buttons = new Map([...languages].sort((a, b) => rank(a) - rank(b))
                    // Mã riêng của MangaDex: es-la là Mỹ Latinh, đuôi -ro là bản phiên âm Latinh.
                    .map((language) => [names.of(language.replace(/^es-la$/, 'es-419').replace(/-ro$/, '-Latn')), language]));
                const choice = await showCustomConfirm(ndText('Chọn bản dịch muốn tải:'), [...buttons.keys(), 'Hủy'], { buttonClasses: ['primary'] });
                const picked = [...buttons].find(([name]) => name.toLowerCase() === choice);
                if (!picked) throw Object.assign(new Error(ndText('Hủy')), { ndSelectionCancelled: true });
                return picked[1];
            }

            async function getFeed(mangaId, language) {
                const items = [];
                for (let total = 1; items.length < total;) {
                    const page = await api(`/manga/${mangaId}/feed`, {
                        limit: 500,
                        offset: items.length,
                        'translatedLanguage[]': language,
                        'contentRating[]': RATINGS,
                        'includes[]': 'scanlation_group',
                        'order[volume]': 'asc',
                        'order[chapter]': 'asc',
                    });
                    items.push(...page.data);
                    total = page.data.length ? page.total : 0;
                }
                return items;
            }

            async function loadPages(chapter) {
                const { baseUrl, chapter: { hash, data, dataSaver } } = await api(`/at-home/server/${chapter.url.split('/').pop()}`);
                const [folder, files] = Config.imageSaver && dataSaver?.length ? ['data-saver', dataSaver] : ['data', data];
                return files.map((file) => `<img data-src="${baseUrl}/${folder}/${hash}/${file}">`).join('');
            }

            return {
                siteName: 'MangaDex',
                comic: true,
                url: '://mangadex\\.org/title/[\\da-f-]{36}',
                chapterUrl: '://mangadex\\.org/chapter/[\\da-f-]{36}',
                title: async () => pickText((await getManga()).attributes.title),
                writer: async () => [...new Set((await getManga()).relationships
                    .filter((item) => ['author', 'artist'].includes(item.type) && item.attributes)
                    .map((item) => item.attributes.name))].join(', '),
                intro: async () => pickText((await getManga()).attributes.description).replace(/[&<>]/g, (char) => `&#${char.charCodeAt(0)};`),
                cover: async () => {
                    const manga = await getManga();
                    const fileName = manga.relationships.find((item) => item.type === 'cover_art')?.attributes?.fileName;
                    return fileName ? `https://uploads.mangadex.org/covers/${manga.id}/${fileName}` : '';
                },
                getChapters: async () => {
                    const manga = await getManga();
                    const language = await chooseLanguage((manga.attributes.availableTranslatedLanguages || []).filter(Boolean));
                    const groupOf = (item) => item.relationships.filter((relation) => relation.type === 'scanlation_group')
                        .map((relation) => relation.attributes?.name).filter(Boolean).join(', ');
                    // Chương có externalUrl nằm ở web khác, MangaDex không giữ ảnh.
                    const items = language ? (await getFeed(manga.id, language)).filter((item) => !item.attributes.externalUrl && item.attributes.pages) : [];
                    if (!items.length) throw new Error(ndText('MangaDex: Không có chương nào đọc được trên web này.'));
                    const groupSizes = new Map();
                    items.forEach((item) => groupSizes.set(groupOf(item), (groupSizes.get(groupOf(item)) || 0) + 1));
                    // Nhiều nhóm dịch cùng một chương thì lấy nhóm dịch nhiều chương nhất.
                    const chapters = new Map();
                    for (const item of items) {
                        const { volume, chapter } = item.attributes;
                        const key = chapter === null ? item.id : `${volume}|${chapter}`;
                        const current = chapters.get(key);
                        if (!current || groupSizes.get(groupOf(item)) > groupSizes.get(groupOf(current))) chapters.set(key, item);
                    }
                    return [...chapters.values()].map((item) => {
                        const { volume, chapter, title } = item.attributes;
                        return {
                            title: [chapter === null ? '' : `Ch. ${chapter}`, title].filter(Boolean).join(' - ') || 'Oneshot',
                            url: `https://mangadex.org/chapter/${item.id}`,
                            volume: volume ? `Vol. ${volume}` : '',
                            translator: groupOf(item),
                        };
                    });
                },
                deal: async (chapter) => ({ title: chapter.title, content: await loadPages(chapter) }),
                refreshImages: loadPages, // Link ảnh chỉ dùng được khoảng 15 phút.
                pageFetch: true,
                // MangaDex yêu cầu báo kết quả tải từ các máy chủ do cộng đồng góp.
                // Gửi bằng fetch của trang: qua GM_xmlhttpRequest thì Tampermonkey bắt ảnh phía sau đợi báo cáo gửi xong.
                onImage: ({ url, ok, bytes, duration, responseHeaders }) => {
                    if (/(^|\.)mangadex\.org$/.test(new URL(url).hostname)) return;
                    unsafeWindow.fetch('https://api.mangadex.network/report', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ url, success: ok, bytes, duration, cached: /^x-cache:\s*hit/im.test(responseHeaders) }),
                        signal: AbortSignal.timeout(15000),
                    }).catch(() => {});
                },
            };
        })()
// @rule-end
)
