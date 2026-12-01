# Anti-Affiliate

Tiện ích trình duyệt (Chrome/Edge, Manifest V3) giúp bạn bớt phải đọc **spam tiếp thị liên kết** trên mạng xã hội, ưu tiên link Shopee, Lazada, TikTok Shop ở Việt Nam. Hiện hỗ trợ **Facebook**.

> Trạng thái: bản thử nghiệm (v0.1). Facebook thay đổi giao diện thường xuyên nên có thể có chỗ chưa khớp, mọi phản hồi đều có ích.

## Tính năng

- **Ẩn bình luận spam** và hiện một bảng gọn ở đầu khu bình luận: "Đã xử lý N nội dung tiếp thị liên kết". Bấm "Xem lại" để mở ra kiểm tra.
- **Làm mờ bài đăng spam** kèm lý do, có nút "Hiện" và "Không phải spam".
- **Dạy tiện ích:** bấm biểu tượng khiên trên bình luận để đánh dấu "spam" hoặc "không phải spam". Tiện ích học tên miền và nội dung tương tự, lưu ngay trên máy bạn.
- **Tự động "Ẩn bình luận" của Facebook** với bình luận rất đáng ngờ: **tắt mặc định**, chỉ chạy khi bạn tự bật trong popup (có cảnh báo rủi ro, chỉnh được ngưỡng, có nhật ký).
- **Dọn có xem trước:** liệt kê những gì sẽ bị ẩn/chặn, bạn xác nhận rồi mới thực hiện bằng chính menu của Facebook.
- Nhận diện được cả chữ bị lách (ví dụ `sh0pee`, ký tự ẩn, chữ cái giống nhau từ bảng chữ khác) và link bọc qua `l.facebook.com`.

## Cài đặt (chưa có trên cửa hàng)

1. Tải mã nguồn (nút **Code → Download ZIP**, hoặc `git clone`) và giải nén.
2. Mở `chrome://extensions` (Edge: `edge://extensions`), bật **Developer mode**.
3. Bấm **Load unpacked**, chọn thư mục vừa giải nén.
4. Mở Facebook và tải lại trang. Bấm biểu tượng tiện ích để chỉnh độ nhạy và các tuỳ chọn.

Không cần cài thêm gì khác để dùng. Node 20+ chỉ cần nếu bạn muốn chạy kiểm thử.

## Quyền riêng tư

- Mọi xử lý diễn ra **trên máy bạn**. Tiện ích không gửi nội dung bài viết, bình luận hay danh tính ai lên máy chủ nào.
- Chỉ xin quyền `storage` và chạy trên các trang Facebook. Dữ liệu "bạn đã dạy" nằm trong bộ nhớ cục bộ của trình duyệt, xoá được trong popup.
- Nút "Gửi đề xuất tên miền" chỉ tạo sẵn một issue GitHub chứa **tên miền** do bạn tự xem và gửi.

## Lưu ý khi dùng

- Tính năng tự động/dọn bấm vào menu của Facebook thay bạn, **có thể vi phạm điều khoản của Facebook và có nguy cơ hạn chế tài khoản**. Vì vậy tự động ẩn luôn tắt mặc định; bạn tự chịu trách nhiệm khi bật. Tiện ích đã giới hạn tốc độ và số lần.
- Có thể ẩn nhầm. Luôn có cách xem lại và bấm "Không phải spam".

## Đóng góp

Đóng góp rất được hoan nghênh, nhất là:

- **Báo spam bị sót hoặc ẩn nhầm:** mở issue, mô tả tình huống (không đính kèm thông tin cá nhân của người khác).
- **Đề xuất tên miền/tham số affiliate** mới qua issue hoặc pull request vào `rules/default-rules.json`, kèm ví dụ minh hoạ.
- **Sửa lỗi, hỗ trợ thêm nền tảng:** pull request kèm kiểm thử (`npm test`).

## Cấu trúc thư mục

```
manifest.json     khai báo tiện ích
rules/            danh sách luật mặc định (dữ liệu)
src/core/         xử lý dùng chung và các bài kiểm thử đi kèm
src/content/      phần chạy trong trang Facebook
src/popup/        giao diện popup
tests/            kiểm thử tự động
```

## Giấy phép

Mã nguồn theo **GPL-3.0** (xem `LICENSE`): bạn được dùng, sửa và chia sẻ, nhưng bản phái sinh phải giữ cùng giấy phép và công khai mã nguồn. Danh sách luật dự kiến theo **CC BY-SA 4.0** khi tách riêng.
