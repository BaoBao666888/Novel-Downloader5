// @rule-name: 69书吧.TW
// @rule-source: special
(
// @rule-begin
        { // https://69shuba.tw
            siteName: '69书吧.TW',
            filter: () => {
                if (!/^(?:www\.)?69shuba\.tw$/.test(location.hostname)) return 0;
                if (/^\/read\/\d+\/\d+(?:\/\d+)?\/?$/.test(location.pathname) && document.querySelector('#nr1')) return 2;
                return /^\/(?:book|indexlist)\/\d+(?:\/\d+)?\/?$/.test(location.pathname)
                    && document.querySelector('.bookinfo, .lb_mulu, #indexselect-top') ? 1 : 0;
            },
            infoPage: () => {
                const path = '/book/' + location.pathname.split('/')[2] + '/';
                return path === location.pathname ? '' : location.origin + path;
            },
            title: '.bookinfo h1',
            writer: '.bookinfo .info p:first a',
            intro: '.intro',
            cover: '.bookinfo img',
            chapter: '.lb_mulu a[href*="/read/"]',
            chapterTitle: '#nr_title',
            content: '#nr1',
            contentCheck: '#nr1',
            elementRemove: 'script, style, .reader-ad, iframe, ins',
            chapterPrev: 'a:contains("上一章")',
            chapterNext: 'a:contains("下一章")',
            getChapters: async (doc = document) => {
                const { origin, pathname } = location;
                const bookId = pathname.split('/')[2];
                const indexPath = '/indexlist/' + bookId + '/';
                const firstUrl = origin + indexPath;
                const pages = new Map([[1, firstUrl]]);
                const chapters = new Map();
                const currentUrl = origin + pathname;
                const chapterPattern = new RegExp('^/read/' + bookId + '/(\\d+)/?$');
                const resolve = (href, base) => {
                    const url = href && Rule.helpers.absoluteUrl(href, base);
                    if (!url) return null;
                    const parsed = new URL(url);
                    return parsed.origin === origin ? parsed : null;
                };
                const firstDoc = currentUrl === firstUrl ? doc : await Rule.helpers.requestDoc(firstUrl);
                const options = firstDoc.querySelectorAll('#indexselect-top option, select option[value*="/indexlist/"]');
                for (const option of options) {
                    const page = resolve(option.getAttribute('value'), firstUrl);
                    const number = page?.pathname.startsWith(indexPath) && page.pathname.slice(indexPath.length).match(/^(\d+)\/?$/);
                    if (number && Number(number[1]) > 1) pages.set(Number(number[1]), page.href);
                    else if (option.textContent.trim() && page?.pathname !== indexPath && !number) {
                        throw new Error(ndText('69shuba.tw: Mục lục chưa hiện đủ liên kết trang. Hãy mở mục lục và hoàn tất bước xác minh của web.'));
                    }
                }
                for (const [number, pageUrl] of [...pages].sort(([a], [b]) => a - b)) {
                    const page = pageUrl === firstUrl ? firstDoc : pageUrl === currentUrl ? doc : await Rule.helpers.requestDoc(pageUrl);
                    const links = page.querySelectorAll('.lb_mulu a[href*="/read/"], .lb_mulu [data-cid-url*="/read/"]');
                    const rowsWithLinks = new Set();
                    let chapterCount = 0;
                    for (const link of links) {
                        const chapterUrl = resolve(link.getAttribute('data-cid-url') || link.getAttribute('href'), pageUrl);
                        const id = chapterUrl?.pathname.match(chapterPattern)?.[1];
                        if (!id) continue;
                        chapterCount++;
                        rowsWithLinks.add(link.closest('.ch-item'));
                        if (!chapters.has(id)) {
                            const title = link.textContent.trim() || link.getAttribute('title') || link.getAttribute('data-title');
                            chapters.set(id, { title: title || ndText('Chương {0}', id), url: chapterUrl.href });
                        }
                    }
                    if (!chapterCount || [...page.querySelectorAll('.lb_mulu .ch-item')].some((row) => !rowsWithLinks.has(row))) {
                        throw new Error(ndText('69shuba.tw: Trang mục lục {0} chưa hiện đủ liên kết chương. Hãy mở mục lục và kiểm tra bước xác minh của web.', number));
                    }
                }
                return Array.from(chapters.values());
            },
            deal: async (chapter) => {
                const { origin, pathname } = new URL(chapter.url);
                const chapterPath = pathname.match(/^\/read\/\d+\/\d+(?=\/|$)/)?.[0];
                if (!chapterPath) throw new Error(ndText('69shuba.tw: Liên kết chương không hợp lệ.'));
                const visited = new Set();
                const parts = [];
                let pageUrl = chapter.url;
                let title = chapter.title;
                while (pageUrl) {
                    if (visited.has(pageUrl)) throw new Error(ndText('69shuba.tw: Liên kết trang chương bị lặp.'));
                    visited.add(pageUrl);
                    const doc = await Rule.helpers.requestDoc(pageUrl);
                    const content = doc.querySelector('#nr1');
                    if (!content) throw new Error(ndText('69shuba.tw: Không tìm thấy nội dung chương.'));
                    content.querySelectorAll('script, style, .reader-ad, iframe, ins').forEach((node) => node.remove());
                    const heading = doc.querySelector('#nr_title')?.textContent.trim().replace(/\s*\(\s*\d+\s*\/\s*\d+\s*\)\s*$/, '');
                    const firstParagraph = content.querySelector('p');
                    if (heading && firstParagraph?.textContent.trim() === heading) firstParagraph.remove();
                    if (!content.textContent.trim()) throw new Error(ndText('69shuba.tw: Nội dung trang chương trống.'));
                    parts.push(content.innerHTML);
                    title ||= heading;
                    const next = [...doc.querySelectorAll('a[href]')].find((link) => /^(?:下一页|下一頁|下页|下頁)$/.test(link.textContent.trim()));
                    const nextHref = next && Rule.helpers.absoluteUrl(next.getAttribute('href'), pageUrl);
                    const nextUrl = nextHref && new URL(nextHref);
                    const nextPath = nextUrl?.pathname?.match(/^\/read\/\d+\/\d+(?=\/|$)/)?.[0];
                    pageUrl = nextUrl?.origin === origin && nextPath === chapterPath ? nextUrl.href : '';
                }
                return { title, content: parts.join('<br>') };
            },
            thread: 1,
            minDelay: 10000,
        }
// @rule-end
)
