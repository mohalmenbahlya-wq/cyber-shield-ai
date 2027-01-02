import crypto from 'node:crypto';
import { getSharedPool, checkDatabaseHealth } from './db.js';
import { encryptVaultPayload, decryptVaultPayload, getSovereignConfig, updateSovereignConfig, toPublicSovereignConfig } from './sovereignVault.js';
import { getAiProvidersStatus } from './aiEngine.js';

// =========================================================================
// CYBER SHIELD AI — SOVEREIGN SUPER ADMIN CONTROL PLANE ENGINE
//
// Real, PostgreSQL-backed (with clean memory fallback) Control Plane:
//   - Dynamic Pages & Tools Registry (add/edit/delete/hide/disable)
//   - Dynamic Modules & Plugins Registry (zero-code platform expansion)
//   - Live Design Theme & Arabic/English Content/i18n Override Engine
//   - Real RFC 6238 TOTP MFA (pure Node crypto, AES-256-GCM encrypted secret)
//   - User/Operator Accounts (admin/analyst/viewer — Owner immutable) + IP Bans
//   - Masked API Integrations Registry + AES-256 Runtime Overrides + Real Live Tests
//   - Real API Telemetry & Error Ring Buffer + DB/System Health Monitoring
//   - Versioned Snapshots, Backups & 1-Click Rollback
//   - Immutable Sovereign Audit Log
// =========================================================================

export const BUILTIN_PAGES_DEFAULT = [
  { id: 'dashboard', path: '/app', group: 'overview', titleAr: 'لوحة القيادة الرئيسية', titleEn: 'Executive Dashboard', visible: true, enabled: true, builtin: true, order: 1 },
  { id: 'cyber-shield-lab', path: '/app/cyber-shield-lab', group: 'overview', titleAr: 'المختبر السيبراني المستقل', titleEn: 'Cyber Shield Lab', visible: true, enabled: true, builtin: true, order: 2 },
  { id: 'osint-engine', path: '/app/osint-engine', group: 'overview', titleAr: 'محرك استخبارات OSINT', titleEn: 'OSINT Engine', visible: true, enabled: true, builtin: true, order: 3 },
  { id: 'isp-command-center', path: '/app/isp-command-center', group: 'overview', titleAr: 'مركز قيادة ISP / MikroTik', titleEn: 'ISP Command Center', visible: true, enabled: true, builtin: true, order: 4 },
  { id: 'ai-analyst', path: '/app/ai-analyst', group: 'overview', titleAr: 'المساعد الأمني الذكي AI', titleEn: 'AI Security Brain', visible: true, enabled: true, builtin: true, order: 5 },
  { id: 'website-scanner', path: '/app/website-scanner', group: 'modules', titleAr: 'فاحص أمان المواقع + HUNTER X', titleEn: 'Website Scanner + HUNTER X', visible: true, enabled: true, builtin: true, order: 7 },
  { id: 'phishing-analyzer', path: '/app/phishing-analyzer', group: 'modules', titleAr: 'محرك استخبارات التصيّد', titleEn: 'Phishing Intelligence Engine', visible: true, enabled: true, builtin: true, order: 8 },
  { id: 'password-security', path: '/app/password-security', group: 'modules', titleAr: 'مختبر أمان كلمات المرور', titleEn: 'Password Security Lab', visible: true, enabled: true, builtin: true, order: 9 },
  { id: 'file-hash-analyzer', path: '/app/file-hash-analyzer', group: 'modules', titleAr: 'محلل بصمة الملفات', titleEn: 'File Hash Analyzer', visible: true, enabled: true, builtin: true, order: 10 },
  { id: 'log-analyzer', path: '/app/log-analyzer', group: 'modules', titleAr: 'محلل السجلات الأمنية', titleEn: 'Security Log Analyzer', visible: true, enabled: true, builtin: true, order: 11 },
  { id: 'ip-reputation', path: '/app/ip-reputation', group: 'modules', titleAr: 'فاحص سمعة IP', titleEn: 'IP Reputation Checker', visible: true, enabled: true, builtin: true, order: 12 },
  { id: 'incident-response', path: '/app/incident-response', group: 'modules', titleAr: 'مساعد الاستجابة للحوادث', titleEn: 'Incident Response Assistant', visible: true, enabled: true, builtin: true, order: 13 },
  { id: 'target-links', path: '/app/target-links', group: 'modules', titleAr: 'مولّد روابط الأجهزة', titleEn: 'Target Link Intelligence', visible: true, enabled: true, builtin: true, order: 14 },
  { id: 'usb-inspector', path: '/app/usb-inspector', group: 'modules', titleAr: 'فاحص أجهزة USB', titleEn: 'USB Device Inspector', visible: true, enabled: true, builtin: true, order: 15 },
  { id: 'iraq-threat-map', path: '/app/iraq-threat-map', group: 'modules', titleAr: 'خريطة تهديدات العراق', titleEn: 'Iraq Threat Intelligence Map', visible: true, enabled: true, builtin: true, order: 15 },
  { id: 'security-watch', path: '/app/security-watch', group: 'overview', titleAr: 'الحارس المستمر 24/7', titleEn: '24/7 Security Watch', visible: true, enabled: true, builtin: true, order: 16 },
  { id: 'command-center-3d', path: '/app/command-center-3d', group: 'overview', titleAr: 'غرفة القيادة السيبرانية 3D', titleEn: '3D Command Center', visible: true, enabled: true, builtin: true, order: 17 },
  { id: 'zero-knowledge-vault', path: '/app/zero-knowledge-vault', group: 'overview', titleAr: 'الخزينة العسكرية وتقسيم المفاتيح', titleEn: 'Zero-Knowledge Vault', visible: true, enabled: true, builtin: true, order: 18 },
  { id: 'edr-agent', path: '/app/edr-agent', group: 'overview', titleAr: 'وكيل الحماية الحي EDR', titleEn: 'Live EDR Agent', visible: true, enabled: true, builtin: true, order: 19 }
];

const DEFAULT_DESIGN = {
  preset: 'sovereign-royal',
  primaryAccent: '#00d2ff',
  secondaryAccent: '#a855f7',
  goldAccent: '#f59e0b',
  canvasBg: '#03050e',
  animationsMode: 'full', // 'full' | 'reduced' | 'off'
  customLogoUrl: '',
  customBrandTitle: 'CYBER SHIELD AI',
  customHeroBgUrl: '',
  borderRadiusScale: 'luxury'
};

