import crypto from 'node:crypto';
import { getSharedPool } from '../db.js';
import { queryMultiSourceThreatIntel } from './threatIntelFeeds.js';
import {
  inspectDomainIntelligence,
  traceRedirectsAndInspectContent
} from './safeWebAndDomain.js';
import {
  analyzeUrlStructure,
  detectBrandImpersonation,
  correlateAndScorePhishing
} from './brandAndCorrelation.js';

// =========================================================================
// CYBER SHIELD AI — Advanced Phishing Intelligence Engine (8-Stage Orchestrator)
//
// Real 8 Stages (emitted via onProgress for Live SSE UX — ZERO fake timers):
//   1. url_structure        — URL Structure Analysis
//   2. domain_intel         — Domain Intelligence (DNS, TLS, RDAP Age)
//   3. threat_intel         — Multi-Source Threat Database Lookup (6 feeds)
//   4. brand_impersonation  — Brand Impersonation & Typosquatting Analysis
//   5. redirect_analysis    — Safe SSRF-Protected Redirect Chain Analysis
//   6. web_content          — Safe Static Webpage Content Analysis (Zero JS)
//   7. correlation          — Phishing Evidence Correlation Engine
//   8. risk_scoring         — Intelligent 0–100 Risk Assessment & Report
// =========================================================================

export const PHISHING_SCAN_STAGES = [
  { id: 'url_structure', order: 1, en: 'URL Structure Analysis', ar: 'تحليل بنية الرابط' },
  { id: 'domain_intel', order: 2, en: 'Domain Intelligence (DNS / TLS / RDAP)', ar: 'استخبارات النطاق (DNS وTLS وعمر الدومين)' },
  { id: 'threat_intel', order: 3, en: 'Multi-Source Threat Database Lookup', ar: 'فحص قواعد استخبارات التهديدات (6 مصادر)' },
  { id: 'redirect_analysis', order: 4, en: 'Safe Redirect Chain Analysis', ar: 'تتبع سلاسل التحويل الآمنة' },
  { id: 'web_content', order: 5, en: 'Safe Webpage Content Analysis', ar: 'التحليل الآمن لمحتوى الصفحة' },
  { id: 'brand_impersonation', order: 6, en: 'Brand Impersonation Analysis', ar: 'تحليل انتحال العلامات التجارية' },
  { id: 'correlation', order: 7, en: 'Evidence Correlation Engine', ar: 'محرك ربط الأدلة وسلاسل التصيّد' },
  { id: 'risk_scoring', order: 8, en: 'Final Intelligent Risk Assessment', ar: 'التقييم الذكي النهائي للخطورة (0–100)' }
];

const RESULT_CACHE_TTL_MS = 3 * 60 * 1000;
const resultCache = new Map(); // normalizedUrl -> { expiresAt, payload }

// Per-IP Rate Limiter for Phishing Engine
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX = 40;
const rateBuckets = new Map();

export function checkPhishingRateLimit(clientIp, now = Date.now()) {
  const key = String(clientIp || 'unknown').split(',')[0].trim();
  const entry = rateBuckets.get(key);
  if (!entry || now - entry.start >= RATE_WINDOW_MS) {
    rateBuckets.set(key, { start: now, count: 1 });
    return { ok: true, remaining: RATE_MAX - 1 };
  }
  if (entry.count >= RATE_MAX) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - entry.start)) / 1000)) };
  }
  entry.count += 1;
  return { ok: true, remaining: RATE_MAX - entry.count };
}

function defangUrl(raw) {
  return String(raw || '').replace(/^http/i, 'hxxp').replace(/\./g, '[.]');
}

// ---------- PostgreSQL Scan History Persistence (with memory fallback) ----------
let historySchemaPromise = null;
const memHistory = [];

async function ensurePhishingHistorySchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!historySchemaPromise) {
    historySchemaPromise = db
      .query(`
        CREATE TABLE IF NOT EXISTS phishing_intel_scans (
          id TEXT PRIMARY KEY,
          defanged_url TEXT NOT NULL,
          hostname TEXT NOT NULL,
          final_hostname TEXT,
          risk_score INTEGER NOT NULL DEFAULT 0,
          risk_tier TEXT NOT NULL,
          confidence_level TEXT NOT NULL,
          indicator_count INTEGER NOT NULL DEFAULT 0,
          impersonated_brand TEXT,
          ti_matches INTEGER NOT NULL DEFAULT 0,
          analyzed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_phishing_intel_ts ON phishing_intel_scans (analyzed_at DESC);
      `)
      .then(() => db)
      .catch(() => {
        historySchemaPromise = null;
        return null;
      });
  }
  return historySchemaPromise;
}

