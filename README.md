# CDVIP Key Server

API xác thực KEY cho ứng dụng Android CDVIP.

## Deploy trên Render
1. Đưa toàn bộ thư mục này lên một GitHub repository riêng.
2. Trên Render chọn **New → Blueprint** và chọn repository.
3. Render tạo Web Service `cdvip-key-server` và persistent disk.
4. Trong Environment, đặt `ADMIN_TOKEN` thành chuỗi bí mật dài, ngẫu nhiên. Không đưa token này vào APK hoặc gửi công khai.
5. Sau khi deploy, kiểm tra `https://TEN-MIEN.onrender.com/api/health`.

## API
- `GET /api/health`
- `POST /api/activate` JSON `{ "key": "CDVIP-...", "deviceId": "stable-device-id" }`
- `POST /api/admin/keys` với `Authorization: Bearer ADMIN_TOKEN`, JSON tùy chọn `{ "expiresInDays": 30 }`
- `GET /api/admin/keys` với admin token
- `POST /api/admin/keys/:id/revoke` với admin token
- `POST /api/admin/keys/:id/unrevoke` với admin token

KEY được lưu dưới dạng SHA-256 hash. Mỗi KEY gắn với thiết bị đầu tiên kích hoạt. Dữ liệu nằm trên persistent disk.

## Quan trọng
Đây là backend API nền tảng, chưa phải APK đã tích hợp. APK cần được cập nhật để gọi `/api/activate` trước khi mở màn hình chính. Việc tích hợp chỉ có thể thực hiện sau khi xác định đúng entry Activity/Application trong APK và kiểm tra tương thích. Bản APK rebuild sẽ cần ký lại; chữ ký mới có thể khiến bản cũ phải gỡ trước khi cài nếu không có keystore gốc.