const DEFAULT_CONTROL_STATE = {
  pages: BUILTIN_PAGES_DEFAULT.map((p) => ({ ...p })),
  customPages: [], // { id, slug, titleAr, titleEn, subtitleAr, subtitleEn, bodyAr, bodyEn, badge, group, visible, enabled, createdAt, updatedAt }
  plugins: [], // { id, nameAr, nameEn, descriptionAr, descriptionEn, type: 'widget'|'tool_launcher'|'banner'|'api_widget', placement: 'dashboard'|'sidebar', targetUrl, icon, badge, enabled, config, createdAt }
  toolSettings: {}, // { [toolId]: { rateLimitPerMin, maintenanceMessageAr, maintenanceMessageEn, featured } }
  design: { ...DEFAULT_DESIGN },
  i18nOverrides: { ar: {}, en: {} },
  bannedIps: [], // { ip, reason, bannedAt }
  mfa: { enabled: false, encryptedSecret: null, enrolledAt: null }
};

export const INTEGRATIONS_CATALOG = [
  { id: 'database', name: 'PostgreSQL Database', envVar: 'DATABASE_URL', category: 'Core Infrastructure', testType: 'db' },
  { id: 'virustotal', name: 'VirusTotal v3', envVar: 'VIRUSTOTAL_API_KEY', category: 'Threat Intelligence', testType: 'virustotal' },
  { id: 'google_safe_browsing', name: 'Google Safe Browsing v4', envVar: 'GOOGLE_SAFE_BROWSING_API_KEY', category: 'Threat Intelligence', testType: 'gsb' },
  { id: 'urlhaus', name: 'URLhaus (abuse.ch)', envVar: 'URLHAUS_AUTH_KEY', category: 'Threat Intelligence', testType: 'urlhaus' },
  { id: 'alienvault_otx', name: 'AlienVault OTX', envVar: 'OTX_API_KEY', category: 'Threat Intelligence', testType: 'otx' },
  { id: 'openphish', name: 'OpenPhish Community Feed', envVar: null, category: 'Threat Intelligence', testType: 'openphish' },
  { id: 'phishtank', name: 'PhishTank', envVar: 'PHISHTANK_API_KEY', category: 'Threat Intelligence', testType: 'phishtank' },
  { id: 'gemini', name: 'Google Gemini AI', envVar: 'GEMINI_API_KEY', category: 'AI Security Brain', testType: 'ai_status' },
  { id: 'groq', name: 'Groq LPU Inference', envVar: 'GROQ_API_KEY', category: 'AI Security Brain', testType: 'ai_status' },
  { id: 'openai', name: 'OpenAI API', envVar: 'OPENAI_API_KEY', category: 'AI Security Brain', testType: 'ai_status' },
  { id: 'telegram', name: 'Telegram NOC Alerts', envVar: 'TELEGRAM_BOT_TOKEN', category: 'NOC Alerting', testType: 'telegram' },
  { id: 'serpapi', name: 'SerpAPI OSINT Search', envVar: 'SERPAPI_API_KEY', category: 'OSINT', testType: 'env_check' }
];

// ---------- In-Memory State & Real Telemetry Ring Buffer ----------
let schemaPromise = null;
let memControlState = structuredClone(DEFAULT_CONTROL_STATE);
let memUsers = []; // { id, username, displayName, role, status: 'active'|'banned', passwordHash, createdAt, lastLoginAt }
let memSnapshots = []; // { id, label, actor, stateJson, sovereignConfigJson, checksum, createdAt }
let memAuditLog = []; // { id, actor, role, action, target, ipAddress, status, details, createdAt }
let memEncryptedSecrets = new Map(); // envVar -> { encryptedBlob, iv, authTag, updatedAt }
let auditSeq = 1;

// Real Live API Telemetry (populated by Express middleware in server.js)
const apiMetrics = {
  startedAt: new Date().toISOString(),
  totalRequests: 0,
  status2xx: 0,
  status4xx: 0,
  status5xx: 0,
  totalLatencyMs: 0,
  routeCounts: new Map(),
  recentErrors: [] // { id, method, path, statusCode, message, ip, timestamp }
};

