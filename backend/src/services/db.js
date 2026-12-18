import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_PATH = path.resolve(__dirname, '../data/targetLinksStore.json');

let pool = null;
let initializedPromise = null;

export function isPostgresConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function normalizeDatabaseUrl(rawUrl) {
  const connString = String(rawUrl || '').trim();
  try {
    const parsed = new URL(connString);
    // Heal accidental trailing-s truncation ("/postgre" -> "/postgres") or missing Supabase DB path
    if (parsed.pathname === '/postgre' || (/supabase\.(co|com)$/i.test(parsed.hostname) && (parsed.pathname === '' || parsed.pathname === '/'))) {
      parsed.pathname = '/postgres';
      return parsed.toString();
    }
  } catch {
    if (/\/postgre(\?.*)?$/i.test(connString)) {
      return connString.replace(/\/postgre(\?.*)?$/i, '/postgres$1');
    }
  }
  return connString;
}

function getPool() {
  if (!isPostgresConfigured()) return null;
  if (!pool) {
    const connString = normalizeDatabaseUrl(process.env.DATABASE_URL);
    const isLocalDb = /localhost|127\.0\.0\.1/i.test(connString);
    pool = new Pool({
      connectionString: connString,
      ssl: isLocalDb ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000
    });
    // Prevent idle Supabase/Postgres pooler disconnects from crashing the Node process (502 Bad Gateway)
    pool.on('error', (err) => {
      console.error('[DB Pool] Idle client error (non-fatal):', err.message);
    });
  }
  return pool;
}

function loadJsonStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) return [];
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveJsonStore(sessions) {
  fs.mkdirSync(path.dirname(STORE_PATH), { recursive: true });
  fs.writeFileSync(STORE_PATH, JSON.stringify(sessions, null, 2), 'utf8');
}

function mapDbRowToSession(row) {
  return {
    id: row.id,
    token: row.token,
    label: row.label,
    createdBy: row.created_by,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    expiresAt: row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at),
    status: row.status,
    submissions: Array.isArray(row.submissions) ? row.submissions : []
  };
}

async function ensureSchemaAndSeed() {
  const db = getPool();
  if (!db) return null;
  if (!initializedPromise) {
    initializedPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS target_link_sessions (
          id TEXT PRIMARY KEY,
          token TEXT UNIQUE NOT NULL,
          label TEXT NOT NULL,
          created_by TEXT NOT NULL DEFAULT 'admin',
          created_at TIMESTAMPTZ NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          submissions JSONB NOT NULL DEFAULT '[]'::jsonb
        );
        CREATE INDEX IF NOT EXISTS idx_target_link_sessions_token ON target_link_sessions (token);
      `);

      // Preserve any existing local JSON sessions on initial cloud DB bootstrap
      const existingCountRes = await db.query('SELECT COUNT(*)::int AS cnt FROM target_link_sessions');
      if ((existingCountRes.rows[0]?.cnt || 0) === 0) {
        const localSessions = loadJsonStore();
        for (const s of localSessions) {
          await db.query(
            `INSERT INTO target_link_sessions (id, token, label, created_by, created_at, expires_at, status, submissions)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
             ON CONFLICT (id) DO NOTHING`,
            [
              s.id,
              s.token,
              s.label || 'Device Diagnostics Session',
              s.createdBy || 'admin',
              s.createdAt || new Date().toISOString(),
              s.expiresAt || new Date(Date.now() + 86400000).toISOString(),
              s.status || 'pending',
              JSON.stringify(Array.isArray(s.submissions) ? s.submissions : [])
            ]
          );
        }
      }
      return true;
    })().catch((err) => {
      initializedPromise = null;
      throw err;
    });
  }
  await initializedPromise;
  return db;
}

export async function dbListSessions() {
  const db = await ensureSchemaAndSeed();
  if (!db) return loadJsonStore();
  const res = await db.query(
    'SELECT id, token, label, created_by, created_at, expires_at, status, submissions FROM target_link_sessions ORDER BY created_at DESC'
  );
  return res.rows.map(mapDbRowToSession);
}

export async function dbInsertSession(session) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const sessions = loadJsonStore();
    sessions.unshift(session);
    saveJsonStore(sessions);
    return session;
  }
  const res = await db.query(
    `INSERT INTO target_link_sessions (id, token, label, created_by, created_at, expires_at, status, submissions)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
     RETURNING id, token, label, created_by, created_at, expires_at, status, submissions`,
    [
      session.id,
      session.token,
      session.label,
      session.createdBy,
      session.createdAt,
      session.expiresAt,
      session.status,
      JSON.stringify(session.submissions || [])
    ]
  );
  return mapDbRowToSession(res.rows[0]);
}

export async function dbGetSessionById(id) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    return loadJsonStore().find((s) => s.id === id) || null;
  }
  const res = await db.query(
    'SELECT id, token, label, created_by, created_at, expires_at, status, submissions FROM target_link_sessions WHERE id = $1 LIMIT 1',
    [id]
  );
  return res.rows[0] ? mapDbRowToSession(res.rows[0]) : null;
}

export async function dbGetSessionByToken(token) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    return loadJsonStore().find((s) => s.token === token) || null;
  }
  const res = await db.query(
    'SELECT id, token, label, created_by, created_at, expires_at, status, submissions FROM target_link_sessions WHERE token = $1 LIMIT 1',
    [token]
  );
  return res.rows[0] ? mapDbRowToSession(res.rows[0]) : null;
}

export async function dbUpdateSession(token, updater) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const sessions = loadJsonStore();
    const idx = sessions.findIndex((s) => s.token === token);
    if (idx === -1) return null;
    const updated = updater({ ...sessions[idx], submissions: [...(sessions[idx].submissions || [])] });
    sessions[idx] = updated;
    saveJsonStore(sessions);
    return updated;
  }
  const existing = await dbGetSessionByToken(token);
  if (!existing) return null;
  const updated = updater({ ...existing, submissions: [...(existing.submissions || [])] });
  const res = await db.query(
    `UPDATE target_link_sessions
     SET status = $2, submissions = $3::jsonb
     WHERE token = $1
     RETURNING id, token, label, created_by, created_at, expires_at, status, submissions`,
    [token, updated.status, JSON.stringify(updated.submissions || [])]
  );
  return res.rows[0] ? mapDbRowToSession(res.rows[0]) : null;
}

export async function dbDeleteSession(id) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const sessions = loadJsonStore();
    const next = sessions.filter((s) => s.id !== id);
    if (next.length === sessions.length) return false;
    saveJsonStore(next);
    return true;
  }
  const res = await db.query('DELETE FROM target_link_sessions WHERE id = $1', [id]);
  return res.rowCount > 0;
}

export async function checkDatabaseHealth() {
  if (!isPostgresConfigured()) {
    return { engine: 'local-json', connected: true };
  }
  try {
    const db = await ensureSchemaAndSeed();
    await db.query('SELECT 1');
    return { engine: 'postgresql', connected: true };
  } catch (err) {
    return { engine: 'postgresql', connected: false, error: err.message };
  }
}
