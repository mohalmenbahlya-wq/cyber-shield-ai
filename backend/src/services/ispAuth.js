import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  findIspUserByUsername,
  findIspUserById,
  createIspUser,
  updateIspUserPassword,
  insertIspSession,
  getIspSessionByTokenHash,
  touchIspSession,
  revokeIspSession,
  revokeOtherIspSessions,
  appendIspAuditLog
} from './ispDb.js';

// ============================================================
// ISP COMMAND CENTER — Independent Secure Auth System
// - Separate from main platform TargetLink admin auth!
// - Password hashing: bcrypt (cost 12) — NEVER plaintext.
// - Sessions: HttpOnly; Secure (prod); SameSite=Strict cookie
//   backed by SHA-256 hashed rows in PostgreSQL (or memory fallback).
// - Idle timeout auto-logout + per-IP/username brute-force lockout.
// - Default role: 'viewer' (read-only monitoring).
// ============================================================

export const ISP_COOKIE_NAME = 'cs_isp_session';
const BCRYPT_COST = 10;
const SESSION_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 hours absolute TTL
const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

const loginAttempts = new Map(); // key -> { failures, firstAt, lockedUntil }
let bootstrapPromise = null;

export function getIspIdleTimeoutMinutes() {
  const n = Number(process.env.ISP_SESSION_IDLE_MINUTES);
  return Number.isFinite(n) && n >= 5 && n <= 240 ? Math.floor(n) : 30;
}

export function resetIspAuthStateForTests() {
  loginAttempts.clear();
  bootstrapPromise = null;
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value || ''), 'utf8').digest('hex');
}

function normalizeIp(raw) {
  return String(raw || 'unknown').split(',')[0].trim() || 'unknown';
}