export function recordApiTelemetry({ method, path, statusCode, latencyMs, ip, errorMessage = null }) {
  apiMetrics.totalRequests += 1;
  apiMetrics.totalLatencyMs += Number(latencyMs || 0);
  if (statusCode >= 500) apiMetrics.status5xx += 1;
  else if (statusCode >= 400) apiMetrics.status4xx += 1;
  else apiMetrics.status2xx += 1;

  const cleanRoute = String(path || '/').split('?')[0].slice(0, 80);
  apiMetrics.routeCounts.set(cleanRoute, (apiMetrics.routeCounts.get(cleanRoute) || 0) + 1);
  if (apiMetrics.routeCounts.size > 120) {
    const oldestKey = apiMetrics.routeCounts.keys().next().value;
    if (oldestKey) apiMetrics.routeCounts.delete(oldestKey);
  }

  if (statusCode >= 400) {
    apiMetrics.recentErrors.unshift({
      id: `ERR-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      method: String(method || 'GET'),
      path: cleanRoute,
      statusCode,
      message: String(errorMessage || `HTTP ${statusCode}`).slice(0, 200),
      ip: String(ip || 'unknown').split(',')[0].trim(),
      timestamp: new Date().toISOString()
    });
    if (apiMetrics.recentErrors.length > 50) apiMetrics.recentErrors.length = 50;
  }
}

export function isIpBanned(clientIp) {
  const ip = String(clientIp || '').split(',')[0].trim();
  if (!ip) return false;
  return (memControlState.bannedIps || []).some((b) => b.ip === ip);
}

// ---------- PostgreSQL Schema Initialization ----------
async function ensureControlPlaneSchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS sovereign_control_state (
          id TEXT PRIMARY KEY,
          state_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS sovereign_users (
          id TEXT PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          display_name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'viewer',
          status TEXT NOT NULL DEFAULT 'active',
          password_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_login_at TIMESTAMPTZ
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS sovereign_snapshots (
          id TEXT PRIMARY KEY,
          label TEXT NOT NULL,
          actor TEXT NOT NULL DEFAULT 'owner',
          state_json JSONB NOT NULL,
          sovereign_config_json JSONB NOT NULL,
          checksum TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS sovereign_audit_log (
          id SERIAL PRIMARY KEY,
          actor TEXT NOT NULL DEFAULT 'owner',
          role TEXT NOT NULL DEFAULT 'owner',
          action TEXT NOT NULL,
          target TEXT NOT NULL DEFAULT '',
          ip_address TEXT NOT NULL DEFAULT 'unknown',
          status TEXT NOT NULL DEFAULT 'ok',
          details TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS sovereign_encrypted_secrets (
          env_var TEXT PRIMARY KEY,
          encrypted_blob TEXT NOT NULL,
          iv TEXT NOT NULL,
          auth_tag TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      return db;
    })().catch((err) => {
      schemaPromise = null;
      console.error('[SovereignControlPlane] Schema init warning:', err.message);
      return null;
    });
  }
  return schemaPromise;
}

// ---------- Real RFC 6238 TOTP MFA (Pure Node Crypto — Zero External Dependencies) ----------
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLen = 20) {
  const bytes = crypto.randomBytes(byteLen);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

function decodeBase32(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpCode(base32Secret, timeMs = Date.now(), stepSec = 30) {
  const key = decodeBase32(base32Secret);
  const counter = Math.floor(timeMs / 1000 / stepSec);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(codeInt % 1000000).padStart(6, '0');
}

export function verifyTotpCode(base32Secret, candidateCode, timeMs = Date.now()) {
  const clean = String(candidateCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = generateTotpCode(base32Secret, timeMs + offset * 30000);
    if (crypto.timingSafeEqual(Buffer.from(clean, 'utf8'), Buffer.from(expected, 'utf8'))) {
      return true;
    }
  }
  return false;
}

// ---------- State Hydration & Sanitization ----------
function mergeBuiltinPages(savedPages = []) {
  const byId = new Map();
  if (Array.isArray(savedPages)) {
    savedPages.forEach((p) => {
      if (p && p.id) byId.set(String(p.id), p);
    });
  }
  return BUILTIN_PAGES_DEFAULT.map((def) => {
    const saved = byId.get(def.id);
    if (!saved) return { ...def };
    return {
      ...def,
      titleAr: String(saved.titleAr || def.titleAr).slice(0, 80),
      titleEn: String(saved.titleEn || def.titleEn).slice(0, 80),
      group: saved.group === 'overview' || saved.group === 'modules' ? saved.group : def.group,
      visible: typeof saved.visible === 'boolean' ? saved.visible : def.visible,
      enabled: typeof saved.enabled === 'boolean' ? saved.enabled : def.enabled,
      order: Number.isFinite(Number(saved.order)) ? Number(saved.order) : def.order
    };
  }).sort((a, b) => a.order - b.order);
}

function sanitizeSlug(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function sanitizeCustomPages(list = []) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list.slice(0, 40)) {
    const slug = sanitizeSlug(raw?.slug || raw?.id || raw?.titleEn || '');
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({
      id: raw.id || `page_${slug}`,
      slug,
      path: `/app/p/${slug}`,
      titleAr: String(raw.titleAr || slug).trim().slice(0, 90),
      titleEn: String(raw.titleEn || slug).trim().slice(0, 90),
      subtitleAr: String(raw.subtitleAr || '').trim().slice(0, 220),
      subtitleEn: String(raw.subtitleEn || '').trim().slice(0, 220),
      bodyAr: String(raw.bodyAr || '').slice(0, 8000),
      bodyEn: String(raw.bodyEn || '').slice(0, 8000),
      badge: String(raw.badge || 'CUSTOM').trim().slice(0, 32),
      group: raw.group === 'overview' ? 'overview' : 'modules',
      visible: raw.visible !== false,
      enabled: raw.enabled !== false,
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
  }
  return out;
}

function sanitizePlugins(list = []) {
  if (!Array.isArray(list)) return [];
  const allowedTypes = new Set(['widget', 'tool_launcher', 'banner', 'api_widget']);
  const allowedPlacements = new Set(['dashboard', 'sidebar']);
  return list.slice(0, 40).map((raw) => ({
    id: String(raw.id || `plg_${crypto.randomBytes(4).toString('hex')}`).slice(0, 48),
    nameAr: String(raw.nameAr || raw.nameEn || 'وحدة مخصصة').trim().slice(0, 80),
    nameEn: String(raw.nameEn || raw.nameAr || 'Custom Module').trim().slice(0, 80),
    descriptionAr: String(raw.descriptionAr || '').trim().slice(0, 240),
    descriptionEn: String(raw.descriptionEn || '').trim().slice(0, 240),
    type: allowedTypes.has(raw.type) ? raw.type : 'widget',
    placement: allowedPlacements.has(raw.placement) ? raw.placement : 'dashboard',
    targetUrl: String(raw.targetUrl || '').trim().slice(0, 300),
    badge: String(raw.badge || 'PLUGIN').trim().slice(0, 24),
    enabled: raw.enabled !== false,
    config: raw.config && typeof raw.config === 'object' ? raw.config : {},
    createdAt: raw.createdAt || new Date().toISOString()
  }));
}

function sanitizeColorHex(val, fallback) {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

function sanitizeSafeUrl(val) {
  const s = String(val || '').trim().slice(0, 350);
  if (!s) return '';
  if (s.startsWith('/') || /^https?:\/\//i.test(s)) return s;
  return '';
}

function sanitizeDesign(raw = {}, prev = DEFAULT_DESIGN) {
  const allowedModes = new Set(['full', 'reduced', 'off']);
  return {
    preset: String(raw.preset || prev.preset || 'sovereign-royal').slice(0, 40),
    primaryAccent: sanitizeColorHex(raw.primaryAccent, prev.primaryAccent || DEFAULT_DESIGN.primaryAccent),
    secondaryAccent: sanitizeColorHex(raw.secondaryAccent, prev.secondaryAccent || DEFAULT_DESIGN.secondaryAccent),
    goldAccent: sanitizeColorHex(raw.goldAccent, prev.goldAccent || DEFAULT_DESIGN.goldAccent),
    canvasBg: sanitizeColorHex(raw.canvasBg, prev.canvasBg || DEFAULT_DESIGN.canvasBg),
    animationsMode: allowedModes.has(raw.animationsMode) ? raw.animationsMode : prev.animationsMode || 'full',
    customLogoUrl: raw.customLogoUrl !== undefined ? sanitizeSafeUrl(raw.customLogoUrl) : prev.customLogoUrl || '',
    customBrandTitle:
      raw.customBrandTitle !== undefined
        ? String(raw.customBrandTitle || '').trim().slice(0, 60) || 'CYBER SHIELD AI'
        : prev.customBrandTitle || 'CYBER SHIELD AI',
    customHeroBgUrl: raw.customHeroBgUrl !== undefined ? sanitizeSafeUrl(raw.customHeroBgUrl) : prev.customHeroBgUrl || '',
    borderRadiusScale: raw.borderRadiusScale === 'sharp' ? 'sharp' : 'luxury'
  };
}

function sanitizeI18nOverrides(raw = {}, prev = { ar: {}, en: {} }) {
  const cleanMap = (obj) => {
    const out = {};
    if (!obj || typeof obj !== 'object') return out;
    for (const [k, v] of Object.entries(obj).slice(0, 120)) {
      const key = String(k || '').trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
      const val = String(v || '').trim().slice(0, 320);
      if (key && val) out[key] = val;
    }
    return out;
  };
  return {
    ar: raw.ar !== undefined ? cleanMap(raw.ar) : prev.ar || {},
    en: raw.en !== undefined ? cleanMap(raw.en) : prev.en || {}
  };
}

function sanitizeControlState(raw = {}, prev = DEFAULT_CONTROL_STATE) {
  return {
    pages: raw.pages !== undefined ? mergeBuiltinPages(raw.pages) : mergeBuiltinPages(prev.pages),
    customPages: raw.customPages !== undefined ? sanitizeCustomPages(raw.customPages) : prev.customPages || [],
    plugins: raw.plugins !== undefined ? sanitizePlugins(raw.plugins) : prev.plugins || [],
    toolSettings: raw.toolSettings && typeof raw.toolSettings === 'object' ? raw.toolSettings : prev.toolSettings || {},
    design: raw.design !== undefined ? sanitizeDesign(raw.design, prev.design) : prev.design || { ...DEFAULT_DESIGN },
    i18nOverrides:
      raw.i18nOverrides !== undefined
        ? sanitizeI18nOverrides(raw.i18nOverrides, prev.i18nOverrides)
        : prev.i18nOverrides || { ar: {}, en: {} },
    bannedIps: Array.isArray(raw.bannedIps)
      ? raw.bannedIps
          .filter((b) => b && typeof b.ip === 'string' && b.ip.trim())
          .slice(0, 200)
          .map((b) => ({
            ip: b.ip.trim().slice(0, 64),
            reason: String(b.reason || 'Banned by Owner').slice(0, 160),
            bannedAt: b.bannedAt || new Date().toISOString()
          }))
      : prev.bannedIps || [],
    mfa: prev.mfa || { enabled: false, encryptedSecret: null, enrolledAt: null }
  };
}

export async function getControlPlaneState() {
  const db = await ensureControlPlaneSchema();
  if (!db) return structuredClone(memControlState);
  try {
    const { rows } = await db.query(`SELECT state_json FROM sovereign_control_state WHERE id = 'main' LIMIT 1`);
    if (rows.length && rows[0].state_json) {
      const merged = sanitizeControlState(rows[0].state_json, DEFAULT_CONTROL_STATE);
      merged.mfa = rows[0].state_json.mfa || { enabled: false, encryptedSecret: null, enrolledAt: null };
      memControlState = merged;
    }
    return structuredClone(memControlState);
  } catch {
    return structuredClone(memControlState);
  }
}

async function persistControlPlaneState(nextState) {
  memControlState = structuredClone(nextState);
  const db = await ensureControlPlaneSchema();
  if (!db) return;
  try {
    await db.query(
      `INSERT INTO sovereign_control_state (id, state_json, updated_at)
       VALUES ('main', $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = NOW()`,
      [JSON.stringify(nextState)]
    );
  } catch (err) {
    console.error('[SovereignControlPlane] Persist error:', err.message);
  }
}

export function toPublicControlPlane(state = DEFAULT_CONTROL_STATE) {
  // Strictly strips MFA secrets & banned IPs from public payload!
  return {
    pages: mergeBuiltinPages(state.pages),
    customPages: (state.customPages || []).filter((p) => p.visible !== false),
    plugins: (state.plugins || []).filter((p) => p.enabled !== false),
    toolSettings: state.toolSettings || {},
    design: state.design || { ...DEFAULT_DESIGN },
    i18nOverrides: state.i18nOverrides || { ar: {}, en: {} }
  };
}

export function toOwnerControlPlane(state = DEFAULT_CONTROL_STATE) {
  return {
    pages: mergeBuiltinPages(state.pages),
    customPages: state.customPages || [],
    plugins: state.plugins || [],
    toolSettings: state.toolSettings || {},
    design: state.design || { ...DEFAULT_DESIGN },
    i18nOverrides: state.i18nOverrides || { ar: {}, en: {} },
    bannedIps: state.bannedIps || [],
    mfaStatus: {
      enabled: Boolean(state.mfa?.enabled && state.mfa?.encryptedSecret),
      enrolledAt: state.mfa?.enrolledAt || null
    }
  };
}

export async function updateControlPlaneState(patch = {}, { actor = 'owner', ipAddress = 'unknown', createAutoSnapshot = false, snapshotLabel = '' } = {}) {
  const current = await getControlPlaneState();
  if (createAutoSnapshot) {
    await createBackupSnapshot({
      label: snapshotLabel || `Auto-backup before update`,
      actor
    });
  }
  const next = sanitizeControlState(patch, current);
  next.mfa = current.mfa; // MFA cannot be overwritten via generic state patch!
  await persistControlPlaneState(next);

  // Sync hidden modules into sovereign_config for seamless backward compatibility!
  const hiddenIds = next.pages.filter((p) => !p.visible && p.id !== 'dashboard').map((p) => p.id);
  await updateSovereignConfig({ hiddenModules: hiddenIds }).catch(() => {});

  await writeAuditLog({
    actor,
    role: 'owner',
    action: 'control_plane_updated',
    target: Object.keys(patch).join(', '),
    ipAddress,
    status: 'ok',
    details: `Updated control plane sections: ${Object.keys(patch).join(', ')}`
  });

  return toOwnerControlPlane(next);
}

// ---------- Owner MFA Enrollment & Verification ----------
const pendingMfaEnrollments = new Map(); // ownerSub -> { secret, createdAt }

export async function isOwnerMfaEnabled() {
  const state = await getControlPlaneState();
  return Boolean(state.mfa?.enabled && state.mfa?.encryptedSecret);
}

export async function verifyOwnerMfaTotp(code) {
  const state = await getControlPlaneState();
  if (!state.mfa?.enabled || !state.mfa?.encryptedSecret) return true;
  const secret = decryptVaultPayload(state.mfa.encryptedSecret);
  if (!secret || secret.startsWith('[Encrypted record')) return false;
  return verifyTotpCode(secret, code);
}

export function beginOwnerMfaSetup(ownerUsername = 'owner') {
  const secret = generateBase32Secret(20);
  pendingMfaEnrollments.set(ownerUsername, { secret, createdAt: Date.now() });
  const issuer = encodeURIComponent('CYBER SHIELD AI');
  const account = encodeURIComponent(`Owner:${ownerUsername}`);
  const otpauthUri = `otpauth://totp/${issuer}:${account}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
  return { secret, otpauthUri };
}

export async function confirmOwnerMfaSetup({ ownerUsername = 'owner', totpCode, ipAddress = 'unknown' }) {
  const pending = pendingMfaEnrollments.get(ownerUsername);
  if (!pending || Date.now() - pending.createdAt > 15 * 60 * 1000) {
    const err = new Error('MFA enrollment expired or not started. Start MFA setup again.');
    err.statusCode = 400;
    throw err;
  }
  if (!verifyTotpCode(pending.secret, totpCode)) {
    const err = new Error('Invalid 6-digit authenticator code.');
    err.statusCode = 400;
    throw err;
  }
  const current = await getControlPlaneState();
  current.mfa = {
    enabled: true,
    encryptedSecret: encryptVaultPayload(pending.secret),
    enrolledAt: new Date().toISOString()
  };
  await persistControlPlaneState(current);
  pendingMfaEnrollments.delete(ownerUsername);

  await writeAuditLog({
    actor: ownerUsername,
    role: 'owner',
    action: 'mfa_enabled',
    target: 'owner_account',
    ipAddress,
    status: 'ok',
    details: 'Owner enrolled and verified RFC 6238 TOTP MFA.'
  });
  return { enabled: true, enrolledAt: current.mfa.enrolledAt };
}

export async function disableOwnerMfa({ ownerUsername = 'owner', totpCode, ipAddress = 'unknown' }) {
  const ok = await verifyOwnerMfaTotp(totpCode);
  if (!ok) {
    const err = new Error('Valid 6-digit MFA code required to disable MFA.');
    err.statusCode = 401;
    throw err;
  }
  const current = await getControlPlaneState();
  current.mfa = { enabled: false, encryptedSecret: null, enrolledAt: null };
  await persistControlPlaneState(current);

  await writeAuditLog({
    actor: ownerUsername,
    role: 'owner',
    action: 'mfa_disabled',
    target: 'owner_account',
    ipAddress,
    status: 'ok',
    details: 'Owner disabled TOTP MFA after verifying active code.'
  });
  return { enabled: false };
}

// ---------- User & Role Management (Owner-Immutable RBAC) ----------
function hashUserPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyUserPassword(password, storedHash) {
  const [salt, expectedHex] = String(storedHash || '').split(':');
  if (!salt || !expectedHex) return false;
  const computed = crypto.scryptSync(String(password), salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export async function listManagedUsers() {
  const db = await ensureControlPlaneSchema();
  if (!db) {
    return memUsers.map(({ passwordHash, ...safe }) => safe);
  }
  try {
    const { rows } = await db.query(
      `SELECT id, username, display_name, role, status, created_at, last_login_at
       FROM sovereign_users ORDER BY created_at DESC`
    );
    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      role: r.role,
      status: r.status,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      lastLoginAt: r.last_login_at ? (r.last_login_at instanceof Date ? r.last_login_at.toISOString() : String(r.last_login_at)) : null
    }));
  } catch {
    return memUsers.map(({ passwordHash, ...safe }) => safe);
  }
}

export async function createManagedUser({ username, displayName, role = 'viewer', password }, { actor = 'owner', ipAddress = 'unknown' } = {}) {
  const cleanUser = String(username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40);
  const cleanName = String(displayName || cleanUser).trim().slice(0, 80);
  const allowedRoles = new Set(['admin', 'analyst', 'viewer']); // NEVER allows creating another 'owner'!
  if (!cleanUser || cleanUser.length < 3 || cleanUser === 'owner') {
    const err = new Error('Valid username (min 3 chars, cannot be "owner") is required.');
    err.statusCode = 400;
    throw err;
  }
  if (!allowedRoles.has(role)) {
    const err = new Error('Role must be admin, analyst, or viewer. Owner role cannot be delegated.');
    err.statusCode = 400;
    throw err;
  }
  if (String(password || '').length < 8) {
    const err = new Error('Password must be at least 8 characters.');
    err.statusCode = 400;
    throw err;
  }

  const id = `USR-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
  const passwordHash = hashUserPassword(password);
  const createdAt = new Date().toISOString();

  const db = await ensureControlPlaneSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO sovereign_users (id, username, display_name, role, status, password_hash)
         VALUES ($1, $2, $3, $4, 'active', $5)`,
        [id, cleanUser, cleanName, role, passwordHash]
      );
    } catch (err) {
      if (String(err.message || '').toLowerCase().includes('unique')) {
        const dup = new Error('Username already exists.');
        dup.statusCode = 409;
        throw dup;
      }
      throw err;
    }
  } else {
    if (memUsers.some((u) => u.username === cleanUser)) {
      const dup = new Error('Username already exists.');
      dup.statusCode = 409;
      throw dup;
    }
    memUsers.unshift({ id, username: cleanUser, displayName: cleanName, role, status: 'active', passwordHash, createdAt, lastLoginAt: null });
  }

  await writeAuditLog({
    actor,
    role: 'owner',
    action: 'user_created',
    target: cleanUser,
    ipAddress,
    status: 'ok',
    details: `Created ${role} account "${cleanUser}"`
  });

  return { id, username: cleanUser, displayName: cleanName, role, status: 'active', createdAt, lastLoginAt: null };
}

