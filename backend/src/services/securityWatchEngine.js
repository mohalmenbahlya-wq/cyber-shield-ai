import crypto from 'node:crypto';
import tls from 'node:tls';
import { getSharedPool } from './db.js';
import { assertSafePublicHost } from './phishing/safeWebAndDomain.js';

// =========================================================================
// CYBER SHIELD AI — CONTINUOUS SECURITY WATCH 24/7 (WEBSITE GUARDIAN)
//
// Real Automated Monitoring (PostgreSQL + Memory Fallback):
//  1. Uptime & Latency (HTTP 2xx/3xx vs 5xx/Timeout)
//  2. TLS/SSL Certificate Validity & Expiry Countdown
//  3. Security Headers Regression (HSTS, CSP, X-Frame-Options, nosniff)
//  4. Homepage Defacement Integrity Hash (Normalized Title + Text SHA-256)
//  5. Real Instant Telegram Alerts (via server TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID)
// =========================================================================

let schemaPromise = null;
const memTargets = new Map(); // id -> target
const memEvents = []; // { id, targetId, url, severity, type, titleAr, titleEn, detail, telegramSent, createdAt }
const alertCooldowns = new Map(); // key -> expiresAtMs
let schedulerTimer = null;

async function ensureWatchSchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS security_watch_targets (
          id TEXT PRIMARY KEY,
          url TEXT UNIQUE NOT NULL,
          label TEXT NOT NULL,
          enabled BOOLEAN NOT NULL DEFAULT TRUE,
          telegram_alerts BOOLEAN NOT NULL DEFAULT TRUE,
          last_status TEXT NOT NULL DEFAULT 'pending',
          last_http_status INTEGER,
          last_latency_ms INTEGER,
          last_ssl_days INTEGER,
          last_headers_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          last_title TEXT,
          last_content_hash TEXT,
          last_checked_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS security_watch_events (
          id TEXT PRIMARY KEY,
          target_id TEXT NOT NULL,
          url TEXT NOT NULL,
          severity TEXT NOT NULL,
          event_type TEXT NOT NULL,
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
      console.error('[SecurityWatch] Schema init warning:', err.message);
      return null;
    });
  }
  return schemaPromise;
}

function normalizeWatchUrl(raw) {
  const input = String(raw || '').trim();
  if (!input) {
    const err = new Error('Target URL is required (e.g., https://uomus.edu.iq/).');
    err.statusCode = 400;
    throw err;
  }
  let parsed;
  try {
    parsed = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  } catch {
    const err = new Error('Invalid URL format.');
    err.statusCode = 400;
    throw err;
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    const err = new Error('Only HTTP/HTTPS targets are supported.');
    err.statusCode = 400;
    throw err;
  }
  return parsed;
}

function checkTlsCert(hostname, port = 443) {
  return new Promise((resolve) => {
    const sock = tls.connect(
      { host: hostname, port, servername: hostname, rejectUnauthorized: false, timeout: 4500 },
      () => {
        try {
          const cert = sock.getPeerCertificate();
          const authorized = sock.authorized;
          sock.end();
          if (!cert || !cert.valid_to) return resolve({ available: false, daysRemaining: null, trusted: false });
          const daysRemaining = Math.floor((Date.parse(cert.valid_to) - Date.now()) / 86400000);
          return resolve({ available: true, daysRemaining, trusted: authorized });
        } catch {
          sock.destroy();
          return resolve({ available: false, daysRemaining: null, trusted: false });
        }
      }
    );
    sock.on('error', () => resolve({ available: false, daysRemaining: null, trusted: false }));
    sock.on('timeout', () => { sock.destroy(); resolve({ available: false, daysRemaining: null, trusted: false }); });
  });
}

async function sendTelegramWatchAlert(text, cooldownKey, { fetchImpl = fetch } = {}) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return { sent: false, reason: 'not_configured' };

  const now = Date.now();
  const until = alertCooldowns.get(cooldownKey) || 0;
  if (now < until) return { sent: false, reason: 'cooldown' };

  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000)
    });
    if (res.ok) {
      alertCooldowns.set(cooldownKey, now + 15 * 60 * 1000); // 15-min cooldown per alert type
      return { sent: true };
    }
    return { sent: false, reason: `HTTP ${res.status}` };
  } catch (err) {
    return { sent: false, reason: err.message };
  }
}

