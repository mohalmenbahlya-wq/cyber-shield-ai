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
  sectors: new Map(),    // sectorId -> sector record
  blacklist: [],         // { id, sector_id, frequency_mhz, reason, created_at }
  sectorChanges: [],     // newest first (cap 300)
  seqUserId: 1,
  seqSampleId: 1,
  seqOutageId: 1,
  seqAlertId: 1,
  seqAuditId: 1,
  seqBlacklistId: 1,
  seqSectorChangeId: 1
};

export function resetIspMemoryForTests() {
  mem.users.clear();
  mem.sessions.clear();
  mem.auditLogs.length = 0;
  mem.telemetry.length = 0;
  mem.outages.length = 0;
  mem.alerts.length = 0;
  mem.sectors.clear();
  mem.blacklist.length = 0;
  mem.sectorChanges.length = 0;
  mem.seqUserId = 1;
  mem.seqSampleId = 1;
  mem.seqOutageId = 1;
  mem.seqAlertId = 1;
  mem.seqAuditId = 1;
  mem.seqBlacklistId = 1;
  mem.seqSectorChangeId = 1;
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

        ALTER TABLE isp_telemetry_samples ADD COLUMN IF NOT EXISTS wan1_ping_ms NUMERIC(8,2) NOT NULL DEFAULT 0;
        ALTER TABLE isp_telemetry_samples ADD COLUMN IF NOT EXISTS wan1_loss_pct NUMERIC(5,2) NOT NULL DEFAULT 0;
        ALTER TABLE isp_telemetry_samples ADD COLUMN IF NOT EXISTS wan2_ping_ms NUMERIC(8,2) NOT NULL DEFAULT 0;
        ALTER TABLE isp_telemetry_samples ADD COLUMN IF NOT EXISTS wan2_loss_pct NUMERIC(5,2) NOT NULL DEFAULT 0;

        CREATE TABLE IF NOT EXISTS isp_sectors (
          id VARCHAR(64) PRIMARY KEY,
          name VARCHAR(120) NOT NULL,
          tower_name VARCHAR(120) NOT NULL DEFAULT 'Main Tower',
          vendor VARCHAR(24) NOT NULL DEFAULT 'mikrotik',
          ip_address VARCHAR(64),
          interface_name VARCHAR(48) NOT NULL DEFAULT 'wlan1',
          model VARCHAR(80),
          firmware VARCHAR(64),
          protocol VARCHAR(32) NOT NULL DEFAULT '802.11',
          frequency_mhz INTEGER NOT NULL DEFAULT 0,
          channel_width_mhz INTEGER NOT NULL DEFAULT 20,
          ani_mode VARCHAR(40) NOT NULL DEFAULT 'none',
          last_backup_date VARCHAR(16),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS isp_sector_freq_blacklist (
          id BIGSERIAL PRIMARY KEY,
          sector_id VARCHAR(64) NOT NULL,
          frequency_mhz INTEGER NOT NULL,
          reason TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (sector_id, frequency_mhz)
        );

        CREATE TABLE IF NOT EXISTS isp_sector_changes (
          id BIGSERIAL PRIMARY KEY,
          sector_id VARCHAR(64) NOT NULL,
          sector_name VARCHAR(120),
          action_type VARCHAR(48) NOT NULL,
          setting_key VARCHAR(64),
          old_value VARCHAR(120),
          new_value VARCHAR(120),
          command_text TEXT,
          status VARCHAR(32) NOT NULL DEFAULT 'pending_apply',
          auto_rollback BOOLEAN NOT NULL DEFAULT TRUE,
          baseline_clients INTEGER NOT NULL DEFAULT 0,
          returned_clients INTEGER NOT NULL DEFAULT 0,
          backup_taken BOOLEAN NOT NULL DEFAULT FALSE,
          operator VARCHAR(64) NOT NULL DEFAULT 'isp_admin',
          detail TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          resolved_at TIMESTAMPTZ
        );

        CREATE INDEX IF NOT EXISTS idx_isp_sector_changes_created ON isp_sector_changes(created_at DESC);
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
        wan1_rx_bps, wan1_tx_bps, wan1_up, wan1_ping_ms, wan1_loss_pct,
        wan2_rx_bps, wan2_tx_bps, wan2_up, wan2_ping_ms, wan2_loss_pct,
        total_rx_bps, total_tx_bps, health_score, raw_interfaces
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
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
        sample.wan1PingMs || 0,
        sample.wan1LossPct || 0,
        sample.wan2RxBps,
        sample.wan2TxBps,
        sample.wan2Up,
        sample.wan2PingMs || 0,
        sample.wan2LossPct || 0,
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
    wan1_ping_ms: sample.wan1PingMs || 0,
    wan1_loss_pct: sample.wan1LossPct || 0,
    wan2_rx_bps: sample.wan2RxBps,
    wan2_tx_bps: sample.wan2TxBps,
    wan2_up: sample.wan2Up,
    wan2_ping_ms: sample.wan2PingMs || 0,
    wan2_loss_pct: sample.wan2LossPct || 0,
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
        ROUND(AVG(wan1_ping_ms)::numeric, 1) AS wan1_ping_ms,
        ROUND(AVG(wan1_loss_pct)::numeric, 1) AS wan1_loss_pct,
        ROUND(AVG(wan2_rx_bps))::bigint AS wan2_rx_bps,
        ROUND(AVG(wan2_tx_bps))::bigint AS wan2_tx_bps,
        ROUND(AVG(wan2_ping_ms)::numeric, 1) AS wan2_ping_ms,
        ROUND(AVG(wan2_loss_pct)::numeric, 1) AS wan2_loss_pct,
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
      wan1PingMs: Number(r.wan1_ping_ms || 0),
      wan1LossPct: Number(r.wan1_loss_pct || 0),
      wan2RxBps: Number(r.wan2_rx_bps || 0),
      wan2TxBps: Number(r.wan2_tx_bps || 0),
      wan2PingMs: Number(r.wan2_ping_ms || 0),
      wan2LossPct: Number(r.wan2_loss_pct || 0),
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
      wan1PingMs: Number(r.wan1_ping_ms || 0),
      wan1LossPct: Number(r.wan1_loss_pct || 0),
      wan2RxBps: Number(r.wan2_rx_bps || 0),
      wan2TxBps: Number(r.wan2_tx_bps || 0),
      wan2PingMs: Number(r.wan2_ping_ms || 0),
      wan2LossPct: Number(r.wan2_loss_pct || 0),
      totalRxBps: Number(r.total_rx_bps || 0),
      totalTxBps: Number(r.total_tx_bps || 0),
      healthScore: Number(r.health_score || 0)
    }));
}