export async function updateManagedUser(userId, { role, status, displayName }, { actor = 'owner', ipAddress = 'unknown' } = {}) {
  const allowedRoles = new Set(['admin', 'analyst', 'viewer']);
  const allowedStatuses = new Set(['active', 'banned']);
  if (role !== undefined && !allowedRoles.has(role)) {
    const err = new Error('Invalid role (owner cannot be assigned).');
    err.statusCode = 400;
    throw err;
  }
  if (status !== undefined && !allowedStatuses.has(status)) {
    const err = new Error('Status must be active or banned.');
    err.statusCode = 400;
    throw err;
  }

  const db = await ensureControlPlaneSchema();
  if (db) {
    const { rows } = await db.query(`SELECT * FROM sovereign_users WHERE id = $1 LIMIT 1`, [userId]);
    if (!rows.length) {
      const err = new Error('User not found.');
      err.statusCode = 404;
      throw err;
    }
    const nextRole = role ?? rows[0].role;
    const nextStatus = status ?? rows[0].status;
    const nextName = displayName ? String(displayName).trim().slice(0, 80) : rows[0].display_name;
    await db.query(
      `UPDATE sovereign_users SET role = $2, status = $3, display_name = $4 WHERE id = $1`,
      [userId, nextRole, nextStatus, nextName]
    );
    await writeAuditLog({
      actor,
      role: 'owner',
      action: 'user_updated',
      target: rows[0].username,
      ipAddress,
      status: 'ok',
      details: `role=${nextRole}, status=${nextStatus}`
    });
    return { id: userId, username: rows[0].username, displayName: nextName, role: nextRole, status: nextStatus };
  }

  const idx = memUsers.findIndex((u) => u.id === userId);
  if (idx === -1) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }
  if (role) memUsers[idx].role = role;
  if (status) memUsers[idx].status = status;
  if (displayName) memUsers[idx].displayName = String(displayName).trim().slice(0, 80);

  await writeAuditLog({
    actor,
    role: 'owner',
    action: 'user_updated',
    target: memUsers[idx].username,
    ipAddress,
    status: 'ok',
    details: `role=${memUsers[idx].role}, status=${memUsers[idx].status}`
  });

  const { passwordHash, ...safe } = memUsers[idx];
  return safe;
}

