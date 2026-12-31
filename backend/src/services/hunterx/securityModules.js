import tls from 'node:tls';
import { analyzeCspHeader, evaluateDnsEmailPosture } from '../websiteScanner.js';
import { ASSET_STATES, hashBodyNormalized } from './statusGate.js';
import { CANONICAL_CLASSIFICATIONS } from './evidenceValidator.js';
import { redactSetCookieValue } from './scopeAndHttp.js';

// =========================================================================
// HUNTER X — Stage 6: Modular Non-Destructive Security Testing Engine (Stage 1 Upgrade)
//
// Core Guarantees:
// - Strictly Read-Only / Non-Destructive (GET/HEAD/OPTIONS only).
// - Structured Request/Response evidence attached to every candidate.
// - Strict CORS validation (header-only reflection = Potential, NEVER Confirmed).
// - Functional Cookie Classification (Session / Authentication / CSRF / Functional).
// - Nuanced HSTS Validation (separates Confirmed Gap vs Hardening Advice).
// - Contextual SRI Validation (never Confirmed from missing integrity= alone).
// =========================================================================

export function classifyCookiePurpose(cookieName) {
  const name = String(cookieName || '').trim();
  if (/csrf|xsrf|anti[-_]?forgery|_token$/i.test(name)) return 'CSRF';
  if (/auth|jwt|access[-_]?token|id[-_]?token|refresh[-_]?token|bearer|login|sso/i.test(name)) return 'Authentication';
  if (/sess|sid|phpsessid|jsessionid|connect\.sid|asp\.net_sessionid|session/i.test(name)) return 'Session';
  return 'Functional';
}

export function parseHstsDirective(hstsHeader) {
  const raw = String(hstsHeader || '').trim();
  if (!raw) return { present: false, maxAge: null, includeSubDomains: false, preload: false };
  const maxAgeMatch = /max-age\s*=\s*(\d+)/i.exec(raw);
  return {
    present: true,
    maxAge: maxAgeMatch ? Number(maxAgeMatch[1]) : null,
    includeSubDomains: /\bincludeSubDomains\b/i.test(raw),
    preload: /\bpreload\b/i.test(raw)
  };
}

function buildHttpEvidencePair(res, reqHeaders = {}) {
  if (!res) return { requestEvidence: null, responseEvidence: null };
  return {
    requestEvidence: {
      method: res.method || 'GET',
      url: res.url || '',
      headers: reqHeaders
    },
    responseEvidence: {
      status: res.status || 0,
      contentType: res.contentType || '',
      contentLength: res.contentLength || 0,
      latencyMs: res.responseTimeMs || 0,
      headers: res.headers || {},
      bodyHash: res.body ? hashBodyNormalized(res.body) : null,
      excerpt: res.body ? String(res.body).slice(0, 260) : ''
    }
  };
}

function makeCandidate({
  id,
  moduleId,
  titleEn,
  titleAr,
  severity = 'Low',
  suggestedClassification = CANONICAL_CLASSIFICATIONS.POTENTIAL,
  url,
  evidence,
  evidenceSource,
  detectionReason,
  requestEvidence = null,
  responseEvidence = null,
  collectedAt = new Date().toISOString(),
  cweId,
  cweName,
  owaspId = 'A05:2021',
  cvssScore,
  cvssVector,
  impactEn,
  impactAr,
  remediationEn,
  remediationAr,
  safeVerification,
  indicatorOnly = false,
  requiresManualVerification = false,
  soft404Candidate = false,
  inconclusiveReason = null
}) {
  return {
    id,
    moduleId,
    title: { en: titleEn, ar: titleAr },
    severity,
    suggestedClassification,
    url,
    evidence,
    evidenceSource,
    detectionReason: detectionReason || impactEn || titleEn,
    requestEvidence,
    responseEvidence,
    collectedAt,
    cweId,
    cweName,
    owaspId,
    cvssScore,
    cvssVector,
    impact: { en: impactEn, ar: impactAr },
    remediation: { en: remediationEn, ar: remediationAr },
    safeVerification,
    indicatorOnly,
    requiresManualVerification,
    soft404Candidate,
    inconclusiveReason
  };
}

function getAllObservedResponses(ctx) {
  const map = ctx.surfaceOutput?.observedResponses || {};
  const list = Object.values(map).filter((r) => r && r.ok);
  if (ctx.primaryResponse?.ok && !list.some((r) => r.url === ctx.primaryResponse.url)) {
    list.unshift(ctx.primaryResponse);
  }
  return list;
}

// 1. HTTP Security Headers & Nuanced HSTS Validation Module
async function checkHttpHeaders(ctx) {
  const res = ctx.primaryResponse;
  if (!res?.ok) return [];
  const h = res.headers || {};
  const url = ctx.scope.targetUrl;
  const ts = res.observedAt || new Date().toISOString();
  const { requestEvidence, responseEvidence } = buildHttpEvidencePair(res);
  const out = [];

  // Condition 3: Nuanced HSTS Validation (separating Confirmed Gap vs Hardening Advice)
  if (ctx.scope.protocol === 'https:') {
    const hsts = parseHstsDirective(h['strict-transport-security']);
    if (!hsts.present || hsts.maxAge === null || hsts.maxAge < 86400) {
      out.push(makeCandidate({
        id: 'hx-missing-hsts',
        moduleId: 'http_headers',
        titleEn: !hsts.present
          ? 'Missing Strict-Transport-Security (HSTS) Header'
          : `HSTS Effectively Disabled (max-age=${hsts.maxAge ?? 'invalid'})`,
        titleAr: !hsts.present
          ? 'غياب ترويسة Strict-Transport-Security (HSTS)'
          : `تعطيل فعلي لترويسة HSTS (max-age=${hsts.maxAge ?? 'غير صالح'})`,
        severity: 'Medium',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
        url,
        evidence: `GET ${url} → HTTP ${res.status}; Strict-Transport-Security: ${h['strict-transport-security'] || '(absent)'}.`,
        evidenceSource: 'HTTP Response Headers',
        detectionReason: 'HTTPS endpoint lacks an active Strict-Transport-Security policy (absent or max-age < 86400s).',
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'CWE-319',
        cweName: 'Cleartext Transmission of Sensitive Information',
        owaspId: 'A02:2021',
        cvssScore: 5.3,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:N/A:N',
        impactEn: 'Without an active HSTS policy, browsers may attempt initial plaintext HTTP connections susceptible to downgrade attacks.',
        impactAr: 'بدون سياسة HSTS فعّالة قد يحاول المتصفح الاتصال عبر HTTP غير مشفر مما يعرّضه لهجمات خفض التشفير.',
        remediationEn: 'Add Strict-Transport-Security: max-age=31536000; includeSubDomains on HTTPS responses after confirming all subdomains support HTTPS.',
        remediationAr: 'أضف ترويسة Strict-Transport-Security بقيمة max-age=31536000 على استجابات HTTPS.',
        safeVerification: `curl -sI ${url} | grep -i strict-transport-security`
      }));
    } else if (hsts.maxAge < 15552000) {
      out.push(makeCandidate({
        id: 'hx-short-hsts',
        moduleId: 'http_headers',
        titleEn: `Short HSTS max-age Directive (${hsts.maxAge}s < 180 days)`,
        titleAr: `مدة HSTS max-age قصيرة (${hsts.maxAge} ثانية)`,
        severity: 'Low',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.POTENTIAL,
        url,
        evidence: `Strict-Transport-Security: ${h['strict-transport-security']}`,
        evidenceSource: 'HTTP Response Headers',
        detectionReason: `HSTS max-age (${hsts.maxAge}s) is below the recommended 6-month (15552000s) defensive baseline.`,
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'CWE-319',
        cweName: 'Short Transport Security Pinning Duration',
        owaspId: 'A02:2021',
        cvssScore: 3.1,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N',
        impactEn: 'Short HSTS duration reduces protection window for returning browsers.',
        impactAr: 'قصر مدة HSTS يقلل نافذة الحماية للزوار العائدين.',
        remediationEn: 'Increase HSTS max-age to at least 15552000 (6 months) or 31536000 (1 year).',
        remediationAr: 'ارفع قيمة max-age إلى 15552000 ثانية (6 أشهر) أو 31536000 (سنة).',
        safeVerification: `curl -sI ${url} | grep -i strict-transport-security`
      }));
    } else if (!hsts.includeSubDomains || !hsts.preload) {
      // Valid strong HSTS present — missing includeSubDomains/preload is strictly Hardening Advice (Informational)!
      const missingFlags = [!hsts.includeSubDomains ? 'includeSubDomains' : null, !hsts.preload ? 'preload' : null].filter(Boolean);
      out.push(makeCandidate({
        id: 'hx-hsts-hardening-advice',
        moduleId: 'http_headers',
        titleEn: `HSTS Hardening Opportunity (Missing ${missingFlags.join(' / ')})`,
        titleAr: `توصية تقوية HSTS (غياب ${missingFlags.join(' / ')})`,
        severity: 'Informational',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
        url,
        evidence: `Strict-Transport-Security: ${h['strict-transport-security']} (max-age=${hsts.maxAge}s is strong; optional hardening directives absent: ${missingFlags.join(', ')}).`,
        evidenceSource: 'HTTP Response Headers',
        detectionReason: 'Strong HSTS max-age is active; includeSubDomains/preload are optional defense-in-depth hardening recommendations, not a vulnerability.',
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'N/A',
        cweName: 'Hardening Recommendation (HSTS Directives)',
        owaspId: 'A02:2021',
        cvssScore: 0.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
        impactEn: 'Hardening advisory only: verify every subdomain supports HTTPS before enabling includeSubDomains or preload.',
        impactAr: 'توصية تقوية فقط وليست ثغرة: تأكد من دعم جميع النطاقات الفرعية لـ HTTPS قبل تفعيل includeSubDomains أو preload.',
        remediationEn: 'Consider adding includeSubDomains and preload once full subdomain HTTPS readiness is confirmed.',
        remediationAr: 'يمكن إضافة includeSubDomains و preload بعد التأكد من جاهزية جميع النطاقات الفرعية لـ HTTPS.',
        safeVerification: `curl -sI ${url} | grep -i strict-transport-security`
      }));
    }
  }

  const hasFrameAncestors = /frame-ancestors\s+/i.test(h['content-security-policy'] || '');
  if (!h['x-frame-options'] && !hasFrameAncestors) {
    out.push(makeCandidate({
      id: 'hx-missing-clickjacking',
      moduleId: 'http_headers',
      titleEn: 'Missing Clickjacking Defense (X-Frame-Options / CSP frame-ancestors)',
      titleAr: 'غياب حماية Clickjacking (X-Frame-Options أو frame-ancestors)',
      severity: 'Low',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
      url,
      evidence: `GET ${url} → HTTP ${res.status}; neither X-Frame-Options nor CSP frame-ancestors observed.`,
      evidenceSource: 'HTTP Response Headers',
      detectionReason: 'Response lacks both X-Frame-Options and CSP frame-ancestors framing restrictions.',
      requestEvidence,
      responseEvidence,
      collectedAt: ts,
      cweId: 'CWE-1021',
      cweName: 'Improper Restriction of Rendered UI Layers or Frames',
      owaspId: 'A05:2021',
      cvssScore: 4.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:L/A:N',
      impactEn: 'Pages may be embedded inside cross-origin frames if no frame-busting policy is enforced.',
      impactAr: 'يمكن تضمين صفحات الموقع داخل إطارات خارجية (iframe) لتنفيذ خداع النقرات.',
      remediationEn: "Set Content-Security-Policy: frame-ancestors 'none' (or 'self') and X-Frame-Options: DENY/SAMEORIGIN.",
      remediationAr: "فعّل Content-Security-Policy: frame-ancestors 'none' وترويسة X-Frame-Options: SAMEORIGIN أو DENY.",
      safeVerification: `curl -sI ${url} | grep -iE "x-frame-options|content-security-policy"`
    }));
  }

  if ((h['x-content-type-options'] || '').toLowerCase() !== 'nosniff') {
    out.push(makeCandidate({
      id: 'hx-missing-nosniff',
      moduleId: 'http_headers',
      titleEn: 'Missing X-Content-Type-Options: nosniff Header',
      titleAr: 'غياب ترويسة X-Content-Type-Options: nosniff',
      severity: 'Low',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
      url,
      evidence: `GET ${url} → X-Content-Type-Options: ${h['x-content-type-options'] || '(absent)'}`,
      evidenceSource: 'HTTP Response Headers',
      detectionReason: 'X-Content-Type-Options header is absent or not set to nosniff.',
      requestEvidence,
      responseEvidence,
      collectedAt: ts,
      cweId: 'CWE-693',
      cweName: 'Protection Mechanism Failure',
      owaspId: 'A05:2021',
      cvssScore: 3.7,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:L/A:N',
      impactEn: 'Browsers may MIME-sniff responses away from declared Content-Type.',
      impactAr: 'قد يفسّر المتصفح نوع المحتوى بشكل غير مقصود عبر MIME-Sniffing.',
      remediationEn: 'Set X-Content-Type-Options: nosniff on all HTTP responses.',
      remediationAr: 'أضف ترويسة X-Content-Type-Options: nosniff لجميع الاستجابات.',
      safeVerification: `curl -sI ${url} | grep -i x-content-type-options`
    }));
  }

  if (!h['referrer-policy']) {
    out.push(makeCandidate({
      id: 'hx-missing-referrer-policy',
      moduleId: 'http_headers',
      titleEn: 'Missing Referrer-Policy Header (Hardening)',
      titleAr: 'غياب ترويسة Referrer-Policy (توصية تقوية)',
      severity: 'Informational',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
      url,
      evidence: `GET ${url} → Referrer-Policy header absent.`,
      evidenceSource: 'HTTP Response Headers',
      detectionReason: 'Optional browser privacy hardening header Referrer-Policy not explicitly configured.',
      requestEvidence,
      responseEvidence,
      collectedAt: ts,
      cweId: 'CWE-200',
      cweName: 'Informational Privacy Hardening (Referrer-Policy)',
      owaspId: 'A05:2021',
      cvssScore: 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      impactEn: 'Browser default referrer behavior may send origin/path context to external destinations.',
      impactAr: 'الاعتماد على سلوك المتصفح الافتراضي قد يسرّب مسارات الروابط لمواقع خارجية.',
      remediationEn: 'Set Referrer-Policy: strict-origin-when-cross-origin.',
      remediationAr: 'أضف Referrer-Policy: strict-origin-when-cross-origin.',
      safeVerification: `curl -sI ${url} | grep -i referrer-policy`
    }));
  }

  return out;
}

