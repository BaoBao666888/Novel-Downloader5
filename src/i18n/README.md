# Ngôn ngữ giao diện Novel Downloader

Mọi chữ hiển thị của Novel Downloader nằm trong thư mục này. Build chèn chúng vào `novelDownloaderVietSub.user.js`.

- `messages.json`: nút, nhãn, thông báo, lỗi và log, chia theo mục. Key là câu tiếng Việt trong code, bên trong là bản `en` và `zh`.
- `guide/vi.html`, `guide/en.html`, `guide/zh.html`: nội dung Hướng dẫn.
- `changelog.json`: nội dung Changelog, bản mới nhất đứng đầu.

## Sửa một câu

- Bản Anh hoặc Trung: sửa `en` hoặc `zh`.
- Bản Việt: thêm `"vi": "Câu mới"` vào mục đó. Không cần đổi key hay code.

## Thêm một câu

Viết tiếng Việt trong code rồi thêm key giống hệt vào `messages.json`:

```js
throw new Error(ndText('Không tải được {0}', url));
```

```json
"Không tải được {0}": {
  "en": "Could not load {0}",
  "zh": "无法加载 {0}"
}
```

- Core và rule dùng `ndText()`. Các module `nd-*.js`, Rule Editor và Debug Bridge dùng `t()`.
- Dùng `{0}`, `{1}` cho phần thay đổi, không ghép chuỗi. Giữ nguyên `%c` nếu có.
- Với HTML tĩnh, viết tiếng Việt như bình thường rồi gọi `localizeTemplate(panel)`. Chữ sẽ đổi ngay khi người dùng đổi ngôn ngữ.
- Chuỗi tiếng Việt không hiển thị, như selector hoặc dữ liệu của web, cần `// i18n-ignore` ở cuối dòng.
- Khi sửa module được nạp qua `@require`, tăng version của module và `?v=` trong core.

## Kiểm tra và build

```bash
node tools/nd-i18n.js
node tools/build-novel-downloader.js build
```

Lệnh đầu báo file và dòng của câu chưa dịch, bản dịch thiếu hoặc sai tham số.
