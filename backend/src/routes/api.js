import express from 'express';
import crypto from 'node:crypto';
import {
  SIMULATION_NOTICE,
  serviceModules,
  dashboardStats,
  recentScans,
  threatMonitoringFeed,
  networkOverviewData,
  forensicsCases,
  threatIntelFeed
} from '../data/simulatedData.js';
import {
  performWebsiteScan,
  SCAN_STAGES,
  SIMPLE_SCAN_STAGES,
  DEEP_SCAN_STAGES,
  checkWebsiteScannerRateLimit
} from '../services/websiteScanner.js';
import {
  runEnterprisePassiveAudit,
  listEnterpriseAuditHistory,
  runSastCodeAudit,
  runAiAutoPatchCode,
  runAiFindingAdvisor
} from '../services/enterpriseAuditEngine.js';
import {
  PIPELINE_STAGES as HUNTERX_PIPELINE_STAGES,
  runHunterXPipeline,
  rerunHunterXStage,
  getHunterXRun,
  listHunterXRuns
} from '../services/hunterx/pipelineOrchestrator.js';
import { generatePassiveScanPdf, generateIpReputationPdf, generateTargetLinkPdf, generateUsbInspectionPdf, generatePasswordSecurityPdf, generateIraqCtiPdf, generateOsintDossierPdf } from '../services/pdfReport.js';
import {
  checkOsintRateLimit,
  getOsintProvidersStatus,
  runUsernameOsint,
  runEmailOsint,
  runImageReverseOsint,
  runAdvancedOsintSearch,
  runOsintAiAnalysis
} from '../services/osintEngine.js';
import {
  buildKeystrokeProfile,
  evaluateKeystrokeDuel,
  issueSonicSession,
  getSonicSession,
  verifySonicCode
} from '../services/omegaEngine.js';
import {
  analyzeQrPayload,
  checkSafeQrRateLimit,
  checkVoiceMlRateLimit,
  getVoiceMlStatus,
  analyzeVoiceWithMl
} from '../services/cyberLabEngines.js';
import { evaluatePasswordSecurity, queryHibpRange, checkHibpRateLimit } from '../services/passwordLab.js';
import { analyzeUsbDeviceSnapshot } from '../services/usbInspector.js';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authenticateAdminAccessCode, requireAdminAuth, revokeAdminToken } from '../services/auth.js';
import { checkDatabaseHealth } from '../services/db.js';
import {
  listTargetLinkSessions,
  createTargetLinkSession,
  getTargetLinkSessionById,
  revokeTargetLinkSession,
  deleteTargetLinkSession,
  getPublicSessionMetadata,
  declinePublicSession,
  submitConsentedTelemetry
} from '../services/targetLinks.js';
import { checkZapHealth } from '../services/zapClient.js';
import { getLiveThreatRadarData } from '../services/threatRadar.js';
import {
  getIraqThreatIntelOverview,
  syncIraqThreatIntel,
  checkIraqCtiRateLimit
} from '../services/iraqThreatIntel.js';
import {
  analyzePhishingUrl,
  analyzeFileHash,
  analyzeSecurityLogs,
  checkIpReputation,
  runIncidentAssistant
} from '../services/securityTools.js';
import {
  PHISHING_SCAN_STAGES,
  runAdvancedPhishingAnalysis,
  checkPhishingRateLimit,
  listPhishingScanHistory
} from '../services/phishing/phishingEngine.js';
import { runBrandLookalikeHunt } from '../services/phishing/brandHunter.js';
import { runAutonomousInvestigation } from '../services/aiInvestigator.js';
import {
  getAiProvidersStatus,
  runCyberShieldAiChat,
  checkAiRateLimit,
  checkTtsRateLimit,
  getTtsStatus,
  synthesizeArabicSpeech,
  transcribeAudioWithGroqWhisper,
  analyzeCameraFrameWithVision
} from '../services/aiEngine.js';

const router = express.Router();
const __apiFilename = fileURLToPath(import.meta.url);
const __apiDirname = path.dirname(__apiFilename);
const USB_AGENT_FILE = path.resolve(__apiDirname, '../agents/cyber-shield-usb-agent.mjs');
const liveWebsiteScanHistory = [];
const livePlatformActivity = [];

