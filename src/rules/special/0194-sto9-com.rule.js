// @rule-name: 思兔閱讀 (sto9.com)
// @rule-source: special
(
// @rule-begin
        { // https://sto9.com
            siteName: '思兔閱讀 (sto9.com)',
            thread: 1,
            minDelay: 1000,
            filter: () => {
                if (!/^(?:www\.)?sto9\.com$/.test(location.hostname)) return 0;
                if (/^\/txt\/\d+\/\d+\.html$/.test(location.pathname)) return 2;
                return /^\/book\/\d+(?:\.html|\/(?:index\.html)?)$/.test(location.pathname) ? 1 : 0;
            },
            infoPage: () => {
                const path = '/book/' + location.pathname.match(/\d+/)[0] + '.html';
                return path === location.pathname ? '' : location.origin + path;
            },
            title: '.booknav2 h1',
            writer: '.booknav2 a[href*="/author/"]',
            // Text after the first paragraph is only search keywords.
            intro: '.navtxt > p:first-child',
            cover: '.bookimg2 img',
            chapterTitle: '.txtnav h1',
            content: (doc) => {
                const source = doc.querySelector('.txtnav');
                if (!source) throw new Error(ndText('sto9.com: Không tìm thấy nội dung chương.'));
                const content = source.cloneNode(true);
                const title = (content.querySelector('h1')?.textContent || '').trim();
                // The text sits directly in .txtnav; every div inside it is an ad slot.
                content.querySelectorAll('h1, div, script, style, iframe, ins').forEach((node) => node.remove());
                const repeatedTitles = [title, title.replace(/^第\s*\S+?\s*[章節回]\s*/, '')].filter(Boolean);
                let first = true;
                for (const node of Array.from(content.childNodes)) {
                    if (node.nodeType !== 3) continue;
                    const text = node.textContent.trim();
                    if (!text) continue;
                    // The site adds one line with its own address to each chapter, split by an emoji: "sto9.co⛅m".
                    const isSiteNotice = text.length < 60 && text.replace(/[^a-z0-9.]/gi, '').toLowerCase().includes('sto9.com');
                    const isMarker = /^[(（](?:還有更新耶|本章完)[)）]$/.test(text);
                    if (isSiteNotice || isMarker || (first && repeatedTitles.includes(text))) node.remove();
                    if (!isSiteNotice) first = false;
                }
                if (!content.textContent.trim()) throw new Error(ndText('sto9.com: Không tìm thấy nội dung chương.'));
                return content.innerHTML;
            },
            // The last chapter links to end.html, the first one back to the catalog.
            chapterPrev: '.page1 a[href*="/txt/"]:contains("上一章")',
            chapterNext: '.page1 a[href*="/txt/"]:not([href$="/end.html"]):contains("下一章")',
            getChapters: async () => {
                const { origin, pathname } = location;
                const bookId = pathname.match(/\d+/)[0];
                const chapterPattern = new RegExp('^/txt/' + bookId + '/\\d+\\.html$');
                // The catalog page shows only the first and last chapters; its "show all" button loads this list.
                const listUrl = origin + '/ajax_novels/chapterlist/' + bookId + '.html';
                const list = await Rule.helpers.requestDoc(listUrl);
                const chapters = new Map();
                for (const link of list.querySelectorAll('li a[href]')) {
                    const path = new URL(link.getAttribute('href'), listUrl).pathname;
                    if (chapterPattern.test(path) && !chapters.has(path)) {
                        chapters.set(path, { title: link.textContent.trim(), url: origin + path });
                    }
                }
                if (!chapters.size) throw new Error(ndText('sto9.com: Không tìm thấy chương trong mục lục.'));
                return Array.from(chapters.values());
            },
        }
// @rule-end
)
