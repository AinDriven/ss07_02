# Bài 15: Bảo trì phòng khi đã có lịch đặt

## 1. Hỏi đáp chốt quy tắc nghiệp vụ

| Câu hỏi | Quyết định đã chốt | Lý do |
|---|---|---|
| Ngày đầu và ngày cuối có tính không? | **Có** (đoạn đóng `[startDate, endDate]`: `start_date <= date <= end_date`). Bảo trì 1 ngày thì `startDate === endDate`. | Tránh hiểu nhầm ranh giới ngày khi lập lịch bảo trì nhiều ngày. |
| Lịch đã có trong ngày bảo trì thì sao? | **Không xóa, không tự động hủy.** Giữ nguyên dòng trong `bookings` (`cancelled_at` vẫn là `NULL`). | Bảo toàn 100% dữ liệu hiện có, không tự ý hủy lịch của người đặt. |
| Người đặt biết bằng cách nào? | Hiện nhãn bảo trì trên thẻ phòng (**Phòng họp**), hiện cảnh báo nổi bật ngay trên thẻ lịch bị ảnh hưởng (**Lịch của tôi**), và máy chủ trả lỗi `409` kèm khoảng ngày bảo trì khi đặt mới hoặc đổi giờ. | Người đặt nhìn thấy cảnh báo trực tiếp ở mọi điểm chạm mà không cần hệ thống đăng nhập/email. |
| Hủy đợt bảo trì thì sao? | Hỏi xác nhận rồi ghi `cancelled_at` trên bảng `room_maintenances` (không xóa dòng). Ngay sau đó phòng mở lại bình thường cho đặt mới/đổi giờ và cảnh báo tự mất. | Tuân thủ quy tắc không xóa dòng nào và khôi phục trạng thái đặt phòng ngay lập tức. |

## 2. Bảng chứng minh 4 phép thử bắt buộc

> Dữ liệu ban đầu trong `server/data.db` có 3 lịch sẵn (`id=1`: Nam – Phòng Sen – `2026-12-14` `09:00–10:00`, `id=2`: Nam – Phòng Mai – `2026-12-15` `14:00–15:30`, `id=3`: Hà – Phòng Trúc – `2026-12-14` `13:30–14:30`). Tạo đợt bảo trì cho **Phòng Sen** từ `2026-12-14` đến `2026-12-16` (lý do: `Bảo trì điều hòa`), bao trùm lịch `id=1`.

| Phép thử | Trước | Sau | Đạt? |
|---|---|---|---|
| Đặt mới đúng ngày bảo trì đầu tiên | Phòng Sen có đợt bảo trì `2026-12-14` – `2026-12-16`; bảng `bookings` có 3 dòng. Gửi yêu cầu đặt Phòng Sen ngày `2026-12-14` (`11:00–12:00`). | Máy chủ chặn với mã `409` (`Phòng đang bảo trì trong ngày này, không thể đặt mới`); giao diện hiện lỗi màu đỏ kèm khoảng ngày `Thứ Hai, 14/12 – Thứ Tư, 16/12`; bảng `bookings` vẫn đúng 3 dòng (cả ngày cuối `2026-12-16` cũng bị chặn `409`). | Đạt |
| Đổi giờ một lịch trong ngày bảo trì | Lịch `id=1` (`Họp nhóm tuần`, Phòng Sen, `2026-12-14`, `09:00–10:00`, `cancelled_at = null`). Mở **Lịch của tôi**, bấm **Đổi giờ** sang `10:30–11:30` và bấm **Lưu giờ**. | Máy chủ chặn với mã `409` (`Phòng đang bảo trì trong ngày này, không thể đổi giờ`); giao diện hiện lỗi ngay trong form sửa; dòng `id=1` vẫn giữ giờ `09:00–10:00`, `cancelled_at` vẫn là `null`, không sinh thêm dòng mới. | Đạt |
| Lịch đã có vẫn còn trong dữ liệu | Trước khi tạo bảo trì, `npm run show:bookings` in 3 dòng (`id=1, 2, 3`) đều có `cancelled_at = null`. | Sau khi tạo bảo trì và chạy các phép thử chặn, `npm run show:bookings` vẫn in nguyên vẹn đủ 3 dòng (`id=1, 2, 3`) với `cancelled_at = null`; trên **Lịch của tôi**, lịch `id=1` vẫn hiện kèm cảnh báo bảo trì. | Đạt |
| Tải lại trang | Đợt bảo trì Phòng Sen (`2026-12-14` – `2026-12-16`) đã lưu trong SQLite `room_maintenances`. | Sau khi tải lại trang (`Reload`), màn hình **Bảo trì** vẫn hiện thẻ đợt bảo trì, **Phòng họp** vẫn hiện nhãn bảo trì trên Phòng Sen, và **Lịch của tôi** vẫn hiện lịch `id=1` kèm cảnh báo bảo trì. | Đạt |

## 3. Tài liệu & bằng chứng đi kèm
- Spec: `docs/specs/room-maintenance.md`
- Plan: `docs/plans/room-maintenance-plan.md`
- Nhật ký giao việc: `ai-log.md`
- Ảnh chụp màn hình kiểm chứng: `evidence/` (`01-rooms-maintenance-badge.png`, `02-book-on-maintenance-day-blocked.png`, `03-reschedule-during-maintenance-blocked.png`, `04-maintenance-list-after-reload.png`).
