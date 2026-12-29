# Novel Downloader Rules

Rule gốc được tách khỏi `novelDownloaderVietSub.user.js` để sửa từng site dễ hơn.

## Cấu trúc

- `special/*.rule.js`: rule match site cụ thể, được build vào `Rule.special`.
- `template/*.rule.js`: rule template, được build vào `Rule.template`.
- `../novelDownloaderVietSub.core.user.js`: userscript chính không chứa danh sách rule dài.

Tên file có prefix số để giữ nguyên thứ tự match. Rule phía trên được ưu tiên trước rule phía dưới.

## Sửa hoặc thêm rule

1. Sửa file rule có sẵn, hoặc copy một file gần giống rồi đổi prefix/tên.
2. Giữ nội dung rule trong vùng `// @rule-begin` và `// @rule-end`.
3. Bọc lỗi, thông báo và log bằng `ndText('...')`, rồi thêm bản dịch vào [`src/i18n/messages.json`](../i18n/README.md).
4. Chạy build:

```bash
node tools/build-novel-downloader.js build
node --check novelDownloaderVietSub.user.js
```

File `novelDownloaderVietSub.user.js` là output để Tampermonkey cài/update, nên vẫn cần commit sau khi build.

## Giới hạn tốc độ

Web dễ chặn thì đặt giới hạn ngay trong rule. Người dùng chỉnh nhanh hơn, kể cả ở **Riêng web này**, thì script vẫn giữ đúng giới hạn. Không đặt thì rule chạy theo số người dùng chọn.

- `thread`: số luồng tối đa. Rule dùng `deal` hoặc `iframe` luôn tải lần lượt từng chương.
- `minDelay`: thời gian chờ tối thiểu giữa các chương, tính bằng ms.
- `imageThread`: số ảnh tải cùng lúc tối đa.

```js
thread: 1,
minDelay: 2000,
```

Trong rule, đọc `Config.delayBetweenChapters`, `Config.thread`... là ra số đã tính cả giới hạn và số riêng của web.

## Rule truyện tranh

Thêm `comic: true` để bảng tải hiện CBZ, ZIP ảnh và EPUB. `content` hoặc `deal` trả về HTML chứa các thẻ `<img>` theo đúng thứ tự trang. Core đọc link ở `data-original`, `data-src` rồi mới tới `src`, và gửi kèm `Referer` là link chương. Nên dùng `data-src` để trình duyệt không tự tải ảnh.

- `pageFetch: true`: tải ảnh bằng `fetch` của trang khi máy chủ ảnh cho phép (CORS). Tampermonkey trên Chrome bắt mọi `GM_xmlhttpRequest` xếp hàng chờ phản hồi, nên đừng gửi request phụ bằng `GM_xmlhttpRequest` trong `onImage`.
- `Config.imageSaver`: người dùng chọn ảnh nén. Web có bản nén thì rule trả về link bản đó, xem rule MangaDex.
- `refreshImages: async (chapter) => html`: trả về danh sách ảnh mới, đủ số lượng và đúng thứ tự cũ. Core gọi khi còn ảnh lỗi, dùng cho link hết hạn hoặc để đổi máy chủ ảnh.
- `onImage: ({ url, ok, bytes, duration, responseHeaders }) => {}`: chạy sau mỗi lần tải một ảnh.

Mẫu: `special/0003-manhuagui-com.rule.js` và `special/0193-mangadex-org.rule.js`.

## Test nhanh rule mới

Rule file có thể test qua Debug Bridge:

```bash
node tools/nd-debug-bridge/cli.js test-rule src/rules/special/0001-example.rule.js https://example.com/book/1
```

Khi test rule riêng trong CLI, code giữa marker vẫn là object literal bình thường nên Debug Bridge có thể inject tạm vào runtime.
