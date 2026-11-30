# Anti-Affiliate

Tiện ích Chrome/Edge (Manifest V3) làm mờ hoặc ẩn spam tiếp thị liên kết trên mạng xã hội. Bản MVP hỗ trợ Facebook.

- Xử lý 100% trên máy, không gửi nội dung bài lên máy chủ. Quyền duy nhất: `storage`.
- Chấm điểm theo link (tên miền, tham số affiliate, link rút gọn), cụm từ quảng cáo, chữ bị lách (sh0pee, ký tự ẩn, Cyrillic).
- **Dạy tiện ích:** bấm "Spam" / "Không phải spam" trên bài, tiện ích học tên miền và nội dung tương tự (vân tay cục bộ), có thể chặn người đăng. Xem, xoá, xuất/nhập luật trong popup. Gửi đề xuất tên miền (ẩn danh) lên GitHub để cộng đồng cùng dùng.

## Chạy thử
1. `npm test` (cần Node 20+).
2. Chrome → `chrome://extensions` → bật Developer mode → Load unpacked → chọn thư mục này.

## Giấy phép
GPL-3.0 (xem `LICENSE`). Danh sách luật sẽ dùng CC BY-SA 4.0 khi tách ra.

## Dọn bằng Facebook (có xem trước)
Popup → "Xem trước & dọn bằng Facebook": hiện danh sách nội dung nghi spam, bạn bỏ chọn/chọn rồi mới bắt đầu. Hai cách: **Ẩn bình luận** (dùng mục trong menu ⋯ của Facebook, chỉ hiệu lực trên bài của bạn) hoặc **Chặn người đăng** (mở sẵn "Chặn …", bạn tự bấm xác nhận trong hộp thoại Facebook). Không bao giờ chạy tự động.