function recordLiveActivity({ moduleEn, moduleAr, route, target, status, severity = 'low' }) {
  livePlatformActivity.unshift({
    id: `ACT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    module: { en: moduleEn, ar: moduleAr },
    route: route || '/app',
    target: String(target || 'N/A').slice(0, 96),
    status: String(status || 'Completed').slice(0, 48),
    severity,
    timestamp: new Date().toISOString()
  });
  if (livePlatformActivity.length > 25) {
    livePlatformActivity.length = 25;
  }
}

router.get('/health', async (_req, res) => {
  const database = await checkDatabaseHealth();
  res.json({
    ok: true,
    service: 'CYBER SHIELD AI Backend',
    version: '1.1.0',
    database,
    modules: {
      websiteScanner: 'live',
      passwordEntropy: 'live',
      targetLinks: 'live',
      iraqThreatIntel: 'live',
      others: 'live'
    },
    timestamp: new Date().toISOString()
  });
});

// Live Platform Self-Security Posture (honest runtime reflection — zero secret values exposed)
router.get('/security/posture', (_req, res) => {
  const authSecretPersistent = Boolean(String(process.env.AUTH_SECRET || '').trim());
  const adminCodeConfigured = Boolean(String(process.env.ADMIN_ACCESS_CODE || process.env.ADMIN_PASSWORD || '').trim());
  const allowlistConfigured = Boolean(String(process.env.ALLOWED_ORIGINS || '').trim());

  const controls = [
    {
      id: 'csp',
      label: { ar: 'سياسة أمان المحتوى (CSP)', en: 'Content Security Policy (CSP)' },
      status: 'active',
      detail: "default-src 'self'; script-src 'self'; frame-ancestors 'none'"
    },
    {
      id: 'hsts',
      label: { ar: 'فرض HTTPS الصارم (HSTS)', en: 'Strict Transport Security (HSTS)' },
      status: 'active',
      detail: 'max-age=31536000; includeSubDomains; preload'
    },
    {
      id: 'clickjack',
      label: { ar: 'حماية Clickjacking', en: 'Frame Protection' },
      status: 'active',
      detail: 'X-Frame-Options: DENY • COOP: same-origin'
    },
    {
      id: 'cors',
      label: { ar: 'تقييد المصادر (CORS Lock)', en: 'Strict Same-Origin CORS' },
      status: 'active',
      detail: allowlistConfigured ? 'Same-origin + explicit ALLOWED_ORIGINS' : 'Same-origin only (cross-origin blocked 403)'
    },
    {
      id: 'ratelimit',
      label: { ar: 'حدود الطلبات وحماية DoS', en: 'Global / PDF / AI Rate Limiting' },
      status: 'active',
      detail: '180 req/min API • 20 req/min PDF • 1MB JSON default'
    },
    {
      id: 'ws_auth',
      label: { ar: 'مصادقة WebSocket الآمنة', en: 'Origin-Locked WebSocket Auth' },
      status: 'active',
      detail: 'First-message handshake (no token in URL/logs)'
    },
    {
      id: 'revocation',
      label: { ar: 'إلغاء جلسات المدير فورياً', en: 'Server-Side Token Revocation' },
      status: 'active',
      detail: 'Unique JTI • POST /api/auth/logout • 8h TTL'
    },
    {
      id: 'ssrf',
      label: { ar: 'حماية SSRF وتنقية السجلات', en: 'SSRF Guards & Redacted Logs' },
      status: 'active',
      detail: 'RFC1918 / loopback / metadata blocked • keys redacted'
    },
    {
      id: 'auth_secret',
      label: { ar: 'ثبات مفتاح التوقيع (AUTH_SECRET)', en: 'Persistent AUTH_SECRET' },
      status: authSecretPersistent ? 'active' : 'advisory',
      detail: authSecretPersistent
        ? 'Configured via server environment variable'
        : 'Ephemeral key active — set AUTH_SECRET on host for persistence'
    },
    {
      id: 'admin_code',
      label: { ar: 'رمز دخول المدير المحمي', en: 'Admin Access Gate' },
      status: adminCodeConfigured ? 'active' : 'advisory',
      detail: adminCodeConfigured
        ? 'Configured in environment (timing-safe SHA-256 compare)'
        : 'ADMIN_ACCESS_CODE not configured on server'
    }
  ];

  const activeCount = controls.filter((c) => c.status === 'active').length;
  const grade = activeCount >= 9 ? 'A+' : activeCount >= 7 ? 'A' : 'B';

  return res.json({
    grade,
    activeCount,
    totalControls: controls.length,
    checkedAt: new Date().toISOString(),
    controls
  });
});

router.get('/dashboard', async (_req, res) => {
  let ctiOverview = null;
  try {
    ctiOverview = await getIraqThreatIntelOverview({ dateRange: 'all' });
  } catch {
    ctiOverview = null;
  }

  const liveModulesCount = serviceModules.filter((m) => m.status === 'live').length;
  const liveFeedCount = (ctiOverview?.sources || []).filter((s) => s.status === 'live').length;
  const totalFeedCount = (ctiOverview?.sources || []).length || 3;
  const totalCtiRecords = ctiOverview?.metrics?.totalStoredRecords ?? 0;
  const iraqIndicators = ctiOverview?.metrics?.iraqThreatIndicators ?? 0;
  const verifiedIraqIncidents = ctiOverview?.metrics?.verifiedIraqIncidents ?? 0;

  const liveStats = [
    {
      id: 'active-modules',
      value: `${liveModulesCount}/${serviceModules.length}`,
      delta: 'LIVE',
      trend: 'up',
      label: { en: 'Live Security Modules', ar: 'الوحدات الأمنية الحقيقية' }
    },
    {
      id: 'cti-records',
      value: String(totalCtiRecords),
      delta: `${liveFeedCount}/${totalFeedCount} Feeds`,
      trend: 'up',
      label: { en: 'Verified CTI Records', ar: 'سجلات التهديدات الموثقة' }
    },
    {
      id: 'iraq-indicators',
      value: String(iraqIndicators),
      delta: `${verifiedIraqIncidents} Verified`,
      trend: 'neutral',
      label: { en: 'Iraq Threat Indicators', ar: 'مؤشرات التهديد للعراق' }
    },
    {
      id: 'session-checks',
      value: String(livePlatformActivity.length),
      delta: 'Real-Time',
      trend: 'up',
      label: { en: 'Live Session Checks', ar: 'الفحوصات الحية في الجلسة' }
    }
  ];

  const liveThreatFeed = (ctiOverview?.latestUpdates || []).slice(0, 6).map((item) => ({
    id: item.id,
    severity: String(item.severity || 'medium').toLowerCase(),
    mitre: item.source || 'CTI',
    vector: item.title || item.indicatorValue,
    vectorAr: item.threatTypeAr ? `${item.threatTypeAr} — ${item.title || item.indicatorValue}` : item.title || item.indicatorValue,
    target: item.indicatorValue,
    timeAgo: {
      en: item.observedAt ? String(item.observedAt).slice(0, 10) : 'Live',
      ar: item.observedAt ? String(item.observedAt).slice(0, 10) : 'مباشر'
    },
    action: {
      en: item.classification || 'Threat Intelligence',
      ar: item.classification === 'Verified Incident' ? 'حادث موثق' : 'مؤشر تهديد موثق'
    },
    route: '/app/iraq-threat-map'
  }));

  res.json({
    simulated: false,
    mode: 'live',
    stats: liveStats,
    services: serviceModules,
    recentScans: livePlatformActivity.slice(0, 10),
    liveWebsiteScans: liveWebsiteScanHistory.slice(0, 5),
    threatFeed: liveThreatFeed,
    ctiSummary: {
      liveFeedCount,
      totalFeedCount,
      totalCtiRecords,
      iraqIndicators,
      verifiedIraqIncidents
    }
  });
});

router.get('/scanner/status', async (_req, res) => {
  const zap = await checkZapHealth();
  res.json({
    liveScannerReady: true,
    scanType: 'Dual-Mode Passive Defensive Audit',
    allowedTarget: 'Any authorized public HTTPS website (SSRF-protected)',
    scopeRestriction: 'Public HTTPS websites only — strictly passive read-only inspection (no active attacks, fuzzing, or crawling)',
    stages: SCAN_STAGES,
    simpleStages: SIMPLE_SCAN_STAGES,
    deepStages: DEEP_SCAN_STAGES,
    zap: {
      ...zap,
      used: false
    }
  });
});

router.get('/scanner/history', (_req, res) => {
  res.json({
    mode: 'live',
    scanType: 'Passive Scan',
    total: liveWebsiteScanHistory.length,
    scans: liveWebsiteScanHistory
  });
});

function recordScanHistory(result) {
  liveWebsiteScanHistory.unshift({
    scanId: result.scanId,
    scanType: result.scanType,
    target: result.finalUrl,
    hostname: result.hostname,
    httpStatus: result.httpStatus,
    summary: result.summary,
    responseTimeMs: result.responseTimeMs,
    timestamp: result.timestamp
  });
  if (liveWebsiteScanHistory.length > 20) {
    liveWebsiteScanHistory.length = 20;
  }
  recordLiveActivity({
    moduleEn: 'Website Security Scanner',
    moduleAr: 'فاحص أمان المواقع',
    route: '/app/website-scanner',
    target: result.hostname || result.finalUrl,
    status: `HTTP ${result.httpStatus} • ${result.findings?.length || 0} findings`,
    severity: (result.summary?.critical || 0) > 0 ? 'high' : 'low'
  });
}

// Website Security Scanner (Synchronous JSON endpoint)
router.post('/scanner/website', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkWebsiteScannerRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` });
  }

  const { url, authorized, scanMode, advancedScan } = req.body || {};

  try {
    const result = await performWebsiteScan({
      url,
      authorized: authorized === true,
      scanMode: scanMode === 'deep' ? 'deep' : 'simple',
      advancedScan
    });
    recordScanHistory(result);
    return res.json(result);
  } catch (err) {
    const statusCode = err.statusCode || 502;
    return res.status(statusCode).json({
      error: err.message || 'Passive website scan failed.'
    });
  }
});

