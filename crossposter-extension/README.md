# Chia sẻ thiệp Hoàng Thị Thế

Tiện ích cho Chrome trên máy tính, viết cho prototype thiệp Hoàng Thị Thế. Nút **Chia sẻ** cho phép chọn Facebook, Instagram hoặc Threads rồi chuyển ảnh PNG và caption sang ô soạn bài. Người dùng cần đăng nhập vào mạng xã hội và tự bấm **Đăng**.

## Thử trên máy tính

1. Mở `chrome://extensions` trong Chrome 148 trở lên, bật **Chế độ dành cho nhà phát triển** và chọn **Tải tiện ích đã giải nén**. Chọn thư mục chứa `manifest.json` này.
2. Mở lại trang thiệp sau khi cài tiện ích. Tiện ích nhận trang tại `https://avalook.github.io/hoang-thi-the/` sau khi bản HTML cập nhật được triển khai.
3. Khi thử trực tiếp prototype, chạy `python3 -m http.server 8765 --bind 127.0.0.1` từ thư mục chứa `index.html` rồi mở `http://127.0.0.1:8765/`.

Tiện ích chỉ được gọi từ trang thiệp hoặc bản thử trên cổng 8765. Nó mở tab mới, dùng phiên đăng nhập sẵn có, chuyển ảnh trong trình duyệt và không lưu ảnh sau lượt chuyển. Việc tự điền phụ thuộc vào giao diện hiện tại của từng mạng xã hội.

## Điện thoại và trình duyệt chưa cài tiện ích

Web mở bảng chia sẻ của thiết bị khi hỗ trợ gửi tệp. Bạn vẫn có thể tải ảnh và sao chép caption từ hộp chia sẻ. Threads có thể mở ô soạn bài với nội dung điền sẵn để bạn thêm ảnh.

## Nguồn

Thư mục `vendor/` lấy từ [Crossposter](https://github.com/mochidigi/crossposter/tree/ad5e038) theo giấy phép MIT đi kèm. Bản này chỉ dùng bộ xử lý ô soạn bài của Facebook, Instagram và Threads. Đã tắt phần theo dõi thao tác đăng và thêm nhận diện nút tạo bài Facebook tiếng Việt.

Chạy `node --test tests/bridge.test.cjs` từ thư mục tiện ích để kiểm tra việc chuyển dữ liệu và giới hạn nguồn.