// 2. Functional Cookie Classification & Security Module (Condition 2 — Scans ALL observed endpoints!)
async function checkCookieSecurity(ctx) {
  const responses = getAllObservedResponses(ctx);
  const sensitiveIssues = [];
  const csrfIssues = [];
  const functionalNotes = [];
  let sampleRes = ctx.primaryResponse;

  const seenCookies = new Set();
  for (const res of responses) {
    for (const raw of res.setCookies || []) {
      const name = raw.split(';')[0].split('=')[0].trim();
      if (!name) continue;
      const dedupeKey = `${res.pathname}|${name}`;
      if (seenCookies.has(dedupeKey)) continue;
      seenCookies.add(dedupeKey);

      const purpose = classifyCookiePurpose(name);
      const hasSecure = /;\s*secure\b/i.test(raw);
      const hasHttpOnly = /;\s*httponly\b/i.test(raw);
      const hasSameSite = /;\s*samesite=/i.test(raw);
      const redactedCookie = redactSetCookieValue(raw);

      if (purpose === 'Session' || purpose === 'Authentication') {
        const missing = [];
        if (ctx.scope.protocol === 'https:' && !hasSecure) missing.push('Secure');
        if (!hasHttpOnly) missing.push('HttpOnly');
        if (!hasSameSite) missing.push('SameSite');
        if (missing.length > 0) {
          sampleRes = res;
          sensitiveIssues.push({ name, purpose, path: res.pathname, missing, redactedCookie });
        }
      } else if (purpose === 'CSRF') {
        // Condition 2: Missing HttpOnly on CSRF cookies is EXPECTED for SPA double-submit tokens — NEVER flag HttpOnly!
        const missing = [];
        if (ctx.scope.protocol === 'https:' && !hasSecure) missing.push('Secure');
        if (!hasSameSite) missing.push('SameSite');
        if (missing.length > 0) {
          csrfIssues.push({ name, purpose, path: res.pathname, missing, redactedCookie });
        }
      } else {
        // Functional cookies: missing HttpOnly is Informational ONLY (not a vulnerability!)
        if (!hasSameSite || (ctx.scope.protocol === 'https:' && !hasSecure)) {
          functionalNotes.push({ name, purpose, path: res.pathname, redactedCookie });
        }
      }
    }
  }

  const out = [];
  const ts = sampleRes?.observedAt || new Date().toISOString();
  const { requestEvidence, responseEvidence } = buildHttpEvidencePair(sampleRes);

  if (sensitiveIssues.length > 0) {
    out.push(makeCandidate({
      id: 'hx-cookie-sensitive-flags-incomplete',
      moduleId: 'cookie_security',
      titleEn: `Session/Auth Cookies Missing Defensive Flags (${sensitiveIssues.length})`,
      titleAr: `كوكيز جلسة/مصادقة تفتقر لخصائص الحماية (${sensitiveIssues.length})`,
      severity: 'Medium',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
      url: sampleRes?.url || ctx.scope.targetUrl,
      evidence: sensitiveIssues
        .map((c) => `[${c.purpose}] ${c.name} on ${c.path} missing: ${c.missing.join(', ')} (${c.redactedCookie})`)
        .join('\n'),
      evidenceSource: 'HTTP Set-Cookie Response Headers (Redacted)',
      detectionReason: 'Verified Session/Authentication cookies are missing mandatory Secure, HttpOnly, or SameSite attributes.',
      requestEvidence,
      responseEvidence,
      collectedAt: ts,
      cweId: 'CWE-614',
      cweName: 'Sensitive Cookie Without Secure / HttpOnly / SameSite Attribute',
      owaspId: 'A07:2021',
      cvssScore: 5.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:L/A:N',
      impactEn: 'Session or authentication cookies without HttpOnly/Secure/SameSite increase exposure to XSS token theft or CSRF.',
      impactAr: 'كوكيز الجلسة أو المصادقة بدون HttpOnly أو Secure أو SameSite ترفع خطر سرقة الجلسة أو هجمات CSRF.',
      remediationEn: 'Set HttpOnly, Secure (over HTTPS), and SameSite=Lax or Strict on all Session and Authentication cookies.',
      remediationAr: 'فعّل HttpOnly و Secure و SameSite=Lax أو Strict على جميع كوكيز الجلسات والمصادقة.',
      safeVerification: `curl -sI ${sampleRes?.url || ctx.scope.targetUrl} | grep -i set-cookie`
    }));
  }

  if (csrfIssues.length > 0) {
    out.push(makeCandidate({
      id: 'hx-cookie-csrf-attributes',
      moduleId: 'cookie_security',
      titleEn: `CSRF Cookie Missing Transport/SameSite Hardening (${csrfIssues.length})`,
      titleAr: `كوكي CSRF يفتقر لسمة Secure أو SameSite (${csrfIssues.length})`,
      severity: 'Informational',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
      url: ctx.scope.targetUrl,
      evidence: csrfIssues
        .map((c) => `[CSRF] ${c.name} on ${c.path} missing: ${c.missing.join(', ')} (Note: absence of HttpOnly is expected for JS-readable CSRF cookies)`)
        .join('\n'),
      evidenceSource: 'HTTP Set-Cookie Response Headers (Redacted)',
      detectionReason: 'CSRF cookie evaluated under CSRF-specific rules (HttpOnly intentionally excluded).',
      requestEvidence,
      responseEvidence,
      collectedAt: ts,
      cweId: 'CWE-614',
      cweName: 'CSRF Cookie Hardening Advisory',
      owaspId: 'A05:2021',
      cvssScore: 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      impactEn: 'HttpOnly is intentionally omitted on double-submit CSRF cookies; Secure and SameSite=Lax/Strict are recommended hardening.',
      impactAr: 'غياب HttpOnly طبيعي في كوكيز CSRF، ويُنصح فقط بإضافة Secure و SameSite.',
      remediationEn: 'Add SameSite=Lax/Strict and Secure (on HTTPS) to CSRF cookies without breaking JS read access.',
      remediationAr: 'أضف SameSite و Secure لكوكي CSRF مع إبقاء إمكانية قراءته للـ SPA عند الحاجة.',
      safeVerification: `curl -sI ${ctx.scope.targetUrl} | grep -i set-cookie`
    }));
  }

  if (functionalNotes.length > 0) {
    out.push(makeCandidate({
      id: 'hx-cookie-functional-info',
      moduleId: 'cookie_security',
      titleEn: `Functional / Preference Cookies Observed (${functionalNotes.length} — Not a Vulnerability)`,
      titleAr: `كوكيز وظيفية/تفضيلات مرصودة (${functionalNotes.length} — ليست ثغرة)`,
      severity: 'Informational',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
      url: ctx.scope.targetUrl,
      evidence: functionalNotes.map((c) => `[Functional] ${c.name} on ${c.path} (${c.redactedCookie})`).join('\n'),
      evidenceSource: 'HTTP Set-Cookie Response Headers (Redacted)',
      detectionReason: 'Functional/UI preference cookies are non-session cookies; absence of HttpOnly is not classified as a vulnerability.',
      requestEvidence,
      responseEvidence,
      collectedAt: ts,
      cweId: 'N/A',
      cweName: 'Functional Cookie Classification',
      owaspId: 'A05:2021',
      cvssScore: 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      impactEn: 'Non-sensitive functional cookies (theme, language, UI preferences) do not require HttpOnly.',
      impactAr: 'الكوكيز الوظيفية (اللغة/المظهر/التفضيلات) لا تتطلب HttpOnly ولا تمثل ثغرة.',
      remediationEn: 'Optionally add SameSite=Lax and Secure on HTTPS for consistency.',
      remediationAr: 'يمكن إضافة SameSite=Lax و Secure اختيارياً للاتساق.',
      safeVerification: `curl -sI ${ctx.scope.targetUrl} | grep -i set-cookie`
    }));
  }

  return out;
}

