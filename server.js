// ===== IMPORTS =====
const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const crypto = require("crypto");
const path = require("path");

const app = express();
const PORT = 3000;

// ===== CONFIG =====
const ADMIN_USER = "admin";
const ADMIN_PASS = "admin123";

// ===== MIDDLEWARE =====
app.use(express.json());
app.use(express.static(path.join(__dirname, "public"))); // serves admin HTML

// ===== DATABASE =====
const db = new sqlite3.Database("./database.db");

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS keys (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE,
      banned INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
});

// ===== SIMPLE SESSION STORE =====
const sessions = {};

// ===== ADMIN AUTH =====
function auth(req, res, next) {
  const token = req.headers.authorization;
  if (!token || !sessions[token]) return res.status(401).json({ error: "UNAUTHORIZED" });
  next();
}

// ===== LOGIN =====
app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: "MISSING_FIELDS" });

  if (username === ADMIN_USER && password === ADMIN_PASS) {
    const token = crypto.randomBytes(24).toString("hex");
    sessions[token] = true;
    return res.json({ token });
  }

  res.status(401).json({ error: "INVALID_LOGIN" });
});

// ===== CREATE KEY =====
app.post("/api/create-key", auth, (req, res) => {
  const newKey = crypto.randomBytes(16).toString("hex");
  db.run("INSERT INTO keys (key) VALUES (?)", [newKey], err => {
    if (err) return res.status(500).json({ error: "DB_ERROR" });
    res.json({ key: newKey });
  });
});

// ===== LIST KEYS =====
app.get("/api/keys", auth, (req, res) => {
  db.all("SELECT * FROM keys", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "DB_ERROR" });
    res.json(rows);
  });
});

// ===== BAN / UNBAN KEY =====
app.post("/api/key-status", auth, (req, res) => {
  const { key, banned } = req.body;
  db.run("UPDATE keys SET banned=? WHERE key=?", [banned ? 1 : 0, key], err => {
    if (err) return res.status(500).json({ error: "DB_ERROR" });
    res.json({ success: true });
  });
});

// ===== VERIFY KEY (LAUNCHER) =====
app.post("/api/verify-key", (req, res) => {
  const { key } = req.body;
  if (!key) return res.json({ valid: false });

  db.get("SELECT * FROM keys WHERE key=?", [key], (err, row) => {
    if (err || !row) return res.json({ valid: false });
    if (row.banned) return res.json({ valid: false });
    res.json({ valid: true });
  });
});

// ===== SERVE ANTICHEAT.EXE =====
app.get("/CONSENT.exe", (req, res) => {
  const filePath = path.join(__dirname, "CONSENT.exe");
  console.log("Serving file from:", filePath); // debug
  res.download(filePath);
});



// ===== START SERVER =====
app.listen(PORT, () => {
  console.log(`✅ Server running on http://localhost:${PORT}`);
});
