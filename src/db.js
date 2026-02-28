const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'cyprus-cargo.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS truckers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    truck_type TEXT NOT NULL,
    capacity_tons REAL NOT NULL,
    base_city TEXT NOT NULL,
    license_plate TEXT NOT NULL,
    available INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cargo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shipper_name TEXT NOT NULL,
    shipper_phone TEXT NOT NULL,
    description TEXT NOT NULL,
    weight_tons REAL NOT NULL,
    pickup_city TEXT NOT NULL,
    delivery_city TEXT NOT NULL,
    pickup_date TEXT NOT NULL,
    truck_type_needed TEXT,
    status TEXT DEFAULT 'open',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cargo_id INTEGER NOT NULL REFERENCES cargo(id),
    trucker_id INTEGER NOT NULL REFERENCES truckers(id),
    status TEXT DEFAULT 'pending',
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

module.exports = db;
