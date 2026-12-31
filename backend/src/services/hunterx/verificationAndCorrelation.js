import { OWASP_TOP_10_2021 } from '../enterpriseAuditEngine.js';
import { runCyberShieldAiChat } from '../aiEngine.js';
import {
  CANONICAL_CLASSIFICATIONS,
  validateCandidateEvidence
} from './evidenceValidator.js';

// =========================================================================
// HUNTER X — Stages 7, 8 & 9 (Stage 1 Upgrade):
//   Stage 7: Central Evidence Validation & 5-Tier Classification Engine
//   Stage 8: AI Correlation Engine (Dedup, Risk Chains, Prioritization)
//   Stage 9: Automated Executive & Technical Report with Honest OWASP Coverage
//
// Core Guarantees:
// - Canonical 5-tier taxonomy:
//   Confirmed Vulnerability | Potential Vulnerability | Informational | False Positive | Inconclusive
// - Absence of findings is NEVER treated as proof of zero vulnerabilities!
// - Every OWASP Top 10 category explicitly lists testsExecuted & testsNotExecuted.
// - Never claims Zero-Day or unproven exploitation.
// =========================================================================

export const CLASSIFICATIONS = CANONICAL_CLASSIFICATIONS;

// Explicit transparent OWASP Top 10 (2021) coverage definition for HUNTER X Stage 1
export const OWASP_COVERAGE_SPEC = {
  'A01:2021': {
    coverageLevel: 'partially_tested',
    testsExecuted: ['Unauthenticated admin-route boundary check (401/403 vs JSON)', 'SPA Soft-404 baseline cross-check', 'Passive redirect query-parameter & 3xx Location review'],
    testsNotExecuted: ['Authenticated horizontal/vertical privilege escalation', 'IDOR object-level authorization testing with multi-user sessions', 'Dynamic CSRF state-change exploitation']
  },
  'A02:2021': {
    coverageLevel: 'tested_passive',
    testsExecuted: ['TLS protocol & cipher handshake inspection', 'X.509 certificate trust & expiration check', 'HSTS max-age / includeSubDomains / preload validation'],
    testsNotExecuted: ['At-rest database encryption & key-management audit', 'Server-side password hashing algorithm verification']
  },
  'A03:2021': {
    coverageLevel: 'partially_tested',
    testsExecuted: ['Passive HTML DOM sink indicators (innerHTML, document.write, eval)', 'Passive raw DB error disclosure scan (CWE-209)'],
    testsNotExecuted: ['Active Reflected/Stored/DOM XSS payload execution', 'Active SQLi / NoSQLi / Command Injection fuzzing', 'Server-side template injection (SSTI) testing']
  },
  'A04:2021': {
    coverageLevel: 'not_tested',
    testsExecuted: [],
    testsNotExecuted: ['Threat modeling & architecture design review', 'Business logic flaw & abuse-case testing', 'Rate-limiting stress verification on critical workflows']
  },
  'A05:2021': {
    coverageLevel: 'tested_passive',
    testsExecuted: ['HTTP security headers (Clickjacking, nosniff, Referrer-Policy)', 'Script-level CSP analysis', 'CORS wildcard & read-only Origin reflection check', 'Public Swagger/OpenAPI & directory listing check', 'Independent DNS SPF/DMARC/DKIM posture'],
    testsNotExecuted: ['Internal cloud IAM / container / firewall configuration review', 'Default credential verification']
  },
  'A06:2021': {
    coverageLevel: 'not_tested',
    testsExecuted: [],
    testsNotExecuted: ['SBOM / dependency lockfile CVE audit (npm/pip/maven)', 'Server OS package & binary patch-level verification']
  },
  'A07:2021': {
    coverageLevel: 'partially_tested',
    testsExecuted: ['Functional Cookie classification (Session/Auth/CSRF/Functional) & flags across endpoints', 'Password form HTTP method inspection (GET vs POST)'],
    testsNotExecuted: ['Credential stuffing / lockout / MFA enforcement testing', 'JWT signature & session fixation dynamic verification', 'Password policy & account recovery flow audit']
  },
  'A08:2021': {
    coverageLevel: 'partially_tested',
    testsExecuted: ['Contextual Subresource Integrity (SRI) check on static external scripts with CSP correlation'],
    testsNotExecuted: ['CI/CD pipeline & artifact signing verification', 'Insecure deserialization runtime testing']
  },
  'A09:2021': {
    coverageLevel: 'not_tested',
    testsExecuted: [],
    testsNotExecuted: ['SIEM / security audit log completeness verification', 'Alerting & incident detection latency testing']
  },
  'A10:2021': {
    coverageLevel: 'not_tested',
    testsExecuted: [],
    testsNotExecuted: ['Active Server-Side Request Forgery (SSRF) callback verification', 'Internal metadata service reachability testing']
  }
};