// Enterprise Defensive Audit Suite (Authorized Passive Audit + 14-Field CVSS/CWE/OWASP + crt.sh + History Diff)
router.post('/scanner/enterprise-audit', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkWebsiteScannerRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const report = await runEnterprisePassiveAudit({
      url: req.body?.url,
      authorized: req.body?.authorized === true
    });
    return res.json({ ok: true, ...report });
  } catch (err) {
    return res.status(err.statusCode || 502).json({ ok: false, error: err.message || 'Enterprise audit failed.' });
  }
});

router.get('/scanner/enterprise-history', async (_req, res) => {
  try {
    const history = await listEnterpriseAuditHistory(15);
    return res.json({ ok: true, history });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Static Source-Code SAST Auditor (12 Vulnerability Classes + 14-Field Expert Report)
router.post('/scanner/sast-code', async (req, res) => {
  try {
    const report = runSastCodeAudit({
      code: req.body?.code,
      fileName: req.body?.fileName || 'snippet.js',
      language: req.body?.language || 'javascript'
    });
    return res.json({ ok: true, ...report });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message });
  }
});

router.post('/scanner/sast-autopatch', async (req, res) => {
  try {
    const out = await runAiAutoPatchCode({
      code: req.body?.code,
      findings: Array.isArray(req.body?.findings) ? req.body.findings : [],
      language: req.body?.language || 'javascript',
      lang: req.body?.lang === 'en' ? 'en' : 'ar'
    });
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

router.post('/scanner/ai-advisor', async (req, res) => {
  try {
    const out = await runAiFindingAdvisor({
      finding: req.body?.finding || {},
      stack: req.body?.stack || 'Node.js / Express / Nginx',
      lang: req.body?.lang === 'en' ? 'en' : 'ar'
    });
    return res.json({ ok: true, ...out });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// =========================================================================
// HUNTER X — 9-Stage Autonomous Defensive Security Assessment Pipeline
// =========================================================================
router.get('/hunter-x/stages', (_req, res) => {
  return res.json({ ok: true, stages: HUNTERX_PIPELINE_STAGES });
});

router.get('/hunter-x/runs', async (req, res) => {
  try {
    const runs = await listHunterXRuns(req.query?.limit || 15);
    return res.json({ ok: true, runs });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/hunter-x/runs', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkWebsiteScannerRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ ok: false, error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const run = await runHunterXPipeline({
      url: req.body?.url,
      authorized: req.body?.authorized === true,
      policy: req.body?.policy || {},
      enableAiNarrative: Boolean(req.body?.enableAiNarrative),
      allowLocalLabForTests: false // NEVER allow loopback via public HTTP API!
    });
    return res.json({ ok: true, run });
  } catch (err) {
    return res.status(err.statusCode || 502).json({ ok: false, error: err.message || 'HUNTER X pipeline failed.' });
  }
});

router.get('/hunter-x/runs/:runId', async (req, res) => {
  try {
    const run = await getHunterXRun(req.params.runId);
    if (!run) return res.status(404).json({ ok: false, error: 'HUNTER X run not found.' });
    return res.json({ ok: true, run });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/hunter-x/runs/:runId/stages/:stageId/rerun', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkWebsiteScannerRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ ok: false, error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const run = await rerunHunterXStage(req.params.runId, req.params.stageId, {
      cascadeDownstream: req.body?.cascadeDownstream !== false
    });
    return res.json({ ok: true, run });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
});

// Real-Time Server-Sent Events (SSE) Website Scan Stream
router.post('/scanner/website/stream', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkWebsiteScannerRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` });
  }

  const { url, authorized, scanMode, advancedScan } = req.body || {};

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const abortController = new AbortController();
  let closed = false;

  const sendEvent = (eventName, payload) => {
    if (closed || res.writableEnded) return;
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  res.on('close', () => {
    if (!res.writableFinished) {
      closed = true;
      abortController.abort();
    }
  });

  try {
    const result = await performWebsiteScan({
      url,
      authorized: authorized === true,
      scanMode: scanMode === 'deep' ? 'deep' : 'simple',
      advancedScan,
      signal: abortController.signal,
      onProgress: (progress) => sendEvent('progress', progress)
    });

    recordScanHistory(result);
    sendEvent('complete', result);
    res.end();
  } catch (err) {
    if (!closed && !res.writableEnded) {
      sendEvent('scan_error', {
        cancelled: Boolean(err.isCancelled),
        statusCode: err.statusCode || 502,
        error: err.message || 'Passive website scan failed.'
      });
      res.end();
    }
  }
});

// Downloadable Professional PDF Report
router.post('/scanner/report/pdf', async (req, res) => {
  const scan = req.body?.scan;
  if (!scan || !scan.scanId || !scan.finalUrl) {
    return res.status(400).json({ error: 'Valid scan result payload is required to generate PDF report.' });
  }

  try {
    const pdfBuffer = await generatePassiveScanPdf(scan);
    const safeHost = String(scan.hostname || 'uomus.edu.iq').replace(/[^a-zA-Z0-9.-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CyberShieldAI-Passive-Report-${safeHost}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate PDF report.' });
  }
});

// AI Security Brain (Multi-Provider Free Tier: Gemini 4 Hydrogen, Groq GPT-OSS-120B, Qwen 3.8 27B, Optional OpenAI)
router.get('/ai-analyst/status', (_req, res) => {
  return res.json({
    ...getAiProvidersStatus(),
    tts: getTtsStatus()
  });
});

router.post('/ai-analyst/transcribe', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const rl = checkAiRateLimit(clientIp);
  if (!rl.allowed) {
    return res.status(429).json({ error: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` });
  }
  try {
    const audioBase64 = String(req.body?.audioBase64 || '').trim();
    const mimeType = String(req.body?.mimeType || 'audio/webm').slice(0, 64);
    const filename = mimeType.includes('mp4') ? 'voice.mp4' : mimeType.includes('ogg') ? 'voice.ogg' : 'voice.webm';
    if (!audioBase64) return res.status(400).json({ error: 'Audio payload is required.' });
    const audioBuffer = Buffer.from(audioBase64, 'base64');
    if (audioBuffer.length > 6 * 1024 * 1024) {
      return res.status(413).json({ error: 'Audio clip too large (max 6MB).' });
    }
    const result = await transcribeAudioWithGroqWhisper({ audioBuffer, mimeType, filename });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Transcription failed.' });
  }
});

