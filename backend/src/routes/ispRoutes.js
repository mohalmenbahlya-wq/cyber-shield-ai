import express from 'express';
import {
  loginIspUser,
  logoutIspSession,
  changeIspUserPassword,
  requireIspAuth,
  verifyIspAgentToken,
  getIspIdleTimeoutMinutes
} from '../services/ispAuth.js';
import {
  getIspOverview,
  getIspHistory,
  ackAlert,
  checkIspIngestRateLimit,
  verifyExpectedRouterId,
  validateIngestReplayGuard,
  recordIngestAuthFailure,
  ingestAgentTelemetry
} from '../services/ispEngine.js';
import {
  listIspAuditLogs,
  listWanOutages,
  listIspAlerts
} from '../services/ispDb.js';

const router = express.Router();

// =========================================================================
// DIRECT MIKROTIK RB2011 (RouterOS 7.24.6) HTTPS POST INGESTION ENDPOINT
// - Strictly Outbound HTTPS from RouterOS Script + Scheduler.
// - Auth via Authorization: Bearer <ISP_AGENT_TOKEN> OR X-ISP-Token header
//   (NEVER accepts tokens in query string so secrets never enter logs!).
// - Timing-safe SHA-256 token verification, optional ISP_ROUTER_ID check,
//   replay nonce protection, stale timestamp check & per-IP rate limiting.
// - Strictly READ-ONLY telemetry intake (never sends router commands).
// =========================================================================
router.post('/ingest', async (req, res) => {
  const clientIp = String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();

  const rl = checkIspIngestRateLimit(clientIp);
  if (!rl.ok) {
    res.setHeader('Retry-After', String(rl.retryAfter));
    return res.status(429).json({ ok: false, error: `Rate limit exceeded. Retry in ${rl.retryAfter}s.` });
  }

  // Extract token strictly from headers (never URL query params)
  const authHeader = String(req.headers.authorization || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  const headerToken = String(req.headers['x-isp-token'] || '').trim();
  const token = bearerToken || headerToken;

  if (!String(process.env.ISP_AGENT_TOKEN || '').trim()) {
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: 'ISP_AGENT_TOKEN not configured on server.' });
    return res.status(503).json({ ok: false, error: 'ISP_AGENT_TOKEN is not configured on the server.' });
  }

  if (!token) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="cybershield-isp", error="invalid_request", error_description="Missing Authorization Bearer token"');
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: 'Missing Authorization Bearer or X-ISP-Token header.' });
    return res.status(401).json({ ok: false, status: 'AUTHENTICATION FAILED', error: 'Missing Authorization Bearer token.' });
  }

  if (token === 'PASTE_YOUR_ISP_AGENT_TOKEN') {
    res.setHeader('WWW-Authenticate', 'Bearer realm="cybershield-isp", error="invalid_token", error_description="Placeholder token was not replaced"');
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: 'Placeholder token PASTE_YOUR_ISP_AGENT_TOKEN was not replaced in RouterOS script.' });
    return res.status(401).json({ ok: false, status: 'AUTHENTICATION FAILED', error: 'Placeholder token was not replaced in RouterOS script.' });
  }

  if (!verifyIspAgentToken(token)) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="cybershield-isp", error="invalid_token", error_description="Invalid router authentication token"');
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: 'ISP_AGENT_TOKEN mismatch (received token does not match server env).' });
    return res.status(401).json({ ok: false, status: 'AUTHENTICATION FAILED', error: 'Invalid router authentication token.' });
  }

  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ ok: false, error: 'Valid JSON telemetry object required.' });
  }

  // Verify router identity when ISP_ROUTER_ID is configured
  const routerIdCandidate = payload.routerId || payload.routerInfo?.identity || '';
  const idCheck = verifyExpectedRouterId(routerIdCandidate);
  if (!idCheck.ok) {
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: idCheck.reason });
    return res.status(403).json({ ok: false, status: 'AUTHENTICATION FAILED', error: idCheck.reason });
  }

  // Replay nonce & stale timestamp protection
  const replay = validateIngestReplayGuard(payload);
  if (!replay.ok) {
    return res.status(409).json({ ok: false, error: replay.reason });
  }

  try {
    const { sample, newAlerts } = await ingestAgentTelemetry(payload, { ipAddress: clientIp });
    return res.json({
      ok: true,
      status: 'CONNECTED LIVE',
      recordedAt: sample.recordedAt,
      healthScore: sample.healthScore,
      alertsTriggered: newAlerts.length
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Failed to ingest router telemetry.' });
  }
});

// ---------- Public Operator Auth Routes (Independent from Platform Auth) ----------
router.post('/auth/login', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const result = await loginIspUser({
    username: req.body?.username,
    password: req.body?.password,
    clientIp
  });
  if (!result.ok) {
    if (result.retryAfterSeconds) res.setHeader('Retry-After', String(result.retryAfterSeconds));
    return res.status(result.statusCode || 401).json({
      error: result.error,
      errorAr: result.errorAr,
      locked: Boolean(result.locked),
      retryAfterSeconds: result.retryAfterSeconds || 0,
      attemptsRemaining: result.attemptsRemaining ?? null
    });
  }
  res.setHeader('Set-Cookie', result.cookieHeader);
  return res.json({
    authenticated: true,
    user: result.user,
    idleTimeoutMinutes: result.idleTimeoutMinutes,
    expiresAt: result.expiresAt
  });
});

router.post('/auth/logout', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const reason = req.body?.reason === 'idle' ? 'idle' : 'logout';
  const result = await logoutIspSession({
    cookieHeader: req.headers.cookie || '',
    clientIp,
    reason
  });
  res.setHeader('Set-Cookie', result.clearCookieHeader);
  return res.json({ ok: true });
});

// ---------- Protected ISP Command Center Endpoints ----------
router.get('/auth/me', requireIspAuth, (req, res) => {
  return res.json({
    authenticated: true,
    user: req.ispSession.user,
    idleTimeoutMinutes: req.ispSession.idleTimeoutMinutes || getIspIdleTimeoutMinutes(),
    expiresAt: req.ispSession.expiresAt
  });
});

router.post('/auth/change-password', requireIspAuth, async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const result = await changeIspUserPassword({
    userId: req.ispSession.user.id,
    currentTokenHash: req.ispSession.tokenHash,
    currentPassword: req.body?.currentPassword,
    newPassword: req.body?.newPassword,
    clientIp
  });
  if (!result.ok) {
    return res.status(result.statusCode || 400).json({ error: result.error, errorAr: result.errorAr });
  }
  return res.json({ ok: true });
});

router.get('/overview', requireIspAuth, async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(await getIspOverview());
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load ISP overview.' });
  }
});

router.get('/history', requireIspAuth, async (req, res) => {
  try {
    const range = String(req.query.range || 'daily').toLowerCase();
    res.setHeader('Cache-Control', 'no-store');
    return res.json(await getIspHistory(range));
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load ISP history.' });
  }
});

router.get('/alerts', requireIspAuth, async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ alerts: await listIspAlerts(80) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load alerts.' });
  }
});

router.post('/alerts/:id/ack', requireIspAuth, async (req, res) => {
  try {
    const updated = await ackAlert(req.params.id);
    if (!updated) return res.status(404).json({ error: 'Alert not found.' });
    return res.json({ ok: true, alert: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to acknowledge alert.' });
  }
});

router.get('/outages', requireIspAuth, async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ outages: await listWanOutages(60) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load WAN outages.' });
  }
});

router.get('/audit-logs', requireIspAuth, async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ logs: await listIspAuditLogs(100) });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load audit logs.' });
  }
});

export default router;
