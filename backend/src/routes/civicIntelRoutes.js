import express from 'express';
import { requireAdminAuth } from '../services/auth.js';
import {
  INTEL_STATUSES,
  AGENT_STATES,
  listVaultRecords,
  getVaultRecordById,
  updateVaultRecordStatus,
  listCivicAuditLogs
} from '../services/civicIntel/evidenceAndVerification.js';
import {
  runFullOrchestrationCycle,
  executeAgentById,
  getAllAgentsStatus,
  getActiveEarlyWarnings,
  getOrchestrationOverviewMeta
} from '../services/civicIntel/orchestrator.js';
import {
  getGlobalSourcesHealth,
  fetchGlobalDataSource
} from '../services/civicIntel/globalDataSources.js';

const router = express.Router();

function getClientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress || 'unknown')
    .split(',')[0]
    .trim();
}

// Public Read-Only Operational Transparency & Intelligence Overview
router.get('/overview', async (req, res) => {
  try {
    const [records, auditLogs] = await Promise.all([
      listVaultRecords({ limit: 40 }),
      listCivicAuditLogs(25)
    ]);
    return res.json({
      ok: true,
      statuses: INTEL_STATUSES,
      agentStates: AGENT_STATES,
      meta: getOrchestrationOverviewMeta(),
      agents: getAllAgentsStatus(),
      globalSources: getGlobalSourcesHealth(),
      warnings: getActiveEarlyWarnings(),
      records,
      auditLogs
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/agents', (_req, res) => {
  return res.json({ ok: true, agents: getAllAgentsStatus(), meta: getOrchestrationOverviewMeta() });
});

router.get('/sources', (_req, res) => {
  return res.json({ ok: true, sources: getGlobalSourcesHealth() });
});

router.post('/sources/:sourceId/sync', requireAdminAuth, async (req, res) => {
  try {
    const result = await fetchGlobalDataSource(req.params.sourceId, {
      bypassCache: Boolean(req.body?.bypassCache)
    });
    return res.json({ ok: true, sourceId: req.params.sourceId, result, sources: getGlobalSourcesHealth() });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.get('/warnings', (_req, res) => {
  return res.json({ ok: true, warnings: getActiveEarlyWarnings() });
});

router.get('/records', async (req, res) => {
  try {
    const records = await listVaultRecords({
      status: String(req.query?.status || ''),
      limit: req.query?.limit || 50
    });
    return res.json({ ok: true, records });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/records/:id', async (req, res) => {
  try {
    const record = await getVaultRecordById(req.params.id);
    if (!record) return res.status(404).json({ ok: false, error: 'Evidence Vault record not found.' });
    return res.json({ ok: true, record });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Admin/Owner-Protected Control Operations (Logged in Audit Log)
router.post('/run', requireAdminAuth, async (req, res) => {
  try {
    const result = await runFullOrchestrationCycle({
      bypassCache: Boolean(req.body?.bypassCache),
      actor: req.adminUser?.username || 'admin',
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, result });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.post('/agents/:agentId/run', requireAdminAuth, async (req, res) => {
  try {
    const result = await executeAgentById(req.params.agentId, {
      bypassCache: Boolean(req.body?.bypassCache)
    });
    return res.json({ ok: true, agentId: req.params.agentId, result, agents: getAllAgentsStatus() });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.put('/records/:id/status', requireAdminAuth, async (req, res) => {
  try {
    const updated = await updateVaultRecordStatus(req.params.id, {
      status: req.body?.status,
      reason: req.body?.reason,
      actor: req.adminUser?.username || 'admin',
      ipAddress: getClientIp(req)
    });
    return res.json({ ok: true, record: updated });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.get('/audit-log', requireAdminAuth, async (req, res) => {
  try {
    const logs = await listCivicAuditLogs(req.query?.limit || 60);
    return res.json({ ok: true, logs });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
