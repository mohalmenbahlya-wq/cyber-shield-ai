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
  getSectorsOverview,
  ingestSectorTelemetry,
  applySectorSafeChange,
  rollbackSectorChangeById,
  pollPendingSectorCommands,
  recordSpectrumScan,
  requestSpectrumScan,
  upsertIspSector,
  deleteIspSector,
  removeSectorBlacklistFreq
} from '../services/ispSectorEngine.js';
import { sendTelegramNocAlert, getTelegramStatus } from '../services/ispTelegram.js';
import {
  listIspAuditLogs,
  listWanOutages,
  listIspAlerts
} from '../services/ispDb.js';

const router = express.Router();

// =========================================================================
// SHARED ROUTER / COLLECTOR TOKEN AUTH (RFC 9110 WWW-Authenticate Compliant)
// =========================================================================
async function authenticateRouterRequest(req, res) {
  const clientIp = String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();

  const rl = checkIspIngestRateLimit(clientIp);
  if (!rl.ok) {
    res.setHeader('Retry-After', String(rl.retryAfter));
    res.status(429).json({ ok: false, error: `Rate limit exceeded. Retry in ${rl.retryAfter}s.` });
    return null;
  }

  const authHeader = String(req.headers.authorization || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
  let basicToken = '';
  if (!bearerToken && authHeader.toLowerCase().startsWith('basic ')) {
    try {
      const decoded = Buffer.from(authHeader.slice(6).trim(), 'base64').toString('utf8');
      const colonIdx = decoded.indexOf(':');
      basicToken = colonIdx >= 0 ? decoded.slice(colonIdx + 1).trim() : decoded.trim();
    } catch {
      basicToken = '';
    }
  }
  const headerToken = String(req.headers['x-isp-token'] || '').trim();
  const token = bearerToken || basicToken || headerToken;

  if (!String(process.env.ISP_AGENT_TOKEN || '').trim()) {
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: 'ISP_AGENT_TOKEN not configured on server.' });
    res.status(503).json({ ok: false, error: 'ISP_AGENT_TOKEN is not configured on the server.' });
    return null;
  }

  if (!token) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="cybershield-isp", error="invalid_request", error_description="Missing Authorization Bearer token"');
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: 'Missing Authorization Bearer or X-ISP-Token header.' });
    res.status(401).json({ ok: false, status: 'AUTHENTICATION FAILED', error: 'Missing Authorization Bearer token.' });
    return null;
  }

  if (token === 'PASTE_YOUR_ISP_AGENT_TOKEN') {
    res.setHeader('WWW-Authenticate', 'Bearer realm="cybershield-isp", error="invalid_token", error_description="Placeholder token was not replaced"');
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: 'Placeholder token PASTE_YOUR_ISP_AGENT_TOKEN was not replaced in RouterOS script.' });
    res.status(401).json({ ok: false, status: 'AUTHENTICATION FAILED', error: 'Placeholder token was not replaced in RouterOS script.' });
    return null;
  }

  if (!verifyIspAgentToken(token)) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="cybershield-isp", error="invalid_token", error_description="Invalid router authentication token"');
    await recordIngestAuthFailure({ ipAddress: clientIp, reason: 'ISP_AGENT_TOKEN mismatch (received token does not match server env).' });
    res.status(401).json({ ok: false, status: 'AUTHENTICATION FAILED', error: 'Invalid router authentication token.' });
    return null;
  }

  return { clientIp };
}

