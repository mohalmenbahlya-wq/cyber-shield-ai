import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import { getSharedPool } from './db.js';
import { performWebsiteScan } from './websiteScanner.js';
import { analyzePhishingUrl, checkIpReputation } from './securityTools.js';
import { runEmailOsint, runUsernameOsint } from './osintEngine.js';
import { runCyberShieldAiChat } from './aiEngine.js';
import { getIspOverview } from './ispEngine.js';

// =========================================================================
// SOVEREIGN SECRET GATEWAY ENGINE (Admin-Only God-Mode Command Center)
// - Live Hero & Platform Control persisted in PostgreSQL (JSON fallback)
// - AES-256-GCM Encrypted Intelligence Vault (server-side authenticated crypto)
// - Live Intruder & Security Audit Log
// - 1-Click Parallel Sovereign Omni-Scan + AI Executive Dossier
// - God-Mode AI Commander grounded in real server + MikroTik + security data
// =========================================================================

const ALLOWED_SCENES = new Set(['worldmap', 'radar', 'minimal']);
const ALLOWED_ALERTS = new Set(['normal', 'elevated', 'critical']);
const ALLOWED_SPEEDS = new Set(['calm', 'normal', 'fast']);
const ALLOWED_HIDDEN_MODULES = new Set([
  'website-scanner',
  'password-security',
  'phishing-analyzer',
  'file-hash-analyzer',
  'log-analyzer',
  'ip-reputation',
  'incident-response',
  'target-links',
  'usb-inspector',
  'iraq-threat-map',
  'osint-engine',
  'cyber-shield-lab',
  'isp-command-center',
  'ai-analyst'
]);

const DEFAULT_CONFIG = {
  scene: 'worldmap',
  alertLevel: 'normal',
  eagleEyePulse: true,
  arcSpeed: 'normal',
  bannerEnabled: false,
  bannerTextAr: '',
  bannerTextEn: '',
  privateMode: false,
  privateAccessCodeHash: '',
  hiddenModules: []
};

let schemaReadyPromise = null;
let memConfig = { ...DEFAULT_CONFIG };
let memVault = []; // { id, title, category, severity, encryptedBlob, iv, authTag, createdAt, updatedAt }
let memIntruderLog = []; // { id, eventType, ipAddress, detail, createdAt }
let memIntruderSeq = 1;
const privateUnlockAttempts = new Map();

function deriveVaultKey() {
  const secret =
    String(process.env.VAULT_ENCRYPTION_KEY || '').trim() ||
    String(process.env.AUTH_SECRET || '').trim() ||
    String(process.env.ADMIN_ACCESS_CODE || '').trim() ||
    String(process.env.ADMIN_PASSWORD || '').trim() ||
    'cybershield-ephemeral-dev-vault-key';
  return crypto.scryptSync(secret, 'cybershield-sovereign-vault-v1', 32);
}

function hashSecret(val) {
  return crypto.createHash('sha256').update(String(val), 'utf8').digest('hex');
}

function timingSafeHexEqual(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function encryptVaultPayload(plaintext) {
  const key = deriveVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext || ''), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encryptedBlob: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64')
  };
}

export function decryptVaultPayload({ encryptedBlob, iv, authTag }) {
  try {
    const key = deriveVaultKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(String(iv || ''), 'base64')
    );
    decipher.setAuthTag(Buffer.from(String(authTag || ''), 'base64'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(String(encryptedBlob || ''), 'base64')),
      decipher.final()
    ]);
    return dec.toString('utf8');
  } catch {
    return '[Encrypted record — key mismatch or corrupted ciphertext]';
  }
}

async function ensureSovereignSchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS sovereign_config (
          id TEXT PRIMARY KEY,
          config_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS sovereign_intel_vault (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'intel',
          severity TEXT NOT NULL DEFAULT 'info',
          encrypted_blob TEXT NOT NULL,
          iv TEXT NOT NULL,
          auth_tag TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS sovereign_intruder_log (
          id SERIAL PRIMARY KEY,
          event_type TEXT NOT NULL,
          ip_address TEXT NOT NULL DEFAULT 'unknown',
          detail TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      return db;
    })().catch((err) => {
      schemaReadyPromise = null;
      console.error('[SovereignVault] Schema init warning:', err.message);
      return null;
    });
  }
  return schemaReadyPromise;
}

