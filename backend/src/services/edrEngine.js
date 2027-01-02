import crypto from 'node:crypto';
import { getSharedPool } from './db.js';

// =========================================================================
// CYBER SHIELD AI — LIVE EDR HOST AGENT ENGINE (WINDOWS & LINUX)
//
// Real Endpoint Detection & Response Telemetry Store + Behavioral Rules:
//  - Receives live heartbeats from real Windows (PowerShell) or Linux (Bash) hosts
//  - Tracks CPU/RAM, Running Processes, Active Foreign TCP IPs, Failed Logins
//  - Detects Suspicious Processes / LOLBins, Brute-Force Bursts, Resource Anomalies
//  - Sends Real Instant Telegram Alerts (via server TELEGRAM_BOT_TOKEN & CHAT_ID)
// =========================================================================

const SUSPICIOUS_PROC_PATTERNS = [
  { re: /\bmimikatz\b/i, label: 'Credential Dumper (Mimikatz)', severity: 'critical' },
  { re: /\b(?:nc\.exe|ncat|netcat)\b/i, label: 'Reverse Shell / Netcat Binary', severity: 'high' },
  { re: /\bxmrig\b/i, label: 'Cryptocurrency Miner (XMRig)', severity: 'high' },
  { re: /\bpsexec\b/i, label: 'Lateral Movement Tool (PsExec)', severity: 'high' },
  { re: /\b(?:meterpreter|cobaltstrike|beacon\.exe)\b/i, label: 'C2 Implant / Framework Indicator', severity: 'critical' },
  { re: /powershell[^\n]{0,60}(?:-enc|-encodedcommand)/i, label: 'Encoded PowerShell Execution', severity: 'critical' }
];

let schemaPromise = null;
const memHosts = new Map(); // hostId -> host record
const memAlerts = []; // alert records
const tgCooldowns = new Map();
let ephemeralAgentToken = null;

export function getEdrAgentToken() {
  const configured = String(process.env.EDR_AGENT_TOKEN || '').trim();
  if (configured) return configured;
  if (!ephemeralAgentToken) {
    ephemeralAgentToken = `cs-edr-${crypto.randomBytes(18).toString('hex')}`;
  }
  return ephemeralAgentToken;
}

export function verifyEdrAgentToken(candidate) {
  const expected = getEdrAgentToken();
  const cand = String(candidate || '').trim();
  if (!cand || cand.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(cand, 'utf8'), Buffer.from(expected, 'utf8'));
}

async function ensureEdrSchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS edr_hosts (
          host_id TEXT PRIMARY KEY,
          hostname TEXT NOT NULL,
          os_platform TEXT NOT NULL,
          local_ip TEXT,
          cpu_pct DOUBLE PRECISION DEFAULT 0,
          ram_pct DOUBLE PRECISION DEFAULT 0,
          failed_logins INTEGER DEFAULT 0,
          risk_score INTEGER DEFAULT 0,
          status TEXT DEFAULT 'healthy',
          processes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          connections_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS edr_alerts (
          id TEXT PRIMARY KEY,
          host_id TEXT NOT NULL,
          hostname TEXT NOT NULL,
          severity TEXT NOT NULL,
          category TEXT NOT NULL,
          title_ar TEXT NOT NULL,
          title_en TEXT NOT NULL,
          detail TEXT NOT NULL,
          telegram_sent BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      return db;
    })().catch((err) => {
      schemaPromise = null;
      console.error('[EDR] Schema init warning:', err.message);
      return null;
    });
  }
  return schemaPromise;
}

async function sendEdrTelegramAlert(text, cooldownKey, { fetchImpl = fetch } = {}) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return { sent: false };

  const now = Date.now();
  if (now < (tgCooldowns.get(cooldownKey) || 0)) return { sent: false };

  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000)
    });
    if (res.ok) {
      tgCooldowns.set(cooldownKey, now + 15 * 60 * 1000);
      return { sent: true };
    }
    return { sent: false };
  } catch {
    return { sent: false };
  }
}