// Stage 7: Central Evidence Validation & 5-Tier Classification Engine
export function runStage7Verification(securityOutput, statusGateOutput) {
  const startedAt = new Date().toISOString();
  const candidates = securityOutput?.rawCandidates || [];
  const primaryBlocked = Boolean(statusGateOutput?.primaryGate?.shouldHaltProbing || !statusGateOutput?.primaryGate?.allowConfirmedFindings);
  const primaryGateState = statusGateOutput?.primaryGate?.state || 'Unknown';

  const verifiedItems = candidates.map((c) => {
    const validated = validateCandidateEvidence(c, { primaryBlocked, primaryGateState });
    const finalClass = validated.classification;

    // Risk Calculation (never inflate severity or CVSS for Informational / False Positive / Inconclusive!)
    let finalSeverity = String(c.severity || 'Informational');
    let finalCvss = Number(c.cvssScore ?? 0);

    if (
      finalClass === CANONICAL_CLASSIFICATIONS.FALSE_POSITIVE ||
      finalClass === CANONICAL_CLASSIFICATIONS.INFORMATIONAL ||
      finalClass === CANONICAL_CLASSIFICATIONS.INCONCLUSIVE
    ) {
      finalSeverity = 'Informational';
      finalCvss = 0.0;
    } else if (finalClass === CANONICAL_CLASSIFICATIONS.POTENTIAL && finalCvss > 6.5) {
      finalCvss = 6.5;
      if (finalSeverity === 'Critical') finalSeverity = 'Medium';
    }

    const owaspObj = OWASP_TOP_10_2021.find((o) => o.id === c.owaspId) || OWASP_TOP_10_2021[4];

    return {
      id: c.id,
      moduleId: c.moduleId,
      titleEn: c.title?.en || c.id,
      titleAr: c.title?.ar || c.title?.en || c.id,
      url: c.url,
      severity: finalSeverity.toUpperCase(),
      classification: finalClass,
      confidenceScore: validated.confidenceScore,
      cvssScore: Number(finalCvss.toFixed(1)),
      cvssVector: c.cvssVector || 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      cweId: c.cweId || 'N/A',
      cweName: c.cweName || 'Unclassified Observation',
      owaspId: owaspObj.id,
      owaspLabelEn: `${owaspObj.id}: ${owaspObj.nameEn}`,
      owaspLabelAr: `${owaspObj.id}: ${owaspObj.nameAr}`,
      evidence: validated.structuredEvidence.summary,
      structuredEvidence: validated.structuredEvidence,
      detectionReason: validated.detectionReason,
      evidenceSource: validated.structuredEvidence.source,
      collectedAt: validated.structuredEvidence.collectedAt,
      rulesPassed: validated.rulesPassed,
      rulesFailed: validated.rulesFailed,
      impactEn: c.impact?.en || '',
      impactAr: c.impact?.ar || '',
      remediationEn: c.remediation?.en || '',
      remediationAr: c.remediation?.ar || '',
      safeVerification: c.safeVerification || '',
      verificationLog: validated.validationLog
    };
  });

  const confirmed = verifiedItems.filter((i) => i.classification === CANONICAL_CLASSIFICATIONS.CONFIRMED);
  const potential = verifiedItems.filter((i) => i.classification === CANONICAL_CLASSIFICATIONS.POTENTIAL);
  const informational = verifiedItems.filter((i) => i.classification === CANONICAL_CLASSIFICATIONS.INFORMATIONAL);
  const falsePositives = verifiedItems.filter((i) => i.classification === CANONICAL_CLASSIFICATIONS.FALSE_POSITIVE);
  const inconclusive = verifiedItems.filter((i) => i.classification === CANONICAL_CLASSIFICATIONS.INCONCLUSIVE);

  // Transparent defensive posture score computed strictly from Confirmed (full weight) & Potential (half weight)
  let score = 100;
  for (const f of confirmed) {
    if (f.severity === 'CRITICAL') score -= 24;
    else if (f.severity === 'HIGH') score -= 16;
    else if (f.severity === 'MEDIUM') score -= 9;
    else if (f.severity === 'LOW') score -= 4;
  }
  for (const f of potential) {
    if (f.severity === 'HIGH') score -= 6;
    else if (f.severity === 'MEDIUM') score -= 4;
    else if (f.severity === 'LOW') score -= 2;
  }
  score = Math.max(0, Math.min(100, score));
  const grade =
    primaryBlocked
      ? 'N/A'
      : score >= 92 && !confirmed.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH')
        ? 'A+'
        : score >= 84 && !confirmed.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH')
          ? 'A'
          : score >= 72
            ? 'B'
            : score >= 56
              ? 'C'
              : score >= 38
                ? 'D'
                : 'F';

  // Honest OWASP Top 10 (2021) Coverage Matrix — NEVER marks untested categories as "pass"!
  const scoredItems = [...confirmed, ...potential];
  const owaspMatrix = OWASP_TOP_10_2021.map((cat) => {
    const spec = OWASP_COVERAGE_SPEC[cat.id] || { coverageLevel: 'not_tested', testsExecuted: [], testsNotExecuted: [] };
    const hits = scoredItems.filter((i) => i.owaspId === cat.id);
    const incHits = inconclusive.filter((i) => i.owaspId === cat.id);
    const maxCvss = hits.reduce((m, i) => Math.max(m, Number(i.cvssScore || 0)), 0);

    let status;
    if (hits.length > 0) {
      status = 'findings_detected';
    } else if (primaryBlocked || incHits.length > 0) {
      status = 'inconclusive';
    } else if (spec.coverageLevel === 'not_tested') {
      status = 'not_tested';
    } else if (spec.coverageLevel === 'partially_tested') {
      status = 'partially_tested';
    } else {
      status = 'tested_no_issues_observed';
    }

    return {
      ...cat,
      coverageLevel: spec.coverageLevel,
      testsExecuted: spec.testsExecuted,
      testsNotExecuted: spec.testsNotExecuted,
      findingsCount: hits.length,
      inconclusiveCount: incHits.length,
      maxCvss,
      status
    };
  });

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    grade,
    score: primaryBlocked ? null : score,
    primaryBlocked,
    counts: {
      totalEvaluated: verifiedItems.length,
      confirmed: confirmed.length,
      potential: potential.length,
      informational: informational.length,
      falsePositive: falsePositives.length,
      inconclusive: inconclusive.length
    },
    owaspMatrix,
    allItems: verifiedItems,
    confirmed,
    potential,
    informational,
    falsePositives,
    inconclusive
  };
}