export async function deleteManagedUser(userId, { actor = 'owner', ipAddress = 'unknown' } = {}) {
  const db = await ensureControlPlaneSchema();
  if (db) {
    const { rows } = await db.query(`DELETE FROM sovereign_users WHERE id = $1 RETURNING username`, [userId]);
    if (!rows.length) {
      const err = new Error('User not found.');
      err.statusCode = 404;
      throw err;
    }
    await writeAuditLog({ actor, role: 'owner', action: 'user_deleted', target: rows[0].username, ipAddress, status: 'ok', details: 'User deleted' });
    return { deleted: true, username: rows[0].username };
  }
  const idx = memUsers.findIndex((u) => u.id === userId);
  if (idx === -1) {
    const err = new Error('User not found.');
    err.statusCode = 404;
    throw err;
  }
  const removed = memUsers.splice(idx, 1)[0];
  await writeAuditLog({ actor, role: 'owner', action: 'user_deleted', target: removed.username, ipAddress, status: 'ok', details: 'User deleted' });
  return { deleted: true, username: removed.username };
}

// ---------- Masked API Integrations Hub + Encrypted Runtime Overrides + Real Live Tests ----------
const ALLOWED_INTEGRATION_ENV_VARS = new Set(
  INTEGRATIONS_CATALOG.map((i) => i.envVar).filter((v) => v && v !== 'DATABASE_URL')
);