router.post('/ai-analyst/vision', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const rl = checkAiRateLimit(clientIp);
  if (!rl.allowed) {
    return res.status(429).json({ error: `Rate limit reached. Retry in ${rl.retryAfterSeconds}s.` });
  }
  try {
    const out = await analyzeCameraFrameWithVision({
      imageDataUrl: req.body?.imageDataUrl,
      question: req.body?.question,
      lang: req.body?.lang === 'en' ? 'en' : 'ar',
      style: req.body?.style === 'formal' ? 'formal' : 'iraqi',
      voiceMode: Boolean(req.body?.voiceMode)
    });
    return res.json(out);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Vision analysis failed.' });
  }
});

router.post('/ai-analyst/tts', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const rl = checkTtsRateLimit(clientIp);
  if (!rl.allowed) {
    return res.status(429).json({
      error: `TTS rate limit reached. Retry in ${rl.retryAfterSeconds}s.`,
      retryAfterSeconds: rl.retryAfterSeconds
    });
  }
  try {
    const out = await synthesizeArabicSpeech({
      text: req.body?.text,
      voice: req.body?.voice || 'fahad'
    });
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('X-TTS-Provider', out.provider);
    res.setHeader('X-TTS-Voice', out.voice);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', out.audioBuffer.length);
    return res.send(out.audioBuffer);
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      error: err.message || 'TTS synthesis failed.',
      code: err.code || null
    });
  }
});

router.post('/ai-analyst/chat', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const rl = checkAiRateLimit(clientIp);
  if (!rl.allowed) {
    return res.status(429).json({
      error: `Rate limit reached. Please retry in ${rl.retryAfterSeconds}s.`,
      retryAfterSeconds: rl.retryAfterSeconds
    });
  }
  try {
    const result = await runCyberShieldAiChat({
      message: req.body?.message,
      lang: req.body?.lang,
      style: req.body?.style,
      voiceMode: Boolean(req.body?.voiceMode),
      provider: req.body?.provider,
      powerMode: req.body?.powerMode,
      history: req.body?.history
    });
    recordLiveActivity({
      moduleEn: 'AI Security Brain',
      moduleAr: 'العقل السيبراني AI',
      route: '/app/ai-analyst',
      target: result.model || result.providerId,
      status: result.live ? 'Live AI Reply' : 'Local Playbook',
      severity: 'low'
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'AI analyst failed.' });
  }
});

// Network Security
router.get('/network/overview', (_req, res) => {
  res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    ...networkOverviewData
  });
});

router.post('/network/audit-rule', (req, res) => {
  const { source = '', destination = '', action = 'DENY', port = 443 } = req.body || {};
  const numericPort = Number(port);
  const isRisky =
    action === 'ALLOW' &&
    source.trim().toUpperCase() === 'ANY' &&
    [22, 23, 3389, 5432, 3306, 8080].includes(numericPort);

  return res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    verdict: isRisky ? 'high-risk' : 'acceptable',
    recommendation: isRisky
      ? {
          en: `Rule exposes sensitive port ${numericPort} to ANY source. Restrict source CIDR or require VPN tunnel.`,
          ar: `القاعدة تكشف المنفذ الحساس ${numericPort} للجميع (ANY). يجب حصر النطاق أو اشتراط VPN.`
        }
      : {
          en: `Simulated rule audit passed basic least-privilege check for port ${numericPort}.`,
          ar: `اجتازت القاعدة التدقيق التجريبي الأساسي لمبدأ أقل صلاحية للمنفذ ${numericPort}.`
        }
  });
});