function sanitizeConfig(raw = {}, prev = DEFAULT_CONFIG) {
  const scene = ALLOWED_SCENES.has(raw.scene) ? raw.scene : prev.scene;
  const alertLevel = ALLOWED_ALERTS.has(raw.alertLevel) ? raw.alertLevel : prev.alertLevel;
  const arcSpeed = ALLOWED_SPEEDS.has(raw.arcSpeed) ? raw.arcSpeed : prev.arcSpeed;
  const eagleEyePulse = typeof raw.eagleEyePulse === 'boolean' ? raw.eagleEyePulse : prev.eagleEyePulse;
  const bannerEnabled = typeof raw.bannerEnabled === 'boolean' ? raw.bannerEnabled : prev.bannerEnabled;
  const bannerTextAr =
    raw.bannerTextAr !== undefined ? String(raw.bannerTextAr || '').trim().slice(0, 180) : prev.bannerTextAr;
  const bannerTextEn =
    raw.bannerTextEn !== undefined ? String(raw.bannerTextEn || '').trim().slice(0, 180) : prev.bannerTextEn;
  const privateMode = typeof raw.privateMode === 'boolean' ? raw.privateMode : prev.privateMode;

  let privateAccessCodeHash = prev.privateAccessCodeHash || '';
  if (typeof raw.privateAccessCode === 'string' && raw.privateAccessCode.trim().length >= 4) {
    privateAccessCodeHash = hashSecret(raw.privateAccessCode.trim());
  }

  let hiddenModules = Array.isArray(prev.hiddenModules) ? [...prev.hiddenModules] : [];
  if (Array.isArray(raw.hiddenModules)) {
    hiddenModules = [...new Set(raw.hiddenModules.map((m) => String(m || '').trim()).filter((m) => ALLOWED_HIDDEN_MODULES.has(m)))];
  }

  return {
    scene,
    alertLevel,
    eagleEyePulse,
    arcSpeed,
    bannerEnabled,
    bannerTextAr,
    bannerTextEn,
    privateMode,
    privateAccessCodeHash,
    hiddenModules
  };
}

export function toPublicSovereignConfig(cfg = DEFAULT_CONFIG) {
  return {
    scene: cfg.scene || 'worldmap',
    alertLevel: cfg.alertLevel || 'normal',
    eagleEyePulse: cfg.eagleEyePulse !== false,
    arcSpeed: cfg.arcSpeed || 'normal',
    bannerEnabled: Boolean(cfg.bannerEnabled),
    bannerTextAr: cfg.bannerTextAr || '',
    bannerTextEn: cfg.bannerTextEn || '',
    privateMode: Boolean(cfg.privateMode),
    hasPrivateCode: Boolean(cfg.privateAccessCodeHash),
    hiddenModules: Array.isArray(cfg.hiddenModules) ? cfg.hiddenModules : []
  };
}

export async function getSovereignConfig() {
  const db = await ensureSovereignSchema();
  if (!db) return { ...memConfig };
  try {
    const { rows } = await db.query(`SELECT config_json FROM sovereign_config WHERE id = 'main' LIMIT 1`);
    if (rows.length && rows[0].config_json) {
      memConfig = sanitizeConfig(rows[0].config_json, DEFAULT_CONFIG);
    }
    return { ...memConfig };
  } catch {
    return { ...memConfig };
  }
}