export function parseCookieHeader(cookieHeader = '') {
  const out = {};
  const str = String(cookieHeader || '');
  for (const part of str.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

export function buildIspSessionCookie(rawToken, { clear = false } = {}) {
  const isSecure = process.env.NODE_ENV === 'production';
  const attrs = [
    `${ISP_COOKIE_NAME}=${clear ? '' : encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    clear ? 'Max-Age=0' : `Max-Age=${Math.floor(SESSION_MAX_AGE_MS / 1000)}`
  ];
  if (isSecure) attrs.push('Secure');
  return attrs.join('; ');
}

export async function ensureDefaultIspUser() {
  const envUser = String(process.env.ISP_ADMIN_USERNAME || '').trim().toLowerCase();
  const envPass = String(process.env.ISP_ADMIN_PASSWORD || '');
  if (!envUser || !envPass) return false;
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      const existing = await findIspUserByUsername(envUser);
      if (existing) return true;
      const hash = await bcrypt.hash(envPass, BCRYPT_COST);
      await createIspUser({ username: envUser, passwordHash: hash, role: 'viewer' });
      await appendIspAuditLog({
        username: 'system',
        action: 'user_bootstrapped',
        ipAddress: 'server',
        detail: `Initial ISP account "${envUser}" provisioned with bcrypt hash (role=viewer).`
      });
      return true;
    })().catch((err) => {
      bootstrapPromise = null;
      console.error('[ISP Auth] Bootstrap error:', err.message);
      return false;
    });
  }
  return bootstrapPromise;
}

function getAttemptState(key, now = Date.now()) {
  const entry = loginAttempts.get(key);
  if (!entry) return { failures: 0, firstAt: now, lockedUntil: 0 };
  if (entry.lockedUntil && now >= entry.lockedUntil) {
    loginAttempts.delete(key);
    return { failures: 0, firstAt: now, lockedUntil: 0 };
  }
  if (!entry.lockedUntil && now - entry.firstAt > ATTEMPT_WINDOW_MS) {
    loginAttempts.delete(key);
    return { failures: 0, firstAt: now, lockedUntil: 0 };
  }
  return entry;
}

export async function loginIspUser({ username, password, clientIp }) {
  await ensureDefaultIspUser();

  const cleanUser = String(username || '').trim().toLowerCase();
  const rawPass = typeof password === 'string' ? password : '';
  const ip = normalizeIp(clientIp);
  const envConfigured = Boolean(process.env.ISP_ADMIN_USERNAME && process.env.ISP_ADMIN_PASSWORD);

  if (!cleanUser || !rawPass) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Username and password are required.',
      errorAr: 'يرجى إدخال اسم المستخدم وكلمة المرور.'
    };
  }

  const attemptKey = `${ip}::${cleanUser}`;
  const now = Date.now();
  const state = getAttemptState(attemptKey, now);
  if (state.lockedUntil && now < state.lockedUntil) {
    const retryAfterSeconds = Math.max(1, Math.ceil((state.lockedUntil - now) / 1000));
    await appendIspAuditLog({ username: cleanUser, action: 'login_blocked_lockout', ipAddress: ip, detail: `Locked for ${retryAfterSeconds}s` });
    return {
      ok: false,
      statusCode: 429,
      locked: true,
      retryAfterSeconds,
      error: `Account temporarily locked. Retry in ${retryAfterSeconds}s.`,
      errorAr: `تم حظر المحاولات مؤقتاً لحماية الحساب. انتظر ${retryAfterSeconds} ثانية.`
    };
  }

  const user = await findIspUserByUsername(cleanUser);
  if (!user && !envConfigured) {
    return {
      ok: false,
      statusCode: 503,
      error: 'ISP Command Center credentials are not configured on the server (set ISP_ADMIN_USERNAME and ISP_ADMIN_PASSWORD).',
      errorAr: 'لم يتم إعداد حساب ISP Command Center على الخادم بعد (اضبط ISP_ADMIN_USERNAME و ISP_ADMIN_PASSWORD).'
    };
  }

  const match = user ? await bcrypt.compare(rawPass, user.password_hash) : false;
  if (!user || !match) {
    const failures = state.failures + 1;
    if (failures >= MAX_FAILURES) {
      loginAttempts.set(attemptKey, { failures, firstAt: state.firstAt || now, lockedUntil: now + LOCKOUT_MS });
      const retryAfterSeconds = Math.ceil(LOCKOUT_MS / 1000);
      await appendIspAuditLog({ username: cleanUser, action: 'login_failed_locked', ipAddress: ip, detail: `Reached ${failures} failed attempts; locked.` });
      return {
        ok: false,
        statusCode: 429,
        locked: true,
        retryAfterSeconds,
        error: `Too many failed attempts. Locked for ${retryAfterSeconds}s.`,
        errorAr: `تجاوزت الحد المسموح من المحاولات. تم الحظر لمدة ${retryAfterSeconds} ثانية.`
      };
    }
    loginAttempts.set(attemptKey, { failures, firstAt: state.firstAt || now, lockedUntil: 0 });
    const remaining = MAX_FAILURES - failures;
    await appendIspAuditLog({ username: cleanUser, action: 'login_failed', ipAddress: ip, detail: `Invalid credentials (${remaining} remaining)` });
    return {
      ok: false,
      statusCode: 401,
      locked: false,
      attemptsRemaining: remaining,
      error: `Invalid username or password (${remaining} attempts remaining).`,
      errorAr: `اسم المستخدم أو كلمة المرور غير صحيحة (متبقي ${remaining} محاولات).`
    };
  }

  loginAttempts.delete(attemptKey);
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256Hex(rawToken);
  const sessionId = crypto.randomBytes(16).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS);

  await insertIspSession({
    id: sessionId,
    tokenHash,
    userId: user.id,
    username: user.username,
    role: user.role || 'viewer',
    ipAddress: ip,
    expiresAt
  });

  await appendIspAuditLog({ username: user.username, action: 'login_success', ipAddress: ip, detail: `Session started (role=${user.role || 'viewer'})` });

  return {
    ok: true,
    statusCode: 200,
    rawToken,
    cookieHeader: buildIspSessionCookie(rawToken),
    user: { id: user.id, username: user.username, role: user.role || 'viewer' },
    idleTimeoutMinutes: getIspIdleTimeoutMinutes(),
    expiresAt: expiresAt.toISOString()
  };
}

export async function validateIspCookieToken(cookieHeader, { touch = true, ipAddress = 'unknown' } = {}) {
  const cookies = parseCookieHeader(cookieHeader);
  const rawToken = cookies[ISP_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = sha256Hex(rawToken);
  const session = await getIspSessionByTokenHash(tokenHash);
  if (!session || session.revoked_at) return null;

  const now = Date.now();
  const expMs = Date.parse(session.expires_at);
  if (!Number.isFinite(expMs) || now >= expMs) {
    await revokeIspSession(tokenHash);
    return null;
  }

  const idleLimitMs = getIspIdleTimeoutMinutes() * 60 * 1000;
  const lastActMs = Date.parse(session.last_activity_at);
  if (Number.isFinite(lastActMs) && now - lastActMs > idleLimitMs) {
    await revokeIspSession(tokenHash);
    await appendIspAuditLog({
      username: session.username,
      action: 'session_idle_timeout',
      ipAddress: normalizeIp(ipAddress),
      detail: `Expired after ${getIspIdleTimeoutMinutes()} min inactivity.`
    });
    return null;
  }

  if (touch) {
    touchIspSession(tokenHash).catch(() => {});
  }

  return {
    sessionId: session.id,
    tokenHash,
    user: { id: session.user_id, username: session.username, role: session.role || 'viewer' },
    expiresAt: session.expires_at,
    idleTimeoutMinutes: getIspIdleTimeoutMinutes()
  };
}

export async function logoutIspSession({ cookieHeader, clientIp, reason = 'logout' }) {
  const cookies = parseCookieHeader(cookieHeader);
  const rawToken = cookies[ISP_COOKIE_NAME];
  if (rawToken) {
    const tokenHash = sha256Hex(rawToken);
    const session = await getIspSessionByTokenHash(tokenHash);
    await revokeIspSession(tokenHash);
    if (session) {
      await appendIspAuditLog({
        username: session.username,
        action: reason === 'idle' ? 'session_idle_timeout' : 'logout',
        ipAddress: normalizeIp(clientIp),
        detail: reason === 'idle' ? 'Auto-logged out due to inactivity.' : 'User signed out.'
      });
    }
  }
  return { ok: true, clearCookieHeader: buildIspSessionCookie('', { clear: true }) };
}

export async function changeIspUserPassword({ userId, currentTokenHash, currentPassword, newPassword, clientIp }) {
  const ip = normalizeIp(clientIp);
  const user = await findIspUserById(userId);
  if (!user) {
    return { ok: false, statusCode: 404, error: 'Account not found.', errorAr: 'الحساب غير موجود.' };
  }
  const okCurrent = await bcrypt.compare(String(currentPassword || ''), user.password_hash);
  if (!okCurrent) {
    await appendIspAuditLog({ username: user.username, action: 'password_change_failed', ipAddress: ip, detail: 'Current password mismatch.' });
    return { ok: false, statusCode: 401, error: 'Current password is incorrect.', errorAr: 'كلمة المرور الحالية غير صحيحة.' };
  }
  const np = String(newPassword || '');
  if (np.length < 10) {
    return {
      ok: false,
      statusCode: 400,
      error: 'New password must be at least 10 characters long.',
      errorAr: 'يجب أن لا تقل كلمة المرور الجديدة عن 10 أحرف.'
    };
  }
  if (np === String(currentPassword || '')) {
    return {
      ok: false,
      statusCode: 400,
      error: 'New password must be different from current password.',
      errorAr: 'يجب أن تختلف كلمة المرور الجديدة عن الحالية.'
    };
  }

  const hash = await bcrypt.hash(np, BCRYPT_COST);
  await updateIspUserPassword({ userId: user.id, passwordHash: hash });
  await revokeOtherIspSessions({ userId: user.id, exceptTokenHash: currentTokenHash });
  await appendIspAuditLog({
    username: user.username,
    action: 'password_changed',
    ipAddress: ip,
    detail: 'Password updated with bcrypt hash; other active sessions revoked.'
  });

  return { ok: true, statusCode: 200 };
}

export function requireIspAuth(req, res, next) {
  validateIspCookieToken(req.headers.cookie || '', {
    touch: true,
    ipAddress: req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress
  })
    .then((session) => {
      if (!session) {
        return res.status(401).json({ error: 'ISP authentication required.', errorAr: 'يرجى تسجيل الدخول إلى ISP Command Center.' });
      }
      req.ispSession = session;
      return next();
    })
    .catch(() => res.status(401).json({ error: 'ISP authentication failed.' }));
}

export function verifyIspAgentToken(candidateToken) {
  const expected = String(process.env.ISP_AGENT_TOKEN || '').trim();
  if (!expected || typeof candidateToken !== 'string' || !candidateToken.trim()) return false;
  const bufA = crypto.createHash('sha256').update(candidateToken.trim(), 'utf8').digest();
  const bufB = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(bufA, bufB);
}