async function recordWatchEvent(ev) {
  const item = {
    id: `WEV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
    ...ev,
    createdAt: new Date().toISOString()
  };
  memEvents.unshift(item);
  if (memEvents.length > 80) memEvents.length = 80;

  const db = await ensureWatchSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO security_watch_events (id, target_id, url, severity, event_type, title_ar, title_en, detail, telegram_sent)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [item.id, item.targetId, item.url, item.severity, item.type, item.titleAr, item.titleEn, item.detail, Boolean(item.telegramSent)]
      );
    } catch {
      // non-fatal
    }
  }
  return item;
}

function mapTargetRow(r) {
  return {
    id: r.id,
    url: r.url,
    label: r.label,
    enabled: Boolean(r.enabled),
    telegramAlerts: Boolean(r.telegram_alerts),
    lastStatus: r.last_status || 'pending',
    lastHttpStatus: r.last_http_status ?? null,
    lastLatencyMs: r.last_latency_ms ?? null,
    lastSslDays: r.last_ssl_days ?? null,
    lastHeaders: r.last_headers_json || {},
    lastTitle: r.last_title || null,
    lastContentHash: r.last_content_hash || null,
    lastCheckedAt: r.last_checked_at ? (r.last_checked_at instanceof Date ? r.last_checked_at.toISOString() : String(r.last_checked_at)) : null,
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
  };
}

export async function listWatchedTargets() {
  const db = await ensureWatchSchema();
  if (db) {
    try {
      const { rows } = await db.query(`SELECT * FROM security_watch_targets ORDER BY created_at DESC`);
      const list = rows.map(mapTargetRow);
      list.forEach((t) => memTargets.set(t.id, t));
      return list;
    } catch {
      return [...memTargets.values()];
    }
  }
  return [...memTargets.values()];
}

export async function listWatchEvents(limit = 30) {
  const lim = Math.min(80, Math.max(1, Number(limit) || 30));
  const db = await ensureWatchSchema();
  if (db) {
    try {
      const { rows } = await db.query(`SELECT * FROM security_watch_events ORDER BY created_at DESC LIMIT $1`, [lim]);
      return rows.map((r) => ({
        id: r.id,
        targetId: r.target_id,
        url: r.url,
        severity: r.severity,
        type: r.event_type,
        titleAr: r.title_ar,
        titleEn: r.title_en,
        detail: r.detail,
        telegramSent: Boolean(r.telegram_sent),
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
      }));
    } catch {
      return memEvents.slice(0, lim);
    }
  }
  return memEvents.slice(0, lim);
}

export async function addWatchedTarget({ url, label = '', telegramAlerts = true, allowLocalLabForTests = false }) {
  const parsed = normalizeWatchUrl(url);
  const safeCheck = await assertSafePublicHost(parsed.hostname, { allowLocalLabForTests });
  if (!safeCheck.safe && safeCheck.blocked) {
    const err = new Error(safeCheck.reason);
    err.statusCode = 403;
    throw err;
  }

  const normalizedUrl = parsed.toString();
  const existing = (await listWatchedTargets()).find((t) => t.url === normalizedUrl);
  if (existing) return existing;

  const target = {
    id: `WCH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    url: normalizedUrl,
    label: String(label || parsed.hostname).trim().slice(0, 80),
    enabled: true,
    telegramAlerts: Boolean(telegramAlerts),
    lastStatus: 'pending',
    lastHttpStatus: null,
    lastLatencyMs: null,
    lastSslDays: null,
    lastHeaders: {},
    lastTitle: null,
    lastContentHash: null,
    lastCheckedAt: null,
    createdAt: new Date().toISOString()
  };

  memTargets.set(target.id, target);
  const db = await ensureWatchSchema();
  if (db) {
    await db.query(
      `INSERT INTO security_watch_targets (id, url, label, enabled, telegram_alerts) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (url) DO NOTHING`,
      [target.id, target.url, target.label, target.enabled, target.telegramAlerts]
    );
  }
  return target;
}

