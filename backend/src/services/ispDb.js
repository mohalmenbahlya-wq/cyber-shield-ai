import { getSharedPool, isPostgresConfigured } from './db.js';

// ============================================================
// ISP COMMAND CENTER — PostgreSQL Schema & Storage Layer
// Graceful fallback to bounded in-memory stores when DATABASE_URL
// is not configured (e.g. unit tests or local offline dev).
// ============================================================

let ispSchemaPromise = null;

// Bounded in-memory fallback stores
const mem = {
  users: new Map(),      // username -> { id, username, password_hash, role, created_at, updated_at }
  sessions: new Map(),   // token_hash -> { id, token_hash, user_id, username, role, created_at, last_activity_at, expires_at, revoked_at, ip_address }
  auditLogs: [],         // newest first (cap 500)
  telemetry: [],         // oldest -> newest (cap 2000)
  outages: [],           // newest first (cap 300)
  alerts: [],            // newest first (cap 300)
  seqUserId: 1,
  seqSampleId: 1,
  seqOutageId: 1,
  seqAlertId: 1,
  seqAuditId: 1
};

export function resetIspMemoryForTests() {
  mem.users.clear();
  mem.sessions.clear();
  mem.auditLogs.length = 0;
  mem.telemetry.length = 0;
  mem.outages.length = 0;
  mem.alerts.length = 0;
  mem.seqUserId = 1;
  mem.seqSampleId = 1;
  mem.seqOutageId = 1;
  mem.seqAlertId = 1;
  mem.seqAuditId = 1;
}

export async function ensureIspSchema() {
  if (!isPostgresConfigured()) return false;
  if (!ispSchemaPromise) {
    ispSchemaPromise = (async () => {
      const pool = getSharedPool();
      if (!pool) return false;
      await pool.query(`
        CREATE TABLE IF NOT EXISTS isp_users (
          id SERIAL PRIMARY KEY,
          username VARCHAR(64) UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          role VARCHAR(24) NOT NULL DEFAULT 'viewer',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS isp_sessions (
          id VARCHAR(64) PRIMARY KEY,
          token_hash VARCHAR(64) UNIQUE NOT NULL,
          user_id INTEGER NOT NULL REFERENCES isp_users(id) ON DELETE CASCADE,
          username VARCHAR(64) NOT NULL,
          role VARCHAR(24) NOT NULL DEFAULT 'viewer',
          ip_address VARCHAR(64),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL,
          revoked_at TIMESTAMPTZ
        );

        CREATE INDEX IF NOT EXISTS idx_isp_sessions_token_hash ON isp_sessions(token_hash);

        CREATE TABLE IF NOT EXISTS isp_audit_logs (
          id BIGSERIAL PRIMARY KEY,
          username VARCHAR(64) NOT NULL,
          action VARCHAR(64) NOT NULL,
          ip_address VARCHAR(64),
          detail TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_isp_audit_created ON isp_audit_logs(created_at DESC);

        CREATE TABLE IF NOT EXISTS isp_telemetry_samples (
          id BIGSERIAL PRIMARY KEY,
          recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          cpu_load SMALLINT NOT NULL DEFAULT 0,
          ram_used_bytes BIGINT NOT NULL DEFAULT 0,
          ram_total_bytes BIGINT NOT NULL DEFAULT 0,
          uptime_text VARCHAR(64),
          uptime_seconds BIGINT NOT NULL DEFAULT 0,
          active_connections INTEGER NOT NULL DEFAULT 0,
          pppoe_active INTEGER NOT NULL DEFAULT 0,
          pppoe_total INTEGER NOT NULL DEFAULT 0,
          wan1_rx_bps BIGINT NOT NULL DEFAULT 0,
          wan1_tx_bps BIGINT NOT NULL DEFAULT 0,
          wan1_up BOOLEAN NOT NULL DEFAULT FALSE,
          wan2_rx_bps BIGINT NOT NULL DEFAULT 0,
          wan2_tx_bps BIGINT NOT NULL DEFAULT 0,
          wan2_up BOOLEAN NOT NULL DEFAULT FALSE,
          total_rx_bps BIGINT NOT NULL DEFAULT 0,
          total_tx_bps BIGINT NOT NULL DEFAULT 0,
          health_score SMALLINT NOT NULL DEFAULT 0,
          raw_interfaces JSONB
        );

        CREATE INDEX IF NOT EXISTS idx_isp_telemetry_recorded ON isp_telemetry_samples(recorded_at DESC);

        CREATE TABLE IF NOT EXISTS isp_wan_outages (
          id BIGSERIAL PRIMARY KEY,
          wan_name VARCHAR(32) NOT NULL,
          started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          ended_at TIMESTAMPTZ,
          duration_seconds INTEGER,
          reason VARCHAR(120)
        );

        CREATE INDEX IF NOT EXISTS idx_isp_outages_started ON isp_wan_outages(started_at DESC);

        CREATE TABLE IF NOT EXISTS isp_alerts (
          id BIGSERIAL PRIMARY KEY,
          severity VARCHAR(16) NOT NULL,
          category VARCHAR(32) NOT NULL,
          title_en VARCHAR(160) NOT NULL,
          title_ar VARCHAR(160) NOT NULL,
          detail TEXT,
          metric_value VARCHAR(64),
          acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          resolved_at TIMESTAMPTZ
        );

        CREATE INDEX IF NOT EXISTS idx_isp_alerts_created ON isp_alerts(created_at DESC);
      `);
      return true;
    })().catch((err) => {
      ispSchemaPromise = null;
      console.error('[ISP DB] Schema initialization failed:', err.message);
      return false;
    });
  }
  return ispSchemaPromise;
}