export async function hydrateEncryptedIntegrationKeys() {
  const db = await ensureControlPlaneSchema();
  if (!db) return;
  try {
    const { rows } = await db.query(`SELECT env_var, encrypted_blob, iv, auth_tag, updated_at FROM sovereign_encrypted_secrets`);
    for (const r of rows) {
      if (!ALLOWED_INTEGRATION_ENV_VARS.has(r.env_var)) continue;
      memEncryptedSecrets.set(r.env_var, {
        encryptedBlob: r.encrypted_blob,
        iv: r.iv,
        authTag: r.auth_tag,
        updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at)
      });
      if (!process.env[r.env_var]) {
        const dec = decryptVaultPayload({ encryptedBlob: r.encrypted_blob, iv: r.iv, authTag: r.auth_tag });
        if (dec && !dec.startsWith('[Encrypted record')) {
          process.env[r.env_var] = dec;
        }
      }
    }
  } catch {
    // non-fatal
  }
}

export async function saveIntegrationSecret({ envVar, secretValue }, { actor = 'owner', ipAddress = 'unknown' } = {}) {
  const key = String(envVar || '').trim();
  if (!ALLOWED_INTEGRATION_ENV_VARS.has(key)) {
    const err = new Error(`Integration key "${key}" is not editable here.`);
    err.statusCode = 400;
    throw err;
  }
  const val = String(secretValue || '').trim();
  if (!val || val.length < 6) {
    const err = new Error('API key value must be at least 6 characters.');
    err.statusCode = 400;
    throw err;
  }
  const enc = encryptVaultPayload(val);
  const updatedAt = new Date().toISOString();
  memEncryptedSecrets.set(key, { ...enc, updatedAt });
  process.env[key] = val; // Live immediate reflection in server process!

  const db = await ensureControlPlaneSchema();
  if (db) {
    await db.query(
      `INSERT INTO sovereign_encrypted_secrets (env_var, encrypted_blob, iv, auth_tag, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (env_var) DO UPDATE SET encrypted_blob = EXCLUDED.encrypted_blob, iv = EXCLUDED.iv, auth_tag = EXCLUDED.auth_tag, updated_at = NOW()`,
      [key, enc.encryptedBlob, enc.iv, enc.authTag]
    );
  }

  await writeAuditLog({
    actor,
    role: 'owner',
    action: 'integration_key_updated',
    target: key,
    ipAddress,
    status: 'ok',
    details: `Encrypted AES-256-GCM runtime key updated for ${key} (value never logged)`
  });
  return { envVar: key, configured: true, source: 'vault_override', updatedAt };
}

export function getIntegrationsStatusList() {
  // NEVER returns raw secret values! Only boolean configured + source + masked length!
  return INTEGRATIONS_CATALOG.map((item) => {
    const raw = item.envVar ? String(process.env[item.envVar] || '').trim() : '';
    const hasEnv = Boolean(raw);
    const hasVault = Boolean(item.envVar && memEncryptedSecrets.has(item.envVar));
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      envVar: item.envVar,
      editable: Boolean(item.envVar && ALLOWED_INTEGRATION_ENV_VARS.has(item.envVar)),
      configured: item.envVar ? hasEnv : true,
      source: !item.envVar ? 'public_feed' : hasVault ? 'vault_encrypted' : hasEnv ? 'server_env' : 'unconfigured',
      maskedHint: hasEnv ? `${'•'.repeat(12)} (${raw.length} chars)` : null
    };
  });
}