// =========================================================================
// DIRECT MIKROTIK RB2011 (RouterOS 7.24.6) HTTPS POST INGESTION ENDPOINT
// =========================================================================
router.post('/ingest', async (req, res) => {
  const auth = await authenticateRouterRequest(req, res);
  if (!auth) return;

  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ ok: false, error: 'Valid JSON telemetry object required.' });
  }

  const routerIdCandidate = payload.routerId || payload.routerInfo?.identity || '';
  const idCheck = verifyExpectedRouterId(routerIdCandidate);
  if (!idCheck.ok) {
    await recordIngestAuthFailure({ ipAddress: auth.clientIp, reason: idCheck.reason });
    return res.status(403).json({ ok: false, status: 'AUTHENTICATION FAILED', error: idCheck.reason });
  }

  const replay = validateIngestReplayGuard(payload);
  if (!replay.ok) {
    return res.status(409).json({ ok: false, error: replay.reason });
  }

  try {
    const { sample, newAlerts } = await ingestAgentTelemetry(payload, { ipAddress: auth.clientIp });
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

// =========================================================================
// SECTOR COLLECTOR (MikroTik Wireless & UBNT SNMP/SSH) HTTPS POST INGEST
// =========================================================================
router.post('/sectors/ingest', async (req, res) => {
  const auth = await authenticateRouterRequest(req, res);
  if (!auth) return;

  const payload = req.body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return res.status(400).json({ ok: false, error: 'Valid JSON sector telemetry payload required.' });
  }

  try {
    const result = await ingestSectorTelemetry(payload);
    return res.json({
      ok: true,
      ingested: result.ingested,
      pendingCommands: pollPendingSectorCommands()
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Failed to ingest sector telemetry.' });
  }
});

router.get('/commands/poll', async (req, res) => {
  const auth = await authenticateRouterRequest(req, res);
  if (!auth) return;

  const sectorId = req.query.sectorId ? String(req.query.sectorId).trim() : null;
  return res.json({
    ok: true,
    commands: pollPendingSectorCommands(sectorId)
  });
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

// ---------- Sector Diagnostics & Self-Healing Protected Routes ----------
router.get('/sectors', requireIspAuth, async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    return res.json(await getSectorsOverview());
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load sector diagnostics.' });
  }
});

router.post('/sectors', requireIspAuth, async (req, res) => {
  try {
    const body = req.body || {};
    if (!String(body.name || '').trim()) {
      return res.status(400).json({ error: 'Sector name is required.' });
    }
    const saved = await upsertIspSector(body);
    return res.json({ ok: true, sector: saved });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to save sector.' });
  }
});

router.delete('/sectors/:id', requireIspAuth, async (req, res) => {
  try {
    await deleteIspSector(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to remove sector.' });
  }
});

router.post('/sectors/:id/spectrum', requireIspAuth, async (req, res) => {
  try {
    const entry = await recordSpectrumScan(req.params.id, req.body?.channels);
    return res.json({ ok: true, scan: entry });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to record spectrum scan.' });
  }
});

router.post('/sectors/:id/scan-request', requireIspAuth, async (req, res) => {
  try {
    const result = await requestSpectrumScan(
      req.params.id,
      req.ispSession?.user?.username || 'isp_admin'
    );
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to queue spectrum scan.' });
  }
});

router.post('/sectors/:id/apply', requireIspAuth, async (req, res) => {
  try {
    const result = await applySectorSafeChange({
      sectorId: req.params.id,
      actionType: req.body?.actionType,
      newValue: req.body?.newValue,
      autoRollback: req.body?.autoRollback !== false,
      operator: req.ispSession?.user?.username || 'isp_admin'
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to apply sector change.' });
  }
});

router.post('/sectors/changes/:changeId/rollback', requireIspAuth, async (req, res) => {
  try {
    const result = await rollbackSectorChangeById(
      req.params.changeId,
      req.ispSession?.user?.username || 'isp_admin'
    );
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to rollback sector change.' });
  }
});

router.delete('/sectors/:id/blacklist/:freq', requireIspAuth, async (req, res) => {
  try {
    await removeSectorBlacklistFreq(req.params.id, Number(req.params.freq));
    return res.json({ ok: true });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to remove blacklisted frequency.' });
  }
});

// ---------- Telegram NOC Alerts (Zero-Secret Test & Status) ----------
router.post('/telegram/test', requireIspAuth, async (req, res) => {
  try {
    const result = await sendTelegramNocAlert({
      category: 'test_ping',
      severity: 'info',
      titleAr: 'اختبار اتصال مركز عمليات CYBER SHIELD ISP NOC',
      titleEn: 'CYBER SHIELD ISP NOC Telegram Test Alert',
      detail: `Triggered by operator: ${req.ispSession?.user?.username || 'isp_admin'}`,
      metricValue: 'TEST OK',
      force: true
    });
    return res.json({ ok: result.sent, result, status: getTelegramStatus() });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Telegram test failed.' });
  }
});

export default router;
