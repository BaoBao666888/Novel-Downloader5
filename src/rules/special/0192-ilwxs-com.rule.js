// @rule-name: 乐文小说 (ilwxs.com)
// @rule-source: special
(
// @rule-begin
        { // https://m.ilwxs.com https://www.ilwxs.com
            siteName: '乐文小说 (ilwxs.com)',
            filter: () => {
                if (!/^(?:m|www)\.ilwxs\.com$/.test(location.hostname)) return 0;
                if (/^\/shu\/\d+\/\d+\.html$/.test(location.pathname)) return 2;
                return /^\/(?:shu\/\d+(?:_\d+)?\/?|info-\d+\.html)$/.test(location.pathname) ? 1 : 0;
            },
            infoPage: () => {
                const path = '/info-' + location.pathname.match(/\d+/)[0] + '.html';
                return path === location.pathname ? '' : location.origin + path;
            },
            // Mobile uses .detail, desktop uses .box_intro. The desktop h1 also contains the author.
            title: (doc) => (doc.querySelector('.detail .name') || doc.querySelector('.box_info h1')?.firstChild)?.textContent.trim() || '',
            writer: '.detail .author a, .box_info h1 em a',
            intro: (doc) => {
                const intro = doc.querySelector('.box .intro p, .box_info .intro');
                return intro ? intro.innerHTML.replace(/^\s*关于[^<]*：\s*<br\s*\/?>/, '') : '';
            },
            cover: '.detail img, .box_intro .pic img',
            chapterTitle: 'h1',
            content: '.content, #content',
            // The site serves a "still being typed" notice with HTTP 200 for chapters it does not have yet.
            contentCheck: (doc) => {
                const content = doc.querySelector('.content, #content');
                return Boolean(content) && !content.textContent.includes('本章节内容正在手打中');
            },
            elementRemove: 'script, style, iframe, ins, .bottem',
            chapterPrev: 'a:contains("上一章")',
            chapterNext: 'a:contains("下一章")',
            getChapters: async (doc = document) => {
                const { origin, pathname } = location;
                const bookId = pathname.match(/\d+/)[0];
                const chapterPattern = new RegExp('^/shu/' + bookId + '/\\d+\\.html$');
                const pagePattern = new RegExp('^/shu/' + bookId + '_(\\d+)/?$');
                const resolve = (href, base) => {
                    const url = new URL(href, base);
                    return url.origin === origin ? url.pathname : '';
                };
                const chapters = new Map();
                let lastPage = 1;
                for (let number = 1; number <= lastPage; number++) {
                    const pageUrl = origin + '/shu/' + bookId + (number > 1 ? '_' + number : '') + '/';
                    const page = pageUrl === origin + pathname ? doc : await Rule.helpers.requestDoc(pageUrl);
                    for (const option of page.querySelectorAll('.pagelist option[value]')) {
                        const target = resolve(option.getAttribute('value'), pageUrl).match(pagePattern);
                        if (target) lastPage = Math.max(lastPage, Number(target[1]));
                    }
                    let chapterCount = 0;
                    // Desktop lists the newest chapters under the first dt and the full catalog under the last one.
                    for (const link of page.querySelectorAll('ul.read li a[href], dl > dt:last-of-type ~ dd a[href]')) {
                        const path = resolve(link.getAttribute('href'), pageUrl);
                        if (!chapterPattern.test(path)) continue;
                        chapterCount++;
                        if (!chapters.has(path)) chapters.set(path, { title: link.textContent.trim(), url: origin + path });
                    }
                    if (!chapterCount) throw new Error(ndText('ilwxs.com: Không tìm thấy chương ở trang mục lục {0}', pageUrl));
                }
                return Array.from(chapters.values());
            },
        }
// @rule-end
)