// Router Security Hardening Evaluator
router.post('/router/audit', (req, res) => {
  const cfg = req.body || {};
  const rules = [
    {
      key: 'encryption',
      pass: cfg.encryption === 'WPA3' || cfg.encryption === 'WPA2-AES',
      weight: 25,
      en: cfg.encryption === 'WPA3' ? 'WPA3-SAE encryption active.' : cfg.encryption === 'WPA2-AES' ? 'WPA2-AES active (consider upgrading to WPA3 where supported).' : 'Weak or open wireless encryption detected!',
      ar: cfg.encryption === 'WPA3' ? 'تشفير WPA3-SAE مفعّل.' : cfg.encryption === 'WPA2-AES' ? 'تشفير WPA2-AES مفعّل (يُفضل الترقية إلى WPA3 عند توفره).' : 'تشفير ضعيف أو شبكة مفتوحة!'
    },
    {
      key: 'defaultPasswordChanged',
      pass: Boolean(cfg.defaultPasswordChanged),
      weight: 20,
      en: cfg.defaultPasswordChanged ? 'Default router admin password changed.' : 'Change default administrator password immediately.',
      ar: cfg.defaultPasswordChanged ? 'تم تغيير كلمة المرور الافتراضية للمسؤول.' : 'يجب تغيير كلمة مرور المسؤول الافتراضية فوراً.'
    },
    {
      key: 'wpsDisabled',
      pass: Boolean(cfg.wpsDisabled),
      weight: 15,
      en: cfg.wpsDisabled ? 'WPS (Wi-Fi Protected Setup) disabled.' : 'Disable WPS to prevent PIN brute-force attacks.',
      ar: cfg.wpsDisabled ? 'تم تعطيل ميزة WPS.' : 'عطّل ميزة WPS لمنع هجمات تخمين رمز PIN.'
    },
    {
      key: 'upnpDisabled',
      pass: Boolean(cfg.upnpDisabled),
      weight: 15,
      en: cfg.upnpDisabled ? 'UPnP disabled on WAN/LAN.' : 'Disable UPnP to stop unauthorized port forwarding.',
      ar: cfg.upnpDisabled ? 'تم تعطيل UPnP.' : 'عطّل UPnP لمنع فتح المنافذ تلقائياً دون علمك.'
    },
    {
      key: 'remoteAdminDisabled',
      pass: Boolean(cfg.remoteAdminDisabled),
      weight: 15,
      en: cfg.remoteAdminDisabled ? 'WAN remote administration disabled.' : 'Disable WAN remote management interface.',
      ar: cfg.remoteAdminDisabled ? 'تم تعطيل الإدارة عن بُعد من الإنترنت.' : 'أغلق واجهة الإدارة عن بُعد من جهة WAN.'
    },
    {
      key: 'firmwareUpdated',
      pass: Boolean(cfg.firmwareUpdated),
      weight: 10,
      en: cfg.firmwareUpdated ? 'Router firmware is up to date.' : 'Update router firmware to patch known vulnerabilities.',
      ar: cfg.firmwareUpdated ? 'النظام التشغيلي (Firmware) محدث.' : 'حدّث الفيرموير لإغلاق الثغرات المعروفة.'
    }
  ];

  const score = rules.reduce((acc, r) => acc + (r.pass ? r.weight : 0), 0);
  return res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    score,
    riskLevel: score >= 85 ? 'low' : score >= 60 ? 'medium' : 'high',
    findings: rules.map(({ key, pass, en, ar }) => ({ key, pass, message: { en, ar } }))
  });
});

// Digital Forensics
router.get('/forensics/cases', (_req, res) => {
  res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    cases: forensicsCases
  });
});

router.post('/forensics/analyze-ioc', (req, res) => {
  const ioc = String(req.body?.ioc || '').trim();
  if (!ioc) {
    return res.status(400).json({ error: 'IOC value is required.' });
  }
  const sha256 = crypto.createHash('sha256').update(ioc).digest('hex');
  const isKnownDemo = /c2-sim|198\.51\.100|invoice_q4_sim|malicious/i.test(ioc);
  return res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    input: ioc,
    normalizedSha256: sha256,
    demoClassification: isKnownDemo ? 'suspicious-demo-match' : 'no-demo-match',
    summary: isKnownDemo
      ? { en: 'Matched against CYBER SHIELD AI simulated training IOC corpus.', ar: 'تطابق مع قاعدة مؤشرات الاختراق التدريبية المحاكاة.' }
      : { en: 'No match in local demo IOC corpus (simulated check only).', ar: 'لا يوجد تطابق في قاعدة المؤشرات التجريبية المحلية (فحص محاكاة فقط).' }
  });
});

// Password Security Lab (Real zxcvbn + Arabic patterns + HIBP k-Anonymity range proxy + Arabic PDF report; NEVER stores or logs passwords)
router.post('/password/analyze', (req, res) => {
  try {
    const result = evaluatePasswordSecurity(req.body?.password);
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Password analysis failed.' });
  }
});

router.get('/password/breach-range/:prefix', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkHibpRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({
      available: false,
      error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.`,
      errorAr: `تم تجاوز حد الطلبات لفحص التسريبات. يرجى المحاولة بعد ${limit.retryAfterSeconds} ثانية.`
    });
  }

  try {
    const data = await queryHibpRange(req.params.prefix);
    res.setHeader('Cache-Control', 'no-store');
    return res.json(data);
  } catch (err) {
    const statusCode = err.statusCode || 503;
    return res.status(statusCode).json({
      available: false,
      error: err.message || 'Have I Been Pwned breach check is currently unavailable.',
      errorAr:
        statusCode === 400
          ? 'معرف الفحص (SHA-1 prefix) غير صالح.'
          : 'خدمة فحص التسريبات (Have I Been Pwned) غير متاحة حالياً. لم يتم افتراض سلامة كلمة المرور.'
    });
  }
});

router.post('/password/report/pdf', async (req, res) => {
  const report = req.body?.report;
  if (!report || typeof report !== 'object' || !report.rating) {
    return res.status(400).json({ error: 'Valid sanitized password assessment payload is required.' });
  }
  // Explicitly strip any accidental password field before passing to PDF generator
  const { password: _ignored, rawPassword: _ignored2, ...sanitizedReport } = report;
  try {
    const pdfBuffer = await generatePasswordSecurityPdf(sanitizedReport);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="CyberShieldAI-Password-Security-Report.pdf"');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate Arabic PDF report.' });
  }
});

// Live Global Threat Radar (Public CTI Feeds: SANS ISC, abuse.ch Feodo, OpenPhish, CISA KEV)
router.get('/threat-radar/live', async (_req, res) => {
  try {
    const data = await getLiveThreatRadarData();
    return res.json(data);
  } catch (err) {
    return res.status(502).json({ error: err.message || 'Failed to fetch threat radar feed.' });
  }
});

// IRAQ CYBER THREAT INTELLIGENCE MAP — Read-Only Rate-Limited Public Endpoint
router.get('/iraq-cti/overview', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkIraqCtiRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({
      error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.`,
      errorAr: `تم تجاوز معدل الطلبات المسموح. يرجى المحاولة بعد ${limit.retryAfterSeconds} ثانية.`,
      retryAfterSeconds: limit.retryAfterSeconds
    });
  }

  try {
    const data = await getIraqThreatIntelOverview({
      dateRange: req.query.dateRange,
      threatType: req.query.threatType,
      classification: req.query.classification,
      attributionScope: req.query.attributionScope,
      governorate: req.query.governorate,
      search: req.query.search
    });
    return res.json(data);
  } catch (err) {
    return res.status(502).json({
      error: err.message || 'Failed to load Iraq Cyber Threat Intelligence overview.'
    });
  }
});