export async function removeWatchedTarget(id) {
  memTargets.delete(id);
  const db = await ensureWatchSchema();
  if (db) {
    await db.query(`DELETE FROM security_watch_targets WHERE id = $1`, [id]);
  }
  return { deleted: true, id };
}

export async function checkWatchedTargetById(targetId, { fetchImpl = fetch, allowLocalLabForTests = false } = {}) {
  const targets = await listWatchedTargets();
  const target = targets.find((t) => t.id === targetId);
  if (!target) {
    const err = new Error('Watched target not found.');
    err.statusCode = 404;
    throw err;
  }

  const parsed = new URL(target.url);
  const safeCheck = await assertSafePublicHost(parsed.hostname, { allowLocalLabForTests });
  if (!safeCheck.safe && safeCheck.blocked) {
    const err = new Error(safeCheck.reason);
    err.statusCode = 403;
    throw err;
  }

  const prevHeaders = target.lastHeaders || {};
  const prevHash = target.lastContentHash;
  const prevTitle = target.lastTitle;
  const t0 = Date.now();
  const alertsTriggered = [];

  let httpStatus = 0;
  let latencyMs = 0;
  let headersSnapshot = {};
  let pageTitle = null;
  let contentHash = null;
  let status = 'healthy';
  let sslInfo = { available: false, daysRemaining: null, trusted: true };

  if (parsed.protocol === 'https:') {
    sslInfo = await checkTlsCert(parsed.hostname, Number(parsed.port) || 443);
    if (sslInfo.available && (sslInfo.daysRemaining <= 14 || !sslInfo.trusted)) {
      status = 'warning';
      alertsTriggered.push({
        severity: sslInfo.daysRemaining <= 3 || !sslInfo.trusted ? 'critical' : 'high',
        type: 'ssl_alert',
        titleAr: !sslInfo.trusted ? `شهادة SSL غير موثوقة لموقع ${target.label}` : `قرب انتهاء شهادة SSL (${sslInfo.daysRemaining} يوماً)`,
        titleEn: !sslInfo.trusted ? `Untrusted SSL Certificate on ${target.label}` : `SSL Certificate Expiring Soon (${sslInfo.daysRemaining}d left)`,
        detail: `Target: ${target.url} | Days remaining: ${sslInfo.daysRemaining} | Trusted: ${sslInfo.trusted}`
      });
    }
  }

  try {
    const res = await fetchImpl(target.url, {
      method: 'GET',
      headers: { 'User-Agent': 'CyberShieldAI-SecurityWatch/1.0' },
      signal: AbortSignal.timeout(7000)
    });
    latencyMs = Date.now() - t0;
    httpStatus = res.status;

    headersSnapshot = {
      hsts: Boolean(res.headers.get('strict-transport-security')),
      csp: Boolean(res.headers.get('content-security-policy')),
      xfo: Boolean(res.headers.get('x-frame-options')),
      nosniff: Boolean(res.headers.get('x-content-type-options'))
    };

    if (res.status >= 500) {
      status = 'down';
      alertsTriggered.push({
        severity: 'critical',
        type: 'downtime',
        titleAr: `توقف الخادم (HTTP ${res.status}) على ${target.label}`,
        titleEn: `Server Error / Downtime (HTTP ${res.status}) on ${target.label}`,
        detail: `GET ${target.url} returned HTTP ${res.status} in ${latencyMs}ms.`
      });
    } else {
      const html = (await res.text()).slice(0, 120 * 1024);
      const titleMatch = /<title[^>]*>([\s\S]{1,160}?)<\/title>/i.exec(html);
      pageTitle = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : null;
      const visibleNorm = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[^\s]*/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 4000);
      contentHash = crypto.createHash('sha256').update(`${pageTitle || ''}|${visibleNorm}`).digest('hex').slice(0, 20);

      // Detect Security Header Regression compared to prior check!
      if (target.lastCheckedAt) {
        const dropped = Object.keys(headersSnapshot).filter((k) => prevHeaders[k] === true && headersSnapshot[k] === false);
        if (dropped.length > 0) {
          status = 'warning';
          alertsTriggered.push({
            severity: 'high',
            type: 'header_regression',
            titleAr: `سقوط ترويسات أمان (${dropped.join(', ')}) في ${target.label}`,
            titleEn: `Security Header Regression (${dropped.join(', ')}) on ${target.label}`,
            detail: `Previously present header(s) disappeared: ${dropped.join(', ')}`
          });
        }

        // Detect Unexpected Homepage Defacement / Title Hijack
        if (prevHash && contentHash !== prevHash && prevTitle && pageTitle && prevTitle !== pageTitle) {
          status = 'warning';
          alertsTriggered.push({
            severity: 'critical',
            type: 'defacement_change',
            titleAr: `تغيير مفاجئ في عنوان ومحتوى الصفحة الرئيسية لموقع ${target.label}`,
            titleEn: `Unexpected Homepage Title/Content Change (Possible Defacement) on ${target.label}`,
            detail: `Title changed: "${prevTitle}" -> "${pageTitle}" | Hash: ${prevHash} -> ${contentHash}`
          });
        }
      }
    }
  } catch (err) {
    latencyMs = Date.now() - t0;
    status = 'down';
    alertsTriggered.push({
      severity: 'critical',
      type: 'downtime',
      titleAr: `الموقع غير قابل للوصول (Downtime): ${target.label}`,
      titleEn: `Website Unreachable (Downtime): ${target.label}`,
      detail: `Failed to reach ${target.url}: ${err.message}`
    });
  }

  // Persist triggered events & dispatch real Telegram alerts
  const savedEvents = [];
  for (const a of alertsTriggered) {
    let tgSent = false;
    if (target.telegramAlerts) {
      const msg = `🛡️ <b>CYBER SHIELD AI — الحارس المستمر 24/7</b>\n⚠️ <b>${a.titleAr}</b>\n🌐 ${target.url}\n📋 ${a.detail}`;
      const tg = await sendTelegramWatchAlert(msg, `${target.id}:${a.type}`, { fetchImpl });
      tgSent = tg.sent;
    }
    savedEvents.push(await recordWatchEvent({ targetId: target.id, url: target.url, ...a, telegramSent: tgSent }));
  }

  const nowIso = new Date().toISOString();
  const updated = {
    ...target,
    lastStatus: status,
    lastHttpStatus: httpStatus || null,
    lastLatencyMs: latencyMs,
    lastSslDays: sslInfo.daysRemaining,
    lastHeaders: headersSnapshot,
    lastTitle: pageTitle ?? target.lastTitle,
    lastContentHash: contentHash ?? target.lastContentHash,
    lastCheckedAt: nowIso
  };
  memTargets.set(updated.id, updated);

  const db = await ensureWatchSchema();
  if (db) {
    try {
      await db.query(
        `UPDATE security_watch_targets
         SET last_status=$2, last_http_status=$3, last_latency_ms=$4, last_ssl_days=$5,
             last_headers_json=$6::jsonb, last_title=$7, last_content_hash=$8, last_checked_at=NOW()
         WHERE id=$1`,
        [updated.id, updated.lastStatus, updated.lastHttpStatus, updated.lastLatencyMs, updated.lastSslDays, JSON.stringify(updated.lastHeaders), updated.lastTitle, updated.lastContentHash]
      );
    } catch {
      // non-fatal
    }
  }

  return { target: updated, alerts: savedEvents };
}

export async function runAllWatchedTargetsCheck({ fetchImpl = fetch, allowLocalLabForTests = false } = {}) {
  const targets = (await listWatchedTargets()).filter((t) => t.enabled);
  const results = [];
  for (const t of targets) {
    results.push(await checkWatchedTargetById(t.id, { fetchImpl, allowLocalLabForTests }));
  }
  return results;
}

export function getSecurityWatchMeta() {
  return {
    schedulerActive: Boolean(schedulerTimer),
    telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
  };
}

export function startSecurityWatchScheduler(intervalMinutes = 15) {
  if (schedulerTimer) return;
  const ms = Math.max(5, Number(intervalMinutes) || 15) * 60 * 1000;
  schedulerTimer = setInterval(() => {
    runAllWatchedTargetsCheck().catch(() => {});
  }, ms);
  schedulerTimer.unref?.();
}

export function resetSecurityWatchForTests() {
  memTargets.clear();
  memEvents.length = 0;
  alertCooldowns.clear();
  schemaPromise = null;
}
