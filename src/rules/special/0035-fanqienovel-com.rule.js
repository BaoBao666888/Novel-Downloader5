// @rule-name: 番茄小说 (Fanqie)
// @rule-source: special
(
// @rule-begin
        { // https://fanqienovel.com/
            siteName: '番茄小说 (Fanqie)', // ID duy nhất để tìm rule này
            url: '://fanqienovel.com/page/\\d+',
            chapterUrl: '://fanqienovel.com/reader/\\d+',
            thread: 1,
            minDelay: 2000, // Gọi dồn dập thì web hay trả trang trắng.
            filter: () => {
                if (window.location.pathname.startsWith('/page/')) return 1;
                if (window.location.pathname.startsWith('/reader/')) return 2;
                return 0;
            },

            // Font của web thay chữ thường gặp bằng mã U+E3E8 tới U+E55B, theo đúng thứ tự này. '?' là mã chưa biết.
            _charset: 'D在主特家军然表场4要只v和?6别还g现儿岁??此象月3出战工相o男直失世F都平文什VO将真T那当?会立些u是十张学气大爱两命全后东性通被1它乐接而感车山公了常以何可话先pi叫轻M士w着变尔快l个说少色里安花远7难师放t报认面道S?克地度I好机U民写把万同水新没书电吃像斯5为y白几日教看但第加候作上拉住有法r事应位利你声身国问马女他Y比父xAHNsX边美对所金活回意到z从j知又内因点Q三定8Rb正或夫向德听更?得告并本q过记L让打f人就者去原满体做经K走如孩cG给使物?最笑部?员等受k行一条果动光门头见往自解成处天能于名其发总母的死手入路进心来h时力多开已许d至由很界n小与Z想代么分生口再妈望次西风种带J?实情才这?E我神格长觉间年眼无不亲关结0友信下却重己老2音字m呢明之前高PB目太e9起稜她也W用方子英每理便四数期中C外样a海们任',
            _decodeText: function (text) {
                return String(text || '').replace(/[\uE3E8-\uE55B]/g, (ch) => {
                    const real = this._charset[ch.charCodeAt(0) - 0xE3E8];
                    return real === '?' ? ch : real;
                });
            },
            _fixQuotes: function (text) {
                if (!text || !/＂/.test(text)) {
                    return text;
                }
                console.log(ndText('Fanqie fixQuotes: Phát hiện dấu ＂, chỉnh sửa.'));
                let normalized = text.replace(/[＂“”]/g, '"');
                let quoteCount = (normalized.match(/"/g) || []).length;
                if (quoteCount % 2 === 0) {
                    let isOpen = true;
                    return normalized.replace(/"/g, () => {
                        const q = isOpen ? '“' : '”';
                        isOpen = !isOpen;
                        return q;
                    });
                }
                console.log(ndText('Fanqie fixQuotes: Phát hiện số lượng dấu ngoặc kép lẻ, chỉ sửa dấu ＂.'));
                let isOpen = true;
                // Tìm dấu ngoặc kép cuối cùng để quyết định trạng thái mở/đóng
                const lastQuoteIndex = Math.max(text.lastIndexOf('“'), text.lastIndexOf('”'));
                if (lastQuoteIndex !== -1) {
                    isOpen = text[lastQuoteIndex] === '”'; // Nếu cái cuối là đóng, thì cái tiếp theo sẽ là mở
                }
                return text.replace(/＂/g, () => {
                    const q = isOpen ? '“' : '”';
                    isOpen = !isOpen;
                    return q;
                });
            },
            _requestJson: async function (url, options = {}) {
                const res = await xhr.sync(url, null, {
                    method: 'GET',
                    responseType: 'text',
                    cache: false,
                    timeout: Config.timeout || 15000,
                    ...options
                });
                return JSON.parse(res?.responseText || res?.response || '');
            },
            _getBook: () => {
                const state = unsafeWindow.__INITIAL_STATE__ || {};
                const bookId = window.location.pathname.match(/\/page\/(\d+)/)?.[1];
                const page = bookId && state.page?.bookId === bookId ? state.page : state.reader?.chapterData || {};
                return {
                    title: page.bookName || $('.info-name h1').text().trim(),
                    writer: page.author || $('.author-name-text').first().text().trim(),
                    intro: page.abstract || $('.page-abstract-content').text().trim(),
                    cover: page.thumbUri || $('.book-cover-img').prop('src') || '',
                    coverId: page.sourceUri
                };
            },
            _bookField: (name) => {
                const rule = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)');
                return rule._decodeText(rule._getBook()[name]);
            },
            title: () => Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)')._bookField('title'),
            writer: () => Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)')._bookField('writer'),
            intro: () => Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)')._bookField('intro'),
            // Link trong trang chỉ rộng 225px. Link gốc không cần chữ ký, nhưng vẫn thử tải trước khi dùng.
            cover: async () => {
                const { cover, coverId } = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)')._getBook();
                const id = coverId || cover.match(/\/(novel-(?:pic|static)\/[^~?/]+)/)?.[1];
                for (const host of id ? ['p3-novel.byteimg.com', 'p6-novel.byteimg.com', 'p9-novel.byteimg.com'] : []) {
                    const url = `https://${host}/origin/${id}`;
                    const loaded = await new Promise((resolve) => {
                        const image = new Image();
                        image.onload = () => resolve(image.naturalWidth > 0);
                        image.onerror = () => resolve(false);
                        setTimeout(resolve, 8000, false);
                        image.src = url;
                    });
                    if (loaded) return url;
                }
                return cover;
            },

            chapter: '.page-directory-content a.chapter-item-title',
            vipChapter: '.page-directory-content .chapter-item:has(span.chapter-item-lock) > a.chapter-item-title',

            // Bản mobile chỉ dựng sẵn vài chục chương mới nhất nên phải lấy đủ danh sách từ API của web.
            getChapters: async () => {
                const rule = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)');
                const bookId = window.location.pathname.match(/\/page\/(\d+)/)?.[1];
                if (!bookId) return [window.location.href];
                const links = $(rule.chapter).toArray();
                if (links.length) {
                    const locked = new Set($(rule.vipChapter).toArray());
                    return links.map(link => ({ title: link.textContent, url: link.href, vip: locked.has(link) }));
                }
                const chapterUrl = id => `${window.location.origin}/reader/${id}`;
                const list = await rule._requestWeb(`/api/reader/directory/detail?bookId=${bookId}`, (text) => {
                    const items = (JSON.parse(text).data?.chapterListWithVolume || []).flat();
                    return { ok: items.length > 0, items };
                });
                if (list?.ok) {
                    return list.items.map(item => ({
                        title: rule._decodeText(item.title), url: chapterUrl(item.itemId), vip: Boolean(item.isChapterLock)
                    }));
                }
                const page = unsafeWindow.__INITIAL_STATE__?.page || {};
                const titles = new Map((page.chapterList || []).map(item => [item.itemId, item.title]));
                return [...(page.itemIds || [])].reverse()
                    .map((id, index) => ({ title: rule._decodeText(titles.get(id)) || `第${index + 1}章`, url: chapterUrl(id) }));
            },

            _isDoubi: url => ['api.langge.cf', 'api.doubi.tk', '20.langge.tk', 'v2.dahuilang.cf', 'vip.langge.cf:45800', '219.154.201.122:5006']
                .some(domain => url.includes(domain)),
            _userApis: function (chapterId) {
                const config = unsafeWindow.tokenOptions?.Fanqie;
                const items = Array.isArray(config) ? config : [typeof config === 'string' ? { url: config } : config];
                const apis = new Map();
                for (const item of items) {
                    if (typeof item?.url !== 'string' || !item.url.includes('{chapter_id}') && !this._isDoubi(item.url)) continue;
                    try {
                        const url = new URL(item.url.replace(/{chapter_id}/g, chapterId), location.origin);
                        if (this._isDoubi(url.href)) {
                            if (!url.searchParams.has('item_id')) url.searchParams.set('item_id', chapterId);
                            url.searchParams.set('source', '番茄');
                            url.searchParams.set('tab', '小说');
                            url.searchParams.set('version', '4.6.29');
                        }
                        apis.set(url.href, item.key);
                    } catch (error) {
                        console.warn(ndText('Fanqie Deal: Lỗi từ {0}:', item.url), error);
                    }
                }
                return [...apis];
            },
            _extractChapter: function (response, chapterId) {
                const nodes = [response, response?.data, response?.data?.data, response?.chapter,
                    response?.data?.[chapterId], response?.[chapterId]];
                const pick = key => nodes.map(node => node?.[key]?.value || node?.[key]).find(value => typeof value === 'string' && value);
                return { title: pick('title'), content: this._cleanContent(pick('content') || pick('text')) };
            },
            // API lỗi mạng 3 lần liên tiếp thì nghỉ một phút, để không phải chờ hết timeout ở từng chương.
            _apiHealth: {},
            _fromUserApis: async function (chapterId) {
                for (const [url, key] of this._userApis(chapterId)) {
                    const health = this._apiHealth[new URL(url).origin] ??= { fails: 0, retryAt: 0 };
                    if (Date.now() < health.retryAt) continue;
                    try {
                        const headers = {};
                        if (this._isDoubi(url)) {
                            if (!key) {
                                ndShowToast(ndText('⚠️ Thiếu key (qttoken) cho API {0}!\nVui lòng thêm vào tokenOptions.Fanqie.', url), 'warning', 8000);
                                continue;
                            }
                            headers.cookie = `qttoken=${key}`;
                        }
                        console.log(ndText('Fanqie Deal: Thử API: {0}', url));
                        let response;
                        try {
                            response = await this._requestJson(url, { headers });
                            health.fails = 0;
                        } catch (error) {
                            if (++health.fails >= 3) Object.assign(health, { fails: 0, retryAt: Date.now() + 60000 });
                            throw error;
                        }
                        const chapter = this._extractChapter(response, chapterId);
                        if (chapter.content && this._isComplete(chapter.content, response?.data?.novel_data?.word_number)) return chapter;
                        console.warn(ndText('Fanqie Deal: Lỗi từ {0}:', url), ndText('Nội dung rỗng hoặc quá ngắn'));
                    } catch (error) {
                        console.warn(ndText('Fanqie Deal: Lỗi từ {0}:', url), error);
                    }
                }
                return null;
            },
            // Chỉ giữ chữ: ảnh trong bài trên web là mẫu link chưa điền nên không tải được.
            _paragraphs: nodes => Array.from(nodes, (node) => {
                const p = document.createElement('p');
                p.textContent = node.textContent.trim();
                return p.textContent && p.outerHTML;
            }).filter(Boolean).join('\n'),
            // Bài nằm trong <article>; sau đó API có thể chèn thêm lời nhắn riêng nên phải bỏ.
            _cleanContent: function (content) {
                if (!/<article/i.test(content || '')) return content || '';
                return this._paragraphs(new DOMParser().parseFromString(content, 'text/html').querySelectorAll('article p'));
            },
            _length: content => new DOMParser().parseFromString(content || '', 'text/html').body.textContent.replace(/\s/g, '').length,
            // Số chữ thật của chương giúp phân biệt chương ngắn với chương chỉ có vài dòng đọc thử.
            _isComplete: function (content, wordNumber) {
                return Number(wordNumber) > 0 ? this._length(content) >= wordNumber * 0.8 : Boolean(validateContent(content));
            },
            // Không tự đặt Cookie: request cần phiên đăng nhập của trình duyệt để mở chương khóa bằng acc SVIP.
            // Web có lúc trả trang trắng, nên thử thêm bằng fetch của chính trang rồi quay lại xhr.
            _requestWeb: async function (path, parse) {
                const url = window.location.origin + path;
                const viaXhr = async () => {
                    const res = await xhr.sync(url, null, {
                        method: 'GET',
                        responseType: 'text',
                        cache: false,
                        timeout: Config.timeout || 15000
                    });
                    return res?.responseText || res?.response || '';
                };
                const viaPage = async () => (await window.fetch(url, { credentials: 'include', cache: 'no-store' })).text();
                let last = null;
                for (const [wait, request] of [[0, viaXhr], [1000, viaPage], [2500, viaXhr]]) {
                    if (wait) await sleep(wait);
                    try {
                        const result = parse(await request());
                        if (result.ok) return result;
                        last = result;
                        if (result.final) break;
                    } catch (error) {
                        console.warn(ndText('Fanqie Deal: Lỗi từ {0}:', url), error);
                    }
                }
                return last;
            },
            // Bản mobile không dựng sẵn bài trong HTML, chỉ để trong __INITIAL_STATE__.
            _parseReader: function (html) {
                const doc = new DOMParser().parseFromString(html, 'text/html');
                const state = html.match(/"chapterData":\{[\s\S]*?"content":("[^"\\]*(?:\\.[^"\\]*)*")/)?.[1];
                const body = state && JSON.parse(state)
                    ? new DOMParser().parseFromString(JSON.parse(state), 'text/html').querySelectorAll('p')
                    : doc.querySelectorAll('.muye-reader-content p');
                const content = this._decodeText(this._paragraphs(body));
                const wordNumber = html.match(/"chapterWordNumber":"?(\d+)/)?.[1];
                const ok = Boolean(content) && this._isComplete(content, wordNumber);
                const locked = /"isChapterLock":true/.test(html) || Boolean(doc.querySelector('.muye-to-vip'));
                return {
                    ok, locked, content, wordNumber, final: locked,
                    title: this._decodeText(doc.querySelector('.muye-reader-title')?.textContent.trim()),
                    size: html.length
                };
            },
            _fromWeb: async function (chapterId) {
                const chapter = await this._requestWeb(`/reader/${chapterId}`, html => this._parseReader(html));
                if (chapter?.ok) return chapter;
                if (chapter?.locked) throw new Error(ndText('Chương khóa, web chỉ cho đọc thử vài dòng. Cần đăng nhập tài khoản SVIP.'));
                throw new Error(ndText('Web không trả về đủ nội dung chương (nhận {0}/{1} chữ, trang dài {2} ký tự)',
                    this._length(chapter?.content), chapter?.wordNumber || '?', chapter?.size || 0));
            },

            deal: async (chapterInfo) => {
                const chapterId = chapterInfo.url.match(/\/reader\/(\d+)/)?.[1];
                if (!chapterId) return { content: '', error: ndText('Fanqie Deal: Lỗi URL: {0}', chapterInfo.url) };
                const rule = Rule.special.find(r => r.siteName === '番茄小说 (Fanqie)');
                try {
                    const chapter = await rule._fromUserApis(chapterId)
                        || await rule._fromWeb(chapterId);
                    return { title: chapter.title || chapterInfo.title, content: rule._fixQuotes(chapter.content) };
                } catch (error) {
                    console.error(ndText('Fanqie Deal: Không thể tải nội dung cho chapterId {0}.', chapterId), error);
                    return { content: '', error: error?.message || String(error) };
                }
            }
        }
// @rule-end
)