// 3. CSP Analysis Module (Script-Level Accuracy + Hardening Directives)
async function checkCspAnalysis(ctx) {
  const res = ctx.primaryResponse;
  if (!res?.ok) return [];
  const csp = res.headers?.['content-security-policy'] || '';
  const analysis = analyzeCspHeader(csp);
  const url = ctx.scope.targetUrl;
  const ts = res.observedAt || new Date().toISOString();
  const { requestEvidence, responseEvidence } = buildHttpEvidencePair(res);

  if (!analysis.present) {
    return [
      makeCandidate({
        id: 'hx-missing-csp',
        moduleId: 'csp_analysis',
        titleEn: 'Missing Content-Security-Policy (CSP) Header',
        titleAr: 'غياب ترويسة Content-Security-Policy (CSP)',
        severity: 'Medium',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
        url,
        evidence: `GET ${url} → HTTP ${res.status}; Content-Security-Policy header absent.`,
        evidenceSource: 'HTTP Response Headers',
        detectionReason: 'Primary HTML response does not enforce any Content-Security-Policy header.',
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'CWE-693',
        cweName: 'Protection Mechanism Failure (Missing CSP)',
        owaspId: 'A05:2021',
        cvssScore: 5.4,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N',
        impactEn: 'Absence of CSP removes an important browser-enforced defense-in-depth layer against script injection (XSS).',
        impactAr: 'غياب سياسة CSP يلغي طبقة دفاع أساسية في المتصفح للحد من تأثير ثغرات XSS.',
        remediationEn: "Define a strict Content-Security-Policy restricting script-src to 'self' or cryptographic nonces and object-src to 'none'.",
        remediationAr: "أضف ترويسة Content-Security-Policy تقيّد script-src إلى 'self' أو nonces وتمنع object-src.",
        safeVerification: `curl -sI ${url} | grep -i content-security-policy`
      })
    ];
  }

  if (analysis.wildcardScript || analysis.unsafeScript) {
    return [
      makeCandidate({
        id: 'hx-weak-csp-script',
        moduleId: 'csp_analysis',
        titleEn: analysis.wildcardScript
          ? 'Permissive Wildcard (*) in CSP script-src'
          : "CSP Allows 'unsafe-inline' or 'unsafe-eval' in Script Execution",
        titleAr: analysis.wildcardScript
          ? 'تعميم خطير (*) في قاعدة script-src داخل CSP'
          : "سياسة CSP تسمح بـ 'unsafe-inline' أو 'unsafe-eval' للسكربتات",
        severity: analysis.wildcardScript ? 'Medium' : 'Low',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
        url,
        evidence: `Content-Security-Policy: ${csp.slice(0, 260)} | Effective script-src: ${analysis.scriptPolicy}`,
        evidenceSource: 'HTTP Content-Security-Policy Header',
        detectionReason: 'Effective script-src policy permits wildcard or unsafe inline/eval script execution without nonces/hashes.',
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'CWE-693',
        cweName: 'Protection Mechanism Failure (Weak Script CSP)',
        owaspId: 'A05:2021',
        cvssScore: analysis.wildcardScript ? 5.4 : 4.3,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N',
        impactEn: 'Permissive script-src directives reduce browser protection against injected inline or third-party scripts.',
        impactAr: 'القواعد المتساهلة في script-src تضعف حماية المتصفح ضد السكربتات المحقونة.',
        remediationEn: "Remove * / 'unsafe-inline' / 'unsafe-eval' from script-src and adopt nonces or hashes.",
        remediationAr: "أزل * و 'unsafe-inline' و 'unsafe-eval' من script-src واستخدم nonces أو hashes.",
        safeVerification: `curl -sI ${url} | grep -i content-security-policy`
      })
    ];
  }

  return [];
}

// 4. Strict CORS Validation Module (Condition 1: Origin Reflection + ACAC:true = Potential ONLY without authenticated proof!)
async function checkCorsConfiguration(ctx) {
  const res = ctx.primaryResponse;
  if (!res?.ok) return [];
  const url = ctx.scope.targetUrl;
  const ts = res.observedAt || new Date().toISOString();
  const out = [];

  // Safe Read-Only Origin Reflection Check (single GET with benign Origin header, strictly within budget & not halted)
  const testOrigin = 'https://untrusted-audit-check.invalid';
  let reflectedHit = null;
  if (ctx.httpClient && !ctx.httpClient.halted && !ctx.statusGateOutput?.primaryGate?.shouldHaltProbing) {
    const probeRes = await ctx.httpClient.request('/', {
      method: 'GET',
      readBody: false,
      bypassRobots: true,
      headers: { Origin: testOrigin }
    });
    if (probeRes?.ok) {
      const pAcao = (probeRes.headers?.['access-control-allow-origin'] || '').trim();
      const pAcac = (probeRes.headers?.['access-control-allow-credentials'] || '').toLowerCase() === 'true';
      if (pAcao.toLowerCase() === testOrigin && pAcac) {
        reflectedHit = probeRes;
      }
    }
  }

  if (reflectedHit) {
    // Condition 1: NEVER Confirmed from headers alone! Must be Potential Vulnerability until authenticated protected-data read is proven in an authorized lab!
    const { requestEvidence, responseEvidence } = buildHttpEvidencePair(reflectedHit, { Origin: testOrigin });
    out.push(makeCandidate({
      id: 'hx-cors-origin-reflection-credentials',
      moduleId: 'cors_config',
      titleEn: 'CORS Reflects Untrusted Origin with Access-Control-Allow-Credentials: true (Unverified Data Read)',
      titleAr: 'انعكاس Origin غير موثوق في CORS مع تفعيل Credentials (يتطلب إثبات قراءة بيانات محمية)',
      severity: 'Medium',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.POTENTIAL,
      requiresManualVerification: true,
      url: reflectedHit.url,
      evidence: `GET ${reflectedHit.url} with Origin: ${testOrigin} returned Access-Control-Allow-Origin: ${testOrigin} and Access-Control-Allow-Credentials: true. Header reflection alone does NOT prove protected user data can be read cross-origin; requires authorized authenticated test-account verification.`,
      evidenceSource: 'Read-Only CORS Origin Header Probe',
      detectionReason: 'Untrusted Origin header was reflected verbatim alongside Access-Control-Allow-Credentials: true. Kept as Potential Vulnerability per strict CORS validation policy until authenticated data readability is proven.',
      requestEvidence,
      responseEvidence,
      collectedAt: reflectedHit.observedAt || ts,
      cweId: 'CWE-942',
      cweName: 'Permissive Cross-domain Policy with Untrusted Domains',
      owaspId: 'A05:2021',
      cvssScore: 5.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:N/A:N',
      impactEn: 'If sensitive authenticated endpoints share this CORS reflection and rely on cookies, cross-origin scripts might read protected responses. Must be confirmed with authorized test accounts before treating as Confirmed.',
      impactAr: 'إذا كانت نقاط النهاية المصادق عليها تعكس نفس ترويسة CORS وتعتمد على الكوكيز فقد تتعرض لقراءة بيانات محمية؛ يلزم التحقق بحساب اختبار مصرح قبل اعتبارها مؤكدة.',
      remediationEn: 'Validate the Origin header against a strict server-side allowlist before echoing it with Access-Control-Allow-Credentials: true.',
      remediationAr: 'تحقق من ترويسة Origin مقابل قائمة نطاقات موثوقة ومحددة في الخادم قبل عكسها مع Access-Control-Allow-Credentials: true.',
      safeVerification: `curl -sI -H "Origin: ${testOrigin}" ${url} | grep -i access-control`
    }));
    return out;
  }

  // Passive wildcard check on primary response
  const acao = (res.headers?.['access-control-allow-origin'] || '').trim();
  const acac = (res.headers?.['access-control-allow-credentials'] || '').toLowerCase() === 'true';
  if (acao === '*') {
    const { requestEvidence, responseEvidence } = buildHttpEvidencePair(res);
    out.push(makeCandidate({
      id: 'hx-cors-wildcard',
      moduleId: 'cors_config',
      titleEn: acac
        ? 'Misconfigured Wildcard CORS (*) with Credentials Flag (Browser-Blocked Specification Conflict)'
        : 'Wildcard Cross-Origin Policy (Access-Control-Allow-Origin: *)',
      titleAr: acac
        ? 'تعارض إعدادات CORS (* مع Access-Control-Allow-Credentials: true)'
        : 'سياسة CORS عامة مفتوحة (Access-Control-Allow-Origin: *)',
      severity: 'Informational',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
      url,
      evidence: `Access-Control-Allow-Origin: ${acao}${acac ? ' | Access-Control-Allow-Credentials: true (note: browsers reject wildcard+credentials per Fetch spec)' : ''}`,
      evidenceSource: 'HTTP Response Headers',
      detectionReason: 'Wildcard ACAO permits unauthenticated cross-origin reads of public responses; does not permit credentialed browser reads by itself.',
      requestEvidence,
      responseEvidence,
      collectedAt: ts,
      cweId: 'CWE-942',
      cweName: 'Broad Cross-Origin Resource Sharing Policy (Public Resource)',
      owaspId: 'A05:2021',
      cvssScore: 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      impactEn: 'Permits any origin to read public unauthenticated responses; verify no private/internal data is served on endpoints emitting ACAO: *.',
      impactAr: 'يسمح لأي موقع بقراءة الاستجابات العامة فقط؛ تأكد من عدم استخدامه على مسارات تحتوي بيانات خاصة.',
      remediationEn: 'Use explicit trusted origin allowlists on authenticated or sensitive API endpoints.',
      remediationAr: 'استخدم قائمة نطاقات موثوقة ومحددة على واجهات API الحساسة.',
      safeVerification: `curl -sI ${url} | grep -i access-control`
    }));
  }

  return out;
}

