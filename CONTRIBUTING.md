# Đóng góp cho Anti-Affiliate

Cảm ơn bạn đã quan tâm. Bạn không cần biết lập trình để giúp: báo spam bị sót hay ẩn nhầm cũng rất có giá trị.

## Các cách đóng góp

| Bạn muốn | Làm thế nào |
|---|---|
| Báo spam bị sót hoặc ẩn nhầm | Mở [issue](../../issues/new/choose), chọn mẫu tương ứng |
| Đề xuất tên miền hoặc tham số affiliate mới | Mở issue "Đề xuất luật", hoặc gửi pull request sửa `rules/default-rules.json` |
| Báo tiện ích không còn nhận diện bài/bình luận (Facebook đổi giao diện) | Trong popup, tab nâng cao, bấm "Chẩn đoán", rồi dán báo cáo vào issue "Báo lỗi nhận diện" |
| Sửa lỗi hoặc thêm tính năng | Fork, sửa, gửi pull request |

Không đính kèm ảnh chụp hay nội dung có tên, ảnh đại diện hoặc thông tin cá nhân của người khác.

## Quy trình gửi pull request

1. Fork repo về tài khoản của bạn rồi tạo nhánh mới, ví dụ `them-luat-lazada`.
2. Sửa và chạy kiểm thử:
   ```
   npm install
   npm test
   ```
3. Commit, push nhánh lên fork và mở pull request vào `main`. Điền mẫu pull request.
4. CI sẽ tự chạy `npm test`. Người duy trì sẽ xem xét, có thể nhờ bạn chỉnh thêm, rồi gộp.

Thử tiện ích trực tiếp: mở `chrome://extensions`, bật Developer mode, chọn "Load unpacked" và trỏ vào thư mục repo.

## Góp luật lọc

Luật nằm trong `rules/default-rules.json`:

- `affiliateDomains`: tên miền link rút gọn/affiliate, mỗi mục có `host` và `weight` (độ mạnh của tín hiệu, 0 đến 100).
- `affiliateParams`: tham số URL dấu hiệu affiliate (ví dụ `af_siteid`).
- `neverBlockHosts`: tên miền không bao giờ bị chặn, kể cả khi người dùng "dạy" nhầm.

Khi thêm luật, vui lòng:

- Chỉ thêm tên miền/tham số dành riêng cho affiliate. Không thêm trang bán hàng thông thường (ví dụ `shopee.vn` không phải affiliate, `shope.ee` mới là link rút gọn).
- Kèm ví dụ link (đã xoá thông tin cá nhân) trong mô tả pull request.
- Thêm một test trong `tests/core.test.js` cho trường hợp mới nếu luật thay đổi cách chấm điểm.

## Khi Facebook đổi giao diện

Mọi chỗ nhận diện cấu trúc Facebook nằm trong `src/content/selectors.js`. Mỗi loại phần tử có một danh sách selector, thử từ ổn định nhất (role, `aria-haspopup`) đến kém ổn định nhất (chữ trên nhãn). Khi sửa:

1. Lưu một đoạn HTML mẫu đã xoá nội dung cá nhân vào `tests/fixtures/`.
2. Thêm test trong `tests/selectors.test.js` dùng HTML đó.
3. Sửa `selectors.js` cho test qua. Tránh sửa trực tiếp selector trong `facebook.js`.

## Cấu trúc mã

```
src/core/            xử lý dùng chung, không phụ thuộc trình duyệt (có test)
src/content/         chạy trong trang Facebook; selectors.js gom mọi selector
src/popup/           giao diện popup
tests/               kiểm thử; tests/fixtures là HTML Facebook mẫu
```

## Đóng góp bằng AI

Bạn có thể dùng AI (Claude, Cursor, Copilot...) để viết giúp. Repo có sẵn `AGENTS.md` (quy tắc cho AI) và prompt mẫu trong `.github/prompts/`. Lưu ý:

- AI hay viết dài và đôi khi sai. Hãy đọc lại diff, giữ PR nhỏ.
- Phải tự chạy `npm test` và tự thử tiện ích trên Facebook thật. Đừng gửi code chưa thử.
- Điền mục "Dùng AI" trong mẫu PR. Dùng AI không bị cấm, nhưng giấu thì bị từ chối.
- CI tự chặn PR thêm quyền manifest, gọi mạng hoặc dùng `innerHTML` (`npm run check:safety`).

## Giấy phép

Đóng góp mã được phát hành theo GPL-3.0 như toàn bộ dự án.