// Stage 8: AI Correlation Engine (Deduplication, Risk Chains, Prioritization & Anti-Hallucination Narrative)
export async function runStage8AiCorrelation(verificationOutput, techOutput, { enableAiNarrative = false } = {}) {
  const startedAt = new Date().toISOString();
  const items = verificationOutput?.allItems || [];

  // 1. Deduplication by (classification + cweId + url + titleEn)
  const dedupMap = new Map();
  let duplicatesRemoved = 0;
  for (const item of items) {
    const key = `${item.classification}|${item.cweId}|${item.url}|${item.titleEn}`;
    if (dedupMap.has(key)) {
      duplicatesRemoved += 1;
      continue;
    }
    dedupMap.set(key, item);
  }
  const uniqueItems = [...dedupMap.values()];

  // 2. Deterministic Risk Chain Detection (strictly excludes False Positive & Inconclusive; zero fabrication!)
  const activeHit = (re) =>
    uniqueItems.find(
      (i) =>
        (i.classification === CANONICAL_CLASSIFICATIONS.CONFIRMED || i.classification === CANONICAL_CLASSIFICATIONS.POTENTIAL) &&
        re.test(i.id)
    );
  const riskChains = [];

  const missingCsp = activeHit(/hx-missing-csp|hx-weak-csp-script/);
  const weakCookies = activeHit(/hx-cookie-sensitive-flags-incomplete/);
  const xssInd = activeHit(/hx-xss-passive-indicators/);
  if (missingCsp && (weakCookies || xssInd)) {
    const linked = [missingCsp, weakCookies, xssInd].filter(Boolean);
    riskChains.push({
      id: 'chain-client-session-defense',
      severity: 'MEDIUM',
      titleEn: 'Weakened Client-Side XSS & Session Defense Chain',
      titleAr: 'سلسلة ضعف حماية الجلسات والسكربتات من جهة العميل',
      linkedFindingIds: linked.map((x) => x.id),
      explanationEn: 'Missing/weak script CSP combined with insecure Session/Auth cookies or client-side DOM sinks increases potential blast radius IF an XSS bug exists. No active XSS exploit was proven.',
      explanationAr: 'اجتماع ضعف/غياب CSP مع نقص حماية كوكيز الجلسات أو وجود دوال DOM حساسة يرفع الأثر المحتمل في حال وجود XSS. ملاحظة: لم يتم إثبات استغلال فعلي.',
      developerActionEn: 'Enforce strict script-src CSP and HttpOnly/Secure/SameSite attributes on Session/Auth cookies together.',
      developerActionAr: 'فعّل سياسة CSP صارمة للسكربتات مع خصائص HttpOnly و Secure و SameSite لكوكيز الجلسات والمصادقة.'
    });
  }

  const publicApiSpec = activeHit(/hx-public-openapi/);
  const corsReflection = activeHit(/hx-cors-origin-reflection-credentials/);
  const unauthAdminJson = activeHit(/hx-authz-unauth-admin-json/);
  if (publicApiSpec && (corsReflection || unauthAdminJson)) {
    const linked = [publicApiSpec, corsReflection, unauthAdminJson].filter(Boolean);
    riskChains.push({
      id: 'chain-api-surface-exposure',
      severity: 'MEDIUM',
      titleEn: 'Public API Schema & Access Surface Correlation',
      titleAr: 'ارتباط انكشاف وثائق الـ API مع توسّع سطح الوصول',
      linkedFindingIds: linked.map((x) => x.id),
      explanationEn: 'Exposed OpenAPI/Swagger documentation paired with CORS Origin reflection or unauthenticated metadata endpoints increases API discovery and review priority.',
      explanationAr: 'انكشاف وثائق Swagger/OpenAPI بالتزامن مع انعكاس CORS Origin أو مسارات metadata غير مقيدة يرفع أولوية مراجعة الـ API.',
      developerActionEn: 'Restrict Swagger/OpenAPI in production, validate CORS Origin against a strict allowlist, and verify auth on admin-prefixed routes.',
      developerActionAr: 'قيّد وصول Swagger في الإنتاج، وتحقّق من CORS Origin مقابل قائمة سماح صارمة، وراجع مصادقة المسارات الإدارية.'
    });
  }

  const dbErr = activeHit(/hx-db-error-disclosure/);
  const xPowered = activeHit(/hx-header-x-powered-by/);
  const dirList = activeHit(/hx-public-directory-listing/);
  if (dbErr || (xPowered && dirList)) {
    const linked = [dbErr, xPowered, dirList].filter(Boolean);
    riskChains.push({
      id: 'chain-recon-info-leakage',
      severity: dbErr ? 'MEDIUM' : 'LOW',
      titleEn: 'Compounded Information Disclosure & Reconnaissance Surface',
      titleAr: 'تراكم انكشاف المعلومات التقنية وسطح الاستطلاع',
      linkedFindingIds: linked.map((x) => x.id),
      explanationEn: 'Multiple passive disclosures (framework banners, directory listings, or verbose DB errors) expose stack details to unauthenticated observers.',
      explanationAr: 'اجتماع عدة تسريبات معلوماتية (ترويسة إطار العمل، فهرسة المجلدات، أو أخطاء قواعد البيانات) يكشف البنية الداخلية للتطبيق.',
      developerActionEn: 'Suppress verbose database errors, disable directory auto-indexing, and remove framework version headers.',
      developerActionAr: 'أخفِ رسائل أخطاء قاعدة البيانات وعطّل فهرسة المجلدات وأزل ترويسات الكشف عن الإصدارات.'
    });
  }

  // 3. Priority Queue (Confirmed > Potential; excludes False Positives & Informational)
  const classRank = {
    [CANONICAL_CLASSIFICATIONS.CONFIRMED]: 4,
    [CANONICAL_CLASSIFICATIONS.POTENTIAL]: 3,
    [CANONICAL_CLASSIFICATIONS.INCONCLUSIVE]: 2,
    [CANONICAL_CLASSIFICATIONS.INFORMATIONAL]: 1,
    [CANONICAL_CLASSIFICATIONS.FALSE_POSITIVE]: 0
  };
  const prioritizedActions = uniqueItems
    .filter(
      (i) =>
        i.classification === CANONICAL_CLASSIFICATIONS.CONFIRMED ||
        i.classification === CANONICAL_CLASSIFICATIONS.POTENTIAL
    )
    .sort((a, b) => (b.cvssScore - a.cvssScore) || ((classRank[b.classification] || 0) - (classRank[a.classification] || 0)))
    .map((item, idx) => ({
      priority: idx + 1,
      id: item.id,
      titleEn: item.titleEn,
      titleAr: item.titleAr,
      classification: item.classification,
      severity: item.severity,
      cvssScore: item.cvssScore,
      cweId: item.cweId,
      remediationEn: item.remediationEn,
      remediationAr: item.remediationAr
    }));

  // 4. Optional Guarded AI Executive Narrative (anti-hallucination, zero Zero-Day claims!)
  let aiExecutiveSummaryAr = '';
  let aiExecutiveSummaryEn = '';
  let aiUsed = false;

  if (enableAiNarrative && uniqueItems.length > 0 && process.env.GEMINI_API_KEY) {
    try {
      const compactFacts = prioritizedActions.slice(0, 8).map((p) => ({
        title: p.titleEn,
        classification: p.classification,
        severity: p.severity,
        cvss: p.cvssScore,
        cwe: p.cweId
      }));
      const prompt = `You are a defensive AppSec architect summarizing ONLY the verified passive audit results below.
STRICT RULES:
- NEVER invent findings, URLs, Zero-Days, or evidence not present in the JSON.
- NEVER claim exploitation was proven for Potential Vulnerability or Inconclusive items.
- Explicitly note that absence of findings does not prove the absence of vulnerabilities in untested OWASP categories.
- Provide a concise 4-bullet Arabic developer priority summary.
Tech Stack: ${(techOutput?.technologies || []).map((t) => t.name).join(', ') || 'Unknown'}
Findings: ${JSON.stringify(compactFacts)}
Risk Chains: ${JSON.stringify(riskChains.map((c) => c.titleEn))}`;
      const reply = await runCyberShieldAiChat({ message: prompt, lang: 'ar', history: [] });
      if (reply?.reply) {
        aiExecutiveSummaryAr = reply.reply;
        aiUsed = true;
      }
    } catch {
      aiUsed = false;
    }
  }

  if (!aiExecutiveSummaryAr) {
    aiExecutiveSummaryAr = verificationOutput.primaryBlocked
      ? `تم إيقاف الفحص التلقائي التزاماً بسياسة الحماية لأن الهدف محمي أو مقيد (${verificationOutput.counts.inconclusive} نتيجة Inconclusive). لم تُسجّل أي Confirmed Vulnerability بدون دليل قابل لإعادة الإنتاج.`
      : `تم تحليل ${verificationOutput.counts.totalEvaluated} مؤشر أمني عبر Evidence Validation Engine وتصفية ${verificationOutput.counts.falsePositive} إيجابية كاذبة (Soft-404) وإزالة ${duplicatesRemoved} تكرار. النتائج: ${verificationOutput.counts.confirmed} Confirmed Vulnerability، ${verificationOutput.counts.potential} Potential Vulnerability، ${verificationOutput.counts.informational} Informational، و${verificationOutput.counts.inconclusive} Inconclusive. ملاحظة: غياب نتائج في الفئات غير المختبرة لا يعني خلو النظام من الثغرات.`;
  }
  aiExecutiveSummaryEn = verificationOutput.primaryBlocked
    ? `Automated probing halted safely due to target protection/rate-limiting. Zero Confirmed Vulnerabilities were issued without reproducible evidence.`
    : `Validated ${verificationOutput.counts.totalEvaluated} signals via Evidence Validation Engine, filtered ${verificationOutput.counts.falsePositive} False Positives (Soft-404), and removed ${duplicatesRemoved} duplicates. Summary: ${verificationOutput.counts.confirmed} Confirmed, ${verificationOutput.counts.potential} Potential, ${verificationOutput.counts.informational} Informational, ${verificationOutput.counts.inconclusive} Inconclusive. Note: absence of findings never proves absence of vulnerabilities in untested OWASP categories.`;

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    duplicatesRemoved,
    aiUsed,
    riskChains,
    prioritizedActions,
    executiveNarrative: {
      ar: aiExecutiveSummaryAr,
      en: aiExecutiveSummaryEn
    }
  };
}