// 5. TLS / SSL Analysis Module (Cert validity, Expiry, Protocol, Inconclusive on Handshake Error)
async function inspectTlsQuick(hostname) {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: hostname, port: 443, servername: hostname, rejectUnauthorized: false, timeout: 6000 },
      () => {
        try {
          const protocol = socket.getProtocol();
          const cipher = socket.getCipher();
          const cert = socket.getPeerCertificate(false);
          const validToMs = cert?.valid_to ? Date.parse(cert.valid_to) : NaN;
          const daysRemaining = Number.isNaN(validToMs) ? null : Math.floor((validToMs - Date.now()) / 86400000);
          const trusted = socket.authorized;
          const authError = socket.authorizationError || null;
          socket.end();
          resolve({ available: true, protocol, cipher: cipher?.name || null, trusted, authError, daysRemaining, issuer: cert?.issuer?.O || cert?.issuer?.CN || null });
        } catch (err) {
          socket.destroy();
          resolve({ available: false, error: err.message });
        }
      }
    );
    socket.on('timeout', () => { socket.destroy(); resolve({ available: false, error: 'TLS handshake timeout' }); });
    socket.on('error', (err) => resolve({ available: false, error: err.message }));
  });
}

async function checkTlsSsl(ctx) {
  const ts = new Date().toISOString();
  if (ctx.scope.protocol !== 'https:') {
    return [
      makeCandidate({
        id: 'hx-plaintext-http',
        moduleId: 'tls_ssl',
        titleEn: 'Target Served Over Plaintext HTTP (No TLS Encryption)',
        titleAr: 'الهدف يعمل عبر HTTP غير مشفر (بدون TLS)',
        severity: ctx.scope.isLocalLab ? 'Informational' : 'High',
        suggestedClassification: ctx.scope.isLocalLab ? CANONICAL_CLASSIFICATIONS.INFORMATIONAL : CANONICAL_CLASSIFICATIONS.CONFIRMED,
        url: ctx.scope.targetUrl,
        evidence: `Target origin ${ctx.scope.origin} uses plaintext http:// transport.`,
        evidenceSource: 'Transport Protocol Inspection',
        detectionReason: 'Target URL uses unencrypted HTTP scheme instead of HTTPS.',
        collectedAt: ts,
        cweId: 'CWE-319',
        cweName: 'Cleartext Transmission of Sensitive Information',
        owaspId: 'A02:2021',
        cvssScore: ctx.scope.isLocalLab ? 0.0 : 7.4,
        cvssVector: ctx.scope.isLocalLab
          ? 'CVSS:3.1/AV:L/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:N'
          : 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N',
        impactEn: ctx.scope.isLocalLab
          ? 'Expected for a local development/lab instance; production deployments must enforce HTTPS/TLS 1.2+.'
          : 'Traffic transmitted over HTTP can be intercepted or modified in transit.',
        impactAr: ctx.scope.isLocalLab
          ? 'إعداد طبيعي لبيئة مختبر محلية؛ لكن في بيئة الإنتاج يجب فرض HTTPS/TLS 1.2+.'
          : 'البيانات المرسلة عبر HTTP معرضة للاعتراض والتعديل أثناء النقل.',
        remediationEn: 'Enable TLS 1.2/1.3 with a valid certificate and redirect HTTP to HTTPS in production.',
        remediationAr: 'فعّل TLS 1.2/1.3 بشهادة موثوقة ووجّه جميع طلبات HTTP إلى HTTPS في الإنتاج.',
        safeVerification: `openssl s_client -connect ${ctx.scope.hostname}:443 -servername ${ctx.scope.hostname} </dev/null`
      })
    ];
  }

  const info = await inspectTlsQuick(ctx.scope.hostname);
  ctx.tlsInfo = info;
  const out = [];

  if (!info.available) {
    out.push(makeCandidate({
      id: 'hx-tls-handshake-inconclusive',
      moduleId: 'tls_ssl',
      titleEn: 'TLS Inspection Could Not Complete (Inconclusive)',
      titleAr: 'تعذّر إكمال فحص شهادة TLS (غير حاسم)',
      severity: 'Informational',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.INCONCLUSIVE,
      inconclusiveReason: info.error || 'TLS handshake failed or timed out',
      url: ctx.scope.targetUrl,
      evidence: `TLS probe to ${ctx.scope.hostname}:443 failed: ${info.error || 'unknown error'}`,
      evidenceSource: 'TLS Handshake Inspection',
      detectionReason: 'Direct TLS socket inspection could not complete; TLS posture cannot be assumed clean.',
      collectedAt: ts,
      cweId: 'N/A',
      cweName: 'Inconclusive TLS Handshake',
      owaspId: 'A02:2021',
      cvssScore: 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:N',
      impactEn: 'TLS certificate and protocol could not be verified directly.',
      impactAr: 'تعذّر التحقق المباشر من شهادة وبروتوكول TLS.',
      remediationEn: 'Verify TLS configuration manually using openssl s_client.',
      remediationAr: 'تحقق من إعدادات TLS يدوياً باستخدام openssl s_client.',
      safeVerification: `openssl s_client -connect ${ctx.scope.hostname}:443 -servername ${ctx.scope.hostname} </dev/null`
    }));
    return out;
  }

  if (!info.trusted) {
    out.push(makeCandidate({
      id: 'hx-tls-untrusted-cert',
      moduleId: 'tls_ssl',
      titleEn: 'Untrusted or Invalid TLS Certificate Chain',
      titleAr: 'شهادة TLS غير موثوقة أو غير صالحة',
      severity: 'High',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
      url: ctx.scope.targetUrl,
      evidence: `TLS handshake authorization failed: ${info.authError || 'untrusted certificate'} (Protocol: ${info.protocol})`,
      evidenceSource: 'TLS Handshake Inspection',
      detectionReason: 'Peer TLS certificate failed chain/hostname trust verification.',
      collectedAt: ts,
      cweId: 'CWE-295',
      cweName: 'Improper Certificate Validation',
      owaspId: 'A02:2021',
      cvssScore: 7.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N',
      impactEn: 'Invalid certificates undermine transport authenticity and expose users to MitM interception.',
      impactAr: 'الشهادة غير الموثوقة تضعف موثوقية الاتصال المشفر وتعرضه لاعتراض MitM.',
      remediationEn: 'Install a valid, CA-signed TLS certificate covering the target hostname.',
      remediationAr: 'ثبّت شهادة TLS صالحة وموقعة من جهة إصدار موثوقة.',
      safeVerification: `openssl s_client -connect ${ctx.scope.hostname}:443 -servername ${ctx.scope.hostname} </dev/null | openssl x509 -noout -dates -issuer`
    }));
  }

  if (info.daysRemaining !== null && info.daysRemaining <= 0) {
    out.push(makeCandidate({
      id: 'hx-tls-cert-expired',
      moduleId: 'tls_ssl',
      titleEn: 'TLS Certificate Has Expired',
      titleAr: 'انتهت صلاحية شهادة TLS',
      severity: 'High',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
      url: ctx.scope.targetUrl,
      evidence: `Certificate expired (${info.daysRemaining} days remaining, Issuer: ${info.issuer || 'unknown'}).`,
      evidenceSource: 'TLS Handshake Inspection',
      detectionReason: 'Peer X.509 certificate valid_to date is in the past.',
      collectedAt: ts,
      cweId: 'CWE-298',
      cweName: 'Improper Validation of Certificate Expiration',
      owaspId: 'A02:2021',
      cvssScore: 7.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N',
      impactEn: 'Expired certificates cause browser security warnings and break transport trust.',
      impactAr: 'الشهادة المنتهية تسبب تحذيرات متصفح خطيرة وتكسر ثقة التشفير.',
      remediationEn: 'Renew and deploy a valid CA-signed TLS certificate immediately.',
      remediationAr: 'جدّد شهادة TLS فوراً وفعّل التجديد التلقائي.',
      safeVerification: `openssl s_client -connect ${ctx.scope.hostname}:443 -servername ${ctx.scope.hostname} </dev/null | openssl x509 -noout -dates`
    }));
  }

  if (/^TLSv1(\.0|\.1)?$/i.test(info.protocol || '')) {
    out.push(makeCandidate({
      id: 'hx-tls-deprecated-protocol',
      moduleId: 'tls_ssl',
      titleEn: `Deprecated TLS Protocol Negotiated (${info.protocol})`,
      titleAr: `بروتوكول تشفير قديم (${info.protocol})`,
      severity: 'Medium',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
      url: ctx.scope.targetUrl,
      evidence: `Negotiated protocol: ${info.protocol} | Cipher: ${info.cipher}`,
      evidenceSource: 'TLS Handshake Inspection',
      detectionReason: 'Server negotiated deprecated TLS 1.0/1.1 protocol.',
      collectedAt: ts,
      cweId: 'CWE-327',
      cweName: 'Use of a Broken or Risky Cryptographic Algorithm',
      owaspId: 'A02:2021',
      cvssScore: 5.9,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:N/A:N',
      impactEn: 'Legacy TLS 1.0/1.1 versions are deprecated and vulnerable to protocol downgrade weaknesses.',
      impactAr: 'إصدارات TLS 1.0 و 1.1 قديمة ومعرضة لهجمات خفض التشفير.',
      remediationEn: 'Disable TLS 1.0/1.1 and enforce TLS 1.2 and TLS 1.3 only.',
      remediationAr: 'عطّل TLS 1.0/1.1 وفعّل TLS 1.2 و TLS 1.3 فقط.',
      safeVerification: `openssl s_client -connect ${ctx.scope.hostname}:443 -tls1_2 </dev/null`
    }));
  }
  return out;
}

