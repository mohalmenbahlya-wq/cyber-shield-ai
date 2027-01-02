import crypto from 'node:crypto';
import { runAdvancedPhishingAnalysis } from './phishing/phishingEngine.js';
import { runBrandLookalikeHunt } from './phishing/brandHunter.js';
import { checkIpReputation } from './securityTools.js';
import { runCyberShieldAiChat } from './aiEngine.js';

// =========================================================================
// CYBER SHIELD AI — AUTONOMOUS MULTI-TOOL CYBER INVESTIGATOR
//
// Real Tool-Calling Orchestrator:
//  1. Extracts real artifacts (URLs, Domains, IPv4s) from any Arabic/English brief.
//  2. Executes real defensive engines in parallel (Phishing Intel, Brand Hunter, IP Rep).
//  3. Synthesizes deterministic risk score + evidence-grounded AI executive briefing
//     (strictly anti-hallucination: never fabricates findings not present in tool output).
// =========================================================================

export function extractInvestigationArtifacts(promptText) {
  const text = String(promptText || '').trim();
  const urls = new Set();
  const ips = new Set();
  const domains = new Set();

  // 1. Extract URLs
  const urlMatches = text.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
  for (const raw of urlMatches) {
    const clean = raw.replace(/[.,;:!?)]+$/, '');
    try {
      const u = new URL(clean);
      urls.add(u.toString());
      if (u.hostname && !/^\d{1,3}(?:\.\d{1,3}){3}$/.test(u.hostname)) {
        domains.add(u.hostname.toLowerCase().replace(/^www\./, ''));
      }
    } catch {
      // skip invalid
    }
  }

  // 2. Extract IPv4 addresses
  const ipMatches = text.match(/\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g) || [];
  for (const ip of ipMatches) {
    ips.add(ip);
  }

  // 3. Extract bare domains (excluding already-found IPs)
  const domMatches = text.match(/\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,})+\b/gi) || [];
  for (const d of domMatches) {
    const clean = d.toLowerCase().replace(/^www\./, '');
    if (ips.has(clean)) continue;
    // Filter out obvious non-domain file extensions
    if (/\.(?:js|jsx|ts|json|pdf|png|jpg|jpeg|apk|exe|zip|txt|env|html|css)$/i.test(clean)) continue;
    domains.add(clean);
  }

  return {
    urls: [...urls].slice(0, 3),
    domains: [...domains].slice(0, 2),
    ips: [...ips].slice(0, 3)
  };
}