/**
 * Computes Iraq-local (UTC+3) current calendar month window & day counter
 * so Monthly Peak Traffic automatically resets on the 1st of every month.
 */
export function getMonthlyCycleInfo(nowMs = Date.now()) {
  const baghdadOffsetMs = 3 * 3600 * 1000;
  const local = new Date(nowMs + baghdadOffsetMs);
  const year = local.getUTCFullYear();
  const monthIdx = local.getUTCMonth(); // 0..11
  const dayOfMonth = local.getUTCDate();
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  const daysRemaining = Math.max(0, daysInMonth - dayOfMonth);
  const monthNum = String(monthIdx + 1).padStart(2, '0');
  const monthKey = `${year}-${monthNum}`;
  const monthStartUtcMs = Date.UTC(year, monthIdx, 1, 0, 0, 0) - baghdadOffsetMs;
  const nextMonthDate = new Date(Date.UTC(year, monthIdx + 1, 1));
  const nextResetDate = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, '0')}-01`;

  return {
    monthKey,
    year,
    month: monthIdx + 1,
    dayOfMonth,
    daysInMonth,
    daysRemaining,
    progressPct: Math.min(100, Math.round((dayOfMonth / daysInMonth) * 100)),
    monthStartIso: new Date(monthStartUtcMs).toISOString(),
    nextResetDate
  };
}

export async function queryCurrentMonthPeaks(nowMs = Date.now()) {
  const cycle = getMonthlyCycleInfo(nowMs);
  const empty = {
    monthKey: cycle.monthKey,
    wan1PeakRxBps: 0,
    wan1PeakTxBps: 0,
    wan1PeakAt: null,
    wan2PeakRxBps: 0,
    wan2PeakTxBps: 0,
    wan2PeakAt: null,
    totalPeakRxBps: 0,
    totalPeakTxBps: 0,
    totalPeakAt: null,
    peakPppoeActive: 0,
    peakCpuLoad: 0
  };

  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `SELECT
        COALESCE(MAX(wan1_rx_bps), 0)::bigint AS w1_rx,
        COALESCE(MAX(wan1_tx_bps), 0)::bigint AS w1_tx,
        COALESCE(MAX(wan2_rx_bps), 0)::bigint AS w2_rx,
        COALESCE(MAX(wan2_tx_bps), 0)::bigint AS w2_tx,
        COALESCE(MAX(total_rx_bps), 0)::bigint AS tot_rx,
        COALESCE(MAX(total_tx_bps), 0)::bigint AS tot_tx,
        COALESCE(MAX(pppoe_active), 0)::int AS max_ppp,
        COALESCE(MAX(cpu_load), 0)::int AS max_cpu,
        (SELECT recorded_at FROM isp_telemetry_samples WHERE recorded_at >= $1 ORDER BY GREATEST(wan1_rx_bps, wan1_tx_bps) DESC LIMIT 1) AS w1_at,
        (SELECT recorded_at FROM isp_telemetry_samples WHERE recorded_at >= $1 ORDER BY GREATEST(wan2_rx_bps, wan2_tx_bps) DESC LIMIT 1) AS w2_at,
        (SELECT recorded_at FROM isp_telemetry_samples WHERE recorded_at >= $1 ORDER BY total_rx_bps DESC LIMIT 1) AS tot_at
      FROM isp_telemetry_samples
      WHERE recorded_at >= $1`,
      [cycle.monthStartIso]
    );
    const r = rows[0];
    if (!r) return empty;
    return {
      monthKey: cycle.monthKey,
      wan1PeakRxBps: Number(r.w1_rx || 0),
      wan1PeakTxBps: Number(r.w1_tx || 0),
      wan1PeakAt: r.w1_at ? (r.w1_at instanceof Date ? r.w1_at.toISOString() : String(r.w1_at)) : null,
      wan2PeakRxBps: Number(r.w2_rx || 0),
      wan2PeakTxBps: Number(r.w2_tx || 0),
      wan2PeakAt: r.w2_at ? (r.w2_at instanceof Date ? r.w2_at.toISOString() : String(r.w2_at)) : null,
      totalPeakRxBps: Number(r.tot_rx || 0),
      totalPeakTxBps: Number(r.tot_tx || 0),
      totalPeakAt: r.tot_at ? (r.tot_at instanceof Date ? r.tot_at.toISOString() : String(r.tot_at)) : null,
      peakPppoeActive: Number(r.max_ppp || 0),
      peakCpuLoad: Number(r.max_cpu || 0)
    };
  }

  const startMs = Date.parse(cycle.monthStartIso);
  for (const r of mem.telemetry) {
    if (Date.parse(r.recorded_at) < startMs) continue;
    const w1Rx = Number(r.wan1_rx_bps || 0);
    const w1Tx = Number(r.wan1_tx_bps || 0);
    const w2Rx = Number(r.wan2_rx_bps || 0);
    const w2Tx = Number(r.wan2_tx_bps || 0);
    const totRx = Number(r.total_rx_bps || 0);
    const totTx = Number(r.total_tx_bps || 0);
    if (Math.max(w1Rx, w1Tx) >= Math.max(empty.wan1PeakRxBps, empty.wan1PeakTxBps) && Math.max(w1Rx, w1Tx) > 0) {
      empty.wan1PeakAt = r.recorded_at;
    }
    if (w1Rx > empty.wan1PeakRxBps) empty.wan1PeakRxBps = w1Rx;
    if (w1Tx > empty.wan1PeakTxBps) empty.wan1PeakTxBps = w1Tx;
    if (Math.max(w2Rx, w2Tx) >= Math.max(empty.wan2PeakRxBps, empty.wan2PeakTxBps) && Math.max(w2Rx, w2Tx) > 0) {
      empty.wan2PeakAt = r.recorded_at;
    }
    if (w2Rx > empty.wan2PeakRxBps) empty.wan2PeakRxBps = w2Rx;
    if (w2Tx > empty.wan2PeakTxBps) empty.wan2PeakTxBps = w2Tx;
    if (totRx >= empty.totalPeakRxBps && totRx > 0) {
      empty.totalPeakRxBps = totRx;
      empty.totalPeakAt = r.recorded_at;
    }
    if (totTx > empty.totalPeakTxBps) empty.totalPeakTxBps = totTx;
    if (Number(r.pppoe_active || 0) > empty.peakPppoeActive) empty.peakPppoeActive = Number(r.pppoe_active || 0);
    if (Number(r.cpu_load || 0) > empty.peakCpuLoad) empty.peakCpuLoad = Number(r.cpu_load || 0);
  }
  return empty;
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

// ---------- Sectors (MikroTik & UBNT Registry) ----------
export async function upsertIspSector(sector) {
  let id = String(sector.id || '').trim().slice(0, 64);
  if (!id) {
    const baseSlug = String(sector.name || sector.ipAddress || 'sector')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24);
    const rand = Math.random().toString(36).slice(2, 8);
    id = `sec-${baseSlug || 'node'}-${rand}`;
  }
  const clean = {
    id,
    name: String(sector.name || id).trim().slice(0, 120),
    tower_name: String(sector.towerName || sector.tower_name || 'Main Tower').trim().slice(0, 120),
    vendor: String(sector.vendor || 'mikrotik').toLowerCase() === 'ubnt' ? 'ubnt' : 'mikrotik',
    ip_address: String(sector.ipAddress || sector.ip_address || '').trim().slice(0, 64) || null,
    interface_name: String(sector.interfaceName || sector.interface_name || 'wlan1').trim().slice(0, 48),
    model: String(sector.model || '').trim().slice(0, 80) || null,
    firmware: String(sector.firmware || '').trim().slice(0, 64) || null,
    protocol: String(sector.protocol || '802.11').trim().slice(0, 32),
    frequency_mhz: Math.max(0, Math.round(Number(sector.frequencyMhz ?? sector.frequency_mhz ?? 0) || 0)),
    channel_width_mhz: Math.max(5, Math.min(160, Math.round(Number(sector.channelWidthMhz ?? sector.channel_width_mhz ?? 20) || 20))),
    ani_mode: String(sector.aniMode || sector.ani_mode || 'none').trim().slice(0, 40),
    last_backup_date: sector.lastBackupDate || sector.last_backup_date || null,
    updated_at: new Date().toISOString()
  };

  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `INSERT INTO isp_sectors (
         id, name, tower_name, vendor, ip_address, interface_name, model, firmware,
         protocol, frequency_mhz, channel_width_mhz, ani_mode, last_backup_date, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         tower_name = EXCLUDED.tower_name,
         vendor = EXCLUDED.vendor,
         ip_address = COALESCE(EXCLUDED.ip_address, isp_sectors.ip_address),
         interface_name = EXCLUDED.interface_name,
         model = COALESCE(EXCLUDED.model, isp_sectors.model),
         firmware = COALESCE(EXCLUDED.firmware, isp_sectors.firmware),
         protocol = EXCLUDED.protocol,
         frequency_mhz = CASE WHEN EXCLUDED.frequency_mhz > 0 THEN EXCLUDED.frequency_mhz ELSE isp_sectors.frequency_mhz END,
         channel_width_mhz = EXCLUDED.channel_width_mhz,
         ani_mode = EXCLUDED.ani_mode,
         last_backup_date = COALESCE(EXCLUDED.last_backup_date, isp_sectors.last_backup_date),
         updated_at = NOW()
       RETURNING *`,
      [
        clean.id, clean.name, clean.tower_name, clean.vendor, clean.ip_address,
        clean.interface_name, clean.model, clean.firmware, clean.protocol,
        clean.frequency_mhz, clean.channel_width_mhz, clean.ani_mode, clean.last_backup_date
      ]
    );
    return rows[0];
  }

  const prev = mem.sectors.get(id);
  const merged = {
    ...(prev || {}),
    ...clean,
    frequency_mhz: clean.frequency_mhz > 0 ? clean.frequency_mhz : (prev?.frequency_mhz || 0),
    last_backup_date: clean.last_backup_date || prev?.last_backup_date || null
  };
  mem.sectors.set(id, merged);
  return merged;
}

export async function listIspSectors() {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query('SELECT * FROM isp_sectors ORDER BY tower_name ASC, name ASC');
    return rows;
  }
  return Array.from(mem.sectors.values()).sort((a, b) =>
    `${a.tower_name}:${a.name}`.localeCompare(`${b.tower_name}:${b.name}`)
  );
}

export async function deleteIspSector(id) {
  const clean = String(id || '').trim();
  if (!clean) return false;
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const r = await pool.query('DELETE FROM isp_sectors WHERE id = $1', [clean]);
    return r.rowCount > 0;
  }
  return mem.sectors.delete(clean);
}

export async function markSectorBackupToday(sectorId, dateStr) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    await pool.query('UPDATE isp_sectors SET last_backup_date = $2, updated_at = NOW() WHERE id = $1', [sectorId, dateStr]);
    return;
  }
  const hit = mem.sectors.get(sectorId);
  if (hit) hit.last_backup_date = dateStr;
}

// ---------- Frequency Blacklist ----------
export async function addSectorBlacklistFreq({ sectorId, frequencyMhz, reason = '' }) {
  const freq = Math.round(Number(frequencyMhz) || 0);
  if (!sectorId || freq <= 0) return null;
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `INSERT INTO isp_sector_freq_blacklist (sector_id, frequency_mhz, reason)
       VALUES ($1, $2, $3)
       ON CONFLICT (sector_id, frequency_mhz) DO UPDATE SET reason = EXCLUDED.reason, created_at = NOW()
       RETURNING *`,
      [sectorId, freq, String(reason || '').slice(0, 240)]
    );
    return rows[0];
  }
  const existing = mem.blacklist.find((b) => b.sector_id === sectorId && b.frequency_mhz === freq);
  if (existing) {
    existing.reason = String(reason || '').slice(0, 240);
    existing.created_at = new Date().toISOString();
    return existing;
  }
  const row = {
    id: mem.seqBlacklistId++,
    sector_id: sectorId,
    frequency_mhz: freq,
    reason: String(reason || '').slice(0, 240),
    created_at: new Date().toISOString()
  };
  mem.blacklist.unshift(row);
  return row;
}

export async function listSectorBlacklist(sectorId = null) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    if (sectorId) {
      const { rows } = await pool.query(
        'SELECT * FROM isp_sector_freq_blacklist WHERE sector_id = $1 ORDER BY created_at DESC',
        [sectorId]
      );
      return rows;
    }
    const { rows } = await pool.query('SELECT * FROM isp_sector_freq_blacklist ORDER BY created_at DESC LIMIT 200');
    return rows;
  }
  return sectorId ? mem.blacklist.filter((b) => b.sector_id === sectorId) : mem.blacklist.slice(0, 200);
}

export async function removeSectorBlacklistFreq(sectorId, frequencyMhz) {
  const freq = Math.round(Number(frequencyMhz) || 0);
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const r = await pool.query(
      'DELETE FROM isp_sector_freq_blacklist WHERE sector_id = $1 AND frequency_mhz = $2',
      [sectorId, freq]
    );
    return r.rowCount > 0;
  }
  const idx = mem.blacklist.findIndex((b) => b.sector_id === sectorId && b.frequency_mhz === freq);
  if (idx < 0) return false;
  mem.blacklist.splice(idx, 1);
  return true;
}

// ---------- Sector Change Audit Log & Rollback Records ----------
export async function insertSectorChange(entry) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `INSERT INTO isp_sector_changes (
         sector_id, sector_name, action_type, setting_key, old_value, new_value,
         command_text, status, auto_rollback, baseline_clients, returned_clients,
         backup_taken, operator, detail
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [
        entry.sectorId,
        entry.sectorName || entry.sectorId,
        entry.actionType || 'setting_change',
        entry.settingKey || null,
        entry.oldValue != null ? String(entry.oldValue) : null,
        entry.newValue != null ? String(entry.newValue) : null,
        entry.commandText || null,
        entry.status || 'pending_apply',
        Boolean(entry.autoRollback),
        Number(entry.baselineClients || 0),
        Number(entry.returnedClients || 0),
        Boolean(entry.backupTaken),
        String(entry.operator || 'isp_admin').slice(0, 64),
        entry.detail || null
      ]
    );
    return rows[0];
  }
  const row = {
    id: mem.seqSectorChangeId++,
    sector_id: entry.sectorId,
    sector_name: entry.sectorName || entry.sectorId,
    action_type: entry.actionType || 'setting_change',
    setting_key: entry.settingKey || null,
    old_value: entry.oldValue != null ? String(entry.oldValue) : null,
    new_value: entry.newValue != null ? String(entry.newValue) : null,
    command_text: entry.commandText || null,
    status: entry.status || 'pending_apply',
    auto_rollback: Boolean(entry.autoRollback),
    baseline_clients: Number(entry.baselineClients || 0),
    returned_clients: Number(entry.returnedClients || 0),
    backup_taken: Boolean(entry.backupTaken),
    operator: String(entry.operator || 'isp_admin').slice(0, 64),
    detail: entry.detail || null,
    created_at: new Date().toISOString(),
    resolved_at: null
  };
  mem.sectorChanges.unshift(row);
  if (mem.sectorChanges.length > 300) mem.sectorChanges.length = 300;
  return row;
}

