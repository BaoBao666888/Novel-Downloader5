// @rule-name: 漫画堆
// @rule-source: special
(
// @rule-begin
        { // https://www.manhuabei.com/ https://www.manhuafen.com/ và các web dùng chung giao diện SinMH
            siteName: '漫画堆',
            comic: true,
            filter: () => ($('.dmzj-logo').length && $('.wrap_intro_l_comic').length && $('.wrap_intro_r').length && $('.list_con_li').length
                ? 1
                : $('.foot-detail:contains("漫画")').length && $('.dm_logo').length && $('.chapter-view').length ? 2 : 0),
            title: '.comic_deCon>h1',
            writer: '.comic_deCon_liO>li>a[href^="/author/"]',
            intro: '.comic_deCon_d',
            cover: '.comic_i_img>img',
            chapter: '.list_con_li>li>a',
            volume: '.zj_list_head>h2>em',
            chapterTitle: '.head_title>h2',
            iframe: (win) => {
                const { chapterImages, SinMH } = win;
                if (!chapterImages?.length || !SinMH) throw new Error(ndText('{0}: Trang chương không có danh sách ảnh', '漫画堆'));
                const pages = win.document.createElement('div');
                pages.className = 'nd3-images';
                for (let page = 1; page <= chapterImages.length; page++) {
                    const image = win.document.createElement('img');
                    image.setAttribute('data-src', SinMH.getChapterImage(page));
                    pages.append(image);
                }
                win.document.body.append(pages);
            },
            content: '.nd3-images',
        }
// @rule-end
)
