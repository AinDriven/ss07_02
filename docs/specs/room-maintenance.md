# Spec: Bảo trì phòng họp khi đã có lịch đặt

## Vấn đề
Phòng họp thỉnh thoảng cần tạm ngưng để bảo trì vài ngày (sửa điều hòa, máy chiếu, sơn sửa). Trong các ngày bảo trì có thể đã có người đặt lịch trước đó. Hệ thống hiện chưa có cách đánh dấu bảo trì, chưa chặn đặt/đổi giờ vào ngày bảo trì, và chưa có quy tắc xử lý lịch đã tồn tại.

## Phạm vi
- **Làm:**
  - Tạo và hủy đợt bảo trì cho một phòng theo khoảng ngày `[startDate, endDate]` (không làm đăng nhập hay phân quyền).
  - Chặn đặt mới và chặn đổi giờ vào ngày phòng đang bảo trì ngay tại máy chủ.
  - Giữ nguyên toàn bộ lịch đã đặt từ trước trong cơ sở dữ liệu, hiển thị cảnh báo để người đặt biết.
  - Cho phép cơ sở dữ liệu `server/data.db` hiện có tiếp tục hoạt động mà không xóa hay làm mất bất kỳ dòng dữ liệu nào.
- **Không làm:** đăng nhập, phân quyền quản trị, gửi email/thông báo đẩy, tự động chuyển phòng cho lịch bị ảnh hưởng.

## Chốt các câu hỏi nghiệp vụ (Hỏi đáp)
1. **Ngày đầu và ngày cuối có tính không?**
   - **Có.** Khoảng bảo trì là đoạn đóng `[startDate, endDate]`: mọi ngày thỏa `start_date <= date <= end_date` đều tính là đang bảo trì. Bảo trì 1 ngày thì `startDate === endDate`.
2. **Lịch đã có sẵn trong ngày bảo trì thì xử lý thế nào?**
   - **Không xóa và không tự động hủy.** Toàn bộ dòng trong bảng `bookings` giữ nguyên (`cancelled_at` vẫn là `NULL`) để không làm mất dữ liệu hay tự ý hủy lịch của người dùng.
3. **Người đặt biết bằng cách nào?**
   - Trên màn hình **Phòng họp**: thẻ phòng hiện nhãn lịch bảo trì đang hiệu lực (dạng `Thứ Hai, 14/12 – Thứ Tư, 16/12`).
   - Trên màn hình **Lịch của tôi**: thẻ lịch rơi vào ngày bảo trì hiện cảnh báo nổi bật `Phòng đang bảo trì (...)` để người đặt chủ động hủy hoặc đặt phòng khác.
   - Khi thử **Đặt phòng** mới hoặc **Đổi giờ** vào ngày bảo trì: máy chủ trả `409` kèm thông báo rõ ràng.
4. **Hủy đợt bảo trì thì sao?**
   - Không xóa dòng trong bảng `room_maintenances`, chỉ ghi `cancelled_at` (và có hỏi xác nhận trước khi hủy).
   - Sau khi hủy, phòng trở lại hoạt động bình thường: đặt mới và đổi giờ vào các ngày đó hoạt động lại, cảnh báo trên thẻ phòng và thẻ lịch biến mất.

## Hành vi chi tiết
1. **Cơ sở dữ liệu:**
   - Thêm bảng `room_maintenances (id, room_id, start_date, end_date, reason, cancelled_at)` bằng `CREATE TABLE IF NOT EXISTS`. Không sửa/xóa dữ liệu bảng `rooms` và `bookings` đã có.
   - Đợt bảo trì đang hiệu lực là dòng có `cancelled_at IS NULL`.
2. **Tạo đợt bảo trì (`POST /api/maintenances`):**
   - Kiểm tra `roomId` tồn tại, `startDate` và `endDate` đúng định dạng `YYYY-MM-DD`, `startDate <= endDate`. Sai trả `400`.
   - Lưu dòng mới và trả về kèm `affectedBookingsCount` (số lịch hiện có bị ảnh hưởng trong khoảng ngày đó).
3. **Hủy đợt bảo trì (`PATCH /api/maintenances/:id/cancel`):**
   - Ghi `cancelled_at = new Date().toISOString()` cho dòng chưa hủy; không tìm thấy trả `404`.
4. **Chặn ở máy chủ:**
   - `POST /api/bookings`: nếu tồn tại đợt bảo trì hiệu lực của `roomId` thỏa `start_date <= date <= end_date`, trả `409` (`Phòng đang bảo trì trong ngày này, không thể đặt mới`) kèm đối tượng `maintenance`.
   - `PATCH /api/bookings/:id/reschedule`: nếu lịch đang sửa rơi vào ngày bảo trì hiệu lực của phòng đó, trả `409` (`Phòng đang bảo trì trong ngày này, không thể đổi giờ`) kèm đối tượng `maintenance`, không hủy dòng cũ và không tạo dòng mới.
5. **Giao diện (tuân thủ `AGENTS.md`):**
   - Dùng thẻ (không dùng bảng), nút chính màu `#b3121b` bo góc `8px`, ngày hiển thị dạng `Thứ Hai, 14/12`, API và CSDL dùng `YYYY-MM-DD`.
   - Hủy đợt bảo trì phải hỏi xác nhận.

## Tiêu chí nghiệm thu
1. **Đặt mới đúng ngày bảo trì đầu tiên:** Máy chủ trả `409`, giao diện báo phòng đang bảo trì, không thêm dòng nào trong `bookings`.
2. **Đổi giờ một lịch trong ngày bảo trì:** Máy chủ trả `409`, giao diện báo không thể đổi giờ, lịch cũ vẫn giữ nguyên giờ cũ và không bị ghi `cancelled_at`.
3. **Lịch đã có vẫn còn trong dữ liệu:** Trước và sau khi tạo đợt bảo trì, các dòng lịch đã có trong `server/data.db` (`npm run show:bookings`) còn nguyên vẹn, không bị xóa hay ghi `cancelled_at`.
4. **Tải lại trang:** Sau khi tải lại trình duyệt (`F5`), đợt bảo trì, cảnh báo trên thẻ phòng và thẻ lịch vẫn giữ nguyên từ CSDL.
5. **Hủy đợt bảo trì:** Ghi `cancelled_at` cho đợt bảo trì; sau đó đặt mới / đổi giờ vào ngày đó lại hoạt động bình thường.