// ---------- Users ----------
export async function findIspUserByUsername(username) {
  const clean = String(username || '').trim().toLowerCase();
  if (!clean) return null;
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query('SELECT * FROM isp_users WHERE LOWER(username) = $1 LIMIT 1', [clean]);
    return rows[0] || null;
  }
  return mem.users.get(clean) || null;
}

export async function findIspUserById(id) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query('SELECT * FROM isp_users WHERE id = $1 LIMIT 1', [id]);
    return rows[0] || null;
  }
  for (const u of mem.users.values()) {
    if (Number(u.id) === Number(id)) return u;
  }
  return null;
}

export async function createIspUser({ username, passwordHash, role = 'viewer' }) {
  const clean = String(username || '').trim().toLowerCase();
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `INSERT INTO isp_users (username, password_hash, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (username) DO NOTHING
       RETURNING *`,
      [clean, passwordHash, role]
    );
    return rows[0] || findIspUserByUsername(clean);
  }
  if (mem.users.has(clean)) return mem.users.get(clean);
  const now = new Date().toISOString();
  const row = {
    id: mem.seqUserId++,
    username: clean,
    password_hash: passwordHash,
    role,
    created_at: now,
    updated_at: now
  };
  mem.users.set(clean, row);
  return row;
}

export async function updateIspUserPassword({ userId, passwordHash }) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    await pool.query(
      'UPDATE isp_users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
      [passwordHash, userId]
    );
    return true;
  }
  for (const u of mem.users.values()) {
    if (Number(u.id) === Number(userId)) {
      u.password_hash = passwordHash;
      u.updated_at = new Date().toISOString();
      return true;
    }
  }
  return false;
}