async function savePhishingScanHistory(report) {
  const entry = {
    id: report.scanId,
    defangedUrl: report.defangedUrl,
    hostname: report.hostname,
    finalHostname: report.finalHostname,
    riskScore: report.riskScore,
    riskTier: report.riskTier,
    confidenceLevel: report.confidenceLevel,
    indicatorCount: report.indicatorCount,
    impersonatedBrand: report.brandImpersonation?.[0]?.brand || null,
    tiMatches: report.threatIntelligence?.matchedSources?.length || 0,
    analyzedAt: report.analyzedAt
  };
  memHistory.unshift(entry);
  if (memHistory.length > 30) memHistory.length = 30;

  const db = await ensurePhishingHistorySchema();
  if (!db) return;
  try {
    await db.query(
      `INSERT INTO phishing_intel_scans (id, defanged_url, hostname, final_hostname, risk_score, risk_tier, confidence_level, indicator_count, impersonated_brand, ti_matches, analyzed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        entry.id, entry.defangedUrl, entry.hostname, entry.finalHostname, entry.riskScore,
        entry.riskTier, entry.confidenceLevel, entry.indicatorCount, entry.impersonatedBrand, entry.tiMatches, entry.analyzedAt
      ]
    );
  } catch {
    // non-fatal
  }
}

export async function listPhishingScanHistory(limit = 15) {
  const lim = Math.min(30, Math.max(1, Number(limit) || 15));
  const db = await ensurePhishingHistorySchema();
  if (db) {
    try {
      const { rows } = await db.query(
        `SELECT * FROM phishing_intel_scans ORDER BY analyzed_at DESC LIMIT $1`,
        [lim]
      );
      return rows.map((r) => ({
        id: r.id,
        defangedUrl: r.defanged_url,
        hostname: r.hostname,
        finalHostname: r.final_hostname,
        riskScore: Number(r.risk_score || 0),
        riskTier: r.risk_tier,
        confidenceLevel: r.confidence_level,
        indicatorCount: Number(r.indicator_count || 0),
        impersonatedBrand: r.impersonated_brand || null,
        tiMatches: Number(r.ti_matches || 0),
        analyzedAt: r.analyzed_at instanceof Date ? r.analyzed_at.toISOString() : String(r.analyzed_at)
      }));
    } catch {
      return memHistory.slice(0, lim);
    }
  }
  return memHistory.slice(0, lim);
}

export function resetPhishingEngineForTests() {
  resultCache.clear();
  memHistory.length = 0;
  rateBuckets.clear();
}

export async function runAdvancedPhishingAnalysis(
  rawUrl,
  {
    onProgress = null,
    forceRefresh = false,
    allowLocalLabForTests = false,
    skipExternalFeeds = false,
    skipWebFetch = false,
    skipRdap = false,
    fetchImpl = fetch
  } = {}
) {
  const input = String(rawUrl || '').trim();
  if (!input) {
    const err = new Error('Target URL is required.');
    err.statusCode = 400;
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(input) ? input : `https://${input}`);
  } catch {
    const err = new Error('Invalid URL format. Example: https://example.com/login');
    err.statusCode = 400;
    throw err;
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    const err = new Error('Only HTTP and HTTPS URLs are supported.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedUrl = parsed.toString();
  const cacheKey = `${normalizedUrl}|${skipExternalFeeds}|${skipWebFetch}`;
  if (!forceRefresh && !allowLocalLabForTests) {
    const cached = resultCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      if (typeof onProgress === 'function') {
        PHISHING_SCAN_STAGES.forEach((s) =>
          onProgress({ stageId: s.id, order: s.order, status: 'completed', durationMs: 0, cached: true })
        );
      }
      return { ...cached.payload, cached: true };
    }
  }

  const stageLog = [];
  const runStage = async (stageId, fn) => {
    const meta = PHISHING_SCAN_STAGES.find((s) => s.id === stageId);
    const t0 = Date.now();
    if (typeof onProgress === 'function') {
      onProgress({ stageId, order: meta.order, status: 'running', en: meta.en, ar: meta.ar });
    }
    const res = await fn();
    const durationMs = Date.now() - t0;
    const rec = { id: stageId, order: meta.order, en: meta.en, ar: meta.ar, status: 'completed', durationMs };
    stageLog.push(rec);
    if (typeof onProgress === 'function') {
      onProgress({ stageId, order: meta.order, status: 'completed', durationMs, en: meta.en, ar: meta.ar });
    }
    return res;
  };

  // Stage 1: URL Structure Analysis
  const urlStructure = await runStage('url_structure', async () => analyzeUrlStructure(parsed, input));

  // Stage 2: Domain Intelligence (DNS, TLS, RDAP Domain Age)
  const domainIntel = await runStage('domain_intel', async () =>
    inspectDomainIntelligence(parsed, { allowLocalLabForTests, skipRdap, fetchImpl })
  );

  // Stage 3: Multi-Source Threat Intelligence Lookup (6 Feeds)
  const threatIntel = await runStage('threat_intel', async () =>
    queryMultiSourceThreatIntel({
      url: normalizedUrl,
      hostname: urlStructure.hostname,
      skipExternalFeeds,
      fetchImpl
    })
  );

  // Stage 5 & 6 (Safe Redirect Chain + Static HTML Content Analysis — skipped cleanly if SSRF-blocked or skipWebFetch)
  let redirectTrace;
  if (skipWebFetch || domainIntel.ssrfBlocked) {
    redirectTrace = await runStage('redirect_analysis', async () => ({
      originalUrl: normalizedUrl,
      finalUrl: normalizedUrl,
      finalHostname: urlStructure.hostname,
      finalRootDomain: urlStructure.rootDomain,
      redirectCount: 0,
      crossDomainRedirect: false,
      hops: [],
      httpStatus: 0,
      contentType: '',
      blockedReason: domainIntel.ssrfBlocked ? domainIntel.error : null,
      fetchError: skipWebFetch ? 'Web fetch skipped' : null,
      content: { inspected: false }
    }));
    await runStage('web_content', async () => redirectTrace.content);
  } else {
    redirectTrace = await runStage('redirect_analysis', async () =>
      traceRedirectsAndInspectContent(normalizedUrl, { allowLocalLabForTests, fetchImpl })
    );
    await runStage('web_content', async () => redirectTrace.content);
  }

  // Stage 4: Brand Impersonation Analysis (inspects original URL, final redirected URL, AND safe page content!)
  const brandImpersonation = await runStage('brand_impersonation', async () =>
    detectBrandImpersonation({
      originalUrl: normalizedUrl,
      finalUrl: redirectTrace.finalUrl,
      content: redirectTrace.content
    })
  );

  // Stage 7 & 8: Evidence Correlation + 0–100 Intelligent Risk Scoring
  let scored;
  await runStage('correlation', async () => {
    scored = correlateAndScorePhishing({
      urlStructure,
      domainIntel,
      threatIntel,
      brandImpersonation,
      redirectTrace
    });
    return scored.correlatedChains;
  });

  await runStage('risk_scoring', async () => ({
    riskScore: scored.riskScore,
    riskTier: scored.riskTier,
    confidenceScore: scored.confidenceScore
  }));

  const scanId = `PHISH-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const analyzedAt = new Date().toISOString();

  // Backward-compatible externalFeeds array alongside full threatIntelligence object!
  const externalFeeds = (threatIntel.sources || []).map((s) => ({
    id: s.id,
    name: s.name,
    status: s.status === 'clean' || s.status === 'matched' ? 'checked' : s.status,
    rawStatus: s.status,
    matched: s.matched,
    configured: s.configured,
    requiresApiKey: Boolean(s.requiresApiKey),
    envVarName: s.envVarName || null,
    checkedAt: s.checkedAt,
    lastUpdatedAt: s.lastUpdatedAt || null,
    feedSize: s.feedSize || 0,
    detail: s.detail,
    error: s.error || null
  }));

  const payload = {
    scanId,
    tool: 'Advanced Phishing Intelligence Engine',
    analyzedAt,
    cached: false,
    originalUrl: normalizedUrl,
    defangedUrl: defangUrl(normalizedUrl),
    finalUrl: redirectTrace.finalUrl,
    defangedFinalUrl: defangUrl(redirectTrace.finalUrl),
    hostname: urlStructure.hostname,
    finalHostname: redirectTrace.finalHostname,
    rootDomain: urlStructure.rootDomain,
    protocol: parsed.protocol.replace(':', '').toUpperCase(),
    riskScore: scored.riskScore,
    riskTier: scored.riskTier,
    riskTierLabel: scored.riskTierLabel,
    riskLevel: scored.riskLevel, // backward compatible: 'low' | 'medium' | 'high'
    confidenceScore: scored.confidenceScore,
    confidenceLevel: scored.confidenceLevel,
    indicatorCount: scored.indicators.length,
    indicators: scored.indicators,
    brandImpersonation,
    correlation: {
      chains: scored.correlatedChains,
      reasonsForClassification: scored.reasonsForClassification
    },
    domainIntelligence: domainIntel,
    redirects: {
      redirectCount: redirectTrace.redirectCount,
      crossDomainRedirect: redirectTrace.crossDomainRedirect,
      hops: redirectTrace.hops,
      httpStatus: redirectTrace.httpStatus,
      blockedReason: redirectTrace.blockedReason,
      fetchError: redirectTrace.fetchError
    },
    contentAnalysis: redirectTrace.content,
    threatIntelligence: threatIntel,
    externalFeeds,
    recommendations: scored.recommendations,
    stages: stageLog
  };

  if (!allowLocalLabForTests) {
    resultCache.set(cacheKey, { expiresAt: Date.now() + RESULT_CACHE_TTL_MS, payload });
    if (resultCache.size > 100) {
      const oldest = resultCache.keys().next().value;
      if (oldest) resultCache.delete(oldest);
    }
    await savePhishingScanHistory(payload);
  }

  return payload;
}
