import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loginIspUser,
  logoutIspSession,
  changeIspUserPassword,
  requireIspAuth,
  getIspIdleTimeoutMinutes
} from '../services/ispAuth.js';
import {
  getIspOverview,
  getIspHistory,
  ackAlert
} from '../services/ispEngine.js';
import {
  listIspAuditLogs,
  listWanOutages,
  listIspAlerts
} from '../services/ispDb.js';

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AGENT_FILE = path.resolve(__dirname, '../../agents/mikrotik-isp-agent.mjs');
const AGENT_ENV_FILE = path.resolve(__dirname, '../../agents/mikrotik-isp-agent.env.example');

// ---------- Public Auth Routes (Independent from Platform Auth) ----------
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

router.get('/agent/download', requireIspAuth, (_req, res) => {
  if (!fs.existsSync(AGENT_FILE)) {
    return res.status(404).json({ error: 'Agent script not found.' });
  }
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mikrotik-isp-agent.mjs"');
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(AGENT_FILE);
});

router.get('/agent/env-template', requireIspAuth, (_req, res) => {
  if (!fs.existsSync(AGENT_ENV_FILE)) {
    return res.status(404).json({ error: 'Env template not found.' });
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="mikrotik-isp-agent.env.example"');
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(AGENT_ENV_FILE);
});

export default router;
