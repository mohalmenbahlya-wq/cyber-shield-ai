import crypto from 'node:crypto';

let cachedSecret = null;

const DEFAULT_MAX_ATTEMPTS = 5;
const DEFAULT_LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const loginAttemptsByIp = new Map();
const revokedTokenJtis = new Map(); // jti -> expMs
let minValidIssuedAtMs = 0;
let exemptKillSwitchJti = null;

function pruneRevokedTokens(now = Date.now()) {
  if (revokedTokenJtis.size < 200) return;
  for (const [jti, exp] of revokedTokenJtis.entries()) {
    if (now >= exp) revokedTokenJtis.delete(jti);
  }
}

function getAuthSecret() {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim()) {
    return process.env.AUTH_SECRET.trim();
  }
  if (!cachedSecret) {
    if (process.env.NODE_ENV === 'production') {
      console.warn('[Security] AUTH_SECRET is not set in production; using ephemeral secret (sessions will invalidate on restart).');
    }
    cachedSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedSecret;
}

function getConfiguredOwnerAccessCode() {
  const code = process.env.OWNER_ACCESS_CODE || process.env.ADMIN_ACCESS_CODE || process.env.ADMIN_PASSWORD || '';
  return typeof code === 'string' && code.length > 0 ? code : null;
}

function getConfiguredAccessCode() {
  const code = process.env.ADMIN_ACCESS_CODE || process.env.ADMIN_PASSWORD || '';
  return typeof code === 'string' && code.length > 0 ? code : null;
}

function getMaxAttempts() {
  const parsed = Number(process.env.AUTH_MAX_ATTEMPTS);
  return Number.isFinite(parsed) && parsed >= 2 ? Math.floor(parsed) : DEFAULT_MAX_ATTEMPTS;
}

function getLockoutMs() {
  const parsed = Number(process.env.AUTH_LOCKOUT_MS);
  return Number.isFinite(parsed) && parsed >= 10 ? Math.floor(parsed) : DEFAULT_LOCKOUT_MS;
}

function sha256Buffer(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function timingSafeEqualStr(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function timingSafeEqualSecret(candidate, expected) {
  return crypto.timingSafeEqual(sha256Buffer(candidate), sha256Buffer(expected));
}

function normalizeClientKey(clientIp) {
  return String(clientIp || 'unknown').split(',')[0].trim() || 'unknown';
}

function getAttemptState(clientKey, now = Date.now()) {
  const entry = loginAttemptsByIp.get(clientKey);
  if (!entry) {
    return { failures: 0, firstAttemptAt: now, lockedUntil: 0 };
  }
  if (entry.lockedUntil && now >= entry.lockedUntil) {
    loginAttemptsByIp.delete(clientKey);
    return { failures: 0, firstAttemptAt: now, lockedUntil: 0 };
  }
  if (!entry.lockedUntil && now - entry.firstAttemptAt > DEFAULT_ATTEMPT_WINDOW_MS) {
    loginAttemptsByIp.delete(clientKey);
    return { failures: 0, firstAttemptAt: now, lockedUntil: 0 };
  }
  return entry;
}

export function resetLoginAttemptsForTests() {
  loginAttemptsByIp.clear();
}

export function getLoginAttemptDelayMs(failures) {
  if (failures <= 0) return 0;
  return Math.min(failures * 350, 2000);
}

const activeSessions = new Map(); // jti -> { jti, username, role, ip, issuedAt, expiresAt }

export function listActiveAuthSessions() {
  const now = Date.now();
  const list = [];
  for (const [jti, s] of activeSessions.entries()) {
    if (now >= s.expMs || revokedTokenJtis.has(jti)) {
      activeSessions.delete(jti);
      continue;
    }
    if (minValidIssuedAtMs > 0 && s.iatMs < minValidIssuedAtMs && (!exemptKillSwitchJti || jti !== exemptKillSwitchJti)) {
      activeSessions.delete(jti);
      continue;
    }
    list.push({
      jti: s.jti,
      username: s.username,
      role: s.role,
      ip: s.ip,
      issuedAt: s.issuedAt,
      expiresAt: s.expiresAt
    });
  }
  return list.sort((a, b) => (b.issuedAt > a.issuedAt ? 1 : -1));
}

export function revokeSessionByJti(jti) {
  const key = String(jti || '').trim();
  if (!key) return false;
  const s = activeSessions.get(key);
  revokedTokenJtis.set(key, s?.expMs || Date.now() + 8 * 60 * 60 * 1000);
  activeSessions.delete(key);
  return true;
}

function issueSessionToken({ role = 'admin', username, clientIp = 'unknown' } = {}) {
  const sub =
    username ||
    (role === 'owner'
      ? (process.env.OWNER_USERNAME || process.env.ADMIN_USERNAME || 'owner').trim() || 'owner'
      : (process.env.ADMIN_USERNAME || 'admin').trim() || 'admin');
  const iat = Date.now();
  const exp = iat + 8 * 60 * 60 * 1000; // 8 hours
  const jti = crypto.randomBytes(16).toString('hex');
  const payload = { jti, sub, role, iat, exp };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('base64url');
  activeSessions.set(jti, {
    jti,
    username: sub,
    role,
    ip: normalizeClientKey(clientIp),
    iatMs: iat,
    expMs: exp,
    issuedAt: new Date(iat).toISOString(),
    expiresAt: new Date(exp).toISOString()
  });
  return {
    token: `${encoded}.${sig}`,
    jti,
    user: { username: sub, role },
    expiresAt: new Date(exp).toISOString()
  };
}

function issueAdminSessionToken(clientIp = 'unknown') {
  return issueSessionToken({ role: 'admin', clientIp });
}

export function issueOwnerSessionToken(clientIp = 'unknown') {
  return issueSessionToken({ role: 'owner', clientIp });
}

export function issueScopedSessionToken({ role, username, clientIp = 'unknown' }) {
  return issueSessionToken({ role, username, clientIp });
}

export function revokeAllAdminSessionsExcept(keepJti = null) {
  minValidIssuedAtMs = Date.now();
  exemptKillSwitchJti = keepJti ? String(keepJti) : null;
  return { revokedBefore: new Date(minValidIssuedAtMs).toISOString(), keptCurrent: Boolean(exemptKillSwitchJti) };
}

export function resetSessionRevocationForTests() {
  revokedTokenJtis.clear();
  activeSessions.clear();
  minValidIssuedAtMs = 0;
  exemptKillSwitchJti = null;
}

export function revokeAdminToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return false;
  const expectedSig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return false;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload?.jti) return false;
    pruneRevokedTokens();
    revokedTokenJtis.set(payload.jti, Number(payload.exp) || Date.now() + 8 * 60 * 60 * 1000);
    return true;
  } catch {
    return false;
  }
}