export async function updateSectorChange(id, patch = {}) {
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    const { rows } = await pool.query(
      `UPDATE isp_sector_changes
       SET status = COALESCE($2, status),
           returned_clients = COALESCE($3, returned_clients),
           detail = COALESCE($4, detail),
           resolved_at = CASE WHEN $5::boolean THEN NOW() ELSE resolved_at END
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.status ?? null,
        patch.returnedClients ?? null,
        patch.detail ?? null,
        Boolean(patch.resolved)
      ]
    );
    return rows[0] || null;
  }
  const hit = mem.sectorChanges.find((c) => Number(c.id) === Number(id));
  if (!hit) return null;
  if (patch.status !== undefined) hit.status = patch.status;
  if (patch.returnedClients !== undefined) hit.returned_clients = patch.returnedClients;
  if (patch.detail !== undefined) hit.detail = patch.detail;
  if (patch.resolved) hit.resolved_at = new Date().toISOString();
  return hit;
}

export async function listSectorChanges(sectorId = null, limit = 60) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 60));
  if (await ensureIspSchema()) {
    const pool = getSharedPool();
    if (sectorId) {
      const { rows } = await pool.query(
        'SELECT * FROM isp_sector_changes WHERE sector_id = $1 ORDER BY created_at DESC LIMIT $2',
        [sectorId, lim]
      );
      return rows;
    }
    const { rows } = await pool.query('SELECT * FROM isp_sector_changes ORDER BY created_at DESC LIMIT $1', [lim]);
    return rows;
  }
  const list = sectorId ? mem.sectorChanges.filter((c) => c.sector_id === sectorId) : mem.sectorChanges;
  return list.slice(0, lim);
}
