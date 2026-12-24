# Plan triển khai tính năng Bảo trì phòng họp

Căn cứ `docs/specs/room-maintenance.md` và `AGENTS.md`.

## Bước 1: Mở rộng CSDL an toàn (`server/db.js`)
- Thêm `CREATE TABLE IF NOT EXISTS room_maintenances (id INTEGER PRIMARY KEY, room_id INTEGER NOT NULL REFERENCES rooms(id), start_date TEXT NOT NULL, end_date TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '', cancelled_at TEXT)`.
- Không chạm vào bảng `rooms`, `bookings` hay dữ liệu đã có trong `server/data.db`.

## Bước 2: Xây dựng API và chặn phía máy chủ (`server/index.js`)
- Viết hàm trợ giúp `findActiveMaintenance(roomId, date)` kiểm tra `cancelled_at IS NULL AND start_date <= ? AND end_date >= ?`.
- Bổ sung các endpoint:
  - `GET /api/maintenances`: liệt kê các đợt bảo trì đang hiệu lực kèm tên phòng.
  - `POST /api/maintenances`: kiểm tra hợp lệ (`roomId`, `startDate`, `endDate`, `startDate <= endDate`), thêm dòng mới, đếm và trả `affectedBookingsCount`.
  - `PATCH /api/maintenances/:id/cancel`: ghi `cancelled_at` (không xóa dòng).
- Cập nhật các endpoint hiện có:
  - `GET /api/rooms`: trả thêm danh sách `maintenances` đang hiệu lực của từng phòng.
  - `GET /api/bookings`: trả thêm trường `maintenance` (nếu ngày đặt rơi vào đợt bảo trì hiệu lực của phòng đó).
  - `POST /api/bookings`: chặn bằng `409` nếu phòng đang bảo trì vào `date`.
  - `PATCH /api/bookings/:id/reschedule`: chặn bằng `409` nếu phòng đang bảo trì vào `existing.date`.

## Bước 3: Cập nhật giao diện (`src/`)
- Tạo `src/Maintenance.jsx`: biểu mẫu tạo đợt bảo trì (phòng, từ ngày, đến ngày, lý do) và danh sách thẻ các đợt bảo trì đang hiệu lực kèm xác nhận hủy.
- Cập nhật `src/main.jsx`: thêm nút điều hướng `"Bảo trì"` và màn hình `Maintenance`.
- Cập nhật `src/Rooms.jsx`: hiển thị nhãn các đợt bảo trì đang hiệu lực trên thẻ phòng (định dạng `Thứ Hai, 14/12`).
- Cập nhật `src/MyBookings.jsx`: hiển thị cảnh báo bảo trì trên thẻ lịch bị ảnh hưởng, vẫn giữ nút `"Đổi giờ"` và `"Hủy lịch"`.
- Cập nhật `src/BookingForm.jsx`: hiển thị rõ thông báo lỗi khi máy chủ chặn đặt vào ngày bảo trì.
- Cập nhật `src/styles.css`: bổ sung kiểu thẻ cảnh báo bảo trì theo đúng bảng màu và quy ước dự án.

## Bước 4: Kiểm chứng trên dữ liệu có sẵn
- Khởi tạo dữ liệu sẵn (3 lịch mẫu ban đầu: `T1` Phòng Sen `2026-12-14`, `T2` Phòng Mai `2026-12-15`, `T3` Phòng Trúc `2026-12-14`).
- Tạo đợt bảo trì cho Phòng Sen từ `2026-12-14` đến `2026-12-16` (bao trùm lịch có sẵn ngày `2026-12-14`).
- Thực hiện đủ 4 phép thử bắt buộc + kiểm tra hủy bảo trì, chạy `npm run build` và `npm run show:bookings`, chụp ảnh màn hình lưu vào `evidence/`, ghi bảng kết quả vào `answers.md` và `ai-log.md`.
