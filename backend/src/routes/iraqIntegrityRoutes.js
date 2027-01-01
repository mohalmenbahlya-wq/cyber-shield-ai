import express from 'express';
import { requireAdminAuth } from '../services/auth.js';
import {
  OFFICIAL_CATEGORIES,
  IRAQ_GOVERNORATES,
  EVIDENCE_CLASSIFICATIONS,
  listOfficials,
  getOfficialDossier,
  getDirectoryStats,
  createOfficial,
  updateOfficial,
  deleteOfficial,
  saveOfficialPortrait,
  removeOfficialPortrait,
  getOfficialPortraitBinary,
  addOfficialPosition,
  deleteOfficialPosition,
  addOfficialRecord,
  deleteOfficialRecord,
  addOfficialSource,
  deleteOfficialSource
} from '../services/iraqIntegrityDb.js';
import { runOfficialPublicCollector, ensureDirectoryBootstrapped } from '../services/iraqIntegrityCollector.js';
import { analyzeOfficialWithIntegrityAi } from '../services/iraqIntegrityAi.js';

const router = express.Router();

// =========================================================================
// PUBLIC READ-ONLY ROUTES (Published Official Dossiers Only)
// =========================================================================

router.get('/meta', async (_req, res) => {
  try {
    await ensureDirectoryBootstrapped();
    const stats = await getDirectoryStats();
    return res.json({
      ok: true,
      categories: OFFICIAL_CATEGORIES,
      governorates: IRAQ_GOVERNORATES,
      evidenceClassifications: EVIDENCE_CLASSIFICATIONS,
      stats,
      neutralityNoticeAr:
        'دليل IRAQ INTEGRITY الوطني يعرض المعلومات المنشورة والموثقة بمصادرها فقط، ويميز بين المعلومة الموثقة والادعاء المنشور والقضية قيد النظر والقرار القضائي النهائي، ولا يصدر أحكاماً أو درجات اتهام.',
      neutralityNoticeEn:
        'IRAQ INTEGRITY displays only sourced public records, distinguishes verified facts from allegations and judicial rulings, and never generates automated corruption labels or accusation scores.'
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/officials', async (req, res) => {
  try {
    await ensureDirectoryBootstrapped();
    const officials = await listOfficials({
      q: String(req.query.q || ''),
      category: String(req.query.category || ''),
      governorate: String(req.query.governorate || ''),
      party: String(req.query.party || ''),
      tenure: String(req.query.tenure || 'all'),
      dataStatus: String(req.query.dataStatus || ''),
      reviewStatus: 'published',
      sort: String(req.query.sort || 'position')
    });
    return res.json({ ok: true, total: officials.length, officials });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/officials/:id', async (req, res) => {
  try {
    const dossier = await getOfficialDossier(req.params.id, { includeUnpublished: false });
    if (!dossier) return res.status(404).json({ ok: false, error: 'Official dossier not found.' });
    return res.json({ ok: true, dossier });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Serve verified binary portrait strictly non-executable with nosniff + CSP sandbox
router.get('/officials/:id/portrait', async (req, res) => {
  try {
    const img = await getOfficialPortraitBinary(req.params.id);
    if (!img) return res.status(404).json({ ok: false, error: 'Portrait not found.' });
    res.setHeader('Content-Type', img.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(img.buffer);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Neutral, Source-Grounded IRAQ INTEGRITY AI Analysis
router.post('/ai/analyze', async (req, res) => {
  try {
    const result = await analyzeOfficialWithIntegrityAi({
      officialId: String(req.body?.officialId || ''),
      lang: req.body?.lang === 'en' ? 'en' : 'ar',
      enableLlmSummary: req.body?.enableLlmSummary !== false
    });
    return res.json({ ok: true, analysis: result });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// =========================================================================
// ADMIN MANAGEMENT ROUTES (Protected by existing CYBER SHIELD Admin Auth)
// =========================================================================

router.get('/admin/officials', requireAdminAuth, async (req, res) => {
  try {
    const officials = await listOfficials({
      q: String(req.query.q || ''),
      category: String(req.query.category || ''),
      tenure: String(req.query.tenure || 'all'),
      reviewStatus: String(req.query.reviewStatus || 'all'),
      sort: String(req.query.sort || 'updated')
    });
    return res.json({ ok: true, total: officials.length, officials });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.get('/admin/officials/:id', requireAdminAuth, async (req, res) => {
  try {
    const dossier = await getOfficialDossier(req.params.id, { includeUnpublished: true });
    if (!dossier) return res.status(404).json({ ok: false, error: 'Official dossier not found.' });
    return res.json({ ok: true, dossier });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/admin/officials', requireAdminAuth, async (req, res) => {
  try {
    const created = await createOfficial(req.body || {});
    return res.status(201).json({ ok: true, official: created });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.put('/admin/officials/:id', requireAdminAuth, async (req, res) => {
  try {
    const updated = await updateOfficial(req.params.id, req.body || {});
    return res.json({ ok: true, official: updated });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.delete('/admin/officials/:id', requireAdminAuth, async (req, res) => {
  try {
    const deleted = await deleteOfficial(req.params.id);
    if (!deleted) return res.status(404).json({ ok: false, error: 'Official profile not found.' });
    return res.json({ ok: true, deleted: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Secure Portrait Upload & Delete (Bound by immutable ID + optional slug verification)
router.post('/admin/officials/:id/portrait', requireAdminAuth, async (req, res) => {
  try {
    const result = await saveOfficialPortrait(req.params.id, {
      imageData: req.body?.imageData,
      expectedSlug: req.body?.expectedSlug || null
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.delete('/admin/officials/:id/portrait', requireAdminAuth, async (req, res) => {
  try {
    const official = await removeOfficialPortrait(req.params.id);
    return res.json({ ok: true, official });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

// Positions CRUD
router.post('/admin/officials/:id/positions', requireAdminAuth, async (req, res) => {
  try {
    const position = await addOfficialPosition(req.params.id, req.body || {});
    return res.status(201).json({ ok: true, position });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.delete('/admin/officials/:id/positions/:posId', requireAdminAuth, async (req, res) => {
  try {
    const deleted = await deleteOfficialPosition(req.params.id, req.params.posId);
    if (!deleted) return res.status(404).json({ ok: false, error: 'Position not found.' });
    return res.json({ ok: true, deleted: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Evidentiary Records CRUD (Activity, Statements, Declared Interests, Oversight/Judicial, Official Responses)
router.post('/admin/officials/:id/records', requireAdminAuth, async (req, res) => {
  try {
    const record = await addOfficialRecord(req.params.id, req.body || {});
    return res.status(201).json({ ok: true, record });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.delete('/admin/officials/:id/records/:recId', requireAdminAuth, async (req, res) => {
  try {
    const deleted = await deleteOfficialRecord(req.params.id, req.params.recId);
    if (!deleted) return res.status(404).json({ ok: false, error: 'Record not found.' });
    return res.json({ ok: true, deleted: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Verified Sources CRUD
router.post('/admin/officials/:id/sources', requireAdminAuth, async (req, res) => {
  try {
    const source = await addOfficialSource(req.params.id, req.body || {});
    return res.status(201).json({ ok: true, source });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.delete('/admin/officials/:id/sources/:srcId', requireAdminAuth, async (req, res) => {
  try {
    const deleted = await deleteOfficialSource(req.params.id, req.params.srcId);
    if (!deleted) return res.status(404).json({ ok: false, error: 'Source not found.' });
    return res.json({ ok: true, deleted: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Official Public-Source Civic Collector (Wikidata SPARQL -> Pending Review Queue)
router.post('/admin/collect', requireAdminAuth, async (req, res) => {
  try {
    const scopes = Array.isArray(req.body?.scopes) && req.body.scopes.length
      ? req.body.scopes
      : ['presidents', 'prime_ministers', 'deputy_pms', 'ministers', 'mps', 'governors'];
    const reviewStatus = req.body?.reviewStatus === 'published' ? 'published' : 'pending_review';
    const report = await runOfficialPublicCollector({ scopes, reviewStatus });
    return res.json({ ok: true, report });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

export default router;
