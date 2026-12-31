import express from 'express';
import {
  authenticateAdminAccessCode,
  requireAdminAuth,
  revokeAllAdminSessionsExcept
} from '../services/auth.js';
import {
  getSovereignConfig,
  toPublicSovereignConfig,
  updateSovereignConfig,
  verifyPrivateGateCode,
  logSovereignEvent,
  listSovereignIntruderLog,
  listVaultEntries,
  createVaultEntry,
  deleteVaultEntry,
  wipeAllVaultEntries,
  runSovereignOmniScan,
  runSovereignAiCommander
} from '../services/sovereignVault.js';
import { getIspOverview } from '../services/ispEngine.js';

const router = express.Router();

function getClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
}

// ---------- Public Non-Sensitive Hero & Gate Config ----------
router.get('/public-config', async (_req, res) => {
  try {
    const cfg = await getSovereignConfig();
    return res.json({ ok: true, config: toPublicSovereignConfig(cfg) });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ---------- Public Private-Mode Guest Unlock ----------
router.post('/private-unlock', async (req, res) => {
  const result = await verifyPrivateGateCode({
    code: req.body?.code,
    clientIp: getClientIp(req)
  });
  if (!result.ok) {
    return res.status(result.statusCode || 401).json({ ok: false, error: result.error });
  }
  return res.json({ ok: true, passToken: result.passToken });
});

// ---------- Stealth Gateway Admin Auth (logs failed attempts into Intruder Log!) ----------
router.post('/auth', async (req, res) => {
  const ip = getClientIp(req);
  const result = authenticateAdminAccessCode({
    accessCode: req.body?.accessCode,
    clientIp: ip
  });

  if (!result.ok) {
    await logSovereignEvent({
      eventType: result.locked ? 'gateway_lockout' : 'gateway_auth_failed',
      ipAddress: ip,
      detail: result.error || 'Failed Secret Gateway login attempt.'
    });
    if (result.delayMs) {
      await new Promise((r) => setTimeout(r, Math.min(result.delayMs, 800)));
    }
    return res.status(result.statusCode || 401).json({
      ok: false,
      locked: Boolean(result.locked),
      retryAfterSeconds: result.retryAfterSeconds || 0,
      attemptsRemaining: result.attemptsRemaining ?? 0,
      error: result.error,
      errorAr: result.errorAr
    });
  }

  await logSovereignEvent({
    eventType: 'gateway_auth_ok',
    ipAddress: ip,
    detail: `Admin (${result.user?.username || 'admin'}) unlocked Sovereign Secret Gateway.`
  });
  return res.json({
    ok: true,
    token: result.token,
    user: result.user,
    expiresAt: result.expiresAt
  });
});

// ---------- Strictly Admin-Authenticated Sovereign Routes ----------
router.get('/overview', requireAdminAuth, async (_req, res) => {
  try {
    const [cfg, intruders, vaultEntries, isp] = await Promise.all([
      getSovereignConfig(),
      listSovereignIntruderLog(25),
      listVaultEntries(''),
      getIspOverview().catch(() => null)
    ]);
    const mem = process.memoryUsage();
    return res.json({
      ok: true,
      config: toPublicSovereignConfig(cfg),
      server: {
        uptimeSeconds: Math.round(process.uptime()),
        rssMb: Math.round(mem.rss / 1048576),
        heapUsedMb: Math.round(mem.heapUsed / 1048576),
        nodeVersion: process.version
      },
      mikrotik: isp
        ? {
            connected: isp.connected,
            status: isp.status,
            cpuLoad: isp.telemetry?.cpuLoad ?? null,
            ramFreePct: isp.telemetry?.ramFreePct ?? null,
            pppoeActive: isp.telemetry?.pppoeActive ?? 0,
            wan1Up: isp.telemetry?.wan1Up ?? false,
            wan1RxMbps: Number(((isp.telemetry?.wan1RxBps || 0) / 1e6).toFixed(1)),
            wan2Up: isp.telemetry?.wan2Up ?? false,
            wan2RxMbps: Number(((isp.telemetry?.wan2RxBps || 0) / 1e6).toFixed(1)),
            activeAlertsCount: isp.activeAlertsCount ?? 0,
            sectorsSummary: isp.sectorsSummary || null
          }
        : null,
      vaultCount: vaultEntries.length,
      intruders
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.put('/config', requireAdminAuth, async (req, res) => {
  try {
    const updated = await updateSovereignConfig(req.body || {});
    await logSovereignEvent({
      eventType: 'config_updated',
      ipAddress: getClientIp(req),
      detail: `Scene=${updated.scene}, Alert=${updated.alertLevel}, Private=${updated.privateMode}, Hidden=${updated.hiddenModules.length}`
    });
    return res.json({ ok: true, config: updated });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.post('/kill-sessions', requireAdminAuth, async (req, res) => {
  const result = revokeAllAdminSessionsExcept(req.adminUser?.jti || null);
  await logSovereignEvent({
    eventType: 'session_kill_switch',
    ipAddress: getClientIp(req),
    detail: 'Admin terminated all other active admin sessions.'
  });
  return res.json({ ok: true, ...result });
});

// ---------- 1-Click Parallel Sovereign Omni-Scan ----------
router.post('/omni-scan', requireAdminAuth, async (req, res) => {
  try {
    const target = String(req.body?.target || '').trim();
    const lang = req.body?.lang === 'en' ? 'en' : 'ar';
    const result = await runSovereignOmniScan({ target, lang });
    await logSovereignEvent({
      eventType: 'omni_scan',
      ipAddress: getClientIp(req),
      detail: `Omni-Scan (${result.targetType}): ${result.target}`
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// ---------- AES-256-GCM Encrypted Intelligence Vault ----------
router.get('/vault', requireAdminAuth, async (req, res) => {
  try {
    const entries = await listVaultEntries(req.query?.q || '');
    return res.json({ ok: true, entries });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/vault', requireAdminAuth, async (req, res) => {
  try {
    const entry = await createVaultEntry(req.body || {});
    await logSovereignEvent({
      eventType: 'vault_created',
      ipAddress: getClientIp(req),
      detail: `Encrypted AES-256-GCM entry added: ${entry.title}`
    });
    return res.status(201).json({ ok: true, entry });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.delete('/vault/wipe/all', requireAdminAuth, async (req, res) => {
  try {
    await wipeAllVaultEntries();
    await logSovereignEvent({
      eventType: 'vault_wiped',
      ipAddress: getClientIp(req),
      detail: 'Emergency wipe of all encrypted vault entries executed.'
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.delete('/vault/:id', requireAdminAuth, async (req, res) => {
  try {
    await deleteVaultEntry(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ---------- God-Mode AI Commander ----------
router.post('/ai-commander', requireAdminAuth, async (req, res) => {
  try {
    const result = await runSovereignAiCommander({
      message: req.body?.message,
      lang: req.body?.lang === 'en' ? 'en' : 'ar',
      history: Array.isArray(req.body?.history) ? req.body.history.slice(-8) : []
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

export default router;