export async function ingestEdrHeartbeat(payload, { fetchImpl = fetch } = {}) {
  const hostname = String(payload?.hostname || '').trim().slice(0, 80);
  if (!hostname) {
    const err = new Error('hostname is required in EDR telemetry.');
    err.statusCode = 400;
    throw err;
  }

  const osPlatform = String(payload?.os || payload?.osPlatform || 'Unknown').trim().slice(0, 64);
  const hostId = String(payload?.hostId || crypto.createHash('sha256').update(`${hostname}|${osPlatform}`).digest('hex').slice(0, 16));
  const localIp = String(payload?.localIp || '').trim().slice(0, 64) || null;
  const cpuPct = Math.max(0, Math.min(100, Number(payload?.cpuPct) || 0));
  const ramPct = Math.max(0, Math.min(100, Number(payload?.ramPct) || 0));
  const failedLogins = Math.max(0, Math.floor(Number(payload?.failedLogins) || 0));

  const processes = (Array.isArray(payload?.processes) ? payload.processes : [])
    .slice(0, 40)
    .map((p) => (typeof p === 'string' ? { name: p.slice(0, 120) } : {
      name: String(p?.name || '').slice(0, 120),
      pid: p?.pid ?? null,
      cpu: Number(p?.cpu) || 0
    }))
    .filter((p) => p.name);

  const connections = (Array.isArray(payload?.connections) ? payload.connections : [])
    .slice(0, 40)
    .map((c) => ({
      remoteIp: String(c?.remoteIp || '').slice(0, 64),
      remotePort: Number(c?.remotePort) || 0,
      process: String(c?.process || '').slice(0, 64)
    }))
    .filter((c) => c.remoteIp);

  const triggered = [];
  let riskScore = 0;

  // Rule 1: Suspicious Processes / LOLBins
  for (const proc of processes) {
    for (const rule of SUSPICIOUS_PROC_PATTERNS) {
      if (rule.re.test(proc.name)) {
        riskScore += rule.severity === 'critical' ? 45 : 30;
        triggered.push({
          severity: rule.severity,
          category: 'suspicious_process',
          titleAr: `رصد عملية خطيرة (${proc.name}) على الجهاز ${hostname}`,
          titleEn: `Suspicious Process Detected (${proc.name}) on ${hostname}`,
          detail: `${rule.label} | PID: ${proc.pid ?? 'N/A'}`
        });
      }
    }
  }

  // Rule 2: Failed Login Brute-Force Burst
  if (failedLogins >= 5) {
    riskScore += failedLogins >= 15 ? 40 : 25;
    triggered.push({
      severity: failedLogins >= 15 ? 'critical' : 'high',
      category: 'brute_force',
      titleAr: `محاولات تسجيل دخول فاشلة متكررة (${failedLogins}) على ${hostname}`,
      titleEn: `Failed Login Brute-Force Burst (${failedLogins}) on ${hostname}`,
      detail: `Detected ${failedLogins} failed authentication event(s) in recent window.`
    });
  }

  // Rule 3: Resource Exhaustion / Potential Miner
  if (cpuPct >= 95) {
    riskScore += 15;
    triggered.push({
      severity: 'medium',
      category: 'cpu_anomaly',
      titleAr: `استهلاك معالج مرتفع جداً (${cpuPct}%) على ${hostname}`,
      titleEn: `Extreme CPU Usage (${cpuPct}%) on ${hostname}`,
      detail: `CPU utilization reached ${cpuPct}% (RAM: ${ramPct}%).`
    });
  }

  riskScore = Math.min(100, riskScore);
  const status = riskScore >= 40 ? 'alert' : riskScore >= 15 ? 'warning' : 'healthy';
  const nowIso = new Date().toISOString();

  const hostRecord = {
    hostId,
    hostname,
    osPlatform,
    localIp,
    cpuPct: Number(cpuPct.toFixed(1)),
    ramPct: Number(ramPct.toFixed(1)),
    failedLogins,
    riskScore,
    status,
    processes,
    connections,
    lastSeenAt: nowIso
  };
  memHosts.set(hostId, hostRecord);

  const db = await ensureEdrSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO edr_hosts (host_id, hostname, os_platform, local_ip, cpu_pct, ram_pct, failed_logins, risk_score, status, processes_json, connections_json, last_seen_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,NOW())
         ON CONFLICT (host_id) DO UPDATE SET
           hostname = EXCLUDED.hostname,
           os_platform = EXCLUDED.os_platform,
           local_ip = EXCLUDED.local_ip,
           cpu_pct = EXCLUDED.cpu_pct,
           ram_pct = EXCLUDED.ram_pct,
           failed_logins = EXCLUDED.failed_logins,
           risk_score = EXCLUDED.risk_score,
           status = EXCLUDED.status,
           processes_json = EXCLUDED.processes_json,
           connections_json = EXCLUDED.connections_json,
           last_seen_at = NOW()`,
        [hostId, hostname, osPlatform, localIp, hostRecord.cpuPct, hostRecord.ramPct, failedLogins, riskScore, status, JSON.stringify(processes), JSON.stringify(connections)]
      );
    } catch {
      // non-fatal
    }
  }

  const savedAlerts = [];
  for (const a of triggered) {
    const tgMsg = `🛡️ <b>CYBER SHIELD EDR — تنبيه جهاز حي</b>\n⚠️ <b>${a.titleAr}</b>\n💻 ${hostname} (${osPlatform})\n📋 ${a.detail}`;
    const tg = await sendEdrTelegramAlert(tgMsg, `${hostId}:${a.category}`, { fetchImpl });
    const item = {
      id: `EDR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      hostId,
      hostname,
      ...a,
      telegramSent: tg.sent,
      createdAt: nowIso
    };
    memAlerts.unshift(item);
    if (memAlerts.length > 80) memAlerts.length = 80;
    if (db) {
      await db.query(
        `INSERT INTO edr_alerts (id, host_id, hostname, severity, category, title_ar, title_en, detail, telegram_sent)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [item.id, item.hostId, item.hostname, item.severity, item.category, item.titleAr, item.titleEn, item.detail, item.telegramSent]
      ).catch(() => {});
    }
    savedAlerts.push(item);
  }

  return { host: hostRecord, alerts: savedAlerts };
}

export async function listEdrHosts() {
  const db = await ensureEdrSchema();
  let list = [...memHosts.values()];
  if (db) {
    try {
      const { rows } = await db.query(`SELECT * FROM edr_hosts ORDER BY last_seen_at DESC LIMIT 50`);
      list = rows.map((r) => ({
        hostId: r.host_id,
        hostname: r.hostname,
        osPlatform: r.os_platform,
        localIp: r.local_ip,
        cpuPct: Number(r.cpu_pct || 0),
        ramPct: Number(r.ram_pct || 0),
        failedLogins: Number(r.failed_logins || 0),
        riskScore: Number(r.risk_score || 0),
        status: r.status || 'healthy',
        processes: r.processes_json || [],
        connections: r.connections_json || [],
        lastSeenAt: r.last_seen_at instanceof Date ? r.last_seen_at.toISOString() : String(r.last_seen_at)
      }));
    } catch {
      // use memory
    }
  }
  const now = Date.now();
  return list.map((h) => ({
    ...h,
    online: now - Date.parse(h.lastSeenAt || 0) <= 3 * 60 * 1000
  }));
}

export async function listEdrAlerts(limit = 30) {
  const lim = Math.min(80, Math.max(1, Number(limit) || 30));
  const db = await ensureEdrSchema();
  if (db) {
    try {
      const { rows } = await db.query(`SELECT * FROM edr_alerts ORDER BY created_at DESC LIMIT $1`, [lim]);
      return rows.map((r) => ({
        id: r.id,
        hostId: r.host_id,
        hostname: r.hostname,
        severity: r.severity,
        category: r.category,
        titleAr: r.title_ar,
        titleEn: r.title_en,
        detail: r.detail,
        telegramSent: Boolean(r.telegram_sent),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
      }));
    } catch {
      return memAlerts.slice(0, lim);
    }
  }
  return memAlerts.slice(0, lim);
}

export async function removeEdrHost(hostId) {
  memHosts.delete(hostId);
  const db = await ensureEdrSchema();
  if (db) {
    await db.query(`DELETE FROM edr_hosts WHERE host_id = $1`, [hostId]).catch(() => {});
  }
  return { deleted: true, hostId };
}

export function resetEdrForTests() {
  memHosts.clear();
  memAlerts.length = 0;
  tgCooldowns.clear();
  schemaPromise = null;
}