export function authenticateAdminAccessCode({ accessCode, clientIp } = {}) {
  const expectedCode = getConfiguredAccessCode();
  if (!expectedCode) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Administrator access code is not configured on the server.',
      errorAr: 'لم يتم تهيئة رمز دخول المدير على الخادم.'
    };
  }

  const clientKey = normalizeClientKey(clientIp);
  const now = Date.now();
  const maxAttempts = getMaxAttempts();
  const lockoutMs = getLockoutMs();
  const state = getAttemptState(clientKey, now);

  if (state.lockedUntil && now < state.lockedUntil) {
    const retryAfterSeconds = Math.max(1, Math.ceil((state.lockedUntil - now) / 1000));
    return {
      ok: false,
      statusCode: 429,
      locked: true,
      retryAfterSeconds,
      attemptsRemaining: 0,
      error: `Too many failed attempts. Try again in ${retryAfterSeconds}s.`,
      errorAr: `تم تجاوز الحد المسموح لمحاولات الدخول الخاطئة. يرجى المحاولة بعد ${retryAfterSeconds} ثانية.`
    };
  }

  const candidate = typeof accessCode === 'string' ? accessCode : '';
  const isValid = candidate.length > 0 && timingSafeEqualSecret(candidate, expectedCode);

  if (!isValid) {
    const failures = state.failures + 1;
    if (failures >= maxAttempts) {
      const lockedUntil = now + lockoutMs;
      loginAttemptsByIp.set(clientKey, {
        failures,
        firstAttemptAt: state.firstAttemptAt || now,
        lockedUntil
      });
      const retryAfterSeconds = Math.max(1, Math.ceil(lockoutMs / 1000));
      return {
        ok: false,
        statusCode: 429,
        locked: true,
        retryAfterSeconds,
        attemptsRemaining: 0,
        delayMs: getLoginAttemptDelayMs(failures),
        error: `Too many failed attempts. Access temporarily locked for ${retryAfterSeconds}s.`,
        errorAr: `تم حظر الدخول مؤقتاً بسبب تكرار المحاولات الخاطئة. يرجى الانتظار ${retryAfterSeconds} ثانية.`
      };
    }

    loginAttemptsByIp.set(clientKey, {
      failures,
      firstAttemptAt: state.firstAttemptAt || now,
      lockedUntil: 0
    });
    const attemptsRemaining = maxAttempts - failures;
    return {
      ok: false,
      statusCode: 401,
      locked: false,
      attemptsRemaining,
      delayMs: getLoginAttemptDelayMs(failures),
      error: `Invalid administrator access code (${attemptsRemaining} attempts remaining).`,
      errorAr: `رمز دخول المدير غير صحيح (المحاولات المتبقية: ${attemptsRemaining}).`
    };
  }

  loginAttemptsByIp.delete(clientKey);
  return {
    ok: true,
    statusCode: 200,
    ...issueAdminSessionToken(clientKey)
  };
}

