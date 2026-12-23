import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const STORE_PATH = path.resolve(__dirname, '../data/targetLinksStore.json');
const IRAQ_CTI_STORE_PATH = path.resolve(__dirname, '../data/iraqCtiStore.json');
const OMEGA_STORE_PATH = path.resolve(__dirname, '../data/omegaStore.json');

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

export function getSharedPool() {
  return getPool();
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

function loadIraqCtiJsonStore() {
  try {
    if (!fs.existsSync(IRAQ_CTI_STORE_PATH)) {
      return { records: [], syncStates: {} };
    }
    const raw = fs.readFileSync(IRAQ_CTI_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      records: Array.isArray(parsed?.records) ? parsed.records : [],
      syncStates: parsed?.syncStates && typeof parsed.syncStates === 'object' ? parsed.syncStates : {}
    };
  } catch {
    return { records: [], syncStates: {} };
  }
}

function saveIraqCtiJsonStore(store) {
  fs.mkdirSync(path.dirname(IRAQ_CTI_STORE_PATH), { recursive: true });
  fs.writeFileSync(IRAQ_CTI_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function mapIraqCtiRow(row) {
  return {
    id: row.id,
    dedupeKey: row.dedupe_key,
    source: row.source,
    sourceKey: row.source_key,
    classification: row.classification,
    attributionScope: row.attribution_scope,
    threatType: row.threat_type,
    indicatorType: row.indicator_type,
    indicatorValue: row.indicator_value,
    title: row.title,
    summary: row.summary,
    governorate: row.governorate || null,
    governorateEvidence: row.governorate_evidence || null,
    confidenceScore: Number(row.confidence_score || 0),
    confidenceLabel: row.confidence_label || 'Medium',
    observedAt: row.observed_at instanceof Date ? row.observed_at.toISOString() : String(row.observed_at),
    ingestedAt: row.ingested_at instanceof Date ? row.ingested_at.toISOString() : String(row.ingested_at),
    referenceUrl: row.reference_url || null
  };
}

function mapIraqSyncRow(row) {
  return {
    sourceKey: row.source_key,
    sourceName: row.source_name,
    status: row.status,
    recordsCount: Number(row.records_count || 0),
    lastSyncedAt: row.last_synced_at
      ? row.last_synced_at instanceof Date
        ? row.last_synced_at.toISOString()
        : String(row.last_synced_at)
      : null,
    errorMessage: row.error_message || null
  };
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
    options: row.options && typeof row.options === 'object' ? row.options : {},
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
          options JSONB NOT NULL DEFAULT '{}'::jsonb,
          submissions JSONB NOT NULL DEFAULT '[]'::jsonb
        );
        ALTER TABLE target_link_sessions
        ADD COLUMN IF NOT EXISTS options JSONB NOT NULL DEFAULT '{}'::jsonb;
        CREATE INDEX IF NOT EXISTS idx_target_link_sessions_token ON target_link_sessions (token);

        CREATE TABLE IF NOT EXISTS iraq_cti_records (
          id TEXT PRIMARY KEY,
          dedupe_key TEXT UNIQUE NOT NULL,
          source TEXT NOT NULL,
          source_key TEXT NOT NULL,
          classification TEXT NOT NULL,
          attribution_scope TEXT NOT NULL,
          threat_type TEXT NOT NULL,
          indicator_type TEXT NOT NULL,
          indicator_value TEXT NOT NULL,
          title TEXT NOT NULL,
          summary TEXT NOT NULL,
          governorate TEXT,
          governorate_evidence TEXT,
          confidence_score INT NOT NULL DEFAULT 50,
          confidence_label TEXT NOT NULL DEFAULT 'Medium',
          observed_at TIMESTAMPTZ NOT NULL,
          ingested_at TIMESTAMPTZ NOT NULL,
          reference_url TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_iraq_cti_observed_at ON iraq_cti_records (observed_at DESC);
        CREATE INDEX IF NOT EXISTS idx_iraq_cti_classification ON iraq_cti_records (classification);
        CREATE INDEX IF NOT EXISTS idx_iraq_cti_attribution_scope ON iraq_cti_records (attribution_scope);
        CREATE INDEX IF NOT EXISTS idx_iraq_cti_governorate ON iraq_cti_records (governorate);

        CREATE TABLE IF NOT EXISTS iraq_cti_sync_state (
          source_key TEXT PRIMARY KEY,
          source_name TEXT NOT NULL,
          status TEXT NOT NULL,
          records_count INT NOT NULL DEFAULT 0,
          last_synced_at TIMESTAMPTZ,
          error_message TEXT
        );

        CREATE TABLE IF NOT EXISTS omega_rooms (
          id TEXT PRIMARY KEY,
          join_code TEXT UNIQUE NOT NULL,
          title TEXT NOT NULL,
          host_token_hash TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active',
          created_at TIMESTAMPTZ NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          lockdown_at TIMESTAMPTZ,
          state JSONB NOT NULL DEFAULT '{}'::jsonb
        );
        CREATE INDEX IF NOT EXISTS idx_omega_rooms_join_code ON omega_rooms (join_code);

        CREATE TABLE IF NOT EXISTS omega_reports (
          verify_code TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          hmac_signature TEXT NOT NULL,
          root_hash TEXT NOT NULL,
          report_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at TIMESTAMPTZ NOT NULL
        );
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
    'SELECT id, token, label, created_by, created_at, expires_at, status, options, submissions FROM target_link_sessions ORDER BY created_at DESC'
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
    `INSERT INTO target_link_sessions (id, token, label, created_by, created_at, expires_at, status, options, submissions)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb)
     RETURNING id, token, label, created_by, created_at, expires_at, status, options, submissions`,
    [
      session.id,
      session.token,
      session.label,
      session.createdBy,
      session.createdAt,
      session.expiresAt,
      session.status,
      JSON.stringify(session.options || {}),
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
    'SELECT id, token, label, created_by, created_at, expires_at, status, options, submissions FROM target_link_sessions WHERE id = $1 LIMIT 1',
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
    'SELECT id, token, label, created_by, created_at, expires_at, status, options, submissions FROM target_link_sessions WHERE token = $1 LIMIT 1',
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
     SET status = $2, options = $3::jsonb, submissions = $4::jsonb
     WHERE token = $1
     RETURNING id, token, label, created_by, created_at, expires_at, status, options, submissions`,
    [token, updated.status, JSON.stringify(updated.options || {}), JSON.stringify(updated.submissions || [])]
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

export async function dbUpsertIraqCtiRecords(records = []) {
  if (!Array.isArray(records) || records.length === 0) {
    return { inserted: 0, updated: 0 };
  }
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const store = loadIraqCtiJsonStore();
    const byKey = new Map(store.records.map((r) => [r.dedupeKey, r]));
    let inserted = 0;
    let updated = 0;
    for (const rec of records) {
      if (byKey.has(rec.dedupeKey)) {
        const existing = byKey.get(rec.dedupeKey);
        byKey.set(rec.dedupeKey, { ...existing, ...rec, id: existing.id });
        updated += 1;
      } else {
        byKey.set(rec.dedupeKey, rec);
        inserted += 1;
      }
    }
    const merged = Array.from(byKey.values())
      .sort((a, b) => new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime())
      .slice(0, 600);
    saveIraqCtiJsonStore({ ...store, records: merged });
    return { inserted, updated };
  }

  let inserted = 0;
  let updated = 0;
  for (const rec of records) {
    const res = await db.query(
      `INSERT INTO iraq_cti_records (
        id, dedupe_key, source, source_key, classification, attribution_scope,
        threat_type, indicator_type, indicator_value, title, summary,
        governorate, governorate_evidence, confidence_score, confidence_label,
        observed_at, ingested_at, reference_url
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11,
        $12, $13, $14, $15,
        $16, $17, $18
      )
      ON CONFLICT (dedupe_key) DO UPDATE SET
        classification = EXCLUDED.classification,
        attribution_scope = EXCLUDED.attribution_scope,
        threat_type = EXCLUDED.threat_type,
        title = EXCLUDED.title,
        summary = EXCLUDED.summary,
        governorate = COALESCE(EXCLUDED.governorate, iraq_cti_records.governorate),
        governorate_evidence = COALESCE(EXCLUDED.governorate_evidence, iraq_cti_records.governorate_evidence),
        confidence_score = GREATEST(iraq_cti_records.confidence_score, EXCLUDED.confidence_score),
        confidence_label = EXCLUDED.confidence_label,
        observed_at = GREATEST(iraq_cti_records.observed_at, EXCLUDED.observed_at),
        ingested_at = EXCLUDED.ingested_at,
        reference_url = COALESCE(EXCLUDED.reference_url, iraq_cti_records.reference_url)
      RETURNING (xmax = 0) AS was_inserted`,
      [
        rec.id,
        rec.dedupeKey,
        rec.source,
        rec.sourceKey,
        rec.classification,
        rec.attributionScope,
        rec.threatType,
        rec.indicatorType,
        rec.indicatorValue,
        rec.title,
        rec.summary,
        rec.governorate || null,
        rec.governorateEvidence || null,
        Math.max(0, Math.min(100, Math.round(Number(rec.confidenceScore || 50)))),
        rec.confidenceLabel || 'Medium',
        rec.observedAt,
        rec.ingestedAt,
        rec.referenceUrl || null
      ]
    );
    if (res.rows[0]?.was_inserted) inserted += 1;
    else updated += 1;
  }
  return { inserted, updated };
}

export async function dbListIraqCtiRecords({ limit = 300 } = {}) {
  const safeLimit = Math.max(1, Math.min(500, Math.floor(Number(limit) || 300)));
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const store = loadIraqCtiJsonStore();
    return store.records
      .slice()
      .sort((a, b) => new Date(b.observedAt).getTime() - new Date(a.observedAt).getTime())
      .slice(0, safeLimit);
  }
  const res = await db.query(
    `SELECT id, dedupe_key, source, source_key, classification, attribution_scope,
            threat_type, indicator_type, indicator_value, title, summary,
            governorate, governorate_evidence, confidence_score, confidence_label,
            observed_at, ingested_at, reference_url
     FROM iraq_cti_records
     ORDER BY observed_at DESC
     LIMIT $1`,
    [safeLimit]
  );
  return res.rows.map(mapIraqCtiRow);
}

export async function dbSaveIraqSyncState(state) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const store = loadIraqCtiJsonStore();
    store.syncStates[state.sourceKey] = {
      sourceKey: state.sourceKey,
      sourceName: state.sourceName,
      status: state.status,
      recordsCount: Number(state.recordsCount || 0),
      lastSyncedAt: state.lastSyncedAt || null,
      errorMessage: state.errorMessage || null
    };
    saveIraqCtiJsonStore(store);
    return store.syncStates[state.sourceKey];
  }
  const res = await db.query(
    `INSERT INTO iraq_cti_sync_state (source_key, source_name, status, records_count, last_synced_at, error_message)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (source_key) DO UPDATE SET
       source_name = EXCLUDED.source_name,
       status = EXCLUDED.status,
       records_count = EXCLUDED.records_count,
       last_synced_at = EXCLUDED.last_synced_at,
       error_message = EXCLUDED.error_message
     RETURNING source_key, source_name, status, records_count, last_synced_at, error_message`,
    [
      state.sourceKey,
      state.sourceName,
      state.status,
      Number(state.recordsCount || 0),
      state.lastSyncedAt || null,
      state.errorMessage || null
    ]
  );
  return mapIraqSyncRow(res.rows[0]);
}

export async function dbGetIraqSyncStates() {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const store = loadIraqCtiJsonStore();
    return Object.values(store.syncStates);
  }
  const res = await db.query(
    'SELECT source_key, source_name, status, records_count, last_synced_at, error_message FROM iraq_cti_sync_state ORDER BY source_key ASC'
  );
  return res.rows.map(mapIraqSyncRow);
}

function loadOmegaJsonStore() {
  try {
    if (!fs.existsSync(OMEGA_STORE_PATH)) return { rooms: [], reports: [] };
    const raw = fs.readFileSync(OMEGA_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      rooms: Array.isArray(parsed?.rooms) ? parsed.rooms : [],
      reports: Array.isArray(parsed?.reports) ? parsed.reports : []
    };
  } catch {
    return { rooms: [], reports: [] };
  }
}

function saveOmegaJsonStore(store) {
  if (process.env.OMEGA_DISABLE_DISK === '1') return;
  fs.mkdirSync(path.dirname(OMEGA_STORE_PATH), { recursive: true });
  fs.writeFileSync(OMEGA_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

function mapOmegaRoomRow(row) {
  return {
    id: row.id,
    joinCode: row.join_code,
    title: row.title,
    hostTokenHash: row.host_token_hash,
    status: row.status,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    expiresAt: row.expires_at instanceof Date ? row.expires_at.toISOString() : String(row.expires_at),
    lockdownAt: row.lockdown_at
      ? row.lockdown_at instanceof Date
        ? row.lockdown_at.toISOString()
        : String(row.lockdown_at)
      : null,
    state: row.state && typeof row.state === 'object' ? row.state : {}
  };
}

function mapOmegaReportRow(row) {
  return {
    verifyCode: row.verify_code,
    roomId: row.room_id,
    hmacSignature: row.hmac_signature,
    rootHash: row.root_hash,
    reportPayload: row.report_payload && typeof row.report_payload === 'object' ? row.report_payload : {},
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at)
  };
}

export async function dbUpsertOmegaRoom(room) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const store = loadOmegaJsonStore();
    const idx = store.rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) store.rooms[idx] = room;
    else store.rooms.unshift(room);
    if (store.rooms.length > 50) store.rooms.length = 50;
    saveOmegaJsonStore(store);
    return room;
  }
  const res = await db.query(
    `INSERT INTO omega_rooms (id, join_code, title, host_token_hash, status, created_at, expires_at, lockdown_at, state)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)
     ON CONFLICT (id) DO UPDATE SET
       title = EXCLUDED.title,
       status = EXCLUDED.status,
       expires_at = EXCLUDED.expires_at,
       lockdown_at = EXCLUDED.lockdown_at,
       state = EXCLUDED.state
     RETURNING id, join_code, title, host_token_hash, status, created_at, expires_at, lockdown_at, state`,
    [
      room.id,
      room.joinCode,
      room.title,
      room.hostTokenHash,
      room.status,
      room.createdAt,
      room.expiresAt,
      room.lockdownAt || null,
      JSON.stringify(room.state || {})
    ]
  );
  return mapOmegaRoomRow(res.rows[0]);
}

export async function dbGetOmegaRoomById(id) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    return loadOmegaJsonStore().rooms.find((r) => r.id === id) || null;
  }
  const res = await db.query(
    'SELECT id, join_code, title, host_token_hash, status, created_at, expires_at, lockdown_at, state FROM omega_rooms WHERE id = $1 LIMIT 1',
    [id]
  );
  return res.rows[0] ? mapOmegaRoomRow(res.rows[0]) : null;
}

export async function dbSaveOmegaReport(report) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    const store = loadOmegaJsonStore();
    const idx = store.reports.findIndex((r) => r.verifyCode === report.verifyCode);
    if (idx >= 0) store.reports[idx] = report;
    else store.reports.unshift(report);
    if (store.reports.length > 200) store.reports.length = 200;
    saveOmegaJsonStore(store);
    return report;
  }
  const res = await db.query(
    `INSERT INTO omega_reports (verify_code, room_id, hmac_signature, root_hash, report_payload, created_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6)
     ON CONFLICT (verify_code) DO UPDATE SET
       hmac_signature = EXCLUDED.hmac_signature,
       root_hash = EXCLUDED.root_hash,
       report_payload = EXCLUDED.report_payload
     RETURNING verify_code, room_id, hmac_signature, root_hash, report_payload, created_at`,
    [
      report.verifyCode,
      report.roomId,
      report.hmacSignature,
      report.rootHash,
      JSON.stringify(report.reportPayload || {}),
      report.createdAt
    ]
  );
  return mapOmegaReportRow(res.rows[0]);
}

export async function dbGetOmegaReportByCode(verifyCode) {
  const db = await ensureSchemaAndSeed();
  if (!db) {
    return loadOmegaJsonStore().reports.find((r) => r.verifyCode === verifyCode) || null;
  }
  const res = await db.query(
    'SELECT verify_code, room_id, hmac_signature, root_hash, report_payload, created_at FROM omega_reports WHERE verify_code = $1 LIMIT 1',
    [verifyCode]
  );
  return res.rows[0] ? mapOmegaReportRow(res.rows[0]) : null;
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