export async function updateSovereignConfig(patch = {}) {
  const current = await getSovereignConfig();
  const next = sanitizeConfig(patch, current);
  memConfig = next;
  const db = await ensureSovereignSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO sovereign_config (id, config_json, updated_at)
         VALUES ('main', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET config_json = EXCLUDED.config_json, updated_at = NOW()`,
        [JSON.stringify(next)]
      );
    } catch (err) {
      console.error('[SovereignVault] Config save error:', err.message);
    }
  }
  return toPublicSovereignConfig(next);
}

export async function verifyPrivateGateCode({ code, clientIp = 'unknown' } = {}) {
  const ipKey = String(clientIp || 'unknown').split(',')[0].trim();
  const now = Date.now();
  const attempts = privateUnlockAttempts.get(ipKey) || { count: 0, start: now };
  if (now - attempts.start > 10 * 60 * 1000) {
    attempts.count = 0;
    attempts.start = now;
  }
  if (attempts.count >= 8) {
    return { ok: false, statusCode: 429, error: 'Too many unlock attempts. Try again later.' };
  }

  const cfg = await getSovereignConfig();
  const candidate = String(code || '').trim();
  const adminFallback = String(process.env.ADMIN_ACCESS_CODE || process.env.ADMIN_PASSWORD || '').trim();

  const matchesPrivate = cfg.privateAccessCodeHash && timingSafeHexEqual(hashSecret(candidate), cfg.privateAccessCodeHash);
  const matchesAdmin = adminFallback && candidate.length > 0 && timingSafeHexEqual(hashSecret(candidate), hashSecret(adminFallback));

  if (!matchesPrivate && !matchesAdmin) {
    attempts.count += 1;
    privateUnlockAttempts.set(ipKey, attempts);
    await logSovereignEvent({
      eventType: 'private_gate_failed',
      ipAddress: ipKey,
      detail: 'Invalid Private Vault access code submitted.'
    });
    return { ok: false, statusCode: 401, error: 'Invalid access code.' };
  }

  privateUnlockAttempts.delete(ipKey);
  const passPayload = Buffer.from(
    JSON.stringify({ ok: true, exp: now + 6 * 60 * 60 * 1000 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', deriveVaultKey())
    .update(passPayload)
    .digest('base64url');
  return { ok: true, passToken: `${passPayload}.${sig}` };
}

export async function logSovereignEvent({ eventType = 'event', ipAddress = 'unknown', detail = '' } = {}) {
  const cleanIp = String(ipAddress || 'unknown').split(',')[0].trim().slice(0, 64);
  const cleanType = String(eventType || 'event').trim().slice(0, 48);
  const cleanDetail = String(detail || '').trim().slice(0, 240);
  const createdAt = new Date().toISOString();

  memIntruderLog.unshift({
    id: memIntruderSeq++,
    eventType: cleanType,
    ipAddress: cleanIp,
    detail: cleanDetail,
    createdAt
  });
  if (memIntruderLog.length > 80) memIntruderLog.length = 80;

  const db = await ensureSovereignSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO sovereign_intruder_log (event_type, ip_address, detail) VALUES ($1, $2, $3)`,
        [cleanType, cleanIp, cleanDetail]
      );
    } catch {
      // non-fatal
    }
  }
}

export async function listSovereignIntruderLog(limit = 25) {
  const lim = Math.min(80, Math.max(1, Number(limit) || 25));
  const db = await ensureSovereignSchema();
  if (!db) return memIntruderLog.slice(0, lim);
  try {
    const { rows } = await db.query(
      `SELECT id, event_type, ip_address, detail, created_at
       FROM sovereign_intruder_log
       ORDER BY created_at DESC
       LIMIT $1`,
      [lim]
    );
    return rows.map((r) => ({
      id: r.id,
      eventType: r.event_type,
      ipAddress: r.ip_address,
      detail: r.detail,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
    }));
  } catch {
    return memIntruderLog.slice(0, lim);
  }
}

// ---------- AES-256-GCM Encrypted Intelligence Vault ----------
export async function listVaultEntries(searchQuery = '') {
  const q = String(searchQuery || '').trim().toLowerCase();
  const db = await ensureSovereignSchema();
  let records = [];
  if (db) {
    try {
      const { rows } = await db.query(
        `SELECT id, title, category, severity, encrypted_blob, iv, auth_tag, created_at, updated_at
         FROM sovereign_intel_vault
         ORDER BY updated_at DESC
         LIMIT 100`
      );
      records = rows.map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        severity: r.severity,
        content: decryptVaultPayload({
          encryptedBlob: r.encrypted_blob,
          iv: r.iv,
          authTag: r.auth_tag
        }),
        encryption: 'AES-256-GCM',
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
        updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at)
      }));
    } catch {
      records = [];
    }
  } else {
    records = memVault.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      severity: r.severity,
      content: decryptVaultPayload(r),
      encryption: 'AES-256-GCM',
      createdAt: r.createdAt,
      updatedAt: r.updatedAt
    }));
  }

  if (!q) return records;
  return records.filter(
    (r) =>
      r.title.toLowerCase().includes(q) ||
      r.content.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q)
  );
}

