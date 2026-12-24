# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | Đọc `AGENTS.md` và mã nguồn `starter-booking-app`, chốt 4 câu hỏi nghiệp vụ (ngày đầu/cuối có tính không, lịch đã có xử lý thế nào, người đặt biết bằng cách nào, hủy đợt bảo trì thì sao), viết spec tại `docs/specs/room-maintenance.md` và kế hoạch tại `docs/plans/room-maintenance-plan.md`. Không làm đăng nhập/phân quyền và không xóa dòng nào trong CSDL. | Đã tạo `docs/specs/room-maintenance.md` và `docs/plans/room-maintenance-plan.md` đầy đủ schema, API, UI và tiêu chí nghiệm thu. | Rà soát từng quy tắc trong đề bài và `AGENTS.md`: xác nhận đoạn đóng `[startDate, endDate]`, chặn ở máy chủ, không xóa dòng, CSDL cũ dùng tiếp được. |
| 2 | Triển khai tính năng Bảo trì phòng đúng theo `docs/plans/room-maintenance-plan.md`: thêm bảng `room_maintenances` bằng `CREATE TABLE IF NOT EXISTS`, thêm API tạo/xem/hủy bảo trì, chặn đặt mới và đổi giờ ở máy chủ (`409`), cập nhật giao diện `Rooms`, `MyBookings`, `BookingForm`, `Maintenance`. | Sửa `server/db.js`, `server/index.js`, `src/main.jsx`, `src/Rooms.jsx`, `src/MyBookings.jsx`, `src/BookingForm.jsx`, `src/styles.css` và tạo `src/Maintenance.jsx`. | Chạy `npm run build`, chạy 4 phép thử bắt buộc trên dữ liệu đã có sẵn 3 lịch, kiểm tra bảng `bookings` bằng `npm run show:bookings`, tải lại trang và chụp ảnh màn hình vào `evidence/`. |

## 2. Quyết định đã chốt

| Tình huống | Bạn chọn | Lý do |
|---|---|---|
| Ngày đầu và ngày cuối của đợt bảo trì | Tính cả hai đầu (`start_date <= date <= end_date`). | Khớp cách hiểu tự nhiên của người dùng khi chọn "Từ ngày ... Đến ngày ...". |
| Lịch đã tồn tại trong ngày bảo trì | Giữ nguyên dòng trong `bookings` (`cancelled_at = NULL`), gắn cảnh báo trên **Lịch của tôi** và **Phòng họp**. | Đảm bảo quy tắc không xóa dòng nào và không tự ý hủy lịch của người khác. |
| Chặn thao tác trong ngày bảo trì | Chặn cả `POST /api/bookings` và `PATCH /api/bookings/:id/reschedule` ở máy chủ với mã `409`. | Ngăn dữ liệu sai kể cả khi gọi API trực tiếp, không phụ thuộc UI. |
| Hủy đợt bảo trì | Hỏi xác nhận rồi ghi `cancelled_at` trên bảng `room_maintenances` (không `DELETE`). | Tuân thủ quy tắc không xóa dòng nào; phòng mở lại bình thường ngay sau khi hủy. |

## 3. Một chỗ agent làm lệch, làm thiếu hoặc tự đoán

- Lệch gì: Không có chỗ lệch so với spec sau khi đối chiếu; đã kiểm tra kỹ khả năng lỗi thường gặp là bỏ quên kiểm tra bảo trì ở `PATCH /api/bookings/:id/reschedule` hoặc vô tình `DELETE` khi hủy đợt bảo trì.
- Phát hiện bằng cách nào: Rà soát trực tiếp mã `server/index.js` và chạy đủ 4 phép thử bắt buộc (đặt ngày đầu & ngày cuối bảo trì, đổi giờ lịch `id=1` trong ngày bảo trì, chạy `npm run show:bookings`, tải lại trình duyệt).
- Đã xử lý và kiểm lại ra sao: Cả đặt mới và đổi giờ đều trả `409` từ máy chủ; `npm run show:bookings` giữ nguyên 3 dòng dữ liệu gốc với `cancelled_at = null`; sau khi tải lại trang mọi thông tin bảo trì và cảnh báo đều còn nguyên.
