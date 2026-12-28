// @rule-name: 漫画柜
// @rule-source: special
(
// @rule-begin
        (() => { // https://www.manhuagui.com/ https://tw.manhuagui.com/
            const SITE_NAME = '漫画柜';
            const IMAGE_HOSTS = ['i', 'eu', 'us'];
            let imageHost = 0;

            const getCatalogUrl = () => `${location.origin}${location.pathname.match(/^\/comic\/\d+/)[0]}/`;

            // LZString.decompressFromBase64. Tự giải để không phụ thuộc biến của trang.
            function decompress(text) {
                const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
                const source = text.replace(/=+$/, '');
                let position = 0;
                const read = (count) => {
                    let value = 0;
                    for (let i = 0; i < count; i++, position++) {
                        const code = alphabet.indexOf(source[position / 6 | 0] || '?');
                        if (code < 0) throw new Error(ndText('{0}: Dữ liệu trang bị lỗi', SITE_NAME));
                        value |= (code >> (5 - position % 6) & 1) << i;
                    }
                    return value;
                };
                const words = ['', '', ''];
                let width = 2;
                let previous = '';
                let result = '';
                while (true) {
                    let code = read(width);
                    if (code === 2) return result;
                    if (code < 2) {
                        words.push(String.fromCharCode(read(code ? 16 : 8)));
                        code = words.length - 1;
                    }
                    if (!previous) {
                        previous = words[code];
                        result = previous;
                        width = 3;
                        continue;
                    }
                    if (words.length >= 2 ** width) width++;
                    const entry = words[code] ?? previous + previous[0];
                    result += entry;
                    words.push(previous + entry[0]);
                    if (words.length >= 2 ** width) width++;
                    previous = entry;
                }
            }

            // Trang chương giấu danh sách ảnh trong một đoạn script nén. Đọc như dữ liệu, không chạy script đó.
            function readChapterData(html) {
                const packed = html.match(/\}\s*\(\s*'((?:\\.|[^'\\])*)'\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*'([\w+/=]+)'/);
                if (!packed) throw new Error(ndText('{0}: Trang chương không có danh sách ảnh', SITE_NAME));
                const base = Number(packed[2]);
                const encode = (value) => (value < base ? '' : encode(Math.floor(value / base)))
                    + (value % base > 35 ? String.fromCharCode(value % base + 29) : (value % base).toString(36));
                const words = new Map(decompress(packed[4]).split('|').map((word, index) => [encode(index), word]));
                const script = packed[1].replace(/\\(.)/g, '$1').replace(/\b\w+\b/g, (word) => words.get(word) || word);
                const data = script.match(/SMH\.imgData\((\{.*\})\)\.preInit/);
                if (!data) throw new Error(ndText('{0}: Trang chương không có danh sách ảnh', SITE_NAME));
                return JSON.parse(data[1]);
            }

            async function loadChapter(chapter) {
                const data = readChapterData(await Rule.helpers.requestText(chapter.url));
                const query = data.sl ? `?${new URLSearchParams({ e: data.sl.e, m: data.sl.m })}` : '';
                const content = data.files.map((file) => {
                    // Tên file có khi đã mã hóa sẵn, có khi chưa.
                    const path = encodeURI(data.path + file).replace(/%25([\da-f]{2})/gi, '%$1');
                    return `<img data-src="https://${IMAGE_HOSTS[imageHost]}.hamreus.com${path}${query.replace(/&/g, '&amp;')}">`;
                }).join('');
                return { title: chapter.title || data.cname, content };
            }

            function compareChapters(a, b) {
                const [first, second] = [a, b].map(({ title }) => parseFloat(title.match(/\d+(?:\.\d+)?/)?.[0]));
                if (first !== second && first >= 0 && second >= 0) return first - second;
                return a.url.match(/(\d+)\.html/)[1] - b.url.match(/(\d+)\.html/)[1];
            }

            return {
                siteName: SITE_NAME,
                comic: true,
                imageThread: 2, // Web khóa IP khi tải dồn dập.
                url: '://(?:www|tw)\\.manhuagui\\.com/comic/\\d+/?(?:[?#]|$)',
                chapterUrl: '://(?:www|tw)\\.manhuagui\\.com/comic/\\d+/\\d+\\.html',
                infoPage: () => getCatalogUrl(),
                title: '.book-title>h1',
                writer: '.detail-list [href^="/author/"]',
                intro: '#intro-all',
                cover: '.book-cover>.hcover>img',
                getChapters: async (doc = document) => {
                    const catalogUrl = getCatalogUrl();
                    const catalog = location.href.split(/[?#]/)[0] === catalogUrl ? doc : await Rule.helpers.requestDoc(catalogUrl);
                    // Truyện có cảnh báo tuổi giấu mục lục trong __VIEWSTATE.
                    const hidden = catalog.querySelector('#__VIEWSTATE')?.value;
                    const root = catalog.querySelector('.chapter-list') || !hidden ? catalog : Rule.helpers.parseHtml(decompress(hidden));
                    const chapters = [];
                    for (const list of root.querySelectorAll('.chapter-list')) {
                        let heading = list.previousElementSibling;
                        while (heading && heading.tagName !== 'H4') heading = heading.previousElementSibling;
                        const volume = heading?.textContent.trim() || '';
                        const items = [...list.querySelectorAll('a[href*="/comic/"]')].map((link) => ({
                            title: (link.getAttribute('title') || link.textContent).trim(),
                            url: new URL(link.getAttribute('href'), catalogUrl).href,
                            volume,
                        })).filter((item) => /\/\d+\.html$/.test(item.url));
                        chapters.push(...items.sort(compareChapters));
                    }
                    if (!chapters.length) throw new Error(ndText('{0}: Không tìm thấy mục lục. Truyện có thể đã bị ẩn.', SITE_NAME));
                    return chapters;
                },
                deal: loadChapter,
                refreshImages: async (chapter) => {
                    imageHost = (imageHost + 1) % IMAGE_HOSTS.length;
                    return (await loadChapter(chapter)).content;
                },
            };
        })()
// @rule-end
)