export async function createVaultEntry({ title, content, category = 'intel', severity = 'info' } = {}) {
  const cleanTitle = String(title || '').trim().slice(0, 120);
  const cleanContent = String(content || '').trim().slice(0, 6000);
  if (!cleanTitle || !cleanContent) {
    const err = new Error('Title and content are required.');
    err.statusCode = 400;
    throw err;
  }
  const cleanCategory = ['intel', 'network', 'incident', 'target', 'note'].includes(category) ? category : 'intel';
  const cleanSeverity = ['info', 'medium', 'high', 'critical'].includes(severity) ? severity : 'info';
  const id = `vlt_${crypto.randomBytes(6).toString('hex')}`;
  const enc = encryptVaultPayload(cleanContent);
  const nowIso = new Date().toISOString();

  memVault.unshift({
    id,
    title: cleanTitle,
    category: cleanCategory,
    severity: cleanSeverity,
    ...enc,
    createdAt: nowIso,
    updatedAt: nowIso
  });

  const db = await ensureSovereignSchema();
  if (db) {
    await db.query(
      `INSERT INTO sovereign_intel_vault (id, title, category, severity, encrypted_blob, iv, auth_tag, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())`,
      [id, cleanTitle, cleanCategory, cleanSeverity, enc.encryptedBlob, enc.iv, enc.authTag]
    );
  }

  return {
    id,
    title: cleanTitle,
    category: cleanCategory,
    severity: cleanSeverity,
    content: cleanContent,
    encryption: 'AES-256-GCM',
    createdAt: nowIso,
    updatedAt: nowIso
  };
}

export async function deleteVaultEntry(id) {
  const cleanId = String(id || '').trim();
  if (!cleanId) return false;
  memVault = memVault.filter((e) => e.id !== cleanId);
  const db = await ensureSovereignSchema();
  if (db) {
    await db.query(`DELETE FROM sovereign_intel_vault WHERE id = $1`, [cleanId]);
  }
  return true;
}

export async function wipeAllVaultEntries() {
  memVault = [];
  const db = await ensureSovereignSchema();
  if (db) {
    await db.query(`DELETE FROM sovereign_intel_vault`);
  }
  return true;
}

// ---------- 1-Click Parallel Sovereign Omni-Scan ----------
function classifyOmniTarget(raw) {
  const t = String(raw || '').trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) return { type: 'email', value: t };
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(t)) return { type: 'ip', value: t };
  if (/^https?:\/\//i.test(t) || /^[a-z0-9-]+(?:\.[a-z0-9-]+)+/i.test(t)) {
    const normalized = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    return { type: 'website', value: normalized };
  }
  return { type: 'username', value: t.replace(/^@+/, '') };
}

