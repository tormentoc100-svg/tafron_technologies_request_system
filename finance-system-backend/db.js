const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'finance_system.db');
const db = new sqlite3.Database(dbPath);

// Initialize tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT,
    email TEXT UNIQUE,
    password TEXT,
    role TEXT,
    created_by INTEGER,
    created_via_admin_panel INTEGER DEFAULT 0
  )`);

  // Backward-compatible migration for existing databases.
  db.run("ALTER TABLE users ADD COLUMN created_by INTEGER", (err) => {
    if (err && !String(err.message || "").includes("duplicate column name")) {
      console.error("Failed adding created_by column:", err.message);
    }
  });

  db.run("ALTER TABLE users ADD COLUMN created_via_admin_panel INTEGER DEFAULT 0", (err) => {
    if (err && !String(err.message || "").includes("duplicate column name")) {
      console.error("Failed adding created_via_admin_panel column:", err.message);
    }
  });

  db.run("UPDATE users SET created_via_admin_panel = 0 WHERE created_via_admin_panel IS NULL");

  db.run(`CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_number INTEGER,
    user_id INTEGER,
    company TEXT,
    type TEXT,
    amount REAL,
    purpose TEXT,
    vehicle TEXT,
    fuel_type TEXT,
    quantity REAL,
    status TEXT,
    date TEXT,
    requested_by TEXT,
    advanced REAL,
    change REAL,
    account TEXT,
    items TEXT,
    approved_by TEXT,
    authorized_by TEXT,
    logo_path TEXT,
    ceo_approved INTEGER DEFAULT 0,
    manager_approved INTEGER DEFAULT 0,
    accountant_approved INTEGER DEFAULT 0,
    admin_approved INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS request_counter (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    next_value INTEGER NOT NULL DEFAULT 1
  )`);

  db.run("INSERT OR IGNORE INTO request_counter (id, next_value) VALUES (1, 1)");

  db.run("ALTER TABLE requests ADD COLUMN request_number INTEGER", (err) => {
    if (err && !String(err.message || "").includes("duplicate column name")) {
      console.error("Failed adding request_number column:", err.message);
    }
  });

  // Backward-compatible migration for approval columns
  ["ceo_approved", "manager_approved", "accountant_approved", "admin_approved"].forEach((col) => {
    db.run(`ALTER TABLE requests ADD COLUMN ${col} INTEGER DEFAULT 0`, (err) => {
      if (err && !String(err.message || "").includes("duplicate column name")) {
        console.error(`Failed adding ${col} column:`, err.message);
      }
    });
  });
});

module.exports = db;
