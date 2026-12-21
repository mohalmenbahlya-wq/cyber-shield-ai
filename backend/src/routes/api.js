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
  listLabChallenges,
  simulateLabSandbox,
  evaluateLabAnswer,
  resetLabProgress
} from '../services/ethicalLab.js';
import { performWebsiteScan, SCAN_STAGES } from '../services/websiteScanner.js';
import { generatePassiveScanPdf, generateIpReputationPdf, generateTargetLinkPdf, generateUsbInspectionPdf, generatePasswordSecurityPdf, generateIraqCtiPdf } from '../services/pdfReport.js';
import { evaluatePasswordSecurity, queryHibpRange, checkHibpRateLimit } from '../services/passwordLab.js';
import { analyzeUsbDeviceSnapshot } from '../services/usbInspector.js';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authenticateAdminAccessCode, requireAdminAuth } from '../services/auth.js';
import { checkDatabaseHealth } from '../services/db.js';
import {
  listTargetLinkSessions,
  createTargetLinkSession,
  getTargetLinkSessionById,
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

const router = express.Router();
const __apiFilename = fileURLToPath(import.meta.url);
const __apiDirname = path.dirname(__apiFilename);
const USB_AGENT_FILE = path.resolve(__apiDirname, '../agents/cyber-shield-usb-agent.mjs');
const liveWebsiteScanHistory = [];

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

router.get('/dashboard', (_req, res) => {
  res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    stats: dashboardStats,
    services: serviceModules,
    recentScans,
    liveWebsiteScans: liveWebsiteScanHistory.slice(0, 5),
    threatFeed: threatMonitoringFeed
  });
});

