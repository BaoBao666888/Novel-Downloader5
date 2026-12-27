// @rule-name: 台灣小說網 (xsw.tw)
// @rule-source: special
(
// @rule-begin
        { // https://m.xsw.tw
            siteName: '台灣小說網 (xsw.tw)',
            filter: () => {
                if (location.hostname !== 'm.xsw.tw') return 0;
                if (/^\/\d+\/\d+(?:_\d+)?\.html$/.test(location.pathname) && document.querySelector('#nr1')) return 2;
                return /^\/\d+\/(?:page-\d+(?:-\d+)?\.html)?$/.test(location.pathname)
                    && document.querySelector('.chapter li a, .book_more a') ? 1 : 0;
            },
            infoPage: () => {
                const path = location.pathname.match(/^\/\d+\//)?.[0];
                return path && path !== location.pathname ? location.origin + path : '';
            },
            title: (doc) => doc.querySelector('meta[property="og:novel:book_name"]')?.content
                || doc.querySelector('.block_txt2 h2, h1')?.textContent.trim() || '',
            writer: '.block a:first',
            cover: '.block_img2 img',
            intro: '.intro_info',
            chapter: '.chapter li a[href]',
            chapterTitle: (doc, _response, request) => {
                const bookTitle = doc.querySelector('meta[property="og:novel:book_name"]')?.content.trim();
                const readerTitle = doc.querySelector('#nr_title')?.textContent.trim();
                if (readerTitle && readerTitle !== bookTitle) return readerTitle;
                const catalogTitle = request?.raw?.title?.trim();
                if (catalogTitle && catalogTitle !== bookTitle) return catalogTitle;
                const heading = doc.querySelector('h1')?.textContent.trim();
                return heading && heading !== bookTitle ? heading : '';
            },
            content: '#nr1',
            contentCheck: '#nr1',
            elementRemove: 'script, style, iframe, ins',
            chapterPrev: 'a[rel="prev"], a:contains("上一章")',
            chapterNext: 'a[rel="next"], a:contains("下一章")',
            getChapters: async (doc = document) => {
                const { origin, pathname } = location;
                const bookPath = pathname.match(/^\/\d+\//)[0];
                const pagePattern = /^page-(\d+)(?:-\d+)?\.html$/;
                const currentUrl = origin + pathname;
                const resolve = (href, base) => {
                    const hrefAbsolute = href && Rule.helpers.absoluteUrl(href, base);
                    if (!hrefAbsolute) return null;
                    const url = new URL(hrefAbsolute);
                    return url.origin === origin && url.pathname.startsWith(bookPath) ? url : null;
                };
                const pageNumber = (url) => Number(url?.pathname.slice(bookPath.length).match(pagePattern)?.[1]);
                const currentPage = pathname.slice(bookPath.length).match(pagePattern);
                const catalogHref = doc.querySelector('.book_more a[href]')?.getAttribute('href');
                const catalogUrl = resolve(catalogHref, currentUrl);
                const firstUrl = currentPage?.[1] === '1'
                    ? currentUrl
                    : pageNumber(catalogUrl) === 1 ? catalogUrl.href : origin + bookPath + 'page-1.html';
                const chapters = new Map();
                const pending = new Map();
                const readPage = async (pageUrl) => {
                    const page = pageUrl === currentUrl ? doc : await Rule.helpers.requestDoc(pageUrl);
                    let chapterCount = 0;
                    for (const link of page.querySelectorAll('.chapter li a[href]')) {
                        const chapter = resolve(link.getAttribute('href'), pageUrl);
                        if (!chapter || !/^\d+\.html$/.test(chapter.pathname.slice(bookPath.length))) continue;
                        chapterCount++;
                        const url = origin + chapter.pathname;
                        if (!chapters.has(url)) chapters.set(url, { title: link.textContent.trim() || link.getAttribute('title')?.trim() || '', url });
                    }
                    return chapterCount ? page : null;
                };
                let pageUrl = firstUrl;
                while (pageUrl) {
                    let page = await readPage(pageUrl);
                    if (!page) {
                        // xsw.tw sometimes caches an HTTP 200 "info err." instead of the catalog.
                        const retry = new URL(pageUrl);
                        retry.searchParams.set('_nd', Date.now());
                        page = await readPage(retry.href);
                    }
                    if (!page) throw new Error(ndText('xsw.tw: Không tìm thấy chương ở trang mục lục {0}', pageUrl));
                    const currentNumber = pageNumber(new URL(pageUrl));
                    const pageLinks = page.querySelectorAll('a[href], select option[value]');
                    for (const link of pageLinks) {
                        const isOption = link.tagName === 'OPTION';
                        const isNext = !isOption && (link.matches('.next, .next a, [rel="next"]')
                            || /^(?:下一頁|下一页|下頁|下页)\s*[»›>]*$/.test(link.textContent.trim()));
                        if (!isOption && !isNext) continue;
                        const target = resolve(link.getAttribute(isOption ? 'value' : 'href'), pageUrl);
                        const targetNumber = pageNumber(target);
                        if (!(targetNumber > currentNumber)) continue;
                        if (isNext || !pending.has(targetNumber)) pending.set(targetNumber, target.href);
                    }
                    const nextNumber = Math.min(...pending.keys());
                    pageUrl = pending.get(nextNumber);
                    pending.delete(nextNumber);
                }
                return Array.from(chapters.values());
            },
        }
// @rule-end
)