export async function runSovereignOmniScan({ target, lang = 'ar' } = {}) {
  const clean = String(target || '').trim();
  if (!clean || clean.length > 200) {
    const err = new Error('Please enter a valid domain, URL, IP, email, or username.');
    err.statusCode = 400;
    throw err;
  }

  const startedAt = Date.now();
  const classified = classifyOmniTarget(clean);
  const modules = {};

  if (classified.type === 'website') {
    let host = '';
    try {
      host = new URL(classified.value).hostname;
    } catch {
      host = '';
    }
    const [siteRes, phishRes, resolvedIp] = await Promise.allSettled([
      performWebsiteScan({ url: classified.value, authorized: true, scanMode: 'simple' }),
      analyzePhishingUrl(classified.value),
      host ? dns.lookup(host).then((r) => r.address) : Promise.resolve(null)
    ]);

    modules.website =
      siteRes.status === 'fulfilled'
        ? { ok: true, score: siteRes.value.score, grade: siteRes.value.grade, riskLevel: siteRes.value.riskLevel, summary: siteRes.value.summary, headersScore: siteRes.value.headers?.score ?? null, https: siteRes.value.https?.enabled ?? null, findingsCount: siteRes.value.findings?.length ?? 0 }
        : { ok: false, error: siteRes.reason?.message || 'Website scan unavailable' };

    modules.phishing =
      phishRes.status === 'fulfilled'
        ? { ok: true, riskScore: phishRes.value.riskScore, verdict: phishRes.value.verdict, indicatorsCount: phishRes.value.indicators?.length ?? 0 }
        : { ok: false, error: phishRes.reason?.message || 'Phishing check unavailable' };

    const ipAddr = resolvedIp.status === 'fulfilled' ? resolvedIp.value : null;
    if (ipAddr) {
      try {
        const ipRep = await checkIpReputation(ipAddr);
        modules.ip = { ok: true, ip: ipAddr, riskScore: ipRep.riskScore, verdict: ipRep.verdict, country: ipRep.geo?.country || ipRep.country || null, org: ipRep.geo?.org || ipRep.asn || null };
      } catch (e) {
        modules.ip = { ok: false, ip: ipAddr, error: e.message };
      }
    }
  } else if (classified.type === 'ip') {
    try {
      const ipRep = await checkIpReputation(classified.value);
      modules.ip = { ok: true, ip: classified.value, riskScore: ipRep.riskScore, verdict: ipRep.verdict, country: ipRep.geo?.country || ipRep.country || null, org: ipRep.geo?.org || ipRep.asn || null, threats: ipRep.threatFeeds || [] };
    } catch (e) {
      modules.ip = { ok: false, ip: classified.value, error: e.message };
    }
  } else if (classified.type === 'email') {
    const emailDomain = classified.value.split('@')[1] || '';
    const [emailRes, siteRes] = await Promise.allSettled([
      runEmailOsint({ email: classified.value }),
      emailDomain ? performWebsiteScan({ url: `https://${emailDomain}`, authorized: true, scanMode: 'simple' }) : Promise.resolve(null)
    ]);
    modules.email =
      emailRes.status === 'fulfilled'
        ? { ok: true, domain: emailDomain, securityScore: emailRes.value.securityScore ?? null, mxCount: emailRes.value.dns?.mx?.length ?? 0, spf: Boolean(emailRes.value.dns?.spf), dmarc: Boolean(emailRes.value.dns?.dmarc), breachesCount: emailRes.value.breaches?.length ?? 0 }
        : { ok: false, error: emailRes.reason?.message || 'Email OSINT failed' };
    if (siteRes.status === 'fulfilled' && siteRes.value) {
      modules.website = { ok: true, score: siteRes.value.score, grade: siteRes.value.grade, riskLevel: siteRes.value.riskLevel };
    }
  } else {
    try {
      const userRes = await runUsernameOsint({ username: classified.value });
      modules.username = {
        ok: true,
        username: classified.value,
        foundCount: userRes.foundCount ?? (userRes.matches?.length || 0),
        checkedCount: userRes.checkedCount ?? 0,
        topMatches: (userRes.matches || []).slice(0, 6).map((m) => ({ platform: m.platform, url: m.url, confidence: m.confidence }))
      };
    } catch (e) {
      modules.username = { ok: false, error: e.message };
    }
  }

  // Generate AI Executive Briefing grounded strictly in the real Omni-Scan output
  let aiBriefing = '';
  try {
    const prompt =
      lang === 'ar'
        ? `قدّم ملخصاً استخباراتياً تنفيذياً موجزاً (4-6 نقاط واضحة) لنتائج الفحص الصاروخي الحقيقي للهدف "${classified.value}" (النوع: ${classified.type}). لا تختلق أي معلومة خارج هذه البيانات:\n${JSON.stringify(modules)}`
        : `Provide a concise executive intelligence briefing (4-6 bullet points) strictly grounded in these real Omni-Scan results for target "${classified.value}" (type: ${classified.type}):\n${JSON.stringify(modules)}`;
    const ai = await runCyberShieldAiChat({ message: prompt, lang });
    aiBriefing = ai?.reply || '';
  } catch {
    aiBriefing =
      lang === 'ar'
        ? 'تم جمع النتائج الفعلية من المحركات أعلاه بنجاح (خدمة تلخيص AI غير متاحة مؤقتاً).'
        : 'Real multi-engine findings collected above (AI summary temporarily unavailable).';
  }

  return {
    target: classified.value,
    targetType: classified.type,
    durationMs: Date.now() - startedAt,
    scannedAt: new Date().toISOString(),
    modules,
    aiBriefing
  };
}

