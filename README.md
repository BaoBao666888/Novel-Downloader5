# novelDownloaderVietSub

Đây là một userscript giúp tải truyện chữ (novel) từ nhiều trang web khác nhau về máy tính dưới dạng file TEXT, EPUB hoặc ZIP. Phiên bản này được tùy chỉnh và phát triển dựa trên bản gốc của [dodying](https://github.com/dodying/UserJs).

## License

Mã do repo phát triển dùng [AGPL-3.0-only](LICENSE). Mã và thư viện bên thứ ba giữ nguyên license gốc. Xem [ghi nhận nguồn và phạm vi áp dụng](THIRD_PARTY_NOTICES.md). License của repo không cấp quyền đối với nội dung truyện tải từ website.

## Tính năng chính

*   **Hỗ trợ nhiều trang web:** Tải truyện từ các trang phổ biến như Fanqie, JJWXC, Qidian, 69shuba, PO18, và nhiều trang khác.
*   **Định dạng đa dạng:** Lưu truyện dưới dạng file `.txt`, `.epub` (EPUB 2 hoặc EPUB 3, có ảnh bìa và ảnh chương), hoặc `.zip` (mỗi chương một file text).
*   **Tải truyện tranh:** Trên web truyện tranh, tải ảnh gốc thành `.cbz` (mỗi chương một file), `.zip` (gộp mọi chương) hoặc `.epub`. Ảnh tải song song, tự thử lại khi lỗi.
*   **Tùy chỉnh linh hoạt:** Cho phép cấu hình số luồng tải, thời gian chờ, định dạng tiêu đề, xử lý văn bản, v.v.
*   **Hỗ trợ tải ảnh:** Có thể tải ảnh bìa và ảnh trong nội dung truyện khi xuất ra file EPUB.
*   **Giao diện người dùng:** Cung cấp bảng điều khiển để dễ dàng cấu hình và bắt đầu quá trình tải.
*   **Quản lý tải xuống:** Theo dõi queue/lịch sử, copy summary/lỗi, hủy hoặc retry task trong phiên hiện tại.
*   **Bảng console trong UI:** Xem log/lỗi ngay trong giao diện script, có nút bật/tắt và copy.
*   **Rule Editor:** Quản lý nhiều rule tùy chỉnh theo từng mục riêng, có toàn màn hình, panel thu gọn, tô màu code, phím tắt, format, tìm kiếm, kiểm tra dòng lỗi và autosave draft.
*   **Danh sách web hỗ trợ:** Mở ngay trong UI, tải data từ repo và tìm nhanh theo domain hoặc tên rule.
*   **Debug Bridge:** Dashboard local để test selector/rule, chạy `getChapters`, `deal` và eval JS ngay trong môi trường userscript thật.
*   **Xử lý chương VIP:** Có cơ chế xử lý chương VIP cho một số trang (như JJWXC dùng token app khi có, Fanqie dùng API riêng...).

## Cài đặt

1.  **Yêu cầu:** Bạn cần cài đặt một trình quản lý userscript cho trình duyệt của mình. Các lựa chọn phổ biến:
    *   [Tampermonkey](https://www.tampermonkey.net/) (Khuyên dùng cho Chrome, Edge, Firefox, Opera, Safari)
    *   [Violentmonkey](https://violentmonkey.github.io/) (Mã nguồn mở, hỗ trợ nhiều trình duyệt)
    *   Greasemonkey (Chủ yếu cho Firefox phiên bản cũ hơn)
    *   [ScriptCat](https://scriptcat.org/) (Đã dùng thử, khá mượt nhưng chưa hỗ trợ :>)
2.  **Cài đặt script:** Nhấn vào link sau và làm theo hướng dẫn của trình quản lý userscript:
    *   **[Cài đặt novelDownloaderVietSub (v3.5.448.45)](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/novelDownloaderVietSub.user.js)**

## Hướng dẫn sử dụng

1.  **Truy cập trang truyện:** Mở trang web truyện bạn muốn tải (trang giới thiệu/mục lục hoặc trang đọc chương) trên một trang được script hỗ trợ.
2.  **Mở bảng điều khiển:**
    *   **Cách 1:** Bấm nút nổi `Novel Downloader` trên trang và chọn mở giao diện tải.
    *   **Cách 2:** Nhấp đúp chuột vào cạnh **trái** của trang web.
    *   **Cách 3:** Nhấp vào biểu tượng của trình quản lý userscript (ví dụ: Tampermonkey) trên thanh công cụ trình duyệt, tìm đến `novelDownloaderVietSub` và chọn "Download Novel".
    *   *(Lưu ý: Xem phần "Vấn đề đã biết" nếu gặp khó khăn khi mở bảng điều khiển).*
3.  **Kiểm tra thông tin:** Script sẽ cố gắng tự động lấy thông tin truyện (tên, tác giả, bìa, tóm tắt) nếu rule cho trang đó hỗ trợ. Ô `Tóm tắt` là vùng nhiều dòng để bạn xem và chỉnh đúng bố cục xuống dòng. Ảnh bìa nằm bên trái, bên dưới có nút tải ảnh bìa và nút đổi link. Bấm nút mũi tên xoay (`Lấy lại info`, `Lấy lại DS chương`) khi cần gọi lại rule mà không đóng UI. Đưa chuột vào nút icon để xem tên nút. Nút ở hàng đầu bảng là `Thêm web` nếu website chưa có rule, hoặc `Báo lỗi rule` nếu đã có. Nút mở form tạo sẵn GitHub issue. Bạn vẫn cần kiểm tra và tự nhấn `Create issue` trên GitHub.
    *   Trên **WikiCV**, script lấy bản convert tiếng Việt. Chủ truyện và đồng quản lý có thể chọn **Bản convert tiếng Việt** hoặc **Raw tiếng Trung**. Nếu có nhiều bộ name, chọn tối đa 3 bộ cho bản convert. Bấm **Lấy lại DS chương** để đổi lựa chọn. Sau khi cập nhật từ bản cũ, hãy tải lại EPUB và mở file mới.
4.  **Cấu hình (Tùy chọn):** Điều chỉnh các tùy chọn tải xuống như định dạng file, số luồng, thời gian chờ, có tải chương VIP hay không, v.v.
    *   Trong **Cài đặt nâng cao → Ngôn ngữ giao diện**, chọn Tiếng Việt, 中文, English hoặc Tự động. Script ưu tiên ngôn ngữ được hỗ trợ đầu tiên của trình duyệt và dùng tiếng Việt nếu không khớp. Lựa chọn này áp dụng cho giao diện, thông báo, log, Debug Bridge, Hướng dẫn, Changelog và nhãn trong file TXT/ZIP/EPUB. Mục này độc lập với chuyển đổi chữ Giản thể/Phồn thể.
    *   Trong **Cài đặt nâng cao → Chủ đề**, chọn Sáng, Tối hoặc Tự động. Mặc định là Tự động, theo chế độ sáng/tối của trình duyệt.
    *   Bỏ chọn **Kèm văn án trong TXT và ZIP** để bỏ phần giới thiệu khỏi TXT và file thông tin trong ZIP. Văn án trong EPUB và ô tóm tắt vẫn được giữ. Script ghi nhớ cả hai lựa chọn.
5.  **Chọn chương:** Bấm `Chọn chương` để mở danh sách chương trong popup. Nhập phạm vi như `1-25, 35, 50`. Dòng trạng thái sẽ báo số chương hợp lệ, còn thẻ chương thường/VIP được phân màu riêng. Bấm một thẻ rồi chọn `Lấy thử chap`, hoặc nhấp đúp thẻ để xem ngay title và nội dung. Nội dung xem thử được làm sạch giống file xuất. Nút `Copy chương` sao chép theo dạng `title\ncontent`.
6.  **Bắt đầu tải:** Nhấn `TXT`, `ZIP` hoặc `EPUB` ở cuối bảng. Khi tải EPUB, chọn EPUB 2 để tương thích máy đọc cũ hoặc EPUB 3 cho metadata/nav hiện đại. Cả ba định dạng dùng tên file theo dạng `tên truyện__tác giả`. Nút `TM` tải rồi đưa truyện thẳng vào Thư viện của **TM Translate** (v3.5.5.21 trở lên, bật trên cùng trang). Gửi lại bộ đã có thì chỉ tải chương mới.
    *   Trên web truyện tranh, hàng nút là `CBZ`, `ZIP` và `EPUB`. `CBZ` lưu mỗi chương một file ngay khi đủ ảnh, hợp với bộ dài; nên chọn thư mục lưu trước để trình duyệt không hỏi từng file. Muốn cả bộ trong một file thì bật `Truyện tranh: gộp các chương vào 1 file CBZ` trong `Cài đặt nâng cao`. `ZIP` và CBZ gộp giữ mọi ảnh trong bộ nhớ đến khi tải xong, nên chỉ hợp với số chương vừa phải. Ảnh nào vẫn lỗi thì script hỏi thử lại hay lưu bản thiếu ảnh. Bản thiếu có file `thieu-anh.txt` ghi số trang và link. Mạng chậm thì bật `Truyện tranh: tải ảnh nén` trong `Cài đặt nâng cao` (dùng được với MangaDex).
7.  **Theo dõi:** Theo dõi thanh tiến trình trên bảng điều khiển hoặc mở `Quản lý tải xuống` để xem queue/lịch sử. Bảng này có nút copy summary/lỗi, xóa lịch sử, xóa task treo và nạp lại task đã lưu khi tab bị đóng giữa chừng. Sau khi nạp, chọn lại phạm vi rồi bấm định dạng tải. Script không tự chạy phạm vi cũ.
8.  **Lưu file:** Có thể dùng nút `Chọn thư mục lưu` để ghi trực tiếp bằng File System Access API. Nếu trình duyệt không hỗ trợ hoặc không cấp quyền, script tự fallback về hộp lưu mặc định của trình duyệt.

### Cấu trúc file EPUB

File EPUB thực chất là một ZIP chuẩn, trong đó `mimetype` phải nằm đầu và không nén. Script xuất cấu trúc chính như sau:

```text
mimetype
META-INF/container.xml
OEBPS/content.opf
OEBPS/toc.ncx              # EPUB 2
OEBPS/Text/toc.xhtml       # mục lục hiển thị; là nav bắt buộc của EPUB 3
OEBPS/Text/cover.xhtml
OEBPS/Text/intro.xhtml
OEBPS/Text/chapter-*.xhtml
OEBPS/Styles/stylesheet.css
OEBPS/Images/*
```

`content.opf` chứa metadata, manifest và thứ tự đọc. EPUB 2 dùng thêm `toc.ncx`. EPUB 3 dùng `toc.xhtml` có thuộc tính `epub:type="toc"` và metadata `dcterms:modified`.

## Cấu hình nâng cao (Tùy chọn)

### Cách lấy Token dành cho user không có thiết bị Android

- Xem hướng dẫn: [Hướng dẫn sử dụng](tools/HUONG_DAN_SU_DUNG_JJWXC_TOKEN_SCRIPT.md)

### Debug Bridge ND5

- Xem hướng dẫn: [Novel Downloader Debug Bridge](tools/nd-debug-bridge/README.md).
- Debug Bridge dùng server local để test selector, chạy rule, xem `Storage`/`Config`, chạy `getChapters`, `deal` và eval JS ngay trong tab Tampermonkey thật. Có CLI terminal ở `tools/nd-debug-bridge/cli.js` để điều khiển tab debug, mở URL mới, inject rule test bằng `inject-rule`, hoặc mở tab mới và test rule bằng `test-rule <file> <url>`.
- Bridge mặc định chỉ kết nối thủ công. Bật `Luôn tự kết nối server debug` nếu muốn tự nạp/reconnect khi mở trang.
- Khi chưa bật `Tin tưởng tất cả code JS chạy qua bridge`, mỗi lệnh eval/inject sẽ mở popup trên tab đích để chọn cho phép một lần, tin tưởng origin đó trong session, hoặc từ chối. Eval JS luôn hiện toast cảnh báo trên website đang chạy.
- Khi muốn test Rule Editor bằng bản trong repo hiện tại, chạy `node tools/nd-debug-bridge/server.js`. Server này cũng phục vụ `/nd-rule-editor.js`.

### Cung cấp Token JJWXC và API Fanqie

Rule **JJWXC** có thể tải chương public/no-VIP trực tiếp từ web. Với chương VIP đã mua, script sẽ dùng token app Android nếu bạn cung cấp qua `window.tokenOptions`. Nếu tài khoản cần thêm `user_key`, điền cùng token trong `Jjwxc: { token, user_key }`. Key này sẽ được gửi vào request API chương. Với **Fanqie**, script dùng API hoặc proxy bạn nhập ở đây trước, lỗi thì đọc từ web.

**Tại sao cần làm việc này?**

*   **JJWXC:** Chương public/no-VIP không cần token. Chương VIP cần token xác thực cá nhân để truy cập qua API app.
*   **Fanqie:** Không bắt buộc. Có API hoặc proxy riêng thì điền vào để tải trước từ đó. Nếu không có, web vẫn tải được chương miễn phí, còn chương khóa cần đăng nhập tài khoản SVIP trên trình duyệt.

**Các bước thực hiện:**

1.  **Mở Trình quản lý Userscript:** Mở Tampermonkey (hoặc trình quản lý tương tự).
2.  **Tạo Script Mới:** Nhấp vào biểu tượng "+" hoặc tùy chọn "Tạo script mới".
3.  **Xóa Code Mẫu:** Xóa toàn bộ nội dung mặc định trong trình soạn thảo.
4.  **Dán Code Sau:** Sao chép và dán đoạn mã dưới đây vào trình soạn thảo:

    ```javascript
    // ==UserScript==
    // @name         Auto Inject Token Options
    // @namespace    http://tampermonkey.net/
    // @version      0.1
    // @description  Tự động cung cấp token và API endpoint cho Novel Downloader
    // @author       You
    // @match        *://*.jjwxc.net/*
    // @match        *://fanqienovel.com/*
    // @grant        none
    // @run-at       document-start // Chạy sớm để đảm bảo biến có sẵn
    // ==/UserScript==

    (function () {
      "use strict";

      // --- CHỈNH SỬA THÔNG TIN DƯỚI ĐÂY ---
      const tokenOptions = {
        // Tùy chọn: điền token JJWXC cá nhân nếu cần tải VIP đã mua
        Jjwxc: {
          token: "",
          user_key: "", // Điền nếu tài khoản/API yêu cầu; có thể để trống
        },

        // API endpoint cho Fanqie (có thể giữ nguyên hoặc đổi nếu bạn có API riêng)
        Fanqie: [
            //{url: "http://192.168.1.2:8888/content?item_id={chapter_id}"},
            //{url: "url", key: "key"}, //key cần cho api doubi
        ], // Hoặc API khác, phải có {chapter_id}
      };
      // --- KẾT THÚC PHẦN CHỈNH SỬA ---

      // Gán biến vào window để script Novel Downloader có thể đọc
      window.tokenOptions = tokenOptions;

      // console.log("Token Options Injected:", window.tokenOptions); // Bỏ comment dòng này nếu muốn kiểm tra trong Console (F12)
    })();
    ```

5.  **Chỉnh sửa Token và API:**
    *   Điền **token JJWXC thực tế** vào `Jjwxc.token` nếu cần tải chương VIP đã mua. Nếu tài khoản yêu cầu, điền thêm `Jjwxc.user_key` từ cùng phiên app Android, lấy giá trị tham số `user_key` trong request `androidapi/chapterContent`. Nếu chỉ tải public/no-VIP thì có thể để trống. Cấu hình cũ `Jjwxc: "token"` vẫn dùng được. **Không chia sẻ token hoặc user_key cho người khác.**
    *   Tìm dòng `Fanqie: "..."`. Bạn có thể thay thế bằng một địa chỉ API Fanqie khác nếu bạn có.
6.  **Lưu Script:** Nhấn "File" -> "Save" hoặc nút Lưu tương ứng. Đảm bảo script này được **bật (enabled)** trong trình quản lý userscript.
7.  **Hoàn tất:** Script phụ trợ này chỉ chạy trên JJWXC và Fanqie rồi tạo ra biến `window.tokenOptions`. Nếu bạn đang dùng bản cũ có `@match *://*/*`, hãy đổi thành hai dòng `@match` ở trên, vì bản cũ để mọi website đọc được token. Script `novelDownloaderVietSub` sẽ tự động tìm và sử dụng biến này khi tải truyện từ JJWXC (VIP) hoặc Fanqie.

*(Lưu ý: Việc lấy token JJWXC có thể phức tạp và nằm ngoài phạm vi hỗ trợ của script này. Hãy đảm bảo bạn hiểu rõ về token và cách sử dụng nó.)*

## Các trang web được hỗ trợ (Tiêu biểu)

Script hỗ trợ một danh sách lớn các trang web. Trong UI tải chính hoặc tab `Cài đặt` của `Quản lý tải xuống`, bấm `Web hỗ trợ` để tải danh sách public từ `src/rules/supported-sites.json` trên repo và tìm theo domain hoặc tên rule. Một số trang tiêu biểu đã được thêm/cập nhật rule bao gồm:

*   Fanqie (蕃茄小说)
*   JJWXC (晋江文学城)
*   Qidian (起点中文网)
*   69shuba (69书吧)
*   POPO原創市集 (popo.tw)
*   PO18 (po18.tw)
*   Haitang (海棠文化)
*   Afdian (afdian.com)
*   Ihuaben (ihuaben.com)
*   Novel543 (Novel543.com)
*   久久小说网 (xjjxs.com)
*   晚安小说网 (azxxs.com)
*   洋柿子书城 (talebed.com)
*   乐文小说 (ilwxs.com)
*   Truyện tranh: MangaDex (mangadex.org), 漫画柜 (manhuagui.com), 漫画堆 (manhuabei.com)
*   Và nhiều trang khác...

*(Bạn có thể tự thêm hoặc sửa rule trong `src/rules`, sau đó chạy build để sinh lại userscript chính).*

## Tự viết Rule mới

Bạn nên dùng `Quản lý rule` trong phần cài đặt nâng cao của UI tải chính hoặc tab `Cài đặt` của `Quản lý tải xuống`. Rule Editor cho phép tạo nhiều rule riêng, đặt tên, bật/tắt, tìm kiếm, copy rule gốc để sửa, chèn template/hàm nhanh, kiểm tra cấu trúc, export/import và autosave draft. Editor có thể bật toàn màn hình, thu gọn hai panel, tô màu JavaScript và gạch đỏ dòng lỗi sau khi kiểm tra.

Trong vùng code có thể dùng `Tab`/`Shift+Tab`, `Enter` để tự thụt lề, `Ctrl+/` để bật/tắt comment, `Ctrl+F` để tìm, `Ctrl+S` để lưu draft và `Shift+Alt+F` để format. Nút `Format Code` thực hiện cùng thao tác format bằng chuột.

Khi bấm `Áp dụng`, Rule Editor sẽ sinh lại `Config.customize` nên vẫn tương thích cơ chế cũ. Nếu cần dán thủ công, `Config.customize` vẫn nhận một object, một mảng object, hoặc một lệnh JS kiểu `Rule.special.push({...})`. Sau khi áp dụng hãy tải lại trang nếu muốn rule mới được nạp lại từ đầu.

Nếu sửa rule gốc trong repo, sửa từng file trong `src/rules/special` hoặc `src/rules/template`, rồi chạy:

```bash
node tools/build-novel-downloader.js build
node --check novelDownloaderVietSub.user.js
```

`novelDownloaderVietSub.user.js` là output để Tampermonkey cài/update. Source không chứa rule dài nằm ở `src/novelDownloaderVietSub.core.user.js`.

Rule tối thiểu cần `siteName`, cách nhận diện trang (`url`/`chapterUrl` hoặc `filter`) và cách lấy chương (`chapter`/`getChapters`) kèm nội dung (`content` hoặc `deal`). Ví dụ khung đầy đủ:

```js
[{
  siteName: 'MySite',
  url: /:\/\/www\.example\.com\/books\/\d+$/,          // regex hoặc mảng regex cho trang mục lục
  chapterUrl: /:\/\/www\.example\.com\/books\/\d+\/\d+/, // regex hoặc mảng regex cho trang chương
  // Hoặc dùng filter: return 1 = mục lục, 2 = trang chương, 0 = không khớp.
  // filter: () => location.host.includes('example.com') ? ($('#content').length ? 2 : 1) : 0,
  title: '.book-title',                           // selector tiêu đề truyện
  writer: '.book-author',                         // selector tác giả
  intro: '.book-intro',
  cover: '.book-cover img',
  chapter: '.chapter-list a',                     // selector danh sách chương (bắt buộc)
  vipChapter: '.chapter-list li.vip a',           // (tùy chọn) selector chương VIP
  chapterTitle: 'h1',                             // selector tiêu đề chương
  content: '.article-body',                       // selector nội dung chương (nếu tải trực tiếp)
  elementRemove: 'script,style',                  // selector cần loại bỏ khỏi nội dung
  contentReplace: [['Quảng cáo.*', '']],          // mảng [pattern, replace] để làm sạch text
  getChapters: async (doc) => {
    const chapters = helpers.mapChapters('.chapter-list a', doc);
    return helpers.uniqueBy(chapters, ch => ch.url);
  },
  deal: async (chapter) => {
    const doc = await helpers.requestDoc(chapter.url);
    return {
      title: helpers.text('h1', doc) || chapter.title,
      content: helpers.html('.article-body', doc),
    };
  },
}]
```

Lưu ý:
- Rule tùy chỉnh chạy trong scope có sẵn `Rule`, `helpers`/`utils`, `xhr`, `$`, `sleep`, `html2Text`, `replaceWithDict`, `Storage`, `Config`, `unsafeWindow`, `GM_getValue`, `GM_setValue`, `GM_xmlhttpRequest`, `download`, `saveAs`, `CryptoJS`, `console`.
- Có thể dán trực tiếp `[{...}]`, `{...}` hoặc lệnh:

```js
Rule.special.push({
  siteName: 'MySite Quick',
  filter: () => location.host.includes('example.com') ? 1 : 0,
  getChapters: async (doc) => helpers.mapChapters('.chapter-list a', doc),
  deal: async (chapter) => helpers.html('.article-body', await helpers.requestDoc(chapter.url)),
});
```

- Các helper dùng nhanh khi viết rule:
  - `helpers.requestText(url, opt)`, `helpers.requestDoc(url, opt)`, `helpers.requestJson(url, opt)` để tải trang/API bằng `xhr.sync`.
  - `helpers.absoluteUrl(url, base)` chuẩn hóa URL tương đối.
  - `helpers.text(selector, doc)`, `helpers.html(selector, doc)`, `helpers.attr(selector, attr, doc)` lấy dữ liệu bằng jQuery.
  - `helpers.mapChapters(selector, doc, base)` trả về `[{title, url}]` từ danh sách link chương.
  - `helpers.uniqueBy(items, keyFn)` khử trùng lặp; `helpers.cleanText/html2Text` làm sạch HTML thành text; `helpers.sleep(ms)` chờ.
- Nếu bật “Sử dụng quy tắc mẫu”, script sẽ tự thêm `Rule.template` để auto-match các site Biquge tương tự.
- Với `deal`, nếu trả về string rỗng, script sẽ coi là lỗi và thử lại theo cấu hình `retry`.

## Các script & thư mục liên quan trong repo

### Userscript chính

*   **novelDownloaderVietSub.user.js:** Bản stable để cài Tampermonkey, được build từ `src/novelDownloaderVietSub.core.user.js` và `src/rules`. Cài đặt nhanh [Stable](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/novelDownloaderVietSub.user.js)
*   **src/novelDownloaderVietSub.core.user.js:** Source chính không chứa danh sách rule dài. Build script sẽ chèn rule vào đúng vị trí.
*   **src/i18n/**: Toàn bộ chữ của Novel Downloader bằng tiếng Việt, Anh và Trung. Xem [cách sửa hoặc thêm câu](src/i18n/README.md).
*   **src/rules/special\\*** và **src/rules/template\\***: Rule gốc đã tách theo file riêng để sửa/thêm từng site dễ hơn.
*   **auto inject tokenOptions.user.js:** Script phụ tự tạo window.tokenOptions (token JJWXC, API Fanqie) cho novelDownloaderVietSub; [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/auto%20inject%20tokenOptions.user.js).
*   **nd-trusted-types.js:** Cho UI chạy trên web bật Trusted Types (như MangaDex). Chỉ mở cho code của Novel Downloader, code của web vẫn bị chặn như cũ.
*   **nd-ui-theme.js:** Style chung cho mọi bảng của Novel Downloader: biến màu, cỡ chữ, bo góc, thứ tự lớp (`--nd-ui-*`), nút, ô nhập và khung cửa sổ (`nd-modal`, `nd-window`, `nd-note`, `nd-tag`). Có hai bộ màu sáng và tối, đổi bằng `NDUITheme.setTheme`. Đổi giao diện thì sửa ở đây, UI mới chỉ cần dùng lại các class này.
*   **nd-console-panel.js:** Panel console trong UI chính, bắt `console.log/info/warn/error/debug`, giữ màu `%c`, hỗ trợ copy/xóa/ẩn.
*   **nd-download-manager.js:** Module quản lý tải xuống, lưu queue/lịch sử bằng GM storage và cung cấp action copy lỗi, clear history, hủy/retry runtime.
*   **nd-file-save.js:** Module lưu file/thư mục, xử lý File System Access API, IndexedDB handle và fallback `saveAs`.
*   **tools/nd-rule-editor/nd-rule-editor.js:** Module Rule Editor, quản lý rule tùy chỉnh theo từng mục riêng và sinh lại `Config.customize` khi áp dụng.

### Userscript bổ trợ

*   **Auto Volume Chapter Uploader.user.js:** Tự động chèn tập/chương, kiểm tra trùng/thiếu và chọn vị trí chèn -n/n- khi đăng truyện; [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/Auto%20Volume%20Chapter%20Uploader.user.js) • [Hướng dẫn sử dụng](HUONG_DAN_AUTO_VOLUME_CHAPTER_UPLOADER.md) và khuyến nghị dùng kèm app [rename_chapters](rename_chapters) để đồng bộ tên chương trước khi tải lên.
*   **Fanqie Chapter Replacer and copy Full.user.js:** Thay nội dung chương Fanqie từ API cá nhân và thêm nút copy tiêu đề + nội dung để dùng lại nhanh; [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/Fanqie%20Chapter%20Replacer%20and%20copy%20Full.user.js).
*   **TM Translate.user.js:** Dịch toàn trang hoặc riêng đoạn bôi đen bằng nút Dịch, quản lý name-set, Thư viện đọc offline, OCR và TTS trong Reader. [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/TM%20Translate.user.js) • [Hướng dẫn sử dụng](TM_TRANSLATE_GUIDE.md) • [Hướng dẫn TTS](tools/HUONG_DAN_SU_DUNG_TTS_READER.md).
*   **TM Translate Hybrid Helper:** Extension Chrome tùy chọn giúp OCR ảnh bằng model cục bộ. Tải [bộ ZIP đầy đủ trong Releases](https://github.com/BaoBao666888/Novel-Downloader5/releases/tag/tm-helper-v2.1.1), không cần tải riêng model/WASM. Git chỉ giữ mã và thông tin kiểm tra asset. Xem [cách cài, cập nhật và build](translate/TM-translate/TM-Extension-Helper/README.md).
*   **TruyenWikiDich_Works_Manager.user.js:** Đồng bộ toàn bộ works cá nhân trên Wikidich, lưu vào localForage, hỗ trợ lọc nâng cao và xuất/nhập dữ liệu; [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/TruyenWikiDich_Works_Manager.user.js).
*   **Scribd_Document_Exporter.user.js:** Lưu tài liệu Scribd đang đọc thành TXT và PDF khi có lớp chữ. Tài liệu chỉ có ảnh sẽ tự tắt TXT và xuất PDF. TXT tự chuẩn hóa chữ bộ thủ của font Scribd. Glyph riêng chưa xác định sẽ hiện ảnh để sửa và tự điền gợi ý nếu có **TM Translate Hybrid Helper**. Mở trang tài liệu Scribd rồi bấm `Lưu TXT/PDF` ở góc dưới bên phải; [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/tools/Scribd_Document_Exporter.user.js).
*   **Wikicv_Library_Archiver.user.js:** Quét, lưu, xem và xuất thư viện Wikicv, hỗ trợ checkpoint, helper và xuất HTML linh hoạt; [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/tools/Wikicv_Library_Archiver.user.js).
*   **TruyenWikiDich_Get_Names.user.js:** Lấy danh sách tên nhân vật, quản lý name desk từ web wiki; [Cài đặt](https://github.com/BaoBao666888/Novel-Downloader5/raw/refs/heads/main/tools/TruyenWikiDich_Get_Names.user.js).
*   **wkidich-search-to-detail.user.js:** Thêm nút tìm truyện Wikidich và hiển thị link nhúng detail từ API; [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/wkidich-search-to-detail.user.js).
*   **fanqie-comments.user.js:** Thêm hiển thị comments truyện fanqie trên trang page, cho phép hiển thị & dịch toàn bộ comments; [Cài đặt](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/tools/fanqie-comments.user.js)

### Công cụ & thư mục

*   **tools/build-novel-downloader.js:** Build `novelDownloaderVietSub.user.js` từ source core và các file rule. Hỗ trợ `extract` khi cần tách lại từ userscript hiện có.
*   **tools/nd-i18n.js:** Kiểm tra câu chưa dịch hoặc sai tham số trong `src/i18n`, core, module và rule. Build cũng tự chạy bước này.
*   **tools/TM_Texts.js:** Toàn bộ chữ của TM Translate, kể cả hướng dẫn và nhật ký cập nhật. Sửa vế bên phải rồi tăng `@version` của file và `?v=` trong header TM Translate. `node tools/tm-texts.cjs` kiểm tra câu thiếu hoặc không còn dùng, thêm `--add` để tự thêm câu mới.
*   **decode\\Zongcai-Novel-Decoder.user.js:** Giải mã truyện Zongcai; [Cài đặt Zongcai](https://raw.githubusercontent.com/BaoBao666888/Novel-Downloader5/main/decode/Zongcai-Novel-Decoder.user.js).
*   **rename_chapters\\***: Ứng dụng Tkinter Rename Chapters (v0.1.5) đổi tên file theo nội dung, sắp xếp, gộp/tách, hỗ trợ fetch metadata (ảnh, mục lục), plugin cho JJWXC/PO18/Qidian/Fanqie va cập nhật tự động. Ưu tiên dùng bản build sẵn [Rename Chapters](https://github.com/BaoBao666888/Novel-Downloader5/releases).
*   **tools/nd-debug-bridge\\***: Server và client Debug Bridge cho ND5. Xem [hướng dẫn debug script](tools/nd-debug-bridge/README.md).

### Dữ liệu & thư viện hỗ trợ

*   **han_viet/output.json:** Từ điển Han-Việt để Việt hóa nhanh các cụm Hán.
*   **download-vietnamese.js:** Bộ tải xuống chung (GM_xmlhttpRequest/fetch/xhr) với UI theo dõi, gom các liên kết tải cấu hình sẵn.
*   **translate\\zh_to_vi\\(HanViet.json, Name.json, VP.json):** Những bộ từ điển lớn (tên riêng, từ vựng, VietPhrase) mà `TranslateZhToVi` dùng làm nền.
*   **fanqie-decrypt-lib.js:** Thư viện giải mã/chuyển hóa Fanqie, tái sử dụng trong các userscript liên quan.
*   **chs2cht.js:** Bộ chuyển Giản thể ↔ Phồn thể, dùng khi cần xuất bản với chữ Hant hoặc chuyển từ nguồn zh-Hant.
*   **SourceHanSansCN-Regular-Often.json:** Bản đồ glyph → ký tự được trích từ font Source Han Sans (dùng để giải mã icon font trong truyện).

## Đóng góp

Mọi đóng góp để cải thiện script (sửa lỗi, thêm rule mới, tối ưu code) đều được hoan nghênh! Vui lòng tạo **Pull Request** trên GitHub repository này.

## Phản hồi & Báo lỗi

Mở UI tải trên trang truyện rồi bấm nút ở hàng đầu bảng tải. Script tự nhận diện website:

*   `Yêu cầu thêm web`: website chưa có rule.
*   `Báo lỗi rule`: website đã có rule nhưng tải bị lỗi hoặc thiếu.

Form tự điền link truyện, link chương, thông tin trang và log lỗi, đồng thời báo nếu rule đã có ở bản mới hoặc đã có issue về website đó. Script ẩn các giá trị giống cookie, token, mật khẩu và email, nhưng bạn vẫn nên đọc lại. Kiểm tra nội dung, bổ sung ảnh nếu cần rồi tự nhấn **Create issue**. Bạn cũng có thể mở trực tiếp trang GitHub của dự án:
[https://github.com/BaoBao666888/Novel-Downloader5/issues](https://github.com/BaoBao666888/Novel-Downloader5/issues)

Khi báo lỗi, vui lòng cung cấp các thông tin sau:

*   Link trang web/truyện bạn đang gặp lỗi.
*   Mô tả lỗi chi tiết.
*   Ảnh chụp màn hình (nếu có).
*   Thông tin lỗi từ Console của trình duyệt (Nhấn F12 -> tab Console).

## Lời cảm ơn

*   Script này được phát triển dựa trên phiên bản gốc của **dodying**.
*   Cảm ơn tất cả những người đã đóng góp ý tưởng, báo lỗi và sử dụng script.
