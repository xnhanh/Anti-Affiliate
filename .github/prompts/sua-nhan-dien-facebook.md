Đọc AGENTS.md. Facebook đã đổi giao diện nên tiện ích không nhận diện được [bài viết / bình luận / nút ba chấm].

Báo cáo "Chẩn đoán" từ popup: [dán]
Đoạn HTML mẫu (đã xoá tên, ảnh, nội dung cá nhân): [dán]

Yêu cầu: lưu HTML mẫu vào `tests/fixtures/`, thêm test trong `tests/selectors.test.js` cho nó (test phải fail trước khi sửa), rồi sửa `src/content/selectors.js` cho test qua. Thêm selector mới vào danh sách, ưu tiên role/aria hơn class tự sinh, giữ selector cũ làm dự phòng. Không sửa selector trong `facebook.js`. Không đổi manifest. Chạy `npm test` và dán kết quả. Nói rõ phần nào chưa thử trên Facebook thật.
