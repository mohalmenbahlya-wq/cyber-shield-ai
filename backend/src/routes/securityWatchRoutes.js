import express from 'express';
import { requireAdminAuth } from '../services/auth.js';
import {
  listWatchedTargets,
  listWatchEvents,
  addWatchedTarget,
  removeWatchedTarget,
  checkWatchedTargetById,
  runAllWatchedTargetsCheck,
  getSecurityWatchMeta
} from '../services/securityWatchEngine.js';

const router = express.Router();

router.get('/overview', async (_req, res) => {
  try {
    const [targets, events] = await Promise.all([listWatchedTargets(), listWatchEvents(30)]);
    return res.json({
      ok: true,
      meta: getSecurityWatchMeta(),
      targets,
      events
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/targets', requireAdminAuth, async (req, res) => {
  try {
    const target = await addWatchedTarget({
      url: req.body?.url,
      label: req.body?.label,
      telegramAlerts: req.body?.telegramAlerts !== false
    });
    // Run an immediate baseline check cleanly
    const checked = await checkWatchedTargetById(target.id).catch(() => ({ target, alerts: [] }));
    return res.status(201).json({ ok: true, target: checked.target, alerts: checked.alerts });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.delete('/targets/:id', requireAdminAuth, async (req, res) => {
  try {
    const out = await removeWatchedTarget(req.params.id);
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/targets/:id/check', requireAdminAuth, async (req, res) => {
  try {
    const out = await checkWatchedTargetById(req.params.id);
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.post('/check-all', requireAdminAuth, async (_req, res) => {
  try {
    const results = await runAllWatchedTargetsCheck();
    return res.json({ ok: true, checkedCount: results.length, results });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
