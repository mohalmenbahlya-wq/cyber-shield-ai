import { OWASP_TOP_10_2021 } from '../enterpriseAuditEngine.js';
import { runCyberShieldAiChat } from '../aiEngine.js';
import { redactSensitiveEvidence } from './scopeAndHttp.js';

// =========================================================================
// HUNTER X — Stages 7, 8 & 9:
//   Stage 7: Central Verification & Evidence Engine
//   Stage 8: AI Correlation Engine (Dedup, Risk Chains, Prioritization)
//   Stage 9: Automated 11-Section Executive & Technical Reporting Engine
// =========================================================================

export const CLASSIFICATIONS = {
  CONFIRMED: 'Confirmed',
  POTENTIAL: 'Potential',
  INFORMATIONAL: 'Informational',
  FALSE_POSITIVE: 'False Positive',
  NEEDS_MANUAL_REVIEW: 'Needs Manual Review'
};

// Stage 7: Central Verification & Evidence Engine
// Pipeline per candidate:
// Detection -> Verification -> Evidence Collection -> Confidence Assessment -> Risk Calculation -> Final Classification
export function runStage7Verification(securityOutput, statusGateOutput) {
  const startedAt = new Date().toISOString();
  const candidates = securityOutput?.rawCandidates || [];
  const primaryBlocked = Boolean(statusGateOutput?.primaryGate?.shouldHaltProbing || !statusGateOutput?.primaryGate?.allowConfirmedFindings);

  const verifiedItems = candidates.map((c) => {
    const verificationLog = [];
    verificationLog.push(`Detected by module '${c.moduleId}' at ${c.collectedAt}`);

    // Step 1: Evidence & Reproducibility Presence Check (Guardrail #6)
    const sanitizedEvidence = redactSensitiveEvidence(c.evidence || '');
    const hasEvidence = Boolean(sanitizedEvidence.trim().length >= 8 && c.evidenceSource);
    const hasReproducibleSteps = Boolean(c.safeVerification && String(c.safeVerification).trim().length >= 6);
    let finalClass = c.suggestedClassification || CLASSIFICATIONS.POTENTIAL;
    let confidenceScore = 50;

    // Step 2: Soft-404 False Positive Filtering
    if (c.soft404Candidate) {
      finalClass = CLASSIFICATIONS.FALSE_POSITIVE;
      confidenceScore = 95;
      verificationLog.push('Matched SPA Soft-404 baseline → filtered as False Positive.');
    } else if (!hasEvidence) {
      finalClass = CLASSIFICATIONS.NEEDS_MANUAL_REVIEW;
      confidenceScore = 20;
      verificationLog.push('Insufficient technical evidence → downgraded to Needs Manual Review.');
    } else if (finalClass === CLASSIFICATIONS.CONFIRMED && !hasReproducibleSteps) {
      finalClass = CLASSIFICATIONS.NEEDS_MANUAL_REVIEW;
      confidenceScore = 40;
      verificationLog.push('Missing reproducible verification step → downgraded from Confirmed to Needs Manual Review.');
    } else if (primaryBlocked && finalClass === CLASSIFICATIONS.CONFIRMED && c.moduleId !== 'dns_email_authenticity') {
      // Never issue Confirmed findings when target is blocked by WAF / 429 / CAPTCHA!
      finalClass = CLASSIFICATIONS.NEEDS_MANUAL_REVIEW;
      confidenceScore = 30;
      verificationLog.push(`Status/WAF Gate restricted (${statusGateOutput?.primaryGate?.state}) → downgraded from Confirmed to Needs Manual Review.`);
    } else if (c.requiresManualVerification && finalClass === CLASSIFICATIONS.CONFIRMED) {
      finalClass = CLASSIFICATIONS.NEEDS_MANUAL_REVIEW;
      confidenceScore = 45;
      verificationLog.push('Passive indicator requires manual/authorized verification → Needs Manual Review.');
    } else {
      if (finalClass === CLASSIFICATIONS.CONFIRMED) {
        confidenceScore = 90;
        verificationLog.push('Direct verifiable passive evidence confirmed.');
      } else if (finalClass === CLASSIFICATIONS.POTENTIAL) {
        confidenceScore = 60;
        verificationLog.push('Partial/indirect evidence verified → Potential.');
      } else if (finalClass === CLASSIFICATIONS.NEEDS_MANUAL_REVIEW) {
        confidenceScore = 45;
        verificationLog.push('Indicator observed; manual review required to confirm exploitability.');
      } else {
        confidenceScore = 85;
        verificationLog.push('Verified informational/posture observation.');
      }
    }

    // Step 3: Risk Calculation (never inflate severity or CVSS for Informational/False Positive!)
    let finalSeverity = String(c.severity || 'Informational');
    let finalCvss = Number(c.cvssScore ?? 0);

    if (finalClass === CLASSIFICATIONS.FALSE_POSITIVE || finalClass === CLASSIFICATIONS.INFORMATIONAL) {
      finalSeverity = 'Informational';
      finalCvss = 0.0;
    } else if (finalClass === CLASSIFICATIONS.NEEDS_MANUAL_REVIEW && finalCvss > 5.3) {
      finalCvss = 5.3;
      if (finalSeverity === 'Critical' || finalSeverity === 'High') finalSeverity = 'Medium';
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
      confidenceScore,
      cvssScore: Number(finalCvss.toFixed(1)),
      cvssVector: c.cvssVector || 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      cweId: c.cweId || 'N/A',
      cweName: c.cweName || 'Unclassified Observation',
      owaspId: owaspObj.id,
      owaspLabelEn: `${owaspObj.id}: ${owaspObj.nameEn}`,
      owaspLabelAr: `${owaspObj.id}: ${owaspObj.nameAr}`,
      evidence: sanitizedEvidence,
      evidenceSource: c.evidenceSource,
      collectedAt: c.collectedAt,
      impactEn: c.impact?.en || '',
      impactAr: c.impact?.ar || '',
      remediationEn: c.remediation?.en || '',
      remediationAr: c.remediation?.ar || '',
      safeVerification: c.safeVerification || '',
      verificationLog
    };
  });

  const confirmed = verifiedItems.filter((i) => i.classification === CLASSIFICATIONS.CONFIRMED);
  const potential = verifiedItems.filter((i) => i.classification === CLASSIFICATIONS.POTENTIAL);
  const manualReview = verifiedItems.filter((i) => i.classification === CLASSIFICATIONS.NEEDS_MANUAL_REVIEW);
  const informational = verifiedItems.filter((i) => i.classification === CLASSIFICATIONS.INFORMATIONAL);
  const falsePositives = verifiedItems.filter((i) => i.classification === CLASSIFICATIONS.FALSE_POSITIVE);

  // Transparent score computed strictly from Confirmed (full weight) & Potential (half weight) findings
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

  // OWASP Top 10 coverage matrix (excluding False Positives and pure Informational)
  const scoredItems = [...confirmed, ...potential, ...manualReview];
  const owaspMatrix = OWASP_TOP_10_2021.map((cat) => {
    const hits = scoredItems.filter((i) => i.owaspId === cat.id);
    const maxCvss = hits.reduce((m, i) => Math.max(m, Number(i.cvssScore || 0)), 0);
    const hasHigh = hits.some((i) => i.severity === 'CRITICAL' || i.severity === 'HIGH');
    return {
      ...cat,
      findingsCount: hits.length,
      maxCvss,
      status: hits.length === 0 ? 'pass' : hasHigh ? 'fail' : 'warning'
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
      needsManualReview: manualReview.length,
      informational: informational.length,
      falsePositive: falsePositives.length
    },
    owaspMatrix,
    allItems: verifiedItems,
    confirmed,
    potential,
    manualReview,
    informational,
    falsePositives
  };
}

// Stage 8: AI Correlation Engine (Deduplication, Risk Chains, Prioritization & Guarded AI Interpretation)
export async function runStage8AiCorrelation(verificationOutput, techOutput, { enableAiNarrative = false } = {}) {
  const startedAt = new Date().toISOString();
  const items = verificationOutput?.allItems || [];

  // 1. Deduplication by (cweId + url + titleEn)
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

  // 2. Deterministic Risk Chain Detection (strictly based on actually observed items — zero fabrication!)
  const hasId = (re) => uniqueItems.find((i) => i.classification !== CLASSIFICATIONS.FALSE_POSITIVE && re.test(i.id));
  const riskChains = [];

  const missingCsp = hasId(/hx-missing-csp|hx-weak-csp-script/);
  const weakCookies = hasId(/hx-cookie-flags-incomplete/);
  const xssInd = hasId(/hx-xss-passive-indicators/);
  if (missingCsp && (weakCookies || xssInd)) {
    const linked = [missingCsp, weakCookies, xssInd].filter(Boolean);
    riskChains.push({
      id: 'chain-client-session-defense',
      severity: 'MEDIUM',
      titleEn: 'Weakened Client-Side XSS & Session Defense Chain',
      titleAr: 'سلسلة ضعف حماية الجلسات والسكربتات من جهة العميل',
      linkedFindingIds: linked.map((x) => x.id),
      explanationEn: 'Missing/weak script CSP combined with incomplete cookie protection or client-side DOM sinks increases the potential blast radius IF an XSS bug exists. No active XSS exploit was proven.',
      explanationAr: 'اجتماع ضعف/غياب CSP مع نقص حماية الكوكيز أو وجود دوال DOM حساسة يرفع الأثر المحتمل في حال وجود XSS. ملاحظة: لم يتم إثبات استغلال فعلي.',
      developerActionEn: 'Enforce strict script-src CSP and HttpOnly/Secure/SameSite cookie flags together.',
      developerActionAr: 'فعّل سياسة CSP صارمة للسكربتات مع خصائص HttpOnly و Secure و SameSite للكوكيز معاً.'
    });
  }

  const publicApiSpec = hasId(/hx-public-openapi/);
  const corsWildcard = hasId(/hx-cors-wildcard/);
  const unauthAdminJson = hasId(/hx-authz-unauth-admin-json/);
  if (publicApiSpec && (corsWildcard || unauthAdminJson)) {
    const linked = [publicApiSpec, corsWildcard, unauthAdminJson].filter(Boolean);
    riskChains.push({
      id: 'chain-api-surface-exposure',
      severity: 'MEDIUM',
      titleEn: 'Public API Schema & Broad Access Surface Correlation',
      titleAr: 'ارتباط انكشاف وثائق الـ API مع توسّع سطح الوصول العام',
      linkedFindingIds: linked.map((x) => x.id),
      explanationEn: 'Exposed OpenAPI/Swagger documentation paired with wildcard CORS or unauthenticated metadata endpoints makes API discovery effortless for external callers.',
      explanationAr: 'انكشاف وثائق Swagger/OpenAPI بالتزامن مع CORS مفتوح أو مسارات metadata غير مقيدة يسهّل استكشاف كامل نقاط الـ API.',
      developerActionEn: 'Restrict Swagger/OpenAPI in production, tighten CORS allowlists on sensitive APIs, and verify authentication on admin-prefixed endpoints.',
      developerActionAr: 'قيّد وصول Swagger في الإنتاج، وحدد قائمة نطاقات CORS المسموحة، وراجع مصادقة جميع المسارات الإدارية.'
    });
  }

  const dbErr = hasId(/hx-sqli-error-indicator/);
  const xPowered = hasId(/hx-header-x-powered-by/);
  const dirList = hasId(/hx-public-directory-listing/);
  if (dbErr || (xPowered && dirList)) {
    const linked = [dbErr, xPowered, dirList].filter(Boolean);
    riskChains.push({
      id: 'chain-recon-info-leakage',
      severity: dbErr ? 'MEDIUM' : 'LOW',
      titleEn: 'Compounded Information Disclosure & Reconnaissance Surface',
      titleAr: 'تراكم انكشاف المعلومات التقنية وسطح الاستطلاع',
      linkedFindingIds: linked.map((x) => x.id),
      explanationEn: 'Multiple passive disclosures (framework banners, directory listings, or verbose DB errors) provide attackers with stack details without triggering alerts.',
      explanationAr: 'اجتماع عدة تسريبات معلوماتية (ترويسة إطار العمل، فهرسة المجلدات، أو أخطاء قواعد البيانات) يكشف البنية الداخلية للتطبيق.',
      developerActionEn: 'Disable verbose error responses, disable auto-indexing, and remove framework version headers.',
      developerActionAr: 'أخفِ رسائل الأخطاء التفصيلية وعطّل فهرسة المجلدات وأزل ترويسات الكشف عن الإصدارات.'
    });
  }

  // 3. Priority Queue (strictly excludes False Positives; Confirmed sorted above Potential/Manual Review)
  const classRank = {
    [CLASSIFICATIONS.CONFIRMED]: 4,
    [CLASSIFICATIONS.POTENTIAL]: 3,
    [CLASSIFICATIONS.NEEDS_MANUAL_REVIEW]: 2,
    [CLASSIFICATIONS.INFORMATIONAL]: 1,
    [CLASSIFICATIONS.FALSE_POSITIVE]: 0
  };
  const prioritizedActions = uniqueItems
    .filter((i) => i.classification !== CLASSIFICATIONS.FALSE_POSITIVE && i.classification !== CLASSIFICATIONS.INFORMATIONAL)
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

  // 4. Optional Guarded AI Executive Narrative (strictly grounded in verified JSON — NO hallucinated evidence!)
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
- NEVER invent findings, URLs, or evidence not present in the JSON.
- NEVER claim exploitation was proven for Potential or Needs Manual Review items.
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
      ? `تم إيقاف الفحص التلقائي التزاماً بسياسة الحماية لأن الهدف محمي أو مقيد (${verificationOutput.counts.needsManualReview} عنصر للمراجعة اليدوية). لم تُسجّل أي ثغرة Confirmed بدون دليل.`
      : `تم تحليل ${verificationOutput.counts.totalEvaluated} مؤشر أمني وتصفية ${verificationOutput.counts.falsePositive} إيجابية كاذبة (Soft-404) وإزالة ${duplicatesRemoved} تكرار. النتائج: ${verificationOutput.counts.confirmed} مؤكدة، ${verificationOutput.counts.potential} محتملة، ${verificationOutput.counts.needsManualReview} للمراجعة اليدوية، و${riskChains.length} سلسلة مخاطر مرتبطة.`;
  }
  aiExecutiveSummaryEn = verificationOutput.primaryBlocked
    ? `Automated probing paused cleanly due to target protection/rate-limiting. Zero Confirmed findings were issued without direct evidence.`
    : `Evaluated ${verificationOutput.counts.totalEvaluated} signals, filtered ${verificationOutput.counts.falsePositive} False Positives (Soft-404), and removed ${duplicatesRemoved} duplicates. Summary: ${verificationOutput.counts.confirmed} Confirmed, ${verificationOutput.counts.potential} Potential, ${verificationOutput.counts.needsManualReview} Needs Manual Review, and ${riskChains.length} correlated Risk Chain(s).`;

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

// Stage 9: Automated 11-Section Executive & Technical Reporting Engine
export function runStage9Reporting(runContext) {
  const startedAt = new Date().toISOString();
  const { scope, httpStats, auditTrail = [], discovery, dns, tech, statusGate, surface, security, verification, correlation } = runContext;

  const limitations = [
    'Strictly passive, read-only (GET/HEAD/OPTIONS only) and non-destructive assessment within the authorized scope only.',
    'Zero data modification or deletion, zero password/credential guessing, zero private user data extraction, and automatic secret/token redaction in evidence.',
    `Strict Exact-Host Scope Lock: ${scope.strictHostOnly !== false ? `ENABLED (${scope.hostname} only — sibling/parent subdomains not probed)` : `Root domain (${scope.rootDomain})`}.`,
    'Service-Impact Circuit Breaker active: automatically halts on HTTP 429, consecutive 5xx/timeouts, or sustained latency spikes.',
    'DKIM selectors are domain-specific; absence of common selectors does not prove DKIM is unconfigured.'
  ];
  if (httpStats?.skippedByRobotsCount > 0) {
    limitations.push(`Respected robots.txt: ${httpStats.skippedByRobotsCount} path(s) skipped (${httpStats.skippedByRobots.join(', ')}).`);
  }
  if (httpStats?.halted) {
    limitations.push(`Probing halted safely: ${httpStats.haltReason}`);
  }
  if (statusGate?.soft404Baseline?.isSpaFallback) {
    limitations.push('SPA Soft-404 fallback detected on unknown routes; matching HTTP 200 HTML shells were filtered as False Positive.');
  }

  const blockedAssets = surface?.blockedAssets || [];

  const md = [
    '# HUNTER X — Autonomous Defensive Security Assessment Report',
    '',
    '## 1. Executive Summary',
    `- **Authorized Target**: \`${scope.targetUrl}\` (\`${scope.hostname}\`)`,
    `- **Status & WAF Gate**: **${statusGate?.primaryGate?.state || 'Unknown'}** (HTTP ${statusGate?.primaryGate?.httpStatus || 0})`,
    `- **Defensive Posture Grade**: **${verification?.grade || 'N/A'}**${verification?.score !== null ? ` (${verification.score}/100)` : ' (Restricted/Incomplete)'}`,
    `- **Verified (Confirmed) Findings**: ${verification?.counts?.confirmed || 0}`,
    `- **Potential Findings**: ${verification?.counts?.potential || 0}`,
    `- **Needs Manual Review**: ${verification?.counts?.needsManualReview || 0}`,
    `- **Informational Observations**: ${verification?.counts?.informational || 0}`,
    `- **Filtered False Positives (Soft-404)**: ${verification?.counts?.falsePositive || 0}`,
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
    `- **Concurrency / Rate Pacing**: max ${httpStats?.maxConcurrency || 2} concurrent, >= ${httpStats?.minDelayMs || 120}ms delay`,
    `- **robots.txt Respected**: ${httpStats?.respectRobotsTxt ? 'Yes' : 'No'} (Skipped: ${httpStats?.skippedByRobotsCount || 0})`,
    `- **Security Modules Executed**: ${security?.modulesExecuted || 0}`,
    `- **Discovered Surface Endpoints**: ${(surface?.endpoints || []).length}`,
    '',
    '---',
    '## 4. Verified Findings (Confirmed)',
    ...((verification?.confirmed || []).length
      ? verification.confirmed.flatMap((f, i) => [
          `### 4.${i + 1} ${f.titleAr} (${f.titleEn})`,
          `- **Severity**: **${f.severity}** | **Classification**: \`${f.classification}\` (${f.confidenceScore}%)`,
          `- **CVSS v3.1**: \`${f.cvssScore}\` (\`${f.cvssVector}\`) | **CWE**: \`${f.cweId}\` | **OWASP**: ${f.owaspLabelEn}`,
          `- **URL**: \`${f.url}\``,
          `- **Evidence Source**: ${f.evidenceSource} | **Collected At**: \`${f.collectedAt}\``,
          `- **Technical Evidence**:\n\`\`\`\n${f.evidence}\n\`\`\``,
          `- **Safe Verification**: \`${f.safeVerification}\``,
          `- **Remediation**: ${f.remediationAr}`,
          ''
        ])
      : ['- None observed.']),
    '',
    '---',
    '## 5. Potential Findings & Manual Review Items',
    ...([...(verification?.potential || []), ...(verification?.manualReview || [])].length
      ? [...(verification?.potential || []), ...(verification?.manualReview || [])].flatMap((f, i) => [
          `### 5.${i + 1} ${f.titleAr} (${f.titleEn})`,
          `- **Severity**: **${f.severity}** | **Classification**: \`${f.classification}\` (${f.confidenceScore}%)`,
          `- **CVSS v3.1**: \`${f.cvssScore}\` | **CWE**: \`${f.cweId}\` — ${f.cweName}`,
          `- **Evidence (${f.evidenceSource} @ ${f.collectedAt})**:\n\`\`\`\n${f.evidence}\n\`\`\``,
          `- **Safe Verification**: \`${f.safeVerification}\``,
          `- **Remediation**: ${f.remediationAr}`,
          ''
        ])
      : ['- None observed.']),
    '',
    '---',
    '## 6. Informational Findings & DNS Forensics',
    ...((verification?.informational || []).length
      ? verification.informational.map(
          (f, i) => `${i + 1}. **${f.titleAr}** (\`${f.cweId}\`, CVSS \`${f.cvssScore}\`) — Source: ${f.evidenceSource} @ \`${f.collectedAt}\`\n   - Evidence: \`${String(f.evidence).replace(/\n/g, ' ; ')}\`\n   - Advisory: ${f.remediationAr}`
        )
      : ['- None observed.']),
    '',
    '---',
    '## 7. CVSS / CWE / OWASP Top 10 (2021) Matrix',
    '| OWASP Category | Findings | Max CVSS | Status |',
    '|---|---:|---:|---|',
    ...(verification?.owaspMatrix || []).map((o) => `| ${o.id} ${o.nameEn} | ${o.findingsCount} | ${o.maxCvss} | ${o.status.toUpperCase()} |`),
    '',
    '---',
    '## 8. AI Risk Chains & Prioritized Developer Remediation',
    ...((correlation?.riskChains || []).length
      ? correlation.riskChains.map(
          (c, i) => `${i + 1}. **[${c.severity}] ${c.titleAr}** (${c.linkedFindingIds.join(', ')})\n   - ${c.explanationAr}\n   - **الحل المقترح**: ${c.developerActionAr}`
        )
      : ['- No multi-finding risk chains identified.']),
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
      potentialFindings: [...(verification?.potential || []), ...(verification?.manualReview || [])],
      informationalFindings: verification?.informational || [],
      falsePositives: verification?.falsePositives || [],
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