// ---------- God-Mode AI Commander (Grounded in Real Server + MikroTik + Security Data) ----------
export async function runSovereignAiCommander({ message, lang = 'ar', history = [] } = {}) {
  const cleanMsg = String(message || '').trim();
  if (!cleanMsg) {
    const err = new Error('Message is required.');
    err.statusCode = 400;
    throw err;
  }

  const [isp, intruders, cfg, vaultEntries] = await Promise.all([
    getIspOverview().catch(() => null),
    listSovereignIntruderLog(8).catch(() => []),
    getSovereignConfig().catch(() => DEFAULT_CONFIG),
    listVaultEntries('').catch(() => [])
  ]);

  const mem = process.memoryUsage();
  const liveSnapshot = {
    server: {
      uptimeMinutes: Math.round(process.uptime() / 60),
      memoryRssMb: Math.round(mem.rss / 1048576),
      heapUsedMb: Math.round(mem.heapUsed / 1048576)
    },
    sovereignState: {
      scene: cfg.scene,
      alertLevel: cfg.alertLevel,
      privateMode: cfg.privateMode,
      hiddenModulesCount: cfg.hiddenModules.length,
      encryptedVaultNotes: vaultEntries.length,
      recentSecurityEvents: intruders.slice(0, 5).map((e) => ({ type: e.eventType, ip: e.ipAddress, at: e.createdAt }))
    },
    mikrotikIsp: isp
      ? {
          connected: isp.connected,
          status: isp.status,
          cpuLoadPct: isp.telemetry?.cpuLoad ?? null,
          ramFreePct: isp.telemetry?.ramFreePct ?? null,
          pppoeActive: isp.telemetry?.pppoeActive ?? 0,
          wan1: isp.telemetry ? { name: isp.telemetry.wan1Name, up: isp.telemetry.wan1Up, rxMbps: Number(((isp.telemetry.wan1RxBps || 0) / 1e6).toFixed(1)), pingMs: isp.telemetry.wan1PingMs } : null,
          wan2: isp.telemetry ? { name: isp.telemetry.wan2Name, up: isp.telemetry.wan2Up, rxMbps: Number(((isp.telemetry.wan2RxBps || 0) / 1e6).toFixed(1)), pingMs: isp.telemetry.wan2PingMs } : null,
          activeAlerts: isp.activeAlertsCount ?? 0,
          sectors: isp.sectorsSummary || null
        }
      : { connected: false }
  };

  const contextMsg =
    lang === 'ar'
      ? `[وضع المستشار القيادي للمدير — بيانات حية حقيقية من السيرفر والمايكروتك]:\n${JSON.stringify(liveSnapshot)}\n\nسؤال المدير: ${cleanMsg}\n\nأجب باختصار واحترافية قيادية بالاعتماد على الأرقام الحقيقية أعلاه فقط.`
      : `[Sovereign Admin Commander Mode — Live Server & MikroTik Telemetry]:\n${JSON.stringify(liveSnapshot)}\n\nAdmin Question: ${cleanMsg}\n\nAnswer concisely and accurately based strictly on the real live telemetry above.`;

  const ai = await runCyberShieldAiChat({ message: contextMsg, lang, history });
  return {
    reply: ai?.reply || '',
    provider: ai?.provider || 'ai',
    snapshotAt: new Date().toISOString()
  };
}

export function resetSovereignVaultForTests() {
  memConfig = { ...DEFAULT_CONFIG };
  memVault = [];
  memIntruderLog = [];
  memIntruderSeq = 1;
  privateUnlockAttempts.clear();
}