// Stage 9: Automated Executive & Technical Reporting Engine (with Explicit OWASP Coverage Transparency)
export function runStage9Reporting(runContext) {
  const startedAt = new Date().toISOString();
  const { scope, httpStats, auditTrail = [], discovery, dns, tech, statusGate, surface, security, verification, correlation } = runContext;

  const limitations = [
    'Strictly passive, read-only (GET/HEAD/OPTIONS only) and non-destructive assessment within the authorized scope only.',
    'Absence of findings in any category does NOT prove the target is free of vulnerabilities — see OWASP Coverage table for tests executed vs not executed.',
    'Zero data modification or deletion, zero password/credential guessing, zero private user data extraction, and mandatory redaction of Authorization, Cookie, Set-Cookie, API keys, Tokens, Passwords & PII.',
    `Strict Exact-Host Scope Lock: ${scope.strictHostOnly !== false ? `ENABLED (${scope.hostname} only — sibling/parent subdomains not probed)` : `Root domain (${scope.rootDomain})`}.`,
    'Service-Impact Circuit Breaker active: automatically halts on HTTP 429, consecutive 5xx/timeouts, or sustained latency spikes.',
    'No Zero-Day or unproven exploitation claims are ever generated.'
  ];
  if (httpStats?.skippedByRobotsCount > 0) {
    limitations.push(`Respected robots.txt: ${httpStats.skippedByRobotsCount} path(s) skipped (${httpStats.skippedByRobots.join(', ')}).`);
  }
  if (httpStats?.halted) {
    limitations.push(`Probing halted safely: ${httpStats.haltReason}`);
  }
  if (statusGate?.soft404Baseline?.isSpaFallback) {
    limitations.push('SPA Soft-404 fallback detected on unknown routes; matching HTTP 200 HTML shells (GET & HEAD) were filtered as False Positive.');
  }

  const blockedAssets = surface?.blockedAssets || [];

  const md = [
    '# HUNTER X — Autonomous Defensive Security Assessment Report',
    '',
    '## 1. Executive Summary',
    `- **Authorized Target**: \`${scope.targetUrl}\` (\`${scope.hostname}\`)`,
    `- **Status & WAF Gate**: **${statusGate?.primaryGate?.state || 'Unknown'}** (HTTP ${statusGate?.primaryGate?.httpStatus || 0})`,
    `- **Defensive Posture Grade**: **${verification?.grade || 'N/A'}**${verification?.score !== null ? ` (${verification.score}/100)` : ' (Restricted/Incomplete)'}`,
    `- **Confirmed Vulnerabilities**: ${verification?.counts?.confirmed || 0}`,
    `- **Potential Vulnerabilities**: ${verification?.counts?.potential || 0}`,
    `- **Informational Observations**: ${verification?.counts?.informational || 0}`,
    `- **False Positives (Filtered)**: ${verification?.counts?.falsePositive || 0}`,
    `- **Inconclusive Checks**: ${verification?.counts?.inconclusive || 0}`,
    `- **Generated At (UTC)**: \`${startedAt}\``,
    '',
    `> ${correlation?.executiveNarrative?.ar || ''}`,
    '',
    '---',
    '## 2. Asset Inventory',
    ...(discovery?.assets || []).map(
      (a) => `- \`${a.hostname}\` — **${a.assetType}** | Role: \`${a.role}\` | State: **${a.status}** (HTTP ${a.httpStatus || 'N/A'}) | Source: ${a.source}`
    ),
    '',
    '### Detected Technologies, WAF & CDN',
    ...((tech?.technologies || []).length
      ? tech.technologies.map((t) => `- **${t.category}**: ${t.name} (${t.confidence}) — \`${t.evidence}\``)
      : ['- No explicit server/framework banners observed.']),
    '',
    '---',
    '## 3. Scan Coverage & Resource Governance',
    `- **Requests Sent**: ${httpStats?.requestsSent || 0} / ${httpStats?.maxRequests || 0} max budget`,
    `- **robots.txt Respected**: ${httpStats?.respectRobotsTxt ? 'Yes' : 'No'} (Skipped: ${httpStats?.skippedByRobotsCount || 0})`,
    `- **Security Modules Executed**: ${security?.modulesExecuted || 0}`,
    `- **Discovered Surface Endpoints**: ${(surface?.endpoints || []).length}`,
    '',
    '---',
    '## 4. Confirmed Vulnerabilities (Reproducible Evidence Validated)',
    ...((verification?.confirmed || []).length
      ? verification.confirmed.flatMap((f, i) => [
          `### 4.${i + 1} ${f.titleAr} (${f.titleEn})`,
          `- **Severity**: **${f.severity}** | **Classification**: \`${f.classification}\` (${f.confidenceScore}%)`,
          `- **CVSS v3.1**: \`${f.cvssScore}\` (\`${f.cvssVector}\`) | **CWE**: \`${f.cweId}\` | **OWASP**: ${f.owaspLabelEn}`,
          `- **Detection Reason**: ${f.detectionReason}`,
          `- **Request/Response**: \`${f.structuredEvidence?.request?.method || 'GET'} ${f.structuredEvidence?.request?.url || f.url}\` → HTTP ${f.structuredEvidence?.response?.status ?? 'N/A'}`,
          `- **Technical Evidence (Redacted, Source: ${f.evidenceSource} @ ${f.collectedAt})**:\n\`\`\`\n${f.evidence}\n\`\`\``,
          `- **Safe Verification**: \`${f.safeVerification}\``,
          `- **Remediation**: ${f.remediationAr}`,
          ''
        ])
      : ['- None observed.']),
    '',
    '---',
    '## 5. Potential Vulnerabilities (Require Further Authorized Verification)',
    ...((verification?.potential || []).length
      ? verification.potential.flatMap((f, i) => [
          `### 5.${i + 1} ${f.titleAr} (${f.titleEn})`,
          `- **Severity**: **${f.severity}** | **Classification**: \`${f.classification}\` (${f.confidenceScore}%)`,
          `- **CVSS v3.1**: \`${f.cvssScore}\` | **CWE**: \`${f.cweId}\` — ${f.cweName}`,
          `- **Detection Reason**: ${f.detectionReason}`,
          `- **Evidence (${f.evidenceSource} @ ${f.collectedAt})**:\n\`\`\`\n${f.evidence}\n\`\`\``,
          `- **Safe Verification**: \`${f.safeVerification}\``,
          `- **Remediation**: ${f.remediationAr}`,
          ''
        ])
      : ['- None observed.']),
    '',
    '---',
    '## 6. Informational Observations & Hardening Advice',
    ...((verification?.informational || []).length
      ? verification.informational.map(
          (f, i) => `${i + 1}. **${f.titleAr}** (\`${f.cweId}\`, CVSS \`0.0\`) — Source: ${f.evidenceSource} @ \`${f.collectedAt}\`\n   - Evidence: \`${String(f.evidence).replace(/\n/g, ' ; ')}\`\n   - Advisory: ${f.remediationAr}`
        )
      : ['- None observed.']),
    '',
    '---',
    '## 7. Inconclusive Checks & Filtered False Positives',
    `- **Inconclusive (${(verification?.inconclusive || []).length})**: ${(verification?.inconclusive || []).map((x) => `${x.titleEn} (${x.verificationLog.at(-1)})`).join(' ; ') || 'None'}`,
    `- **False Positives Filtered (${(verification?.falsePositives || []).length})**: ${(verification?.falsePositives || []).map((x) => x.titleEn).join(' ; ') || 'None'}`,
    '',
    '---',
    '## 8. OWASP Top 10 (2021) Coverage Transparency (Tested vs Not Tested)',
    '| OWASP Category | Status | Findings | Tests Executed | Tests NOT Executed |',
    '|---|---|---:|---|---|',
    ...(verification?.owaspMatrix || []).map(
      (o) =>
        `| ${o.id} ${o.nameEn} | **${o.status}** | ${o.findingsCount} | ${o.testsExecuted.join('; ') || 'None'} | ${o.testsNotExecuted.join('; ') || 'None'} |`
    ),
    '',
    '---',
    '## 9. Limitations, Safety Guardrails & Blocked Assets',
    ...limitations.map((l) => `- ${l}`),
    ...(blockedAssets.length
      ? ['', '### Blocked / Skipped Assets', ...blockedAssets.map((b) => `- \`${b.url}\` — **${b.state}**: ${b.reason}`)]
      : []),
    '',
    '---',
    `## 10. Per-Request Audit Trail (${auditTrail.length} logged event(s))`,
    ...(auditTrail.length
      ? auditTrail.slice(0, 40).map((e) => `- #${e.seq} \`${e.timestamp}\` | \`${e.method}\` \`${e.url}\` → HTTP ${e.status} (${e.latencyMs}ms) | **${e.outcome}**${e.reason ? ` — ${e.reason}` : ''}`)
      : ['- No HTTP requests logged.'])
  ].join('\n');

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    sections: {
      executiveSummary: {
        targetUrl: scope.targetUrl,
        hostname: scope.hostname,
        gateState: statusGate?.primaryGate?.state || 'Unknown',
        grade: verification?.grade || 'N/A',
        score: verification?.score,
        counts: verification?.counts || {},
        narrative: correlation?.executiveNarrative || {}
      },
      assetInventory: discovery?.assets || [],
      scanCoverage: {
        httpStats,
        modulesExecuted: security?.modulesExecuted || 0,
        endpointsMapped: (surface?.endpoints || []).length,
        categorySummary: surface?.categorySummary || {},
        robotsTxtFound: Boolean(surface?.robotsTxt?.found)
      },
      verifiedFindings: verification?.confirmed || [],
      potentialFindings: verification?.potential || [],
      informationalFindings: verification?.informational || [],
      falsePositives: verification?.falsePositives || [],
      inconclusiveChecks: verification?.inconclusive || [],
      owaspMatrix: verification?.owaspMatrix || [],
      riskChains: correlation?.riskChains || [],
      prioritizedRemediation: correlation?.prioritizedActions || [],
      dnsForensics: dns?.dnsEmailAudit || null,
      limitations,
      blockedAssets,
      auditTrail
    },
    markdownReport: md
  };
}