router.get('/scanner/status', async (_req, res) => {
  const zap = await checkZapHealth();
  res.json({
    liveScannerReady: true,
    scanType: 'Passive Scan',
    allowedTarget: 'https://uomus.edu.iq/',
    scopeRestriction: 'https://uomus.edu.iq/ only (no subdomains, no crawling, no active scans)',
    stages: SCAN_STAGES,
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
}

// Website Security Scanner (Synchronous JSON endpoint)
router.post('/scanner/website', async (req, res) => {
  const { url, authorized, advancedScan } = req.body || {};

  try {
    const result = await performWebsiteScan({
      url,
      authorized: authorized === true,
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

// Real-Time Server-Sent Events (SSE) Website Scan Stream
router.post('/scanner/website/stream', async (req, res) => {
  const { url, authorized, advancedScan } = req.body || {};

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

  // Listen for client disconnect on response (not req.close, which fires when POST body finishes!)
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

// AI Security Analyst (Contextual Rule-Based Demo Copilot)
router.post('/ai-analyst/chat', (req, res) => {
  const message = String(req.body?.message || '').trim();
  const lang = req.body?.lang === 'ar' ? 'ar' : 'en';
  if (!message) {
    return res.status(400).json({ error: 'Message is required.' });
  }

  const lower = message.toLowerCase();
  let topic = 'general';
  if (lower.includes('xss') || lower.includes('sql') || lower.includes('owasp') || lower.includes('ثغر') || lower.includes('حقن')) {
    topic = 'appsec';
  } else if (lower.includes('router') || lower.includes('wifi') || lower.includes('راوتر') || lower.includes('واي فاي')) {
    topic = 'router';
  } else if (lower.includes('phish') || lower.includes('incident') || lower.includes('forensic') || lower.includes('اختراق') || lower.includes('تصيد')) {
    topic = 'incident';
  } else if (lower.includes('password') || lower.includes('mfa') || lower.includes('كلمة') || lower.includes('مرور')) {
    topic = 'identity';
  }

  const replies = {
    en: {
      appsec:
        '[AI Demo Analyst] For web application hardening: (1) Replace raw SQL concatenation with parameterized queries, (2) Enforce strict Content-Security-Policy & contextual output encoding to neutralize XSS, and (3) Verify object-level authorization server-side on every API route.',
      router:
        '[AI Demo Analyst] Recommended Router Baseline: Upgrade wireless encryption to WPA3-SAE (or WPA2-AES), disable WPS and UPnP, disable WAN remote administration, change default admin credentials, and configure encrypted DNS (DoH/DoT).',
      incident:
        '[AI Demo Analyst] Simulated SOC Triage Playbook: (1) Isolate affected endpoint from production VLAN, (2) Revoke active OAuth/session tokens, (3) Preserve volatile logs & compute SHA-256 hashes for chain-of-custody, and (4) Hunt related IOCs across firewall/DNS telemetry.',
      identity:
        '[AI Demo Analyst] Identity Hardening Guidance: Use 16+ character random passphrases stored in a reputable password manager, enforce phishing-resistant MFA (FIDO2/WebAuthn), and avoid password reuse across services.',
      general:
        '[AI Demo Analyst] I have analyzed your query in demonstration mode. Start by prioritizing Zero Trust segmentation, MFA enforcement, automated patching for high-CVSS exposures, and centralized log monitoring. Ask me about OWASP, incident triage, router hardening, or password entropy!'
    },
    ar: {
      appsec:
        '[محلل الذكاء الاصطناعي التجريبي] لتحصين تطبيقات الويب: (1) استبدال دمج نصوص SQL بالاستعلامات المعيارية (Parameterized Queries)، (2) تفعيل سياسة CSP صارمة وترميز المخرجات لمنع XSS، (3) التحقق من صلاحيات الوصول للكائنات على السيرفر في كل طلب API.',
      router:
        '[محلل الذكاء الاصطناعي التجريبي] خطة تحصين الراوتر الموصى بها: استخدام تشفير WPA3-SAE (أو WPA2-AES)، تعطيل WPS و UPnP، إغلاق الإدارة عن بُعد من WAN، تغيير كلمة مرور لوحة التحكم الافتراضية، وتفعيل DNS المشفر.',
      incident:
        '[محلل الذكاء الاصطناعي التجريبي] خطة الاستجابة للحوادث (محاكاة): (1) عزل الجهاز المتأثر عن الشبكة الإنتاجية، (2) إلغاء رموز الجلسات النشطة فوراً، (3) حفظ السجلات وتوليد بصمة SHA-256 لسلسلة الحيازة، (4) البحث عن مؤشرات الاختراق في سجلات الجدار الناري و DNS.',
      identity:
        '[محلل الذكاء الاصطناعي التجريبي] توصيات حماية الهوية: استخدم عبارات مرور عشوائية بطول 16 خانة فأكثر، فعّل المصادقة متعددة العوامل المقاومة للتصيد (FIDO2)، وتجنب تكرار كلمات المرور بين المنصات.',
      general:
        '[محلل الذكاء الاصطناعي التجريبي] تم تحليل سؤالك في الوضع التجريبي. يُنصح بالبدء بتطبيق مبدأ الثقة الصفرية (Zero Trust)، وتفعيل MFA، وتحديث الأنظمة بشكل دوري، ومراقبة السجلات مركزياً. يمكنك سؤالي عن OWASP أو الاستجابة للحوادث أو أمان الراوتر!'
    }
  };

  return res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    topic,
    reply: replies[lang][topic],
    confidence: 'Demo Mode',
    timestamp: new Date().toISOString()
  });
});

// Ethical Hacking Lab (Interactive Sandboxed Challenges + Simulator + Progress)
router.get('/ethical-lab/challenges', (_req, res) => {
  res.json({
    simulated: true,
    notice: SIMULATION_NOTICE,
    ...listLabChallenges()
  });
});

router.post('/ethical-lab/simulate', (req, res) => {
  try {
    const { challengeId, input, mode } = req.body || {};
    const result = simulateLabSandbox({ challengeId, input, mode });
    return res.json({ simulated: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
});

router.post('/ethical-lab/evaluate', (req, res) => {
  try {
    const { challengeId, optionId } = req.body || {};
    const result = evaluateLabAnswer({ challengeId, optionId });
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
});

router.post('/ethical-lab/reset', (_req, res) => {
  return res.json(resetLabProgress());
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

// 1. Phishing URL Analyzer
router.post('/tools/phishing-url', async (req, res) => {
  try {
    const result = await analyzePhishingUrl(req.body?.url);
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 502).json({ error: err.message || 'Phishing URL analysis failed.' });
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
    return res.json(result);
  } catch (err) {
    return res.status(err.statusCode || 400).json({ error: err.message || 'Log analysis failed.' });
  }
});

// 4. IP Reputation Checker
router.post('/tools/ip-reputation', async (req, res) => {
  try {
    const result = await checkIpReputation(req.body?.ip);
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
    const { label, expiresInHours } = req.body || {};
    const session = await createTargetLinkSession({
      label,
      expiresInHours,
      createdBy: req.adminUser.username
    });
    return res.status(201).json({ session });
  } catch (err) {
    return res.status(400).json({ error: err.message || 'Failed to create session.' });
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