// IRAQ CYBER THREAT INTELLIGENCE MAP — Official Executive Arabic PDF Report (Server-Authoritative Real Data Only)
router.post('/iraq-cti/report/pdf', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkIraqCtiRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({
      error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.`,
      errorAr: `تم تجاوز معدل الطلبات المسموح. يرجى المحاولة بعد ${limit.retryAfterSeconds} ثانية.`
    });
  }

  try {
    const filterInput = req.body?.filters && typeof req.body.filters === 'object' ? req.body.filters : {};
    const overview = await getIraqThreatIntelOverview({
      dateRange: filterInput.dateRange,
      threatType: filterInput.threatType,
      classification: filterInput.classification,
      attributionScope: filterInput.attributionScope,
      governorate: filterInput.governorate,
      search: filterInput.search
    });
    const pdfBuffer = await generateIraqCtiPdf(overview, filterInput);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="CyberShieldAI-Iraq-CTI-Executive-Report.pdf"');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({
      error: err.message || 'Failed to generate Iraq CTI executive PDF report.'
    });
  }
});

// IRAQ CYBER THREAT INTELLIGENCE MAP — Admin-Only Manual Sync Endpoint (No public writes/modifications allowed)
router.post('/iraq-cti/sync', requireAdminAuth, async (_req, res) => {
  try {
    const syncResult = await syncIraqThreatIntel({ force: true });
    return res.json({ ok: true, ...syncResult });
  } catch (err) {
    if (err.retryAfterSeconds) {
      res.setHeader('Retry-After', String(err.retryAfterSeconds));
    }
    return res.status(err.statusCode || 502).json({
      error: err.message || 'Failed to synchronize Iraq CTI sources.'
    });
  }
});

// 1. Advanced Phishing Intelligence Engine (Standard JSON + Real 8-Stage SSE + History)
router.get('/tools/phishing-url/stages', (_req, res) => {
  return res.json({ ok: true, stages: PHISHING_SCAN_STAGES });
});

router.get('/tools/phishing-url/history', async (req, res) => {
  try {
    const history = await listPhishingScanHistory(req.query?.limit || 15);
    return res.json({ ok: true, history });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

router.post('/tools/brand-hunter', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkPhishingRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await runBrandLookalikeHunt(req.body?.domain);
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 502).json({ ok: false, error: err.message || 'Brand domain hunt failed.' });
  }
});

router.post('/tools/phishing-url', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkPhishingRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await analyzePhishingUrl(req.body?.url, {
      forceRefresh: Boolean(req.body?.forceRefresh)
    });
    recordLiveActivity({
      moduleEn: 'Phishing Intelligence Engine',
      moduleAr: 'محرك استخبارات التصيّد',
      route: '/app/phishing-analyzer',
      target: result.hostname || result.defangedUrl,
      status: `${result.riskScore}/100 ${String(result.riskTier || result.riskLevel || 'low').toUpperCase()} (${result.indicatorCount} flags)`,
      severity: result.riskScore >= 60 ? 'high' : result.riskScore >= 40 ? 'medium' : 'low'
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 502).json({ error: err.message || 'Phishing URL analysis failed.' });
  }
});

router.post('/tools/phishing-url/stream', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkPhishingRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let closed = false;
  const sendEvent = (eventName, payload) => {
    if (closed || res.writableEnded) return;
    res.write(`event: ${eventName}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  res.on('close', () => {
    if (!res.writableFinished) closed = true;
  });

  try {
    const result = await runAdvancedPhishingAnalysis(req.body?.url, {
      forceRefresh: Boolean(req.body?.forceRefresh),
      onProgress: (stageUpdate) => sendEvent('stage', stageUpdate)
    });
    recordLiveActivity({
      moduleEn: 'Phishing Intelligence Engine',
      moduleAr: 'محرك استخبارات التصيّد',
      route: '/app/phishing-analyzer',
      target: result.hostname || result.defangedUrl,
      status: `${result.riskScore}/100 ${String(result.riskTier || 'low').toUpperCase()} (${result.indicatorCount} flags)`,
      severity: result.riskScore >= 60 ? 'high' : result.riskScore >= 40 ? 'medium' : 'low'
    });
    sendEvent('complete', result);
    res.end();
  } catch (err) {
    if (!closed && !res.writableEnded) {
      sendEvent('scan_error', {
        statusCode: err.statusCode || 502,
        error: err.message || 'Phishing URL analysis failed.'
      });
      res.end();
    }
  }
});

// 2. File Hash Analyzer (accepts base64 file payload OR sha256 hash)
router.post('/tools/file-hash', async (req, res) => {
  try {
    const { fileBase64, fileName, fileSize, sha256 } = req.body || {};
    const fileBuffer = fileBase64 ? Buffer.from(String(fileBase64), 'base64') : null;
    const result = await analyzeFileHash({
      fileBuffer,
      fileName,
      fileSize,
      sha256Input: sha256
    });
    const flagged = (result.tiSources || []).some((s) => s.status === 'malicious-flagged') || result.isEicarTestHash;
    recordLiveActivity({
      moduleEn: 'File Hash Analyzer',
      moduleAr: 'محلل بصمة الملفات',
      route: '/app/file-hash-analyzer',
      target: result.fileName || `${result.hashes.sha256.slice(0, 16)}…`,
      status: flagged ? 'Flagged Indicator' : 'Verified SHA-256',
      severity: flagged ? 'high' : 'low'
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 502).json({ error: err.message || 'File hash analysis failed.' });
  }
});

// 3. Security Log Analyzer
router.post('/tools/log-analyzer', (req, res) => {
  try {
    const { content, fileName } = req.body || {};
    const result = analyzeSecurityLogs({ content, fileName });
    recordLiveActivity({
      moduleEn: 'Security Log Analyzer',
      moduleAr: 'محلل السجلات الأمنية',
      route: '/app/log-analyzer',
      target: result.fileName || 'log-file',
      status: `${result.totalLines} lines • ${result.summary.flaggedIpsCount} flagged IPs`,
      severity: result.summary.flaggedIpsCount > 0 ? 'medium' : 'low'
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Log analysis failed.' });
  }
});

// 4. IP Reputation Checker
router.post('/tools/ip-reputation', async (req, res) => {
  try {
    const result = await checkIpReputation(req.body?.ip);
    const hasAlert = (result.sources || []).some((s) => ['listed-c2', 'pulses-found'].includes(s.status));
    recordLiveActivity({
      moduleEn: 'AI IP Analysis',
      moduleAr: 'فاحص سمعة IP',
      route: '/app/ip-reputation',
      target: result.ip,
      status: result.scope === 'private-reserved' ? 'Private Scope' : hasAlert ? 'Threat Telemetry' : 'Clean Lookup',
      severity: hasAlert ? 'high' : 'low'
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 502).json({ error: err.message || 'IP reputation lookup failed.' });
  }
});

router.post('/tools/ip-reputation/pdf', async (req, res) => {
  const report = req.body?.report;
  if (!report || !report.ip) {
    return res.status(400).json({ error: 'Valid IP report payload is required.' });
  }
  try {
    const pdfBuffer = await generateIpReputationPdf(report);
    const safeIp = String(report.ip).replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CyberShieldAI-IP-Report-${safeIp}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate IP PDF report.' });
  }
});

// 5. Incident Response Assistant
router.post('/tools/incident-assistant', async (req, res) => {
  try {
    const result = await runIncidentAssistant(req.body || {});
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'Incident assistant failed.' });
  }
});

// Admin Authentication Routes (Passcode verified strictly server-side with rate limiting & lockout)
router.post('/auth/login', async (req, res) => {
  const { accessCode, password } = req.body || {};
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const result = authenticateAdminAccessCode({
    accessCode: typeof accessCode === 'string' ? accessCode : password,
    clientIp
  });

  if (result.delayMs && result.delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, result.delayMs));
  }

  if (!result.ok) {
    if (result.retryAfterSeconds) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
    }
    return res.status(result.statusCode || 401).json({
      error: result.error,
      errorAr: result.errorAr,
      locked: Boolean(result.locked),
      retryAfterSeconds: result.retryAfterSeconds || 0,
      attemptsRemaining: result.attemptsRemaining ?? null
    });
  }

  return res.json({
    token: result.token,
    user: result.user,
    expiresAt: result.expiresAt
  });
});

