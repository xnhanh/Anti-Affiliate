# Anti-Affiliate

Tiện ích trình duyệt (Chrome/Edge, Manifest V3) giúp ẩn bớt **spam tiếp thị liên kết** (affiliate) trong bình luận và bài đăng trên mạng xã hội, ưu tiên link Shopee, Lazada, TikTok Shop ở Việt Nam. Hiện hỗ trợ **Facebook** trên máy tính.

Đây là dự án cá nhân, mình làm vì đam mê và vì chính mình mệt với những bình luận kiểu "link ở cmt". Mình mở mã nguồn để ai cũng kiểm tra được tiện ích làm gì, dùng thử và góp ý. Đây không phải sản phẩm thương mại, không quảng cáo, không thu phí.

> Trạng thái: bản thử nghiệm (v0.1). Facebook đổi giao diện thường xuyên nên có thể có chỗ chưa khớp. Mọi phản hồi đều có ích.

## Tính năng

- **Ẩn bình luận spam** và hiện một dòng gọn ở đầu khu bình luận: "Đã xử lý N nội dung tiếp thị liên kết". Bấm "Xem lại" để mở ra kiểm tra.
- **Làm mờ bài đăng spam** kèm lý do, có nút "Hiện" và "Không phải spam".
- **Dạy tiện ích:** bấm biểu tượng khiên trên bình luận để đánh dấu "spam" hoặc "không phải spam". Tiện ích học tên miền và nội dung tương tự, lưu ngay trên máy bạn.
- **Ba mức độ nhạy:** Nhẹ (ít ẩn nhầm nhất), Vừa, Mạnh (bắt nhiều hơn nhưng dễ nhầm hơn).
- **Nhận diện chữ bị lách:** ví dụ `sh0pee`, ký tự ẩn, chữ cái giống nhau từ bảng chữ khác, và link bọc qua `l.facebook.com`.
- **Tự động "Ẩn bình luận" của Facebook** với bình luận rất đáng ngờ: **tắt mặc định**, chỉ chạy khi bạn tự bật trong popup. **Cảnh báo:** tính năng này có thể vi phạm điều khoản của Facebook và khiến tài khoản bị hạn chế (xem [Lưu ý khi dùng](#lưu-ý-khi-dùng)). Có cảnh báo rủi ro ngay trong popup, chỉnh được ngưỡng, giới hạn số lần theo phút/giờ/ngày, tự dừng 24 giờ khi Facebook hiện cảnh báo, và có nhật ký.
- **Dọn có xem trước:** liệt kê những gì sẽ bị ẩn/chặn, bạn xác nhận rồi mới thực hiện bằng chính menu của Facebook.

## Minh bạch: tiện ích dùng gì trên máy bạn

| Hạng mục | Chi tiết |
|---|---|
| Quyền (`permissions`) | Chỉ `storage`, để lưu cài đặt và dữ liệu bạn đã dạy. |
| Trang chạy | Chỉ `facebook.com`, `web.facebook.com`, `m.facebook.com`. |
| Gửi dữ liệu ra ngoài | Không. Mã nguồn không có lời gọi mạng nào để gửi nội dung đi; tệp luật được đọc từ chính gói cài đặt. |
| Lưu trữ cục bộ | Cài đặt, luật bạn đã dạy (tên miền, mẫu nội dung) và nhật ký tự ẩn. Nhật ký chỉ có thời gian, điểm, lý do và tên miền khớp, không có tên người hay nội dung bình luận. Xoá được trong popup. |
| Nút "Gửi đề xuất tên miền" | Mở sẵn một issue GitHub chỉ chứa **tên miền** do bạn tự xem. Bạn bấm gửi thì mới gửi. |

Chi tiết xem [`PRIVACY.md`](PRIVACY.md).

Bạn không cần tin lời mình: toàn bộ mã khoảng 1.000 dòng, tìm `fetch` và `chrome.storage` trong `src/` là thấy hết. Phát hiện chỗ nào chưa đúng với mô tả này, xin mở issue.

## Cài đặt (chưa có trên cửa hàng)

1. Tải mã nguồn (nút **Code → Download ZIP**, hoặc `git clone https://github.com/xnhanh/Anti-Affiliate`) và giải nén.
2. Mở `chrome://extensions` (Edge: `edge://extensions`), bật **Developer mode**.
3. Bấm **Load unpacked**, chọn thư mục vừa giải nén.
4. Mở Facebook và tải lại trang. Bấm biểu tượng tiện ích để chỉnh mức độ nhạy và các tuỳ chọn.

Không cần cài thêm gì để dùng. Node 20+ chỉ cần nếu bạn muốn chạy kiểm thử: `npm test`.

## Ưu điểm và nhược điểm

**Ưu điểm**

- Miễn phí, mã nguồn mở.
- Xử lý trên máy bạn, không gửi dữ liệu đi.
- Ẩn nhầm thì mở lại được ngay, và có thể dạy để lần sau không nhầm.
- Tính năng có rủi ro luôn tắt sẵn.

**Nhược điểm**

- Còn là bản thử nghiệm, có thể ẩn nhầm hoặc bỏ sót.
- Mới có Facebook, trên Chrome/Edge máy tính.
- Chưa có trên cửa hàng tiện ích, phải cài tay.
- Phụ thuộc giao diện Facebook, đổi giao diện là có thể lỗi.
- Dự án cá nhân, không có hỗ trợ chính thức.

## Lưu ý khi dùng

- Tính năng tự động và "dọn" bấm vào menu của Facebook thay bạn, **có thể vi phạm điều khoản của Facebook và có nguy cơ hạn chế tài khoản**. Vì vậy nó luôn tắt mặc định; bạn tự chịu trách nhiệm khi bật. Nếu chỉ dùng chế độ ẩn bình thường (xử lý hoàn toàn trên máy bạn) thì không có rủi ro này.
- Tiện ích không chống việc bán hàng online. Nó chỉ giúp bạn chọn thứ mình muốn đọc.

## Lộ trình

- Hỗ trợ thêm các mạng xã hội khác (chưa chọn nền tảng cụ thể).
- Bổ sung và tinh chỉnh danh sách luật theo góp ý của mọi người.
- Đưa lên cửa hàng tiện ích khi bản ổn định hơn.

Đây là định hướng, chưa phải cam kết thời gian.

## Đóng góp

Xem hướng dẫn chi tiết ở [`CONTRIBUTING.md`](CONTRIBUTING.md). Báo lỗi bảo mật xem [`SECURITY.md`](SECURITY.md). Mọi đóng góp đều được hoan nghênh, nhất là:

- **Báo spam bị sót hoặc ẩn nhầm:** mở issue, mô tả tình huống (không đính kèm thông tin cá nhân của người khác).
- **Đề xuất tên miền/tham số affiliate** mới qua issue hoặc pull request vào `rules/default-rules.json`, kèm ví dụ minh hoạ.
- **Sửa lỗi, hỗ trợ thêm nền tảng:** pull request kèm kiểm thử (`npm test`).

## Cấu trúc thư mục

```
manifest.json     khai báo tiện ích
rules/            danh sách luật mặc định (dữ liệu)
src/core/         xử lý dùng chung (chuẩn hoá chữ, chấm điểm, học)
src/content/      phần chạy trong trang Facebook (selectors.js gom mọi selector)
src/popup/        giao diện popup
tests/            kiểm thử tự động
```

## Giấy phép

Mã nguồn theo **GPL-3.0** (xem [`LICENSE`](LICENSE)): bạn được dùng, sửa và chia sẻ, nhưng bản phái sinh phải giữ cùng giấy phép và công khai mã nguồn. Danh sách luật dự kiến theo **CC BY-SA 4.0** khi tách riêng.