// ---------- Sessions ----------
export async function insertIspSession({ id, tokenHash, userId, username, role, ipAddress, expiresAt }) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    await pool.query(
      `INSERT INTO isp_sessions (id, token_hash, user_id, username, role, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, tokenHash, userId, username, role, ipAddress || null, expiresAt]
    );
    return;
  }
  const now = new Date().toISOString();
  mem.sessions.set(tokenHash, {
    id,
    token_hash: tokenHash,
    user_id: userId,
    username,
    role,
    ip_address: ipAddress || null,
    created_at: now,
    last_activity_at: now,
    expires_at: expiresAt instanceof Date ? expiresAt.toISOString() : String(expiresAt),
    revoked_at: null
  });
}

export async function getIspSessionByTokenHash(tokenHash) {
  if (!tokenHash) return null;
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query('SELECT * FROM isp_sessions WHERE token_hash = $1 LIMIT 1', [tokenHash]);
    return rows[0] || null;
  }
  return mem.sessions.get(tokenHash) || null;
}

export async function touchIspSession(tokenHash) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    await pool.query('UPDATE isp_sessions SET last_activity_at = NOW() WHERE token_hash = $1', [tokenHash]);
    return;
  }
  const s = mem.sessions.get(tokenHash);
  if (s) s.last_activity_at = new Date().toISOString();
}

export async function revokeIspSession(tokenHash) {
  if (!tokenHash) return;
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    await pool.query('UPDATE isp_sessions SET revoked_at = NOW() WHERE token_hash = $1', [tokenHash]);
    return;
  }
  const s = mem.sessions.get(tokenHash);
  if (s) s.revoked_at = new Date().toISOString();
}

export async function revokeOtherIspSessions({ userId, exceptTokenHash }) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    await pool.query(
      'UPDATE isp_sessions SET revoked_at = NOW() WHERE user_id = $1 AND token_hash <> $2 AND revoked_at IS NULL',
      [userId, exceptTokenHash]
    );
    return;
  }
  for (const s of mem.sessions.values()) {
    if (Number(s.user_id) === Number(userId) && s.token_hash !== exceptTokenHash && !s.revoked_at) {
      s.revoked_at = new Date().toISOString();
    }
  }
}

// ---------- Audit Logs ----------
export async function appendIspAuditLog({ username, action, ipAddress, detail }) {
  const cleanUser = String(username || 'system').slice(0, 64);
  const cleanAction = String(action || 'event').slice(0, 64);
  const cleanIp = String(ipAddress || 'unknown').split(',')[0].trim().slice(0, 64);
  const cleanDetail = detail ? String(detail).slice(0, 400) : null;

  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    await pool.query(
      'INSERT INTO isp_audit_logs (username, action, ip_address, detail) VALUES ($1, $2, $3, $4)',
      [cleanUser, cleanAction, cleanIp, cleanDetail]
    );
    return;
  }
  mem.auditLogs.unshift({
    id: mem.seqAuditId++,
    username: cleanUser,
    action: cleanAction,
    ip_address: cleanIp,
    detail: cleanDetail,
    created_at: new Date().toISOString()
  });
  if (mem.auditLogs.length > 500) mem.auditLogs.length = 500;
}

export async function listIspAuditLogs(limit = 100) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 100));
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query('SELECT * FROM isp_audit_logs ORDER BY created_at DESC LIMIT $1', [lim]);
    return rows;
  }
  return mem.auditLogs.slice(0, lim);
}

// ---------- Telemetry Samples ----------
export async function insertIspTelemetry(sample) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `INSERT INTO isp_telemetry_samples (
        recorded_at, cpu_load, ram_used_bytes, ram_total_bytes, uptime_text, uptime_seconds,
        active_connections, pppoe_active, pppoe_total,
        wan1_rx_bps, wan1_tx_bps, wan1_up,
        wan2_rx_bps, wan2_tx_bps, wan2_up,
        total_rx_bps, total_tx_bps, health_score, raw_interfaces
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
      RETURNING id, recorded_at`,
      [
        sample.recordedAt,
        sample.cpuLoad,
        sample.ramUsedBytes,
        sample.ramTotalBytes,
        sample.uptimeText,
        sample.uptimeSeconds,
        sample.activeConnections,
        sample.pppoeActive,
        sample.pppoeTotal,
        sample.wan1RxBps,
        sample.wan1TxBps,
        sample.wan1Up,
        sample.wan2RxBps,
        sample.wan2TxBps,
        sample.wan2Up,
        sample.totalRxBps,
        sample.totalTxBps,
        sample.healthScore,
        JSON.stringify(sample.interfaces || [])
      ]
    );
    return rows[0];
  }
  const row = {
    id: mem.seqSampleId++,
    recorded_at: sample.recordedAt,
    cpu_load: sample.cpuLoad,
    ram_used_bytes: sample.ramUsedBytes,
    ram_total_bytes: sample.ramTotalBytes,
    uptime_text: sample.uptimeText,
    uptime_seconds: sample.uptimeSeconds,
    active_connections: sample.activeConnections,
    pppoe_active: sample.pppoeActive,
    pppoe_total: sample.pppoeTotal,
    wan1_rx_bps: sample.wan1RxBps,
    wan1_tx_bps: sample.wan1TxBps,
    wan1_up: sample.wan1Up,
    wan2_rx_bps: sample.wan2RxBps,
    wan2_tx_bps: sample.wan2TxBps,
    wan2_up: sample.wan2Up,
    total_rx_bps: sample.totalRxBps,
    total_tx_bps: sample.totalTxBps,
    health_score: sample.healthScore,
    raw_interfaces: sample.interfaces || []
  };
  mem.telemetry.push(row);
  if (mem.telemetry.length > 2000) mem.telemetry.splice(0, mem.telemetry.length - 2000);
  return { id: row.id, recorded_at: row.recorded_at };
}

export async function queryIspHistory(range = 'daily') {
  const hoursMap = { daily: 24, weekly: 24 * 7, monthly: 24 * 30 };
  const hours = hoursMap[range] || 24;
  const sinceIso = new Date(Date.now() - hours * 3600 * 1000).toISOString();

  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    // Bucket gracefully into ~48 points so charts stay crisp for daily, weekly, and monthly views
    const bucketSec = Math.max(60, Math.floor((hours * 3600) / 48));
    const { rows } = await pool.query(
      `SELECT
        to_timestamp(floor(extract(epoch from recorded_at) / $2) * $2) AS bucket_ts,
        ROUND(AVG(cpu_load))::int AS cpu_load,
        ROUND(AVG(ram_used_bytes))::bigint AS ram_used_bytes,
        MAX(ram_total_bytes)::bigint AS ram_total_bytes,
        ROUND(AVG(pppoe_active))::int AS pppoe_active,
        MAX(pppoe_total)::int AS pppoe_total,
        ROUND(AVG(active_connections))::int AS active_connections,
        ROUND(AVG(wan1_rx_bps))::bigint AS wan1_rx_bps,
        ROUND(AVG(wan1_tx_bps))::bigint AS wan1_tx_bps,
        ROUND(AVG(wan2_rx_bps))::bigint AS wan2_rx_bps,
        ROUND(AVG(wan2_tx_bps))::bigint AS wan2_tx_bps,
        ROUND(AVG(total_rx_bps))::bigint AS total_rx_bps,
        ROUND(AVG(total_tx_bps))::bigint AS total_tx_bps,
        ROUND(AVG(health_score))::int AS health_score
      FROM isp_telemetry_samples
      WHERE recorded_at >= $1
      GROUP BY bucket_ts
      ORDER BY bucket_ts ASC
      LIMIT 120`,
      [sinceIso, bucketSec]
    );
    return rows.map((r) => ({
      ts: r.bucket_ts instanceof Date ? r.bucket_ts.toISOString() : String(r.bucket_ts),
      cpuLoad: Number(r.cpu_load || 0),
      ramUsedBytes: Number(r.ram_used_bytes || 0),
      ramTotalBytes: Number(r.ram_total_bytes || 0),
      pppoeActive: Number(r.pppoe_active || 0),
      pppoeTotal: Number(r.pppoe_total || 0),
      activeConnections: Number(r.active_connections || 0),
      wan1RxBps: Number(r.wan1_rx_bps || 0),
      wan1TxBps: Number(r.wan1_tx_bps || 0),
      wan2RxBps: Number(r.wan2_rx_bps || 0),
      wan2TxBps: Number(r.wan2_tx_bps || 0),
      totalRxBps: Number(r.total_rx_bps || 0),
      totalTxBps: Number(r.total_tx_bps || 0),
      healthScore: Number(r.health_score || 0)
    }));
  }

  const sinceMs = Date.parse(sinceIso);
  return mem.telemetry
    .filter((r) => Date.parse(r.recorded_at) >= sinceMs)
    .slice(-120)
    .map((r) => ({
      ts: r.recorded_at,
      cpuLoad: Number(r.cpu_load || 0),
      ramUsedBytes: Number(r.ram_used_bytes || 0),
      ramTotalBytes: Number(r.ram_total_bytes || 0),
      pppoeActive: Number(r.pppoe_active || 0),
      pppoeTotal: Number(r.pppoe_total || 0),
      activeConnections: Number(r.active_connections || 0),
      wan1RxBps: Number(r.wan1_rx_bps || 0),
      wan1TxBps: Number(r.wan1_tx_bps || 0),
      wan2RxBps: Number(r.wan2_rx_bps || 0),
      wan2TxBps: Number(r.wan2_tx_bps || 0),
      totalRxBps: Number(r.total_rx_bps || 0),
      totalTxBps: Number(r.total_tx_bps || 0),
      healthScore: Number(r.health_score || 0)
    }));
}

// ---------- WAN Outages ----------
export async function recordWanOutageStart({ wanName, reason = 'Link down detected' }) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      'INSERT INTO isp_wan_outages (wan_name, reason) VALUES ($1, $2) RETURNING *',
      [wanName, reason]
    );
    return rows[0];
  }
  const row = {
    id: mem.seqOutageId++,
    wan_name: wanName,
    started_at: new Date().toISOString(),
    ended_at: null,
    duration_seconds: null,
    reason
  };
  mem.outages.unshift(row);
  if (mem.outages.length > 300) mem.outages.length = 300;
  return row;
}

export async function closeOpenWanOutage({ wanName }) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `UPDATE isp_wan_outages
       SET ended_at = NOW(),
           duration_seconds = GREATEST(1, FLOOR(EXTRACT(EPOCH FROM (NOW() - started_at)))::int)
       WHERE wan_name = $1 AND ended_at IS NULL
       RETURNING *`,
      [wanName]
    );
    return rows[0] || null;
  }
  const open = mem.outages.find((o) => o.wan_name === wanName && !o.ended_at);
  if (!open) return null;
  open.ended_at = new Date().toISOString();
  open.duration_seconds = Math.max(1, Math.floor((Date.parse(open.ended_at) - Date.parse(open.started_at)) / 1000));
  return open;
}

export async function listWanOutages(limit = 50) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 50));
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query('SELECT * FROM isp_wan_outages ORDER BY started_at DESC LIMIT $1', [lim]);
    return rows;
  }
  return mem.outages.slice(0, lim);
}

// ---------- Smart Alerts ----------
export async function insertIspAlert({ severity, category, titleEn, titleAr, detail, metricValue }) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `INSERT INTO isp_alerts (severity, category, title_en, title_ar, detail, metric_value)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [severity, category, titleEn, titleAr, detail || null, metricValue || null]
    );
    return rows[0];
  }
  const row = {
    id: mem.seqAlertId++,
    severity,
    category,
    title_en: titleEn,
    title_ar: titleAr,
    detail: detail || null,
    metric_value: metricValue || null,
    acknowledged: false,
    created_at: new Date().toISOString(),
    resolved_at: null
  };
  mem.alerts.unshift(row);
  if (mem.alerts.length > 300) mem.alerts.length = 300;
  return row;
}

export async function resolveOpenAlertsByCategory(category) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    await pool.query(
      'UPDATE isp_alerts SET resolved_at = NOW() WHERE category = $1 AND resolved_at IS NULL',
      [category]
    );
    return;
  }
  const now = new Date().toISOString();
  for (const a of mem.alerts) {
    if (a.category === category && !a.resolved_at) a.resolved_at = now;
  }
}

export async function acknowledgeIspAlert(id) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      'UPDATE isp_alerts SET acknowledged = TRUE WHERE id = $1 RETURNING *',
      [id]
    );
    return rows[0] || null;
  }
  const hit = mem.alerts.find((a) => Number(a.id) === Number(id));
  if (!hit) return null;
  hit.acknowledged = true;
  return hit;
}

export async function listIspAlerts(limit = 60) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 60));
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query('SELECT * FROM isp_alerts ORDER BY created_at DESC LIMIT $1', [lim]);
    return rows;
  }
  return mem.alerts.slice(0, lim);
}
