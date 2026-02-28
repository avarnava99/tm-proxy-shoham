const express = require('express');
const db = require('./db');
const { CITIES, TRUCK_TYPES, getDistance } = require('./cyprus');

const router = express.Router();

// --- Reference data ---
router.get('/api/cities', (_req, res) => res.json(CITIES));
router.get('/api/truck-types', (_req, res) => res.json(TRUCK_TYPES));

// --- Truckers ---
router.get('/api/truckers', (_req, res) => {
  const rows = db.prepare('SELECT * FROM truckers ORDER BY created_at DESC').all();
  res.json(rows);
});

router.post('/api/truckers', (req, res) => {
  const { name, phone, truck_type, capacity_tons, base_city, license_plate } = req.body;
  if (!name || !phone || !truck_type || !capacity_tons || !base_city || !license_plate) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  const result = db.prepare(
    'INSERT INTO truckers (name, phone, truck_type, capacity_tons, base_city, license_plate) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(name, phone, truck_type, capacity_tons, base_city, license_plate);
  res.status(201).json({ id: result.lastInsertRowid });
});

router.patch('/api/truckers/:id/availability', (req, res) => {
  const { available } = req.body;
  db.prepare('UPDATE truckers SET available = ? WHERE id = ?').run(available ? 1 : 0, req.params.id);
  res.json({ ok: true });
});

router.delete('/api/truckers/:id', (req, res) => {
  db.prepare('DELETE FROM truckers WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Cargo ---
router.get('/api/cargo', (_req, res) => {
  const rows = db.prepare('SELECT * FROM cargo ORDER BY created_at DESC').all();
  res.json(rows);
});

router.post('/api/cargo', (req, res) => {
  const { shipper_name, shipper_phone, description, weight_tons, pickup_city, delivery_city, pickup_date, truck_type_needed } = req.body;
  if (!shipper_name || !shipper_phone || !description || !weight_tons || !pickup_city || !delivery_city || !pickup_date) {
    return res.status(400).json({ error: 'All fields are required' });
  }
  const result = db.prepare(
    'INSERT INTO cargo (shipper_name, shipper_phone, description, weight_tons, pickup_city, delivery_city, pickup_date, truck_type_needed) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(shipper_name, shipper_phone, description, weight_tons, pickup_city, delivery_city, pickup_date, truck_type_needed || null);
  res.status(201).json({ id: result.lastInsertRowid });
});

router.patch('/api/cargo/:id/status', (req, res) => {
  const { status } = req.body;
  db.prepare('UPDATE cargo SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});

router.delete('/api/cargo/:id', (req, res) => {
  db.prepare('DELETE FROM cargo WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// --- Matching ---
router.get('/api/cargo/:id/matches', (req, res) => {
  const cargo = db.prepare('SELECT * FROM cargo WHERE id = ?').get(req.params.id);
  if (!cargo) return res.status(404).json({ error: 'Cargo not found' });

  // Find available truckers that can handle this cargo
  let query = 'SELECT * FROM truckers WHERE available = 1 AND capacity_tons >= ?';
  const params = [cargo.weight_tons];

  if (cargo.truck_type_needed) {
    query += ' AND truck_type = ?';
    params.push(cargo.truck_type_needed);
  }

  const truckers = db.prepare(query).all(...params);

  // Score and sort by proximity to pickup city
  const scored = truckers.map(t => {
    const dist = getDistance(t.base_city, cargo.pickup_city);
    return { ...t, distance_km: dist, score: dist !== null ? 100 - dist : 50 };
  });
  scored.sort((a, b) => b.score - a.score);

  res.json(scored);
});

router.post('/api/matches', (req, res) => {
  const { cargo_id, trucker_id } = req.body;
  if (!cargo_id || !trucker_id) {
    return res.status(400).json({ error: 'cargo_id and trucker_id are required' });
  }
  const result = db.prepare(
    'INSERT INTO matches (cargo_id, trucker_id, status) VALUES (?, ?, ?)'
  ).run(cargo_id, trucker_id, 'accepted');

  db.prepare("UPDATE cargo SET status = 'matched' WHERE id = ?").run(cargo_id);
  db.prepare('UPDATE truckers SET available = 0 WHERE id = ?').run(trucker_id);

  res.status(201).json({ id: result.lastInsertRowid });
});

router.get('/api/matches', (_req, res) => {
  const rows = db.prepare(`
    SELECT m.*, c.description AS cargo_desc, c.pickup_city, c.delivery_city, c.pickup_date,
           t.name AS trucker_name, t.phone AS trucker_phone, t.truck_type, t.license_plate
    FROM matches m
    JOIN cargo c ON m.cargo_id = c.id
    JOIN truckers t ON m.trucker_id = t.id
    ORDER BY m.created_at DESC
  `).all();
  res.json(rows);
});

// --- Dashboard stats ---
router.get('/api/stats', (_req, res) => {
  const truckers = db.prepare('SELECT COUNT(*) AS c FROM truckers').get().c;
  const available = db.prepare('SELECT COUNT(*) AS c FROM truckers WHERE available = 1').get().c;
  const openCargo = db.prepare("SELECT COUNT(*) AS c FROM cargo WHERE status = 'open'").get().c;
  const matched = db.prepare("SELECT COUNT(*) AS c FROM cargo WHERE status = 'matched'").get().c;
  res.json({ truckers, available_truckers: available, open_cargo: openCargo, matched_cargo: matched });
});

module.exports = router;
