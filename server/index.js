import {createServer} from 'node:http';
import {db} from './db.js';

const send = (response, status, body) => {
  response.writeHead(status, {'content-type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(body));
};

const readJson = async (request) => {
  let raw = '';
  for await (const chunk of request) raw += chunk;
  return JSON.parse(raw);
};

const BOOKING_SELECT = `
  SELECT b.id, b.room_id AS roomId, r.name AS roomName, b.owner, b.title,
         b.date, b.start_time AS startTime, b.end_time AS endTime
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
`;

const MAINTENANCE_SELECT = `
  SELECT m.id, m.room_id AS roomId, r.name AS roomName,
         m.start_date AS startDate, m.end_date AS endDate, m.reason
  FROM room_maintenances m
  JOIN rooms r ON r.id = m.room_id
`;

const isIsoDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

const findActiveMaintenance = (roomId, date) =>
  db
    .prepare(
      `SELECT id, room_id AS roomId, start_date AS startDate, end_date AS endDate, reason
       FROM room_maintenances
       WHERE room_id = ? AND cancelled_at IS NULL AND start_date <= ? AND end_date >= ?
       ORDER BY start_date ASC, id ASC
       LIMIT 1`,
    )
    .get(roomId, date, date) || null;

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  if (request.method === 'GET' && url.pathname === '/api/rooms') {
    const rooms = db.prepare('SELECT * FROM rooms').all();
    const activeMaintenances = db
      .prepare(`${MAINTENANCE_SELECT} WHERE m.cancelled_at IS NULL ORDER BY m.start_date ASC, m.id ASC`)
      .all();
    const enriched = rooms.map((room) => ({
      ...room,
      maintenances: activeMaintenances.filter((m) => m.roomId === room.id),
    }));
    return send(response, 200, enriched);
  }
  if (request.method === 'GET' && url.pathname === '/api/maintenances') {
    const rows = db
      .prepare(`${MAINTENANCE_SELECT} WHERE m.cancelled_at IS NULL ORDER BY m.start_date ASC, m.id ASC`)
      .all();
    return send(response, 200, rows);
  }
  if (request.method === 'POST' && url.pathname === '/api/maintenances') {
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {roomId, startDate, endDate, reason = ''} = body || {};
    const numericRoomId = Number(roomId);
    if (!Number.isInteger(numericRoomId) || !isIsoDate(startDate) || !isIsoDate(endDate) || endDate < startDate) {
      return send(response, 400, {error: 'Thông tin bảo trì chưa hợp lệ'});
    }
    const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(numericRoomId);
    if (!room) {
      return send(response, 404, {error: 'Không tìm thấy phòng'});
    }
    const inserted = db
      .prepare('INSERT INTO room_maintenances (room_id, start_date, end_date, reason) VALUES (?, ?, ?, ?)')
      .run(numericRoomId, startDate, endDate, String(reason).trim());
    const maintenance = db.prepare(`${MAINTENANCE_SELECT} WHERE m.id = ?`).get(Number(inserted.lastInsertRowid));
    const affectedBookingsCount = db
      .prepare(
        'SELECT COUNT(*) AS total FROM bookings WHERE room_id = ? AND cancelled_at IS NULL AND date >= ? AND date <= ?',
      )
      .get(numericRoomId, startDate, endDate).total;
    return send(response, 201, {ok: true, maintenance, affectedBookingsCount});
  }
  const cancelMaintenanceMatch = url.pathname.match(/^\/api\/maintenances\/(\d+)\/cancel$/);
  if (request.method === 'PATCH' && cancelMaintenanceMatch) {
    const id = Number(cancelMaintenanceMatch[1]);
    const result = db
      .prepare('UPDATE room_maintenances SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
      .run(new Date().toISOString(), id);
    if (result.changes === 0) {
      return send(response, 404, {error: 'Không tìm thấy đợt bảo trì'});
    }
    return send(response, 200, {ok: true});
  }
  if (request.method === 'GET' && url.pathname === '/api/bookings') {
    const owner = url.searchParams.get('owner');
    const baseQuery = `${BOOKING_SELECT} WHERE b.cancelled_at IS NULL`;
    const rows = owner
      ? db.prepare(`${baseQuery} AND b.owner = ? ORDER BY b.date ASC, b.start_time ASC`).all(owner)
      : db.prepare(`${baseQuery} ORDER BY b.date ASC, b.start_time ASC`).all();
    const enriched = rows.map((row) => ({
      ...row,
      maintenance: findActiveMaintenance(row.roomId, row.date),
    }));
    return send(response, 200, enriched);
  }
  if (request.method === 'POST' && url.pathname === '/api/bookings') {
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {roomId, owner, title, date, startTime, endTime} = body || {};
    if (!roomId || !owner || !title || !date || !startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const maintenance = findActiveMaintenance(Number(roomId), date);
    if (maintenance) {
      return send(response, 409, {
        error: 'Phòng đang bảo trì trong ngày này, không thể đặt mới',
        maintenance,
      });
    }
    const clash = db
      .prepare('SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND start_time < ? AND end_time > ?')
      .get(roomId, date, endTime, startTime);
    if (clash) return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    db.prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)').run(
      roomId, owner, title, date, startTime, endTime,
    );
    return send(response, 201, {ok: true});
  }
  const cancelMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/cancel$/);
  if (request.method === 'PATCH' && cancelMatch) {
    const id = Number(cancelMatch[1]);
    const result = db
      .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
      .run(new Date().toISOString(), id);
    if (result.changes === 0) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    return send(response, 200, {ok: true});
  }
  const rescheduleMatch = url.pathname.match(/^\/api\/bookings\/(\d+)\/reschedule$/);
  if (request.method === 'PATCH' && rescheduleMatch) {
    const id = Number(rescheduleMatch[1]);
    let body;
    try {
      body = await readJson(request);
    } catch {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const {startTime, endTime} = body || {};
    if (!startTime || !endTime || endTime <= startTime) {
      return send(response, 400, {error: 'Thông tin chưa hợp lệ'});
    }
    const existing = db
      .prepare('SELECT id, room_id, owner, title, date FROM bookings WHERE id = ? AND cancelled_at IS NULL')
      .get(id);
    if (!existing) {
      return send(response, 404, {error: 'Không tìm thấy'});
    }
    const maintenance = findActiveMaintenance(existing.room_id, existing.date);
    if (maintenance) {
      return send(response, 409, {
        error: 'Phòng đang bảo trì trong ngày này, không thể đổi giờ',
        maintenance,
      });
    }
    const clash = db
      .prepare('SELECT id FROM bookings WHERE room_id = ? AND date = ? AND cancelled_at IS NULL AND id != ? AND start_time < ? AND end_time > ?')
      .get(existing.room_id, existing.date, id, endTime, startTime);
    if (clash) {
      return send(response, 409, {error: 'Phòng đã có người đặt trong giờ này'});
    }
    let newId;
    db.exec('BEGIN');
    try {
      const updated = db
        .prepare('UPDATE bookings SET cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL')
        .run(new Date().toISOString(), id);
      if (updated.changes === 0) {
        db.exec('ROLLBACK');
        return send(response, 404, {error: 'Không tìm thấy'});
      }
      const inserted = db
        .prepare('INSERT INTO bookings (room_id, owner, title, date, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)')
        .run(existing.room_id, existing.owner, existing.title, existing.date, startTime, endTime);
      newId = Number(inserted.lastInsertRowid);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const booking = db.prepare(`${BOOKING_SELECT} WHERE b.id = ?`).get(newId);
    return send(response, 200, {ok: true, booking: {...booking, maintenance: null}});
  }
  return send(response, 404, {error: 'Không tìm thấy'});
}).listen(5191, () => console.log('API: http://localhost:5191'));
