# Hướng dẫn cho AI/agent (Claude, Cursor, Copilot, Codex...)

Anti-Affiliate là tiện ích trình duyệt (Manifest V3) làm mờ/ẩn spam affiliate trên Facebook. Chạy hoàn toàn trên máy người dùng. Đọc `CONTRIBUTING.md` và `PRIVACY.md` trước khi sửa.

## Cấu trúc

```
manifest.json            khai báo tiện ích (quyền, host, script)
rules/default-rules.json luật lọc: affiliateDomains, affiliateParams, neverBlockHosts
src/core/                xử lý thuần, không phụ thuộc trình duyệt (scorer, normalize, learn)
src/content/selectors.js MỌI selector Facebook nằm ở đây
src/content/facebook.js  chạy trong trang Facebook
src/popup/               giao diện popup
tests/                   test (node --test); tests/fixtures là HTML Facebook mẫu
```

## Lệnh

```
npm ci
npm test
```

Luôn chạy `npm test` trước khi báo xong và dán kết quả thật. Không tuyên bố "đã thử trên Facebook" nếu bạn không thể mở Facebook; hãy nói rõ là chưa thử và để người gửi tự thử.

## Quy tắc cứng (không được vi phạm)

1. Không thêm hay mở rộng `permissions`, `host_permissions`, `optional_permissions` hoặc `matches` trong `manifest.json`.
2. Không gọi mạng và không gửi dữ liệu ra ngoài: cấm `fetch` tới URL ngoài, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, analytics, tải script từ xa. Ngoại lệ duy nhất: đọc file trong tiện ích bằng `chrome.runtime.getURL`.
3. Không dùng `innerHTML`, `outerHTML =`, `insertAdjacentHTML`, `eval`, `new Function`. Dùng `textContent` và `createElement`.
4. Không thu thập hay lưu nội dung bài viết, tên, ảnh của người khác ngoài những gì `PRIVACY.md` đã nêu.
5. Tự động ẩn (`autoHideOn`) phải mặc định tắt; không nới giới hạn tốc độ tự động.
6. Selector Facebook chỉ sửa trong `src/content/selectors.js`, kèm fixture trong `tests/fixtures/` và test trong `tests/selectors.test.js`. Fixture phải xoá thông tin cá nhân.
7. Không thêm tên miền bán hàng thông thường vào luật (ví dụ `shopee.vn`); chỉ link rút gọn/tham số affiliate. Khi nghi ngờ, thêm vào `neverBlockHosts` hoặc bỏ qua.
8. Không thêm thư viện mới nếu không cần; không đổi giấy phép (GPL-3.0).

## Cách làm việc

- PR nhỏ, một mục đích. Không refactor hay định dạng lại code không liên quan.
- Thêm test cho hành vi mới hoặc luật làm đổi điểm chấm.
- Ghi trong PR: có dùng AI, đã thử gì, chưa thử gì. Không bịa kết quả.
- Prompt mẫu cho các việc thường gặp: `.github/prompts/`.
- Trả lời và mô tả PR bằng tiếng Việt.