export async function runAutonomousInvestigation({
  query,
  lang = 'ar',
  toolsOverride = null
} = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery || cleanQuery.length < 3) {
    const err = new Error('Please provide a URL, domain, IP address, or investigation brief.');
    err.statusCode = 400;
    throw err;
  }

  const caseId = `INV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const artifacts = extractInvestigationArtifacts(cleanQuery);
  const totalArtifacts = artifacts.urls.length + artifacts.domains.length + artifacts.ips.length;

  if (totalArtifacts === 0) {
    const err = new Error(
      lang === 'ar'
        ? 'لم يتم العثور على رابط أو نطاق أو عنوان IP داخل النص. اكتب هدفاً واحداً على الأقل (مثلاً: uomus.edu.iq أو 1.1.1.1).'
        : 'No URL, domain, or IP address detected in your brief. Include at least one target (e.g., uomus.edu.iq or 1.1.1.1).'
    );
    err.statusCode = 400;
    throw err;
  }

  const phishingFn = toolsOverride?.phishing || ((u) => runAdvancedPhishingAnalysis(u));
  const brandFn = toolsOverride?.brand || ((d) => runBrandLookalikeHunt(d));
  const ipFn = toolsOverride?.ip || ((ip) => checkIpReputation(ip));
  const aiFn = toolsOverride?.ai || runCyberShieldAiChat;

  const steps = [];
  const tasks = [];

  for (const url of artifacts.urls) {
    tasks.push(
      (async () => {
        const t0 = Date.now();
        try {
          const res = await phishingFn(url);
          const score = Number(res?.riskScore ?? res?.score ?? 0);
          steps.push({
            tool: 'phishing-intelligence',
            labelAr: `محرك استخبارات التصيّد (${url})`,
            labelEn: `Phishing Intelligence (${url})`,
            target: url,
            status: 'completed',
            durationMs: Date.now() - t0,
            riskScore: score,
            summary: {
              riskLevel: res?.riskLevel || 'unknown',
              confidence: res?.confidenceLevel || null,
              impersonatedBrand: res?.brandImpersonation?.brand || null,
              indicatorCount: Array.isArray(res?.indicators) ? res.indicators.length : 0,
              finalUrl: res?.finalUrl || url
            }
          });
        } catch (err) {
          steps.push({
            tool: 'phishing-intelligence',
            labelAr: `محرك استخبارات التصيّد (${url})`,
            labelEn: `Phishing Intelligence (${url})`,
            target: url,
            status: 'error',
            durationMs: Date.now() - t0,
            riskScore: 0,
            error: err.message
          });
        }
      })()
    );
  }

  for (const domain of artifacts.domains) {
    tasks.push(
      (async () => {
        const t0 = Date.now();
        try {
          const res = await brandFn(domain);
          const lookalikes = Number(res?.registeredLookalikesCount || 0);
          const posture = Number(res?.emailAndDnsPosture?.readinessScore ?? 100);
          const derivedRisk = Math.min(100, lookalikes * 14 + Math.max(0, Math.round((100 - posture) * 0.45)));
          steps.push({
            tool: 'brand-lookalike-hunter',
            labelAr: `رادار النطاقات المنتحلة وحماية البريد (${domain})`,
            labelEn: `Brand Lookalike & Email Posture (${domain})`,
            target: domain,
            status: 'completed',
            durationMs: Date.now() - t0,
            riskScore: derivedRisk,
            summary: {
              rootDomain: res?.rootDomain || domain,
              registeredLookalikesCount: lookalikes,
              topLookalikes: (res?.registeredLookalikes || []).slice(0, 5).map((l) => l.domain),
              emailReadinessScore: posture,
              dmarcPolicy: res?.emailAndDnsPosture?.dmarc?.policy || 'missing',
              spfPresent: Boolean(res?.emailAndDnsPosture?.spf?.present),
              ctSubdomainsCount: (res?.certificateTransparency?.subdomains || []).length
            }
          });
        } catch (err) {
          steps.push({
            tool: 'brand-lookalike-hunter',
            labelAr: `رادار النطاقات المنتحلة (${domain})`,
            labelEn: `Brand Lookalike Hunter (${domain})`,
            target: domain,
            status: 'error',
            durationMs: Date.now() - t0,
            riskScore: 0,
            error: err.message
          });
        }
      })()
    );
  }

  for (const ip of artifacts.ips) {
    tasks.push(
      (async () => {
        const t0 = Date.now();
        try {
          const res = await ipFn(ip);
          const score = Number(res?.riskScore ?? (res?.malicious ? 80 : res?.suspicious ? 50 : 10));
          steps.push({
            tool: 'ip-reputation',
            labelAr: `فاحص سمعة IP (${ip})`,
            labelEn: `IP Reputation (${ip})`,
            target: ip,
            status: 'completed',
            durationMs: Date.now() - t0,
            riskScore: score,
            summary: {
              ip,
              country: res?.geo?.country || res?.country || 'Unknown',
              org: res?.geo?.org || res?.asn || 'Unknown',
              verdict: res?.verdict || res?.riskLevel || 'checked',
              dshieldAttacks: res?.dshield?.attacks ?? 0,
              feodoListed: Boolean(res?.feodoListed)
            }
          });
        } catch (err) {
          steps.push({
            tool: 'ip-reputation',
            labelAr: `فاحص سمعة IP (${ip})`,
            labelEn: `IP Reputation (${ip})`,
            target: ip,
            status: 'error',
            durationMs: Date.now() - t0,
            riskScore: 0,
            error: err.message
          });
        }
      })()
    );
  }

  await Promise.all(tasks);

  const completedSteps = steps.filter((s) => s.status === 'completed');
  const overallRiskScore = completedSteps.length
    ? Math.max(...completedSteps.map((s) => Number(s.riskScore || 0)))
    : 0;

  const verdict =
    overallRiskScore >= 75
      ? 'CRITICAL_RISK'
      : overallRiskScore >= 50
        ? 'HIGH_RISK'
        : overallRiskScore >= 25
          ? 'MEDIUM_RISK'
          : 'LOW_RISK';

  // Build deterministic fallback briefing first (100% factual)
  let aiBriefing =
    lang === 'ar'
      ? `تم تنفيذ ${completedSteps.length} أداة فحص حقيقية بنجاح على الأهداف المستخرجة (${[...artifacts.urls, ...artifacts.domains, ...artifacts.ips].join(' ، ')}). درجة الخطورة الإجمالية المحسوبة من الأدلة الفعلية هي ${overallRiskScore}/100 (${verdict}). راجع بطاقات الأدلة أدناه لكل أداة.`
      : `Executed ${completedSteps.length} live security tool(s) across extracted targets (${[...artifacts.urls, ...artifacts.domains, ...artifacts.ips].join(', ')}). Evidence-based risk score: ${overallRiskScore}/100 (${verdict}). Review each tool's telemetry card below.`;

  // Enhance with real AI Executive Synthesis if available (strictly grounded in tool output)
  try {
    const synthesisPrompt =
      lang === 'ar'
        ? `أنت محقق أمن سيبراني في CYBER SHIELD AI. حلل نتائج الأدوات الحقيقية التالية فقط بدون اختلاق أي معلومة غير موجودة فيها، واكتب خلاصة تنفيذية منظمة (الوضع العام + أخطر المؤشرات + 3 توصيات عملية):\nالطلب الأصلي: ${cleanQuery}\nالأدلة الحقيقية:\n${JSON.stringify(steps, null, 2)}`
        : `You are a SOC Investigator in CYBER SHIELD AI. Summarize ONLY the following real tool outputs with zero fabrication (Overall Verdict + Key Findings + 3 Actionable Steps):\nOriginal Query: ${cleanQuery}\nReal Evidence:\n${JSON.stringify(steps, null, 2)}`;

    const aiRes = await aiFn({
      message: synthesisPrompt,
      lang,
      provider: 'auto',
      powerMode: 'fast',
      dialectStyle: 'formal'
    });
    if (aiRes?.reply && typeof aiRes.reply === 'string' && aiRes.reply.trim().length > 20) {
      aiBriefing = aiRes.reply.trim();
    }
  } catch {
    // Keep clean deterministic factual briefing
  }

  return {
    ok: true,
    caseId,
    investigatedAt: new Date().toISOString(),
    query: cleanQuery,
    extractedArtifacts: artifacts,
    toolsExecuted: steps.length,
    toolsSucceeded: completedSteps.length,
    overallRiskScore,
    verdict,
    steps,
    aiBriefing
  };
}