// 6. Passive Reflected XSS Indicator Analysis (Strictly indicatorOnly -> NEVER Confirmed!)
async function checkXssIndicators(ctx) {
  const responses = getAllObservedResponses(ctx).filter((r) => r.contentType.includes('text/html') && r.body);
  if (responses.length === 0) return [];
  const csp = analyzeCspHeader(ctx.primaryResponse?.headers?.['content-security-policy'] || '');
  const sinksFound = new Set();
  let sampleRes = responses[0];

  for (const res of responses) {
    const body = String(res.body || '');
    if (/\binnerHTML\s*=/i.test(body)) { sinksFound.add('innerHTML assignment'); sampleRes = res; }
    if (/\bdocument\.write\s*\(/i.test(body)) { sinksFound.add('document.write()'); sampleRes = res; }
    if (/\bon(?:error|load|click|mouseover)\s*=\s*["'][^"']+["']/i.test(body)) { sinksFound.add('inline HTML event handler'); sampleRes = res; }
    if (/\beval\s*\(/i.test(body)) { sinksFound.add('eval() call'); sampleRes = res; }
  }

  if (sinksFound.size === 0) return [];
  const list = [...sinksFound];
  const { requestEvidence, responseEvidence } = buildHttpEvidencePair(sampleRes);
  return [
    makeCandidate({
      id: 'hx-xss-passive-indicators',
      moduleId: 'xss_indicators',
      titleEn: `Passive XSS DOM Sink Indicators Observed (${list.join(', ')})`,
      titleAr: `مؤشرات سطحية لاحتمالية XSS في HTML (${list.join(', ')})`,
      severity: !csp.present || csp.unsafeScript ? 'Low' : 'Informational',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.POTENTIAL,
      indicatorOnly: true,
      requiresManualVerification: true,
      url: sampleRes.url,
      evidence: `Passive HTML inspection observed client-side DOM sinks/handlers: ${list.join(', ')} (CSP script protection: ${csp.present && !csp.unsafeScript ? 'hardened' : 'missing/weak'}). No active XSS payloads were sent.`,
      evidenceSource: 'Passive HTML/DOM Static Surface Analysis',
      detectionReason: 'Client-side DOM sinks detected in public HTML; passive indicator only — requires source/DOM dataflow review to determine exploitability.',
      requestEvidence,
      responseEvidence,
      collectedAt: sampleRes.observedAt || new Date().toISOString(),
      cweId: 'CWE-79',
      cweName: 'Improper Neutralization of Input During Web Page Generation (XSS — Indicator Only)',
      owaspId: 'A03:2021',
      cvssScore: !csp.present || csp.unsafeScript ? 4.3 : 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:C/C:L/I:L/A:N',
      impactEn: 'Observed client-side sinks may introduce XSS risk ONLY if untrusted user input reaches them without contextual encoding.',
      impactAr: 'تم رصد دوال DOM حساسة في الكود العام؛ هذا لا يثبت وجود ثغرة XSS إلا إذا وصلت مدخلات غير موثوقة إليها دون ترميز.',
      remediationEn: 'Audit identified DOM sinks, replace innerHTML/document.write with textContent/safe templating, and enforce a strict script-src CSP.',
      remediationAr: 'راجع الدوال المرصودة واستبدل innerHTML بـ textContent مع تفعيل سياسة CSP صارمة للسكربتات.',
      safeVerification: `Manual code review of client-side templates/scripts on ${sampleRes.url} (no active injection).`
    })
  ];
}

// 7. Passive Database Error Disclosure (CWE-209) & SQLi Indicator Analysis (NO SQLi exploit payloads!)
const SQL_ERROR_PATTERNS = [
  { name: 'SQLite Error', regex: /SQLITE_ERROR|sqlite3\.OperationalError|unrecognized token/i },
  { name: 'Sequelize ORM Error', regex: /SequelizeDatabaseError|SequelizeValidationError/i },
  { name: 'PostgreSQL Error', regex: /PG::SyntaxError|org\.postgresql\.util\.PSQLException|unterminated quoted string at or near/i },
  { name: 'MySQL Error', regex: /You have an error in your SQL syntax|mysql_fetch_array|MySQLSyntaxErrorException/i },
  { name: 'MSSQL / Oracle Error', regex: /Unclosed quotation mark after the character string|ORA-00933|ORA-01756/i }
];

async function checkSqliIndicators(ctx) {
  const out = [];
  const responses = getAllObservedResponses(ctx);
  for (const res of responses) {
    if (!res?.body) continue;
    const hit = SQL_ERROR_PATTERNS.find((p) => p.regex.test(res.body));
    if (hit) {
      const { requestEvidence, responseEvidence } = buildHttpEvidencePair(res);
      out.push(makeCandidate({
        id: `hx-db-error-disclosure-${res.pathname.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'sqli_indicators',
        titleEn: `Verbose Database Error Disclosure (${hit.name} — Potential SQLi Audit Indicator)`,
        titleAr: `انكشاف رسالة خطأ قاعدة بيانات (${hit.name} — مؤشر لمراجعة SQLi)`,
        severity: 'Medium',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.POTENTIAL,
        indicatorOnly: true,
        requiresManualVerification: true,
        url: res.url,
        evidence: `Passive response from ${res.method} ${res.url} (HTTP ${res.status}) exposed ${hit.name}. Note: confirms verbose DB error output (CWE-209) and flags parameterized query review, NOT proven SQLi exploitation.`,
        evidenceSource: 'Passive HTTP Response Body Inspection',
        detectionReason: `Raw database error signature (${hit.name}) matched in HTTP ${res.status} response body without injection payloads.`,
        requestEvidence,
        responseEvidence,
        collectedAt: res.observedAt || new Date().toISOString(),
        cweId: 'CWE-209',
        cweName: 'Generation of Error Message Containing Sensitive Information (DB Error / SQLi Indicator)',
        owaspId: 'A05:2021',
        cvssScore: 5.3,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
        impactEn: 'Verbose database error messages leak internal query/ORM architecture and warrant code review for parameterized queries.',
        impactAr: 'انكشاف أخطاء قاعدة البيانات يفضح بنية النظام الداخلية ويشير لضرورة مراجعة الاستعلامات المعلمية وإخفاء الأخطاء.',
        remediationEn: 'Suppress raw database errors in HTTP responses and verify all queries use parameterized bindings ($1/?).',
        remediationAr: 'أخفِ رسائل أخطاء قاعدة البيانات في الإنتاج وتأكد من استخدام الاستعلامات المعلمية (Prepared Statements).',
        safeVerification: `curl -s ${res.url} (inspect server error-handling middleware and query parameterization in code).`
      }));
    }
  }
  return out;
}

// 8. Passive Open Redirect Surface & Observed Redirect Location Analysis
async function checkOpenRedirect(ctx) {
  const out = [];
  const params = ctx.surfaceOutput?.redirectParams || [];
  if (params.length > 0) {
    const sample = params.slice(0, 4).map((p) => `${p.param} in ${p.url}`).join(' | ');
    const { requestEvidence, responseEvidence } = buildHttpEvidencePair(ctx.primaryResponse);
    out.push(makeCandidate({
      id: 'hx-redirect-param-surface',
      moduleId: 'open_redirect',
      titleEn: `Redirect Parameter Surface Detected (${params.length} link(s))`,
      titleAr: `رصد معاملات إعادة توجيه في الروابط العامة (${params.length})`,
      severity: 'Low',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.POTENTIAL,
      indicatorOnly: true,
      requiresManualVerification: true,
      url: params[0].url,
      evidence: `Passive HTML link inspection found redirect-style query parameters: ${sample}. No external redirect exploitation was attempted.`,
      evidenceSource: 'Passive HTML Anchor/Form Inspection',
      detectionReason: 'Redirect-named query parameter discovered in public HTML; server-side allowlist validation requires manual code/authorized review.',
      requestEvidence,
      responseEvidence,
      collectedAt: new Date().toISOString(),
      cweId: 'CWE-601',
      cweName: 'URL Redirection to Untrusted Site (Surface Indicator — Unverified)',
      owaspId: 'A01:2021',
      cvssScore: 3.1,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:L/A:N',
      impactEn: 'Redirect query parameters require server-side allowlist validation to prevent open redirect phishing.',
      impactAr: 'معاملات التوجيه تتطلب قائمة سماح (Allowlist) في السيرفر لمنع إعادة التوجيه المفتوح.',
      remediationEn: 'Validate redirect targets server-side against strict relative paths or an explicit domain allowlist.',
      remediationAr: 'تحقق من وجهة التوجيه في الخادم عبر السماح بالمسارات النسبية الداخلية أو قائمة نطاقات موثوقة فقط.',
      safeVerification: 'Review server-side handler for the observed redirect parameter to verify allowlist validation.'
    }));
  }

  // Also check observed 3xx responses redirecting to unexpected cross-origin hosts
  for (const res of getAllObservedResponses(ctx)) {
    if (res.status >= 300 && res.status < 400 && res.headers?.location) {
      try {
        const loc = new URL(res.headers.location, ctx.scope.targetUrl);
        if (loc.hostname.toLowerCase() !== ctx.scope.hostname) {
          const { requestEvidence, responseEvidence } = buildHttpEvidencePair(res);
          out.push(makeCandidate({
            id: `hx-cross-origin-redirect-${res.pathname.replace(/[^a-z0-9]/gi, '_')}`,
            moduleId: 'open_redirect',
            titleEn: `Cross-Origin HTTP ${res.status} Redirect Observed (${res.pathname} → ${loc.hostname})`,
            titleAr: `إعادة توجيه HTTP ${res.status} إلى نطاق خارجي (${loc.hostname})`,
            severity: 'Informational',
            suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
            url: res.url,
            evidence: `${res.method} ${res.url} → HTTP ${res.status} Location: ${res.headers.location}`,
            evidenceSource: 'HTTP Redirect Location Header',
            detectionReason: 'Observed cross-origin redirect Location header; logged for scope awareness and redirect review.',
            requestEvidence,
            responseEvidence,
            collectedAt: res.observedAt || new Date().toISOString(),
            cweId: 'CWE-601',
            cweName: 'Cross-Origin Redirect Observation',
            owaspId: 'A01:2021',
            cvssScore: 0.0,
            cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
            impactEn: 'Informational cross-origin redirect; verify destination is an intended trusted partner.',
            impactAr: 'إعادة توجيه إلى نطاق خارجي؛ تأكد من أن الوجهة مقصودة وموثوقة.',
            remediationEn: 'Ensure external redirect destinations are static and explicitly approved.',
            remediationAr: 'تأكد من أن وجهات التوجيه الخارجية ثابتة ومعتمدة صراحةً.',
            safeVerification: `curl -sI ${res.url} | grep -i location`
          }));
        }
      } catch {
        // ignore malformed Location
      }
    }
  }
  return out;
}

// 9. Passive Authentication Security Analysis (Scans forms across ALL observed HTML pages)
async function checkAuthenticationSecurity(ctx) {
  const out = [];
  const allForms = [...(ctx.surfaceOutput?.forms || [])];
  const formSources = new Map();

  for (const res of getAllObservedResponses(ctx)) {
    if (!res.contentType.includes('text/html') || !res.body || res.pathname === '/') continue;
    const formRegex = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
    let m;
    while ((m = formRegex.exec(res.body)) !== null) {
      const attrs = m[1] || '';
      const inner = m[2] || '';
      if (!/type=["']password["']/i.test(inner)) continue;
      const actionMatch = /action=["']([^"']+)["']/i.exec(attrs);
      const methodMatch = /method=["']([^"']+)["']/i.exec(attrs);
      const f = {
        action: actionMatch?.[1] || res.pathname,
        method: (methodMatch?.[1] || 'GET').toUpperCase(),
        hasPassword: true,
        hasCsrfToken: /name=["'][^"']*(?:csrf|xsrf|_token|authenticity_token)[^"']*["']/i.test(inner)
      };
      allForms.push(f);
      formSources.set(f, res);
    }
  }

  const passwordForms = allForms.filter((f) => f.hasPassword);
  for (const form of passwordForms) {
    const srcRes = formSources.get(form) || ctx.primaryResponse;
    const { requestEvidence, responseEvidence } = buildHttpEvidencePair(srcRes);
    const ts = srcRes?.observedAt || new Date().toISOString();

    if (form.method === 'GET') {
      out.push(makeCandidate({
        id: `hx-auth-form-get-method-${String(form.action).replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'auth_security',
        titleEn: 'Password Form Uses HTTP GET Method',
        titleAr: 'نموذج كلمة مرور يستخدم طريقة GET غير الآمنة',
        severity: 'High',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
        url: new URL(form.action, ctx.scope.targetUrl).toString(),
        evidence: `Observed HTML <form method="GET" action="${form.action}"> containing a password input field.`,
        evidenceSource: 'Passive HTML Form Analysis',
        detectionReason: 'HTML authentication form explicitly specifies method="GET" with an <input type="password">.',
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'CWE-598',
        cweName: 'Use of GET Request Method With Sensitive Query Strings',
        owaspId: 'A07:2021',
        cvssScore: 6.5,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:N/A:N',
        impactEn: 'Submitting credentials via GET exposes passwords in URLs, browser history, and proxy/server logs.',
        impactAr: 'إرسال كلمة المرور عبر GET يكشفها في شريط العنوان وسجلات الخادم والوسيط.',
        remediationEn: 'Change password forms to method="POST" over HTTPS.',
        remediationAr: 'استخدم method="POST" عبر HTTPS لجميع نماذج تسجيل الدخول.',
        safeVerification: `curl -s ${srcRes?.url || ctx.scope.targetUrl} | grep -i "<form"`
      }));
    }
    if (!form.hasCsrfToken) {
      out.push(makeCandidate({
        id: `hx-auth-form-csrf-review-${String(form.action).replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'auth_security',
        titleEn: 'Authentication Form Without Visible Hidden CSRF Token Field',
        titleAr: 'نموذج مصادقة بدون حقل CSRF مخفي ظاهر في HTML',
        severity: 'Informational',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
        indicatorOnly: true,
        url: new URL(form.action, ctx.scope.targetUrl).toString(),
        evidence: `Observed password form (action="${form.action}", method="${form.method}") with no hidden csrf/xsrf token input. Modern SPAs often rely on Bearer tokens, X-CSRF-Token headers, or SameSite cookies.`,
        evidenceSource: 'Passive HTML Form Analysis',
        detectionReason: 'No hidden CSRF input detected in static HTML; informational review item only.',
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'CWE-352',
        cweName: 'Cross-Site Request Forgery (CSRF — Manual Verification Needed)',
        owaspId: 'A01:2021',
        cvssScore: 0.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
        impactEn: 'Verify whether anti-CSRF headers, Bearer tokens, or SameSite=Strict cookies protect login/state changes.',
        impactAr: 'تحقق يدوياً من وجود حماية CSRF عبر ترويسات مخصصة أو Bearer Token أو SameSite.',
        remediationEn: 'Ensure state-changing requests use anti-CSRF tokens or non-cookie Bearer auth with SameSite cookies.',
        remediationAr: 'تأكد من حماية طلبات تغيير الحالة برموز CSRF أو ترويسات مصادقة مع SameSite.',
        safeVerification: 'Inspect login request headers/payload in browser DevTools during authorized testing.'
      }));
    }
  }

  return out;
}

// 10. Passive Authorization & Access-Control Boundary Check (Soft-404 HEAD/GET Fixed!)
async function checkAuthorizationBoundaries(ctx) {
  const out = [];
  const responses = ctx.surfaceOutput?.observedResponses || {};

  for (const [p, res] of Object.entries(responses)) {
    if (!/\/admin|\/rest\/admin/i.test(p)) continue;
    const gate = res.gate;
    const { requestEvidence, responseEvidence } = buildHttpEvidencePair(res);

    if (gate?.soft404) {
      out.push(makeCandidate({
        id: `hx-authz-soft404-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'authz_checks',
        titleEn: `SPA Soft-404 Fallback Observed on ${p} (Filtered False Positive)`,
        titleAr: `استجابة Soft-404 لـ SPA على المسار ${p} (إيجابية كاذبة مستبعدة)`,
        severity: 'Informational',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.FALSE_POSITIVE,
        soft404Candidate: true,
        url: res.url,
        evidence: `${res.method} ${res.url} returned HTTP ${res.status} matching the SPA Soft-404 baseline (${res.contentType}, ${res.contentLength} bytes).`,
        evidenceSource: 'Status Gate Soft-404 Baseline Cross-Check',
        detectionReason: 'Response matches non-existent path Soft-404 fingerprint; not an exposed administrative route.',
        requestEvidence,
        responseEvidence,
        collectedAt: res.observedAt || new Date().toISOString(),
        cweId: 'N/A',
        cweName: 'False Positive Filtered by Soft-404 Baseline',
        owaspId: 'A01:2021',
        cvssScore: 0.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
        impactEn: 'No actual admin exposure verified; route returned standard SPA HTML shell.',
        impactAr: 'لا يوجد انكشاف إداري فعلي؛ المسار أعاد صفحة SPA القياسية (Soft-404).',
        remediationEn: 'No action needed for Soft-404 SPA routing.',
        remediationAr: 'لا يلزم إجراء؛ تم استبعاد النتيجة كإيجابية كاذبة.',
        safeVerification: `Compare ${res.method} ${res.url} against a random nonexistent path.`
      }));
      continue;
    }

    if (res.status === 401 || res.status === 403) {
      out.push(makeCandidate({
        id: `hx-authz-restricted-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'authz_checks',
        titleEn: `Administrative Path Restricted (${p} → HTTP ${res.status})`,
        titleAr: `مسار إداري مقيّد الوصول (${p} ← HTTP ${res.status})`,
        severity: 'Informational',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
        url: res.url,
        evidence: `${res.method} ${res.url} returned HTTP ${res.status} (${gate?.state || ASSET_STATES.RESTRICTED}). HTTP 401/403 is neither proof of a flaw nor proof of complete authorization safety.`,
        evidenceSource: 'Authorized Surface Boundary Check',
        detectionReason: 'Unauthenticated request rejected with 401/403; role-level authorization requires authenticated review.',
        requestEvidence,
        responseEvidence,
        collectedAt: res.observedAt || new Date().toISOString(),
        cweId: 'N/A',
        cweName: 'Access Boundary Observed (Restricted)',
        owaspId: 'A01:2021',
        cvssScore: 0.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
        impactEn: 'Unauthenticated access rejected; RBAC/IDOR controls still require authorized authenticated verification.',
        impactAr: 'تم رفض الوصول غير المصادق عليه؛ يبقى التحقق من صلاحيات الأدوار يتطلب اختباراً مصرحاً.',
        remediationEn: 'Maintain server-side RBAC enforcement across all administrative routes.',
        remediationAr: 'حافظ على فرض صلاحيات RBAC في الخادم لجميع المسارات الإدارية.',
        safeVerification: `curl -sI ${res.url}`
      }));
      continue;
    }

    if (res.status === 200 && res.contentType.includes('application/json') && res.body.length > 2) {
      out.push(makeCandidate({
        id: `hx-authz-unauth-admin-json-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'authz_checks',
        titleEn: `Unauthenticated JSON Response on Admin-Named Endpoint (${p})`,
        titleAr: `استجابة JSON بدون مصادقة على مسار يحمل تسمية إدارية (${p})`,
        severity: 'Low',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.POTENTIAL,
        indicatorOnly: true,
        requiresManualVerification: true,
        url: res.url,
        evidence: `${res.method} ${res.url} returned HTTP 200 (${res.contentType}, ${res.body.length} bytes).`,
        evidenceSource: 'Authorized Passive Boundary Inspection',
        detectionReason: 'Admin-namespaced API path returned non-empty JSON without credentials; requires owner review to determine if intentionally public.',
        requestEvidence,
        responseEvidence,
        collectedAt: res.observedAt || new Date().toISOString(),
        cweId: 'CWE-200',
        cweName: 'Exposure of Sensitive Information / Unauthenticated Metadata Endpoint',
        owaspId: 'A01:2021',
        cvssScore: 3.7,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N',
        impactEn: 'Verify whether disclosed metadata under an admin namespace is intentionally public or should require admin privileges.',
        impactAr: 'تحقق يدوياً مما إذا كانت البيانات المعادة ضمن مسار admin عامة مقصودة أم تحتاج تقييداً.',
        remediationEn: 'Enforce admin authentication if internal version/configuration data should not be public.',
        remediationAr: 'افرض مصادقة المدير إذا كانت البيانات غير مخصصة للعامة.',
        safeVerification: `curl -s ${res.url}`
      }));
    }
  }
  return out;
}

// 11. Sensitive Exposure & Contextual SRI Validation Module (Condition 4: Missing SRI != Confirmed!)
const DYNAMIC_THIRD_PARTY_HOSTS = /googletagmanager\.com|google-analytics\.com|fonts\.googleapis\.com|connect\.facebook\.net|js\.stripe\.com|challenges\.cloudflare\.com/i;

async function checkSensitiveExposure(ctx) {
  const out = [];
  const res = ctx.primaryResponse;
  const h = res?.headers || {};
  const ts = res?.observedAt || new Date().toISOString();
  const { requestEvidence, responseEvidence } = buildHttpEvidencePair(res);

  if (h['x-powered-by']) {
    out.push(makeCandidate({
      id: 'hx-header-x-powered-by',
      moduleId: 'sensitive_exposure',
      titleEn: `Framework Banner Disclosed (X-Powered-By: ${h['x-powered-by']})`,
      titleAr: `كشف هوية إطار العمل عبر ترويسة X-Powered-By (${h['x-powered-by']})`,
      severity: 'Low',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
      url: ctx.scope.targetUrl,
      evidence: `GET ${ctx.scope.targetUrl} → X-Powered-By: ${h['x-powered-by']}`,
      evidenceSource: 'HTTP Response Headers',
      detectionReason: 'Response explicitly discloses backend framework identity via X-Powered-By header.',
      requestEvidence,
      responseEvidence,
      collectedAt: ts,
      cweId: 'CWE-200',
      cweName: 'Exposure of Sensitive System Information',
      owaspId: 'A05:2021',
      cvssScore: 3.1,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N',
      impactEn: 'Revealing backend framework banners assists technology fingerprinting.',
      impactAr: 'إظهار إطار العمل يسهّل التعرف على التقنية المستخدمة في الخادم.',
      remediationEn: "Disable the X-Powered-By header (e.g., app.disable('x-powered-by') in Express).",
      remediationAr: "عطّل ترويسة X-Powered-By في إعدادات الخادم (مثل app.disable('x-powered-by')).",
      safeVerification: `curl -sI ${ctx.scope.targetUrl} | grep -i x-powered-by`
    }));
  }

  // Condition 4: Contextual SRI Validation (A08:2021) — NEVER Confirmed from missing integrity= alone!
  if (res?.ok && res.contentType.includes('text/html') && res.body) {
    const cspAnalysis = analyzeCspHeader(h['content-security-policy'] || '');
    const strictCspMitigates = cspAnalysis.present && !cspAnalysis.unsafeScript && !cspAnalysis.wildcardScript;
    const staticMissingSri = [];
    const dynamicMissingSri = [];
    const scriptRegex = /<script\b([^>]*\bsrc=["'](https?:\/\/[^"']+)["'][^>]*)>/gi;
    let m;
    while ((m = scriptRegex.exec(res.body)) !== null) {
      const attrs = m[1];
      const src = m[2];
      if (/\bintegrity=/i.test(attrs)) continue;
      try {
        const u = new URL(src);
        if (u.hostname.toLowerCase() === ctx.scope.hostname) continue;
        if (DYNAMIC_THIRD_PARTY_HOSTS.test(u.hostname)) {
          dynamicMissingSri.push(u.hostname);
        } else {
          staticMissingSri.push({ host: u.hostname, src });
        }
      } catch {
        // ignore malformed URL
      }
    }

    if (staticMissingSri.length > 0) {
      const classification = strictCspMitigates ? CANONICAL_CLASSIFICATIONS.INFORMATIONAL : CANONICAL_CLASSIFICATIONS.POTENTIAL;
      out.push(makeCandidate({
        id: 'hx-sri-missing-static-cdn',
        moduleId: 'sensitive_exposure',
        titleEn: `Third-Party Static Script(s) Loaded Without SRI (${staticMissingSri.length})`,
        titleAr: `سكربتات خارجية ثابتة بدون فحص سلامة SRI (${staticMissingSri.length})`,
        severity: strictCspMitigates ? 'Informational' : 'Low',
        suggestedClassification: classification,
        indicatorOnly: true,
        url: ctx.scope.targetUrl,
        evidence: `External static script(s) without integrity attribute: ${staticMissingSri.map((s) => s.src).slice(0, 4).join(' | ')} | Compensating CSP script-src hardened: ${strictCspMitigates ? 'Yes' : 'No'}`,
        evidenceSource: 'Passive HTML External Script Analysis',
        detectionReason: 'Static external script lacks Subresource Integrity (SRI); evaluated alongside CSP compensating controls and never treated as Confirmed Vulnerability alone.',
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'CWE-353',
        cweName: 'Missing Support for Integrity Check (Subresource Integrity)',
        owaspId: 'A08:2021',
        cvssScore: strictCspMitigates ? 0.0 : 3.7,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:L/A:N',
        impactEn: 'If a third-party static CDN host is compromised, missing SRI prevents the browser from detecting tampered script content.',
        impactAr: 'في حال تعرض خادم CDN الخارجي للتلاعب، فإن غياب SRI يمنع المتصفح من كشف تعديل السكربت.',
        remediationEn: 'Add integrity="sha384-..." and crossorigin="anonymous" to versioned third-party CDN scripts, or self-host static libraries.',
        remediationAr: 'أضف سمة integrity="sha384-..." و crossorigin="anonymous" للمكتبات الخارجية الثابتة أو استضفها محلياً.',
        safeVerification: `Inspect <script src="..."> tags in ${ctx.scope.targetUrl} HTML.`
      }));
    } else if (dynamicMissingSri.length > 0) {
      out.push(makeCandidate({
        id: 'hx-sri-dynamic-vendor-info',
        moduleId: 'sensitive_exposure',
        titleEn: `Dynamic Third-Party Script Host(s) Without SRI (${[...new Set(dynamicMissingSri)].join(', ')})`,
        titleAr: `سكربتات مزوّد خارجي ديناميكية بدون SRI (${[...new Set(dynamicMissingSri)].join(', ')})`,
        severity: 'Informational',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
        url: ctx.scope.targetUrl,
        evidence: `Dynamic vendor hosts (SRI typically unsupported by upstream): ${[...new Set(dynamicMissingSri)].join(', ')}`,
        evidenceSource: 'Passive HTML External Script Analysis',
        detectionReason: 'Dynamic vendor scripts update frequently so SRI is generally not applicable; rely on strict CSP script-src allowlists.',
        requestEvidence,
        responseEvidence,
        collectedAt: ts,
        cweId: 'N/A',
        cweName: 'Dynamic Script SRI Context Note',
        owaspId: 'A08:2021',
        cvssScore: 0.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
        impactEn: 'Informational note: SRI is not practical for dynamically updated third-party loaders.',
        impactAr: 'ملاحظة معلوماتية: لا يُطبَّق SRI عادةً على سكربتات التتبع أو المزوّدين المتغيرة ديناميكياً.',
        remediationEn: 'Restrict external script origins via strict CSP script-src allowlists.',
        remediationAr: 'قيّد النطاقات الخارجية المسموحة عبر قائمة script-src في CSP.',
        safeVerification: `Inspect <script> tags and CSP on ${ctx.scope.targetUrl}.`
      }));
    }
  }

  const responses = ctx.surfaceOutput?.observedResponses || {};

  // Publicly accessible Swagger / OpenAPI spec
  for (const p of ['/api-docs', '/swagger.json', '/openapi.json']) {
    const r = responses[p];
    if (r?.ok && r.status === 200 && !r.gate?.soft404 && (/swagger|openapi|paths/i.test(r.body) || r.contentType.includes('json'))) {
      const pair = buildHttpEvidencePair(r);
      out.push(makeCandidate({
        id: `hx-public-openapi-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'sensitive_exposure',
        titleEn: `Public API Documentation / OpenAPI Spec Accessible (${p})`,
        titleAr: `وثائق واجهة API / OpenAPI متاحة للعامة (${p})`,
        severity: 'Low',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
        url: r.url,
        evidence: `GET ${r.url} → HTTP 200 (${r.contentType}, ${r.body.length} bytes); Swagger/OpenAPI markers verified in response.`,
        evidenceSource: 'Authorized Surface Mapping',
        detectionReason: 'Unauthenticated GET returned valid Swagger/OpenAPI specification markers (verified non-Soft-404).',
        ...pair,
        collectedAt: r.observedAt || ts,
        cweId: 'CWE-200',
        cweName: 'Exposure of API Schema / Internal Endpoint Metadata',
        owaspId: 'A05:2021',
        cvssScore: 3.7,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N',
        impactEn: 'Exposing full API schemas in production reveals internal routes and parameter contracts to unauthenticated users.',
        impactAr: 'إتاحة وثائق Swagger/OpenAPI للعامة في الإنتاج تكشف كامل مسارات الـ API وبنيتها.',
        remediationEn: 'Restrict Swagger/OpenAPI endpoints to authenticated developers or disable them in production.',
        remediationAr: 'قيّد الوصول إلى /api-docs و /swagger.json للمطورين المصرح لهم أو عطّلها في الإنتاج.',
        safeVerification: `curl -sI ${r.url}`
      }));
    }
  }

  // Public directory index listing (/ftp — index only, NEVER downloads files!)
  const ftpRes = responses['/ftp'];
  if (ftpRes?.ok && ftpRes.status === 200 && !ftpRes.gate?.soft404 && /index of|listing directory|ftp/i.test(ftpRes.body)) {
    const pair = buildHttpEvidencePair(ftpRes);
    out.push(makeCandidate({
      id: 'hx-public-directory-listing-ftp',
      moduleId: 'sensitive_exposure',
      titleEn: 'Public Directory Listing Accessible (/ftp)',
      titleAr: 'فهرسة ملفات عامة مكشوفة (/ftp)',
      severity: 'Medium',
      suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
      url: ftpRes.url,
      evidence: `GET ${ftpRes.url} → HTTP 200 (${ftpRes.contentType}); directory listing index observed. No files were downloaded.`,
      evidenceSource: 'Authorized Surface Mapping (Index Only)',
      detectionReason: 'Verified directory auto-index listing on public /ftp path (non-Soft-404).',
      ...pair,
      collectedAt: ftpRes.observedAt || ts,
      cweId: 'CWE-548',
      cweName: 'Exposure of Information Through Directory Listing',
      owaspId: 'A05:2021',
      cvssScore: 5.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
      impactEn: 'Public directory listings expose file names and operational artifacts that may assist reconnaissance.',
      impactAr: 'تفعيل فهرسة المجلدات للعامة يكشف أسماء الملفات الداخلية ويسهّل الاستطلاع.',
      remediationEn: 'Disable directory auto-indexing on public web routes and restrict internal artifact folders.',
      remediationAr: 'عطّل فهرسة المجلدات التلقائية (autoindex off) وقيّد الوصول للمجلدات الداخلية.',
      safeVerification: `curl -sI ${ftpRes.url}`
    }));
  }

  // HEAD-only config/backup check -> Inconclusive (body intentionally NOT downloaded!)
  for (const [p, label] of [['/.env', 'Configuration File Indicator (/.env)'], ['/backup.zip', 'Backup Archive Indicator (/backup.zip)']]) {
    const r = responses[p];
    if (r?.ok && r.status === 200 && !r.gate?.soft404) {
      const pair = buildHttpEvidencePair(r);
      out.push(makeCandidate({
        id: `hx-head-indicator-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'sensitive_exposure',
        titleEn: `${label} Returned HTTP 200 on HEAD Check (Inconclusive — Body Not Downloaded)`,
        titleAr: `مؤشر وجود ملف حساس (${p}) بحالة HTTP 200 (غير حاسم — لم يُنزَّل المحتوى)`,
        severity: 'Medium',
        suggestedClassification: CANONICAL_CLASSIFICATIONS.INCONCLUSIVE,
        inconclusiveReason: 'HEAD-only check returned HTTP 200; per non-destructive policy file body was not downloaded to confirm sensitive contents.',
        url: r.url,
        evidence: `HEAD ${r.url} returned HTTP 200 (Content-Type: ${r.contentType || 'unknown'}, Content-Length: ${r.contentLength}). File body was intentionally NOT downloaded.`,
        evidenceSource: 'Non-Destructive HEAD Metadata Check',
        detectionReason: 'HEAD request returned 200 on a sensitive filename; requires authorized owner verification.',
        ...pair,
        collectedAt: r.observedAt || ts,
        cweId: 'CWE-538',
        cweName: 'Insertion of Sensitive Information into Externally-Accessible File or Directory',
        owaspId: 'A05:2021',
        cvssScore: 0.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:N/I:N/A:N',
        impactEn: 'Requires immediate owner verification; HTTP 200 on HEAD does not prove secret content exposure.',
        impactAr: 'تتطلب مراجعة فورية من مالك النظام؛ حالة 200 وحدها لا تثبت محتوى الملف.',
        remediationEn: 'Block public web server access to dotfiles (.env) and backup archives outside the webroot.',
        remediationAr: 'امنع وصول الخادم العام لملفات الإعدادات والنسخ الاحتياطية وانقلها خارج مجلد النشر العام.',
        safeVerification: `curl -sI ${r.url}`
      }));
    }
  }

  return out;
}

// 12. DNS & Email Authenticity Integration Module
async function checkDnsEmailAuthenticity(ctx) {
  if (ctx.scope.isLocalLab || !ctx.dnsOutput?.dnsEmailAudit) return [];
  const evalRes = evaluateDnsEmailPosture(ctx.dnsOutput.dnsEmailAudit, ctx.scope.hostname);
  const ts = ctx.dnsOutput.dnsEmailAudit.checkedAt || new Date().toISOString();
  const mapped = [];

  for (const item of [...evalRes.findings, ...evalRes.observations]) {
    mapped.push(makeCandidate({
      id: `hx-${item.id}`,
      moduleId: 'dns_email_authenticity',
      titleEn: item.title?.en || item.id,
      titleAr: item.title?.ar || item.title?.en || item.id,
      severity: item.severity || 'Informational',
      suggestedClassification: item.confidence === 'Confirmed'
        ? CANONICAL_CLASSIFICATIONS.CONFIRMED
        : item.confidence === 'Potential'
          ? CANONICAL_CLASSIFICATIONS.POTENTIAL
          : CANONICAL_CLASSIFICATIONS.INFORMATIONAL,
      url: item.affectedUrl || ctx.scope.hostname,
      evidence: item.evidence,
      evidenceSource: ctx.dnsOutput.dnsEmailAudit.dataSource?.resolver || 'Node.js DNS Resolver',
      detectionReason: item.impactEn || 'Independent DNS TXT/MX/DMARC/DKIM verification.',
      collectedAt: ts,
      cweId: item.cweId || 'CWE-345',
      cweName: item.cweName || 'Insufficient Verification of Data Authenticity',
      owaspId: item.owaspId || 'A05:2021',
      cvssScore: item.cvssScore !== undefined ? Number(item.cvssScore) : 0.0,
      cvssVector: item.cvssVector || 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      impactEn: item.impactEn || item.remediation?.en || 'Informational DNS posture observation.',
      impactAr: item.impactAr || item.remediation?.ar || 'ملاحظة معلوماتية لإعدادات DNS.',
      remediationEn: item.remediation?.en || 'Advisory only — do not modify DNS on third-party domains.',
      remediationAr: item.remediation?.ar || 'ملاحظة استشارية فقط — لا تعدّل DNS لنطاق لا تملكه.',
      safeVerification: item.safeVerification || `dig +short TXT ${ctx.scope.hostname} && dig +short MX ${ctx.scope.hostname}`
    }));
  }

  return mapped;
}

export const SECURITY_MODULES = [
  { id: 'http_headers', name: 'HTTP Security Headers & HSTS Validation', run: checkHttpHeaders },
  { id: 'cookie_security', name: 'Functional Cookie Classification & Security', run: checkCookieSecurity },
  { id: 'csp_analysis', name: 'CSP Script-Level Analysis', run: checkCspAnalysis },
  { id: 'cors_config', name: 'CORS Strict Origin-Reflection Validation', run: checkCorsConfiguration },
  { id: 'tls_ssl', name: 'TLS / SSL Certificate & Protocol Analysis', run: checkTlsSsl },
  { id: 'xss_indicators', name: 'Passive Reflected XSS Indicators', run: checkXssIndicators },
  { id: 'sqli_indicators', name: 'Passive DB Error / SQLi Indicators', run: checkSqliIndicators },
  { id: 'open_redirect', name: 'Passive Open Redirect & Location Analysis', run: checkOpenRedirect },
  { id: 'auth_security', name: 'Authentication Surface Security', run: checkAuthenticationSecurity },
  { id: 'authz_checks', name: 'Passive Authorization Boundary & Soft-404 Checks', run: checkAuthorizationBoundaries },
  { id: 'sensitive_exposure', name: 'Sensitive Exposure & Contextual SRI Validation', run: checkSensitiveExposure },
  { id: 'dns_email_authenticity', name: 'Independent DNS & Email Authenticity', run: checkDnsEmailAuthenticity }
];

export async function runStage6SecurityChecks(ctx) {
  const startedAt = new Date().toISOString();
  const moduleResults = [];
  const rawCandidates = [];

  for (const mod of SECURITY_MODULES) {
    const mStart = Date.now();
    try {
      const items = await mod.run(ctx);
      moduleResults.push({
        id: mod.id,
        name: mod.name,
        status: 'completed',
        candidatesCount: items.length,
        durationMs: Date.now() - mStart
      });
      rawCandidates.push(...items);
    } catch (err) {
      moduleResults.push({
        id: mod.id,
        name: mod.name,
        status: 'failed',
        error: err.message,
        candidatesCount: 0,
        durationMs: Date.now() - mStart
      });
    }
  }

  return {
    startedAt,
    completedAt: new Date().toISOString(),
    modulesExecuted: moduleResults.length,
    moduleResults,
    tlsInfo: ctx.tlsInfo || null,
    rawCandidates
  };
}
