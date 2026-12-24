import {useEffect, useState} from 'react';

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

function formatDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const weekday = WEEKDAYS[date.getDay()];
  const dd = String(day).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  return `${weekday}, ${dd}/${mm}`;
}

export default function Maintenance() {
  const [rooms, setRooms] = useState([]);
  const [maintenances, setMaintenances] = useState([]);
  const [form, setForm] = useState({roomId: '1', startDate: '2026-12-14', endDate: '2026-12-16', reason: ''});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmingId, setConfirmingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    const [roomsRes, maintRes] = await Promise.all([fetch('/api/rooms'), fetch('/api/maintenances')]);
    setRooms(await roomsRes.json());
    setMaintenances(await maintRes.json());
  };

  useEffect(() => {
    loadData().catch(() => setError('Không tải được danh sách bảo trì'));
  }, []);

  const field = (name) => ({
    value: form[name],
    onChange: (event) => setForm({...form, [name]: event.target.value}),
  });

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage('');
    setError('');
    try {
      const response = await fetch('/api/maintenances', {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || 'Không thể tạo đợt bảo trì');
      } else {
        const affectedNote =
          result.affectedBookingsCount > 0
            ? ` (có ${result.affectedBookingsCount} lịch đã đặt trong khoảng này — dữ liệu được giữ nguyên và đã gắn cảnh báo)`
            : '';
        setMessage(`Đã lập lịch bảo trì${affectedNote}.`);
        setForm({...form, reason: ''});
        await loadData();
      }
    } catch {
      setError('Không kết nối được máy chủ');
    } finally {
      setSubmitting(false);
    }
  };

  const cancelMaintenance = async (id) => {
    setError('');
    try {
      const response = await fetch(`/api/maintenances/${id}/cancel`, {method: 'PATCH'});
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || 'Không thể hủy đợt bảo trì');
      }
      setMaintenances((prev) => prev.filter((item) => item.id !== id));
      setConfirmingId(null);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="maintenance-section">
      <form onSubmit={submit}>
        <label>
          Phòng
          <select {...field('roomId')}>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Từ ngày (tính cả ngày này)
          <input type="date" {...field('startDate')} />
        </label>
        <label>
          Đến ngày (tính cả ngày này)
          <input type="date" {...field('endDate')} />
        </label>
        <label>
          Lý do bảo trì
          <input placeholder="Ví dụ: Bảo trì điều hòa" {...field('reason')} />
        </label>
        <button type="submit" disabled={submitting}>
          Tạo đợt bảo trì
        </button>
        {message && <p className="form-message">{message}</p>}
        {error && <p className="error-text">{error}</p>}
      </form>

      <h2 className="section-heading">Các đợt bảo trì đang hiệu lực</h2>
      {maintenances.length === 0 ? (
        <div className="empty-state">
          <p>Hiện chưa có đợt bảo trì nào.</p>
        </div>
      ) : (
        <div className="booking-list">
          {maintenances.map((item) => (
            <article key={item.id} className="booking-card">
              <div className="booking-card-main">
                <div className="booking-info">
                  <h3 className="booking-title">{item.roomName}</h3>
                  <p className="booking-time">
                    {formatDate(item.startDate)} – {formatDate(item.endDate)}
                  </p>
                  {item.reason && <p className="booking-room">Lý do: {item.reason}</p>}
                </div>
                <div className="booking-actions">
                  {confirmingId === item.id ? (
                    <>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => cancelMaintenance(item.id)}
                      >
                        Chắc chắn hủy
                      </button>
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => setConfirmingId(null)}
                      >
                        Giữ lại
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setConfirmingId(item.id)}
                    >
                      Hủy bảo trì
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