export async function testIntegrationConnection(integrationId) {
  const item = INTEGRATIONS_CATALOG.find((x) => x.id === integrationId);
  if (!item) {
    const err = new Error('Unknown integration ID.');
    err.statusCode = 404;
    throw err;
  }
  const t0 = Date.now();
  try {
    if (item.testType === 'db') {
      const dbHealth = await checkDatabaseHealth();
      return { id: item.id, ok: dbHealth.connected, latencyMs: Date.now() - t0, detail: dbHealth.connected ? 'PostgreSQL connected & responsive' : dbHealth.message || 'Not configured' };
    }
    if (item.testType === 'openphish') {
      const r = await fetch('https://openphish.com/feed.txt', { method: 'HEAD', signal: AbortSignal.timeout(5000) });
      return { id: item.id, ok: r.ok, latencyMs: Date.now() - t0, detail: `HTTP ${r.status} from OpenPhish feed` };
    }
    if (item.testType === 'virustotal') {
      const key = String(process.env.VIRUSTOTAL_API_KEY || '').trim();
      if (!key) return { id: item.id, ok: false, latencyMs: 0, detail: 'VIRUSTOTAL_API_KEY not configured' };
      const r = await fetch('https://www.virustotal.com/api/v3/domains/example.com', {
        headers: { 'x-apikey': key },
        signal: AbortSignal.timeout(6000)
      });
      return { id: item.id, ok: r.ok, latencyMs: Date.now() - t0, detail: r.ok ? 'VirusTotal API v3 authenticated (HTTP 200)' : `VirusTotal returned HTTP ${r.status}` };
    }
    if (item.testType === 'gsb') {
      const key = String(process.env.GOOGLE_SAFE_BROWSING_API_KEY || '').trim();
      if (!key) return { id: item.id, ok: false, latencyMs: 0, detail: 'GOOGLE_SAFE_BROWSING_API_KEY not configured' };
      const r = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'cybershield-test', clientVersion: '2.0' },
          threatInfo: {
            threatTypes: ['SOCIAL_ENGINEERING'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries: [{ url: 'https://example.com/' }]
          }
        }),
        signal: AbortSignal.timeout(6000)
      });
      return { id: item.id, ok: r.ok, latencyMs: Date.now() - t0, detail: r.ok ? 'Google Safe Browsing v4 verified (HTTP 200)' : `Google Safe Browsing returned HTTP ${r.status}` };
    }
    if (item.testType === 'urlhaus') {
      const key = String(process.env.URLHAUS_AUTH_KEY || '').trim();
      const r = await fetch('https://urlhaus-api.abuse.ch/v1/host/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(key ? { 'Auth-Key': key } : {}) },
        body: 'host=example.com',
        signal: AbortSignal.timeout(6000)
      });
      return { id: item.id, ok: r.ok, latencyMs: Date.now() - t0, detail: r.ok ? 'URLhaus API reachable (HTTP 200)' : `URLhaus returned HTTP ${r.status}` };
    }
    if (item.testType === 'otx') {
      const key = String(process.env.OTX_API_KEY || '').trim();
      const r = await fetch('https://otx.alienvault.com/api/v1/indicators/domain/example.com/general', {
        headers: key ? { 'X-OTX-API-KEY': key } : {},
        signal: AbortSignal.timeout(6000)
      });
      return { id: item.id, ok: r.ok, latencyMs: Date.now() - t0, detail: r.ok ? 'AlienVault OTX API reachable (HTTP 200)' : `OTX returned HTTP ${r.status}` };
    }
    if (item.testType === 'ai_status') {
      const status = getAiProvidersStatus();
      const keySet = Boolean(String(process.env[item.envVar] || '').trim());
      return { id: item.id, ok: keySet, latencyMs: Date.now() - t0, detail: keySet ? `Configured (Active AI providers: ${status.activeProviders?.length || 1})` : `${item.envVar} not configured` };
    }
    if (item.testType === 'telegram') {
      const tok = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
      if (!tok) return { id: item.id, ok: false, latencyMs: 0, detail: 'TELEGRAM_BOT_TOKEN not configured' };
      const r = await fetch(`https://api.telegram.org/bot${tok}/getMe`, { signal: AbortSignal.timeout(5000) });
      const d = await r.json().catch(() => ({}));
      return { id: item.id, ok: Boolean(r.ok && d.ok), latencyMs: Date.now() - t0, detail: d.ok ? `Bot verified: @${d.result?.username}` : `Telegram HTTP ${r.status}` };
    }
    const configured = Boolean(item.envVar && String(process.env[item.envVar] || '').trim());
    return { id: item.id, ok: configured, latencyMs: Date.now() - t0, detail: configured ? `${item.envVar} is configured in server env` : `${item.envVar} not configured` };
  } catch (err) {
    return { id: item.id, ok: false, latencyMs: Date.now() - t0, detail: err.message || 'Connection test failed' };
  }
}

// ---------- Live System, DB & API Telemetry Monitor ----------
export async function getSystemTelemetrySnapshot() {
  const mem = process.memoryUsage();
  const dbHealth = await checkDatabaseHealth();
  const avgLatencyMs = apiMetrics.totalRequests > 0 ? Math.round(apiMetrics.totalLatencyMs / apiMetrics.totalRequests) : 0;
  const topRoutes = [...apiMetrics.routeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([route, count]) => ({ route, count }));

  return {
    checkedAt: new Date().toISOString(),
    server: {
      startedAt: apiMetrics.startedAt,
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      platform: process.platform,
      rssMb: Math.round(mem.rss / 1048576),
      heapUsedMb: Math.round(mem.heapUsed / 1048576),
      heapTotalMb: Math.round(mem.heapTotal / 1048576)
    },
    database: dbHealth,
    api: {
      totalRequests: apiMetrics.totalRequests,
      status2xx: apiMetrics.status2xx,
      status4xx: apiMetrics.status4xx,
      status5xx: apiMetrics.status5xx,
      avgLatencyMs,
      topRoutes,
      recentErrors: apiMetrics.recentErrors.slice(0, 25)
    }
  };
}

