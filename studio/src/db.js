import { DatabaseSync } from 'node:sqlite';

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT,
      password_hash TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      credits INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ledger (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      delta INTEGER NOT NULL,
      reason TEXT NOT NULL,
      generation_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS generations (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,            -- video | image
      mode TEXT NOT NULL,            -- text | image
      model_key TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      provider TEXT NOT NULL,        -- fal | demo
      prompt TEXT NOT NULL,          -- what the user typed
      full_prompt TEXT NOT NULL,     -- with motion/style appended
      params TEXT NOT NULL,          -- JSON of form fields
      source_file TEXT,              -- uploaded input image
      status TEXT NOT NULL,          -- queued | running | completed | failed
      request_id TEXT,
      status_url TEXT,
      response_url TEXT,
      cost INTEGER NOT NULL,
      outputs TEXT NOT NULL DEFAULT '[]',
      error TEXT,
      favorite INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS generations_user ON generations(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS generations_pending ON generations(status);
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  // Additive migrations for databases created by earlier versions.
  const cols = db.prepare('PRAGMA table_info(generations)').all().map((c) => c.name);
  if (!cols.includes('end_file')) db.exec('ALTER TABLE generations ADD COLUMN end_file TEXT'); // last frame for first+last-frame video
  return db;
}

export function getSetting(db, key, fallback) {
  return db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value ?? fallback;
}

export function setSetting(db, key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Atomically take credits; returns false if the balance is too low. */
export function chargeCredits(db, userId, amount, reason, generationId = null) {
  const r = db.prepare('UPDATE users SET credits = credits - ? WHERE id = ? AND credits >= ?').run(amount, userId, amount);
  if (r.changes !== 1) return false;
  db.prepare('INSERT INTO ledger (user_id, delta, reason, generation_id) VALUES (?, ?, ?, ?)').run(userId, -amount, reason, generationId);
  return true;
}

export function addCredits(db, userId, amount, reason, generationId = null) {
  db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(amount, userId);
  db.prepare('INSERT INTO ledger (user_id, delta, reason, generation_id) VALUES (?, ?, ?, ?)').run(userId, amount, reason, generationId);
}