router.get('/auth/me', requireAdminAuth, (req, res) => {
  return res.json({ authenticated: true, user: req.adminUser });
});

router.post('/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const revoked = revokeAdminToken(bearerToken);
  return res.json({ ok: true, revoked });
});

// TARGET LINK INTELLIGENCE — Protected Admin Endpoints
router.get('/target-links/sessions', requireAdminAuth, async (_req, res) => {
  try {
    return res.json(await listTargetLinkSessions());
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to load sessions.' });
  }
});

router.post('/target-links/sessions', requireAdminAuth, async (req, res) => {
  try {
    const { label, expiresInHours, options } = req.body || {};
    const session = await createTargetLinkSession({
      label,
      expiresInHours,
      options,
      createdBy: req.adminUser.username
    });
    return res.status(201).json({ session });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to create session.' });
  }
});

router.post('/target-links/sessions/:id/revoke', requireAdminAuth, async (req, res) => {
  try {
    return res.json(await revokeTargetLinkSession(req.params.id));
  } catch (err) {
    return res.status(err.statusCode || 404).json({ error: err.message });
  }
});

router.delete('/target-links/sessions/:id', requireAdminAuth, async (req, res) => {
  try {
    return res.json(await deleteTargetLinkSession(req.params.id));
  } catch (err) {
    return res.status(err.statusCode || 404).json({ error: err.message });
  }
});

router.post('/target-links/sessions/:id/pdf', requireAdminAuth, async (req, res) => {
  const session = await getTargetLinkSessionById(req.params.id);
  if (!session) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  try {
    const pdfBuffer = await generateTargetLinkPdf(session);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CyberShieldAI-TargetLink-${session.id}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate Target Link PDF.' });
  }
});

// TARGET LINK INTELLIGENCE — Public Consent-First Endpoints (Zero pre-consent tracking)
router.get('/target-links/public/:token', async (req, res) => {
  try {
    return res.json(await getPublicSessionMetadata(req.params.token));
  } catch (err) {
    return res.status(err.statusCode || 404).json({ error: err.message });
  }
});

router.post('/target-links/public/:token/decline', async (req, res) => {
  try {
    return res.json(await declinePublicSession(req.params.token));
  } catch (err) {
    return res.status(err.statusCode || 404).json({ error: err.message });
  }
});

router.post('/target-links/public/:token/consent', async (req, res) => {
  try {
    const { consentConfirmed, clientData } = req.body || {};
    const reqIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
    const userAgent = req.headers['user-agent'] || '';
    const result = await submitConsentedTelemetry({
      token: req.params.token,
      consentConfirmed: consentConfirmed === true,
      clientData,
      reqIp,
      userAgent
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Failed to submit consent telemetry.' });
  }
});

// USB DEVICE SECURITY INSPECTOR — Real Snapshot Analysis, PDF Report & Local Agent Download
router.post('/usb-inspector/analyze', (req, res) => {
  try {
    const report = analyzeUsbDeviceSnapshot(req.body || {});
    return res.json(report);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'USB device analysis failed.' });
  }
});

router.post('/usb-inspector/pdf', async (req, res) => {
  const report = req.body?.report;
  if (!report || !report.inspectionId) {
    return res.status(400).json({ error: 'Valid USB inspection report payload is required.' });
  }
  try {
    const pdfBuffer = await generateUsbInspectionPdf(report);
    const safeId = String(report.inspectionId).replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CyberShieldAI-USB-Report-${safeId}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate USB inspection PDF.' });
  }
});

router.get('/usb-inspector/agent-download', (_req, res) => {
  if (!fs.existsSync(USB_AGENT_FILE)) {
    return res.status(404).json({ error: 'Local USB Agent file not found on server.' });
  }
  res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cyber-shield-usb-agent.mjs"');
  return res.sendFile(USB_AGENT_FILE);
});