// ---------- Versioned Backups, Snapshots & 1-Click Rollback ----------
export async function createBackupSnapshot({ label = 'Manual Backup', actor = 'owner', ipAddress = 'unknown' } = {}) {
  const [state, sovCfg] = await Promise.all([getControlPlaneState(), getSovereignConfig()]);
  // Never store raw secrets in snapshots; strip mfa.encryptedSecret from snapshot restore target safely
  const safeState = { ...state, mfa: undefined };
  const safeSov = toPublicSovereignConfig(sovCfg);
  const checksum = crypto.createHash('sha256').update(JSON.stringify({ safeState, safeSov })).digest('hex').slice(0, 16);
  const id = `SNAP-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const cleanLabel = String(label || 'Manual Backup').trim().slice(0, 100);
  const createdAt = new Date().toISOString();

  const record = { id, label: cleanLabel, actor, stateJson: safeState, sovereignConfigJson: safeSov, checksum, createdAt };
  memSnapshots.unshift(record);
  if (memSnapshots.length > 30) memSnapshots.length = 30;

  const db = await ensureControlPlaneSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO sovereign_snapshots (id, label, actor, state_json, sovereign_config_json, checksum)
         VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6)`,
        [id, cleanLabel, actor, JSON.stringify(safeState), JSON.stringify(safeSov), checksum]
      );
    } catch {
      // non-fatal
    }
  }

  await writeAuditLog({
    actor,
    role: 'owner',
    action: 'snapshot_created',
    target: id,
    ipAddress,
    status: 'ok',
    details: `Snapshot "${cleanLabel}" (${checksum})`
  });

  return { id, label: cleanLabel, actor, checksum, createdAt };
}

export async function listBackupSnapshots(limit = 20) {
  const lim = Math.min(30, Math.max(1, Number(limit) || 20));
  const db = await ensureControlPlaneSchema();
  if (!db) {
    return memSnapshots.slice(0, lim).map(({ stateJson, sovereignConfigJson, ...meta }) => meta);
  }
  try {
    const { rows } = await db.query(
      `SELECT id, label, actor, checksum, created_at FROM sovereign_snapshots ORDER BY created_at DESC LIMIT $1`,
      [lim]
    );
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      actor: r.actor,
      checksum: r.checksum,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
    }));
  } catch {
    return memSnapshots.slice(0, lim).map(({ stateJson, sovereignConfigJson, ...meta }) => meta);
  }
}

export async function restoreBackupSnapshot(snapshotId, { actor = 'owner', ipAddress = 'unknown' } = {}) {
  let target = null;
  const db = await ensureControlPlaneSchema();
  if (db) {
    const { rows } = await db.query(`SELECT * FROM sovereign_snapshots WHERE id = $1 LIMIT 1`, [snapshotId]);
    if (rows.length) {
      target = {
        id: rows[0].id,
        label: rows[0].label,
        stateJson: rows[0].state_json,
        sovereignConfigJson: rows[0].sovereign_config_json
      };
    }
  } else {
    target = memSnapshots.find((s) => s.id === snapshotId) || null;
  }

  if (!target) {
    const err = new Error('Backup snapshot not found.');
    err.statusCode = 404;
    throw err;
  }

  // Always capture a pre-rollback safety snapshot first!
  await createBackupSnapshot({ label: `Pre-rollback safety before ${target.id}`, actor, ipAddress });

  const current = await getControlPlaneState();
  const restored = sanitizeControlState(target.stateJson || {}, DEFAULT_CONTROL_STATE);
  restored.mfa = current.mfa; // Preserve active Owner MFA!
  await persistControlPlaneState(restored);
  if (target.sovereignConfigJson) {
    await updateSovereignConfig(target.sovereignConfigJson).catch(() => {});
  }

  await writeAuditLog({
    actor,
    role: 'owner',
    action: 'snapshot_restored',
    target: target.id,
    ipAddress,
    status: 'ok',
    details: `Restored platform control plane from snapshot "${target.label}"`
  });

  return toOwnerControlPlane(restored);
}

// ---------- Immutable Audit Log ----------
export async function writeAuditLog({ actor = 'owner', role = 'owner', action = 'event', target = '', ipAddress = 'unknown', status = 'ok', details = '' } = {}) {
  const clean = {
    id: auditSeq++,
    actor: String(actor || 'owner').slice(0, 48),
    role: String(role || 'owner').slice(0, 24),
    action: String(action || 'event').slice(0, 64),
    target: String(target || '').slice(0, 120),
    ipAddress: String(ipAddress || 'unknown').split(',')[0].trim().slice(0, 64),
    status: String(status || 'ok').slice(0, 24),
    details: String(details || '').slice(0, 320),
    createdAt: new Date().toISOString()
  };
  memAuditLog.unshift(clean);
  if (memAuditLog.length > 200) memAuditLog.length = 200;

  const db = await ensureControlPlaneSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO sovereign_audit_log (actor, role, action, target, ip_address, status, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [clean.actor, clean.role, clean.action, clean.target, clean.ipAddress, clean.status, clean.details]
      );
    } catch {
      // non-fatal
    }
  }
  return clean;
}

export async function listAuditLog({ limit = 50, q = '' } = {}) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 50));
  const query = String(q || '').trim().toLowerCase();
  const db = await ensureControlPlaneSchema();
  let rows = memAuditLog;
  if (db) {
    try {
      const res = await db.query(
        `SELECT id, actor, role, action, target, ip_address, status, details, created_at
         FROM sovereign_audit_log ORDER BY created_at DESC LIMIT $1`,
        [lim * 2]
      );
      rows = res.rows.map((r) => ({
        id: r.id,
        actor: r.actor,
        role: r.role,
        action: r.action,
        target: r.target,
        ipAddress: r.ip_address,
        status: r.status,
        details: r.details,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
      }));
    } catch {
      rows = memAuditLog;
    }
  }
  if (query) {
    rows = rows.filter((r) => `${r.actor} ${r.action} ${r.target} ${r.details} ${r.ipAddress}`.toLowerCase().includes(query));
  }
  return rows.slice(0, lim);
}

export function resetControlPlaneForTests() {
  memControlState = structuredClone(DEFAULT_CONTROL_STATE);
  memUsers = [];
  memSnapshots = [];
  memAuditLog = [];
  memEncryptedSecrets.clear();
  pendingMfaEnrollments.clear();
  apiMetrics.totalRequests = 0;
  apiMetrics.status2xx = 0;
  apiMetrics.status4xx = 0;
  apiMetrics.status5xx = 0;
  apiMetrics.totalLatencyMs = 0;
  apiMetrics.routeCounts.clear();
  apiMetrics.recentErrors = [];
  schemaPromise = null;
}