export function authenticateOwnerAccessCode({ accessCode, clientIp } = {}) {
  const expectedCode = getConfiguredOwnerAccessCode();
  if (!expectedCode) {
    return {
      ok: false,
      statusCode: 503,
      error: 'Owner access code is not configured on the server.',
      errorAr: 'لم يتم تهيئة رمز المالك (OWNER) على الخادم.'
    };
  }
  const clientKey = normalizeClientKey(clientIp);
  const now = Date.now();
  const maxAttempts = getMaxAttempts();
  const lockoutMs = getLockoutMs();
  const state = getAttemptState(clientKey, now);

  if (state.lockedUntil && now < state.lockedUntil) {
    const retryAfterSeconds = Math.max(1, Math.ceil((state.lockedUntil - now) / 1000));
    return {
      ok: false,
      statusCode: 429,
      locked: true,
      retryAfterSeconds,
      attemptsRemaining: 0,
      error: `Too many failed attempts. Try again in ${retryAfterSeconds}s.`,
      errorAr: `تم تجاوز الحد المسموح للمحاولات الخاطئة. يرجى الانتظار ${retryAfterSeconds} ثانية.`
    };
  }

  const candidate = typeof accessCode === 'string' ? accessCode : '';
  const isValid = candidate.length > 0 && timingSafeEqualSecret(candidate, expectedCode);
  if (!isValid) {
    const failures = state.failures + 1;
    if (failures >= maxAttempts) {
      const lockedUntil = now + lockoutMs;
      loginAttemptsByIp.set(clientKey, { failures, firstAttemptAt: state.firstAttemptAt || now, lockedUntil });
      const retryAfterSeconds = Math.max(1, Math.ceil(lockoutMs / 1000));
      return {
        ok: false,
        statusCode: 429,
        locked: true,
        retryAfterSeconds,
        attemptsRemaining: 0,
        delayMs: getLoginAttemptDelayMs(failures),
        error: `Too many failed attempts. Access locked for ${retryAfterSeconds}s.`,
        errorAr: `تم حظر الدخول مؤقتاً بسبب تكرار المحاولات الخاطئة (${retryAfterSeconds} ثانية).`
      };
    }
    loginAttemptsByIp.set(clientKey, { failures, firstAttemptAt: state.firstAttemptAt || now, lockedUntil: 0 });
    const attemptsRemaining = maxAttempts - failures;
    return {
      ok: false,
      statusCode: 401,
      locked: false,
      attemptsRemaining,
      delayMs: getLoginAttemptDelayMs(failures),
      error: `Invalid Sovereign Owner credentials (${attemptsRemaining} attempts remaining).`,
      errorAr: `بيانات المالك السيادي غير صحيحة (المحاولات المتبقية: ${attemptsRemaining}).`
    };
  }

  loginAttemptsByIp.delete(clientKey);
  return {
    ok: true,
    statusCode: 200,
    clientKey
  };
}

export function verifyAdminToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return null;
  }
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', getAuthSecret()).update(encoded).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) {
    return null;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!payload || !['admin', 'owner'].includes(payload.role) || Date.now() > Number(payload.exp || 0)) {
      return null;
    }
    if (payload.jti && revokedTokenJtis.has(payload.jti)) {
      return null;
    }
    if (
      minValidIssuedAtMs > 0 &&
      Number(payload.iat || 0) < minValidIssuedAtMs &&
      (!exemptKillSwitchJti || payload.jti !== exemptKillSwitchJti)
    ) {
      return null;
    }
    return { username: payload.sub, role: payload.role, jti: payload.jti || null };
  } catch {
    return null;
  }
}

export function requireAdminAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const user = verifyAdminToken(bearerToken);
  if (!user) {
    return res.status(401).json({ error: 'Admin authentication required.' });
  }
  req.adminUser = user;
  return next();
}

export function requireOwnerAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const user = verifyAdminToken(bearerToken);
  if (!user) {
    return res.status(401).json({ error: 'Owner authentication required.', errorAr: 'مصادقة المالك مطلوبة.' });
  }
  if (user.role !== 'owner') {
    return res.status(403).json({
      error: 'Forbidden: Sovereign Super Admin Gateway is strictly restricted to the platform OWNER.',
      errorAr: 'ممنوع: البوابة السيادية السرية مخصصة حصراً لحساب المالك (OWNER) ولا يُسمح لأي مدير آخر بالوصول إليها.'
    });
  }
  req.adminUser = user;
  req.ownerUser = user;
  return next();
}