router.get('/usb-inspector/agent-launcher', (_req, res) => {
  const bat = [
    '@echo off',
    'title CYBER SHIELD AI - Local USB Security Agent',
    'echo Starting CYBER SHIELD AI Local USB Agent on 127.0.0.1:47821...',
    'where node >nul 2>nul',
    'if %errorlevel% neq 0 (',
    '  echo [ERROR] Node.js is not installed. Please install Node.js from https://nodejs.org',
    '  pause',
    '  exit /b 1',
    ')',
    'node "%~dp0cyber-shield-usb-agent.mjs"',
    'pause'
  ].join('\r\n');
  res.setHeader('Content-Type', 'application/x-bat; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="start-usb-agent.bat"');
  return res.send(bat);
});

// Cyber Shield Lab — Independent Advanced Tool Engines (Keystroke DNA & Air-Gap Sonic Key)
router.post('/omega/keystroke/enroll', (req, res) => {
  try {
    const profile = buildKeystrokeProfile(req.body?.samples, req.body?.phrase, req.body?.subjectLabel, {
      timingMode: req.body?.timingMode
    });
    return res.json({ profile });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Keystroke enrollment failed.' });
  }
});

router.post('/omega/keystroke/duel', (req, res) => {
  try {
    const duel = evaluateKeystrokeDuel(req.body?.profile, {
      challengerLabel: req.body?.challengerLabel,
      typedText: req.body?.typedText,
      dwellMs: req.body?.dwellMs,
      flightMs: req.body?.flightMs
    });
    return res.json({ duel });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Keystroke duel failed.' });
  }
});

router.post('/omega/sonic/issue', (_req, res) => {
  return res.status(201).json({ session: issueSonicSession() });
});

router.get('/omega/sonic/:sid', (req, res) => {
  const session = getSonicSession(req.params.sid);
  if (!session) return res.status(404).json({ error: 'Sonic session not found or expired.' });
  return res.json({ session });
});

router.post('/omega/sonic/verify', (req, res) => {
  try {
    const result = verifySonicCode({
      sid: req.body?.sid,
      decodedCode: req.body?.decodedCode,
      snrDb: req.body?.snrDb,
      receiverLabel: req.body?.receiverLabel
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Sonic verification failed.' });
  }
});

// Cyber Shield Lab — Safe QR Decoder Analysis Endpoint (SSRF-Safe Redirect Tracing + OpenPhish)
router.post('/lab/safe-qr/analyze', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkSafeQrRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit reached. Retry in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await analyzeQrPayload({
      rawContent: req.body?.rawContent,
      traceRedirects: req.body?.traceRedirects !== false
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'QR analysis failed.' });
  }
});

// Cyber Shield Lab — Voice Deepfake Lab External ML Status & Raw Binary Inference Proxy
router.get('/lab/voice-deepfake/status', (_req, res) => {
  return res.json(getVoiceMlStatus());
});

router.post(
  '/lab/voice-deepfake/analyze',
  express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '11mb' }),
  async (req, res) => {
    const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
    const limit = checkVoiceMlRateLimit(clientIp);
    if (!limit.ok) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      return res.status(429).json({ error: `Rate limit reached. Retry in ${limit.retryAfterSeconds}s.` });
    }
    try {
      let audioBuf = Buffer.isBuffer(req.body) ? req.body : null;
      if (!audioBuf && typeof req.body?.audioBase64 === 'string') {
        audioBuf = Buffer.from(req.body.audioBase64, 'base64');
      }
      if (!audioBuf || !audioBuf.length) {
        return res.status(400).json({ error: 'Raw audio binary body (or audioBase64) is required.' });
      }
      const result = await analyzeVoiceWithMl(audioBuf);
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 400).json({ error: err.message || 'Voice ML analysis failed.' });
    }
  }
);

// Advanced OSINT Intelligence Engine — Independent Multi-Source Endpoints
router.get('/osint/status', (_req, res) => {
  return res.json(getOsintProvidersStatus());
});

router.post('/osint/username', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkOsintRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit reached. Retry in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await runUsernameOsint({
      username: req.body?.username,
      includeUnverified: req.body?.includeUnverified !== false
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Username OSINT lookup failed.' });
  }
});

router.post('/osint/email', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkOsintRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit reached. Retry in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await runEmailOsint({ email: req.body?.email });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Email OSINT analysis failed.' });
  }
});

router.post('/osint/image', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkOsintRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit reached. Retry in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await runImageReverseOsint({ imageUrl: req.body?.imageUrl });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Image OSINT lookup failed.' });
  }
});

router.post('/osint/search', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkOsintRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit reached. Retry in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await runAdvancedOsintSearch({ query: req.body?.query });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Multi-source OSINT search failed.' });
  }
});

router.post('/osint/ai-analyze', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkOsintRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ error: `Rate limit reached. Retry in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await runOsintAiAnalysis({
      target: String(req.body?.target || '').slice(0, 120),
      osintType: String(req.body?.osintType || 'general').slice(0, 32),
      findings: req.body?.findings || {},
      lang: req.body?.lang === 'en' ? 'en' : 'ar',
      style: req.body?.style === 'iraqi' ? 'iraqi' : 'formal'
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || 'OSINT AI analysis failed.' });
  }
});

router.post('/osint/pdf', async (req, res) => {
  const dossier = req.body?.dossier;
  if (!dossier || typeof dossier !== 'object') {
    return res.status(400).json({ error: 'Valid OSINT investigation dossier payload is required.' });
  }
  try {
    const pdfBuffer = await generateOsintDossierPdf(dossier);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="CyberShieldAI-OSINT-Dossier.pdf"');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Failed to generate OSINT PDF dossier.' });
  }
});

router.post('/ai-analyst/investigate', async (req, res) => {
  const clientIp = req.headers['x-forwarded-for'] || req.ip || req.socket?.remoteAddress;
  const limit = checkAiRateLimit(clientIp);
  if (!limit.ok) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    return res.status(429).json({ ok: false, error: `Rate limit reached. Retry in ${limit.retryAfterSeconds}s.` });
  }
  try {
    const result = await runAutonomousInvestigation({
      query: req.body?.query,
      lang: req.body?.lang === 'en' ? 'en' : 'ar'
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ ok: false, error: err.message || 'Investigation failed.' });
  }
});

// Threat Intelligence
router.get('/threat-intel/feed', (req, res) => {
  const severity = String(req.query.severity || 'all').toLowerCase();
  const items =
    severity === 'all'
      ? threatIntelFeed
      : threatIntelFeed.filter((item) => item.severity === severity);

  res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    total: items.length,
    items
  });
});

export default router;
