const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "keys.json");

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

if (!ADMIN_TOKEN) {
  console.error("Missing ADMIN_TOKEN environment variable.");
  process.exit(1);
}
fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify({ keys: [] }, null, 2));

function readDb() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, "utf8")); }
  catch { return { keys: [] }; }
}
function writeDb(db) {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, DB_FILE);
}
function hashKey(key) {
  return crypto.createHash("sha256").update(key.trim()).digest("hex");
}
function adminOnly(req, res, next) {
  const token = req.get("authorization") || "";
  if (token !== `Bearer ${ADMIN_TOKEN}`) return res.status(401).json({ ok:false, error:"UNAUTHORIZED" });
  next();
}
function makeKey() {
  return "CDVIP-" + crypto.randomBytes(12).toString("hex").toUpperCase();
}

app.get("/api/health", (_req, res) => res.json({ ok:true, service:"CDVIP", time:new Date().toISOString() }));

// App activation: send { key, deviceId }. The raw key is never stored.
app.post("/api/activate", (req, res) => {
  const key = String(req.body?.key || "").trim();
  const deviceId = String(req.body?.deviceId || "").trim().slice(0, 128);
  if (!key || !deviceId) return res.status(400).json({ ok:false, error:"MISSING_KEY_OR_DEVICE" });

  const db = readDb();
  const item = db.keys.find(x => x.hash === hashKey(key));
  if (!item || item.revoked) return res.status(403).json({ ok:false, error:"INVALID_OR_REVOKED_KEY" });
  if (item.expiresAt && Date.now() > Date.parse(item.expiresAt))
    return res.status(403).json({ ok:false, error:"KEY_EXPIRED" });
  if (item.deviceId && item.deviceId !== deviceId)
    return res.status(403).json({ ok:false, error:"DEVICE_LIMIT" });

  if (!item.deviceId) item.deviceId = deviceId;
  item.lastActivatedAt = new Date().toISOString();
  writeDb(db);
  return res.json({ ok:true, service:"CDVIP", expiresAt:item.expiresAt || null });
});

// Admin: create key. Body: { expiresInDays: 30 } or omit for no expiry.
app.post("/api/admin/keys", adminOnly, (req, res) => {
  const days = req.body?.expiresInDays == null ? null : Number(req.body.expiresInDays);
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650))
    return res.status(400).json({ ok:false, error:"INVALID_EXPIRY_DAYS" });

  const key = makeKey();
  const expiresAt = days === null ? null : new Date(Date.now() + days * 86400000).toISOString();
  const db = readDb();
  db.keys.push({ hash:hashKey(key), createdAt:new Date().toISOString(), expiresAt, revoked:false, deviceId:null, lastActivatedAt:null });
  writeDb(db);
  res.status(201).json({ ok:true, key, expiresAt });
});

app.get("/api/admin/keys", adminOnly, (_req, res) => {
  const db = readDb();
  res.json({ ok:true, keys:db.keys.map((x, i) => ({
    id:i+1, createdAt:x.createdAt, expiresAt:x.expiresAt,
    revoked:x.revoked, activated:!!x.deviceId, lastActivatedAt:x.lastActivatedAt
  })) });
});

app.post("/api/admin/keys/:id/revoke", adminOnly, (req, res) => {
  const db = readDb();
  const item = db.keys[Number(req.params.id) - 1];
  if (!item) return res.status(404).json({ ok:false, error:"KEY_NOT_FOUND" });
  item.revoked = true;
  writeDb(db);
  res.json({ ok:true });
});

app.post("/api/admin/keys/:id/unrevoke", adminOnly, (req, res) => {
  const db = readDb();
  const item = db.keys[Number(req.params.id) - 1];
  if (!item) return res.status(404).json({ ok:false, error:"KEY_NOT_FOUND" });
  item.revoked = false;
  writeDb(db);
  res.json({ ok:true });
});

app.listen(PORT, () => console.log(`CDVIP key server listening on ${PORT}`));
