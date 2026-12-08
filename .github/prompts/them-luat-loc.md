Đọc AGENTS.md. Thêm luật lọc vào `rules/default-rules.json`:

- Tên miền/tham số cần thêm: [ví dụ: `s.lazada.vn`, tham số `sub_aff_id`]
- Ví dụ link (đã xoá thông tin cá nhân): [dán link]

Yêu cầu: chỉ sửa `rules/default-rules.json` và `tests/core.test.js`. Chỉ thêm mục dành riêng cho affiliate, không thêm trang bán hàng thường. Chọn `weight` hợp lý, giải thích vì sao. Thêm một test chứng minh link ví dụ bị chấm điểm cao và một link thường không bị. Chạy `npm test` và dán kết quả. Không sửa file khác.
