import express from 'express';
import {
  authenticateOwnerAccessCode,
  issueOwnerSessionToken,
  requireOwnerAuth,
  revokeAllAdminSessionsExcept,
  listActiveAuthSessions,
  revokeSessionByJti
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
import {
  getControlPlaneState,
  toPublicControlPlane,
  toOwnerControlPlane,
  updateControlPlaneState,
  isOwnerMfaEnabled,
  verifyOwnerMfaTotp,
  beginOwnerMfaSetup,
  confirmOwnerMfaSetup,
  disableOwnerMfa,
  listManagedUsers,
  createManagedUser,
  updateManagedUser,
  deleteManagedUser,
  getIntegrationsStatusList,
  saveIntegrationSecret,
  testIntegrationConnection,
  getSystemTelemetrySnapshot,
  createBackupSnapshot,
  listBackupSnapshots,
  restoreBackupSnapshot,
  writeAuditLog,
  listAuditLog
} from '../services/sovereignControlPlane.js';
import { getIspOverview } from '../services/ispEngine.js';

const router = express.Router();

function getClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
}

// ---------- Public Non-Sensitive Platform Config + Live Control Plane ----------
router.get('/public-config', async (_req, res) => {
  try {
    const [cfg, cp] = await Promise.all([getSovereignConfig(), getControlPlaneState()]);
    return res.json({
      ok: true,
      config: toPublicSovereignConfig(cfg),
      controlPlane: toPublicControlPlane(cp)
    });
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

// ---------- Owner-Only Stealth Gateway Authentication (+ Optional RFC 6238 TOTP MFA) ----------
router.post('/auth', async (req, res) => {
  const ip = getClientIp(req);
  const result = authenticateOwnerAccessCode({
    accessCode: req.body?.accessCode,
    clientIp: ip
  });

  if (!result.ok) {
    await logSovereignEvent({
      eventType: result.locked ? 'gateway_lockout' : 'gateway_auth_failed',
      ipAddress: ip,
      detail: result.error || 'Failed Sovereign Owner authentication attempt.'
    });
    await writeAuditLog({
      actor: 'unknown',
      role: 'none',
      action: 'owner_auth_failed',
      target: 'sovereign_gateway',
      ipAddress: ip,
      status: 'denied',
      details: result.error || 'Invalid owner credentials'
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

  // Enforce Owner TOTP MFA when enabled
  const mfaActive = await isOwnerMfaEnabled();
  if (mfaActive) {
    const totpCode = String(req.body?.totpCode || '').trim();
    if (!totpCode) {
      return res.json({
        ok: false,
        mfaRequired: true,
        error: 'Enter your 6-digit Authenticator MFA code.',
        errorAr: 'أدخل رمز التحقق الثنائي MFA المكون من 6 أرقام.'
      });
    }
    const validTotp = await verifyOwnerMfaTotp(totpCode);
    if (!validTotp) {
      await logSovereignEvent({
        eventType: 'mfa_failed',
        ipAddress: ip,
        detail: 'Invalid TOTP MFA code submitted at Sovereign Gateway.'
      });
      await writeAuditLog({
        actor: 'owner',
        role: 'owner',
        action: 'owner_mfa_failed',
        target: 'sovereign_gateway',
        ipAddress: ip,
        status: 'denied',
        details: 'Invalid 6-digit TOTP code'
      });
      return res.status(401).json({
        ok: false,
        mfaRequired: true,
        error: 'Invalid 6-digit MFA code.',
        errorAr: 'رمز التحقق الثنائي MFA غير صحيح.'
      });
    }
  }

  const session = issueOwnerSessionToken(ip);
  await logSovereignEvent({
    eventType: 'gateway_auth_ok',
    ipAddress: ip,
    detail: `OWNER (${session.user.username}) unlocked Sovereign Super Admin Command Center.`
  });
  await writeAuditLog({
    actor: session.user.username,
    role: 'owner',
    action: 'owner_login',
    target: 'sovereign_gateway',
    ipAddress: ip,
    status: 'ok',
    details: mfaActive ? 'Authenticated with Owner Passcode + TOTP MFA' : 'Authenticated with Owner Passcode'
  });

  return res.json({
    ok: true,
    token: session.token,
    user: session.user,
    expiresAt: session.expiresAt,
    mfaVerified: mfaActive
  });
});

// =========================================================================
// ALL ROUTES BELOW ARE STRICTLY OWNER-ONLY (requireOwnerAuth)
// Standard 'admin' tokens receive 403 Forbidden and cannot access or alter ownership!
// =========================================================================

router.get('/overview', requireOwnerAuth, async (_req, res) => {
  try {
    const [cfg, cp, intruders, vaultEntries, isp, monitor, users, snapshots] = await Promise.all([
      getSovereignConfig(),
      getControlPlaneState(),
      listSovereignIntruderLog(25),
      listVaultEntries(''),
      getIspOverview().catch(() => null),
      getSystemTelemetrySnapshot(),
      listManagedUsers(),
      listBackupSnapshots(10)
    ]);
    const integrations = getIntegrationsStatusList();
    return res.json({
      ok: true,
      owner: _req.ownerUser,
      config: toPublicSovereignConfig(cfg),
      controlPlane: toOwnerControlPlane(cp),
      server: monitor.server,
      database: monitor.database,
      apiMetrics: monitor.api,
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
      counts: {
        pages: cp.pages.length + cp.customPages.length,
        customPages: cp.customPages.length,
        hiddenPages: cp.pages.filter((p) => !p.visible).length,
        disabledTools: cp.pages.filter((p) => !p.enabled).length,
        plugins: cp.plugins.length,
        activePlugins: cp.plugins.filter((p) => p.enabled).length,
        integrationsConfigured: integrations.filter((i) => i.configured).length,
        integrationsTotal: integrations.length,
        managedUsers: users.length,
        activeSessions: listActiveAuthSessions().length,
        snapshots: snapshots.length,
        vaultCount: vaultEntries.length
      },
      vaultCount: vaultEntries.length,
      intruders
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ---------- Control Plane State (Pages, Tools, Plugins, Design, i18n, IP Bans) ----------
router.get('/control-plane', requireOwnerAuth, async (_req, res) => {
  try {
    const cp = await getControlPlaneState();
    return res.json({ ok: true, controlPlane: toOwnerControlPlane(cp) });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.put('/control-plane', requireOwnerAuth, async (req, res) => {
  try {
    const { createAutoSnapshot, snapshotLabel, ...patch } = req.body || {};
    const updated = await updateControlPlaneState(patch, {
      actor: req.ownerUser.username,
      ipAddress: getClientIp(req),
      createAutoSnapshot: Boolean(createAutoSnapshot),
      snapshotLabel: String(snapshotLabel || '')
    });
    return res.json({ ok: true, controlPlane: updated });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// ---------- Classic Hero/Lockdown Config (preserved 100%) ----------
router.put('/config', requireOwnerAuth, async (req, res) => {
  try {
    const updated = await updateSovereignConfig(req.body || {});
    await logSovereignEvent({
      eventType: 'config_updated',
      ipAddress: getClientIp(req),
      detail: `Scene=${updated.scene}, Alert=${updated.alertLevel}, Private=${updated.privateMode}, Hidden=${updated.hiddenModules.length}`
    });
    await writeAuditLog({
      actor: req.ownerUser.username,
      role: 'owner',
      action: 'hero_lockdown_updated',
      target: 'sovereign_config',
      ipAddress: getClientIp(req),
      status: 'ok',
      details: `Scene=${updated.scene}, Alert=${updated.alertLevel}, Private=${updated.privateMode}`
    });
    return res.json({ ok: true, config: updated });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// ---------- Owner RFC 6238 TOTP MFA ----------
router.post('/mfa/setup', requireOwnerAuth, (req, res) => {
  const setup = beginOwnerMfaSetup(req.ownerUser.username);
  return res.json({ ok: true, ...setup });
});

router.post('/mfa/confirm', requireOwnerAuth, async (req, res) => {
  try {
    const out = await confirmOwnerMfaSetup({
      ownerUsername: req.ownerUser.username,
      totpCode: req.body?.totpCode,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.post('/mfa/disable', requireOwnerAuth, async (req, res) => {
  try {
    const out = await disableOwnerMfa({
      ownerUsername: req.ownerUser.username,
      totpCode: req.body?.totpCode,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(err.statusCode || 401).json({ ok: false, error: err.message });
  }
});

// ---------- Users, Roles & Sessions Management ----------
router.get('/users', requireOwnerAuth, async (_req, res) => {
  try {
    const users = await listManagedUsers();
    return res.json({ ok: true, users });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/users', requireOwnerAuth, async (req, res) => {
  try {
    const user = await createManagedUser(req.body || {}, {
      actor: req.ownerUser.username,
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({ ok: true, user });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.put('/users/:id', requireOwnerAuth, async (req, res) => {
  try {
    const user = await updateManagedUser(req.params.id, req.body || {}, {
      actor: req.ownerUser.username,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, user });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.delete('/users/:id', requireOwnerAuth, async (req, res) => {
  try {
    const out = await deleteManagedUser(req.params.id, {
      actor: req.ownerUser.username,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.get('/sessions', requireOwnerAuth, (req, res) => {
  return res.json({
    ok: true,
    currentJti: req.ownerUser?.jti || null,
    sessions: listActiveAuthSessions()
  });
});

router.delete('/sessions/:jti', requireOwnerAuth, async (req, res) => {
  const revoked = revokeSessionByJti(req.params.jti);
  await writeAuditLog({
    actor: req.ownerUser.username,
    role: 'owner',
    action: 'session_revoked',
    target: req.params.jti,
    ipAddress: getClientIp(req),
    status: 'ok',
    details: 'Owner revoked individual active session'
  });
  return res.json({ ok: true, revoked });
});

router.post('/kill-sessions', requireOwnerAuth, async (req, res) => {
  const result = revokeAllAdminSessionsExcept(req.ownerUser?.jti || null);
  await logSovereignEvent({
    eventType: 'session_kill_switch',
    ipAddress: getClientIp(req),
    detail: 'Owner terminated all other active sessions.'
  });
  await writeAuditLog({
    actor: req.ownerUser.username,
    role: 'owner',
    action: 'session_kill_switch',
    target: 'all_other_sessions',
    ipAddress: getClientIp(req),
    status: 'ok',
    details: 'Global Kill-Switch revoked all other sessions'
  });
  return res.json({ ok: true, ...result });
});

// ---------- Integrations & Masked API Keys Hub ----------
router.get('/integrations', requireOwnerAuth, (_req, res) => {
  return res.json({ ok: true, integrations: getIntegrationsStatusList() });
});

router.put('/integrations/secret', requireOwnerAuth, async (req, res) => {
  try {
    const out = await saveIntegrationSecret(
      { envVar: req.body?.envVar, secretValue: req.body?.secretValue },
      { actor: req.ownerUser.username, ipAddress: getClientIp(req) }
    );
    return res.json({ ok: true, ...out, integrations: getIntegrationsStatusList() });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.post('/integrations/test/:id', requireOwnerAuth, async (req, res) => {
  try {
    const testResult = await testIntegrationConnection(req.params.id);
    await writeAuditLog({
      actor: req.ownerUser.username,
      role: 'owner',
      action: 'integration_tested',
      target: req.params.id,
      ipAddress: getClientIp(req),
      status: testResult.ok ? 'ok' : 'warn',
      details: `${testResult.detail} (${testResult.latencyMs}ms)`
    });
    return res.json({ ok: true, result: testResult });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// ---------- Live System Monitor (Backend, DB, API, Errors) ----------
router.get('/monitor', requireOwnerAuth, async (_req, res) => {
  try {
    const [monitor, isp] = await Promise.all([
      getSystemTelemetrySnapshot(),
      getIspOverview().catch(() => null)
    ]);
    return res.json({ ok: true, ...monitor, mikrotikConnected: Boolean(isp?.connected) });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ---------- Backups, Snapshots & 1-Click Rollback ----------
router.get('/snapshots', requireOwnerAuth, async (req, res) => {
  try {
    const snapshots = await listBackupSnapshots(req.query?.limit || 20);
    return res.json({ ok: true, snapshots });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/snapshots', requireOwnerAuth, async (req, res) => {
  try {
    const snap = await createBackupSnapshot({
      label: req.body?.label || 'Manual Owner Backup',
      actor: req.ownerUser.username,
      ipAddress: getClientIp(req)
    });
    return res.status(201).json({ ok: true, snapshot: snap });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/snapshots/:id/restore', requireOwnerAuth, async (req, res) => {
  try {
    const restored = await restoreBackupSnapshot(req.params.id, {
      actor: req.ownerUser.username,
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, controlPlane: restored });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

// ---------- Immutable Sovereign Audit Log ----------
router.get('/audit-log', requireOwnerAuth, async (req, res) => {
  try {
    const entries = await listAuditLog({
      limit: req.query?.limit || 60,
      q: req.query?.q || ''
    });
    return res.json({ ok: true, entries });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ---------- 1-Click Parallel Sovereign Omni-Scan (preserved) ----------
router.post('/omni-scan', requireOwnerAuth, async (req, res) => {
  try {
    const target = String(req.body?.target || '').trim();
    const lang = req.body?.lang === 'en' ? 'en' : 'ar';
    const result = await runSovereignOmniScan({ target, lang });
    await logSovereignEvent({
      eventType: 'omni_scan',
      ipAddress: getClientIp(req),
      detail: `Omni-Scan (${result.targetType}): ${result.target}`
    });
    await writeAuditLog({
      actor: req.ownerUser.username,
      role: 'owner',
      action: 'omni_scan',
      target: result.target,
      ipAddress: getClientIp(req),
      status: 'ok',
      details: `Target type: ${result.targetType}`
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// ---------- AES-256-GCM Encrypted Intelligence Vault (preserved) ----------
router.get('/vault', requireOwnerAuth, async (req, res) => {
  try {
    const entries = await listVaultEntries(req.query?.q || '');
    return res.json({ ok: true, entries });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/vault', requireOwnerAuth, async (req, res) => {
  try {
    const entry = await createVaultEntry(req.body || {});
    await logSovereignEvent({
      eventType: 'vault_created',
      ipAddress: getClientIp(req),
      detail: `Encrypted AES-256-GCM entry added: ${entry.title}`
    });
    await writeAuditLog({
      actor: req.ownerUser.username,
      role: 'owner',
      action: 'vault_created',
      target: entry.title,
      ipAddress: getClientIp(req),
      status: 'ok',
      details: `Category=${entry.category}, Severity=${entry.severity}`
    });
    return res.status(201).json({ ok: true, entry });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.delete('/vault/wipe/all', requireOwnerAuth, async (req, res) => {
  try {
    await wipeAllVaultEntries();
    await logSovereignEvent({
      eventType: 'vault_wiped',
      ipAddress: getClientIp(req),
      detail: 'Emergency wipe of all encrypted vault entries executed.'
    });
    await writeAuditLog({
      actor: req.ownerUser.username,
      role: 'owner',
      action: 'vault_wiped',
      target: 'all_vault_entries',
      ipAddress: getClientIp(req),
      status: 'ok',
      details: 'Emergency vault wipe executed'
    });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.delete('/vault/:id', requireOwnerAuth, async (req, res) => {
  try {
    await deleteVaultEntry(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ---------- God-Mode AI Commander (preserved) ----------
router.post('/ai-commander', requireOwnerAuth, async (req, res) => {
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
