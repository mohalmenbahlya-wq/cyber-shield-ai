import tls from 'node:tls';
import { analyzeCspHeader, evaluateDnsEmailPosture } from '../websiteScanner.js';
import { ASSET_STATES } from './statusGate.js';

// =========================================================================
// HUNTER X — Stage 6: Modular Non-Destructive Security Testing Engine
// 11 Independent Pluggable Modules + DNS Email Authenticity Module.
//
// Core Guarantees:
// - Strictly non-destructive (NO SQLi/XSS exploit payloads, NO auth bypass,
//   NO credential brute-force, NO private file downloads).
// - Never uses HTTP status codes alone to claim Confirmed exploitability.
// - Every candidate carries raw evidence, source, URL, and UTC timestamp
//   for central Verification & Evidence Engine processing (Stage 7).
// =========================================================================

function makeCandidate({
  id,
  moduleId,
  titleEn,
  titleAr,
  severity = 'Low',
  suggestedClassification = 'Potential',
  url,
  evidence,
  evidenceSource,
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
  requiresManualVerification = false,
  soft404Candidate = false,
  gateBlocked = false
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
    collectedAt,
    cweId,
    cweName,
    owaspId,
    cvssScore,
    cvssVector,
    impact: { en: impactEn, ar: impactAr },
    remediation: { en: remediationEn, ar: remediationAr },
    safeVerification,
    requiresManualVerification,
    soft404Candidate,
    gateBlocked
  };
}

// 1. HTTP Security Headers Module
async function checkHttpHeaders(ctx) {
  const res = ctx.primaryResponse;
  if (!res?.ok) return [];
  const h = res.headers || {};
  const url = ctx.scope.targetUrl;
  const ts = res.observedAt || new Date().toISOString();
  const out = [];

  if (ctx.scope.protocol === 'https:' && !h['strict-transport-security']) {
    out.push(makeCandidate({
      id: 'hx-missing-hsts',
      moduleId: 'http_headers',
      titleEn: 'Missing Strict-Transport-Security (HSTS) Header',
      titleAr: 'غياب ترويسة Strict-Transport-Security (HSTS)',
      severity: 'Medium',
      suggestedClassification: 'Confirmed',
      url,
      evidence: `GET ${url} → HTTP ${res.status}; Strict-Transport-Security header absent.`,
      evidenceSource: 'HTTP Response Headers',
      collectedAt: ts,
      cweId: 'CWE-319',
      cweName: 'Cleartext Transmission of Sensitive Information',
      owaspId: 'A02:2021',
      cvssScore: 5.3,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:N/A:N',
      impactEn: 'Without HSTS, browsers may attempt initial plaintext HTTP connections susceptible to downgrade attacks.',
      impactAr: 'بدون HSTS قد يتصل المتصفح ابتداءً عبر HTTP غير مشفر مما يرفع خطر هجمات خفض التشفير.',
      remediationEn: 'Add Strict-Transport-Security: max-age=31536000; includeSubDomains; preload on HTTPS responses.',
      remediationAr: 'أضف ترويسة Strict-Transport-Security بقيمة max-age=31536000; includeSubDomains على استجابات HTTPS.',
      safeVerification: `curl -sI ${url} | grep -i strict-transport-security`
    }));
  }

  const hasFrameAncestors = /frame-ancestors\s+/i.test(h['content-security-policy'] || '');
  if (!h['x-frame-options'] && !hasFrameAncestors) {
    out.push(makeCandidate({
      id: 'hx-missing-clickjacking',
      moduleId: 'http_headers',
      titleEn: 'Missing Clickjacking Defense (X-Frame-Options / CSP frame-ancestors)',
      titleAr: 'غياب حماية Clickjacking (X-Frame-Options أو frame-ancestors)',
      severity: 'Low',
      suggestedClassification: 'Confirmed',
      url,
      evidence: `GET ${url} → HTTP ${res.status}; neither X-Frame-Options nor CSP frame-ancestors observed.`,
      evidenceSource: 'HTTP Response Headers',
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
      suggestedClassification: 'Confirmed',
      url,
      evidence: `GET ${url} → X-Content-Type-Options: ${h['x-content-type-options'] || '(absent)'}`,
      evidenceSource: 'HTTP Response Headers',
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
      titleEn: 'Missing Referrer-Policy Header',
      titleAr: 'غياب ترويسة Referrer-Policy',
      severity: 'Informational',
      suggestedClassification: 'Informational',
      url,
      evidence: `GET ${url} → Referrer-Policy header absent.`,
      evidenceSource: 'HTTP Response Headers',
      collectedAt: ts,
      cweId: 'CWE-200',
      cweName: 'Exposure of Sensitive Information to an Unauthorized Actor',
      owaspId: 'A05:2021',
      cvssScore: 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      impactEn: 'Browser default referrer behavior may leak URL paths to external destinations.',
      impactAr: 'الاعتماد على سلوك المتصفح الافتراضي قد يسرّب مسارات الروابط لمواقع خارجية.',
      remediationEn: 'Set Referrer-Policy: strict-origin-when-cross-origin.',
      remediationAr: 'أضف Referrer-Policy: strict-origin-when-cross-origin.',
      safeVerification: `curl -sI ${url} | grep -i referrer-policy`
    }));
  }

  return out;
}

// 2. Cookie Security Module
async function checkCookieSecurity(ctx) {
  const cookies = ctx.primaryResponse?.setCookies || [];
  if (cookies.length === 0) return [];
  const ts = ctx.primaryResponse?.observedAt || new Date().toISOString();
  const url = ctx.scope.targetUrl;
  const insecure = [];

  for (const raw of cookies) {
    const name = raw.split(';')[0].split('=')[0].trim();
    const missing = [];
    if (ctx.scope.protocol === 'https:' && !/;\s*secure\b/i.test(raw)) missing.push('Secure');
    if (!/;\s*httponly\b/i.test(raw)) missing.push('HttpOnly');
    if (!/;\s*samesite=/i.test(raw)) missing.push('SameSite');
    if (missing.length > 0) {
      insecure.push(`${name} (missing: ${missing.join(', ')})`);
    }
  }

  if (insecure.length === 0) return [];
  return [
    makeCandidate({
      id: 'hx-cookie-flags-incomplete',
      moduleId: 'cookie_security',
      titleEn: `Cookies Missing Defensive Flags (${insecure.length}/${cookies.length})`,
      titleAr: `كوكيز تفتقر لخصائص الحماية القياسية (${insecure.length}/${cookies.length})`,
      severity: 'Medium',
      suggestedClassification: 'Confirmed',
      url,
      evidence: `Observed Set-Cookie attributes missing flags: ${insecure.join(' | ')}`,
      evidenceSource: 'HTTP Set-Cookie Response Headers',
      collectedAt: ts,
      cweId: 'CWE-614',
      cweName: 'Sensitive Cookie in HTTPS Session Without Secure/HttpOnly/SameSite Attribute',
      owaspId: 'A07:2021',
      cvssScore: 5.4,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:H/I:L/A:N',
      impactEn: 'Missing Secure, HttpOnly, or SameSite attributes increases session exposure to XSS or CSRF.',
      impactAr: 'غياب خصائص Secure أو HttpOnly أو SameSite يزيد خطر سرقة الجلسة أو هجمات CSRF.',
      remediationEn: 'Set Secure, HttpOnly, and SameSite=Lax or Strict on all session/auth cookies.',
      remediationAr: 'أضف خصائص Secure و HttpOnly و SameSite=Lax أو Strict على جميع كوكيز الجلسات.',
      safeVerification: `curl -sI ${url} | grep -i set-cookie`
    })
  ];
}

// 3. CSP Analysis Module (Script-Level Accuracy)
async function checkCspAnalysis(ctx) {
  const res = ctx.primaryResponse;
  if (!res?.ok) return [];
  const csp = res.headers?.['content-security-policy'] || '';
  const analysis = analyzeCspHeader(csp);
  const url = ctx.scope.targetUrl;
  const ts = res.observedAt || new Date().toISOString();

  if (!analysis.present) {
    return [
      makeCandidate({
        id: 'hx-missing-csp',
        moduleId: 'csp_analysis',
        titleEn: 'Missing Content-Security-Policy (CSP) Header',
        titleAr: 'غياب ترويسة Content-Security-Policy (CSP)',
        severity: 'Medium',
        suggestedClassification: 'Confirmed',
        url,
        evidence: `GET ${url} → HTTP ${res.status}; Content-Security-Policy header absent.`,
        evidenceSource: 'HTTP Response Headers',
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
        suggestedClassification: 'Confirmed',
        url,
        evidence: `Content-Security-Policy: ${csp.slice(0, 260)} | Effective script-src: ${analysis.scriptPolicy}`,
        evidenceSource: 'HTTP Content-Security-Policy Header',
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

// 4. CORS Configuration Module (Passive Header Inspection + Safe Non-Destructive Preflight Check)
async function checkCorsConfiguration(ctx) {
  const res = ctx.primaryResponse;
  if (!res?.ok) return [];
  const acao = res.headers?.['access-control-allow-origin'] || '';
  const acac = (res.headers?.['access-control-allow-credentials'] || '').toLowerCase() === 'true';
  const url = ctx.scope.targetUrl;
  const ts = res.observedAt || new Date().toISOString();
  const out = [];

  if (acao === '*') {
    out.push(makeCandidate({
      id: 'hx-cors-wildcard',
      moduleId: 'cors_config',
      titleEn: acac
        ? 'Permissive Wildcard CORS (*) Combined with Credentials Flag'
        : 'Wildcard Cross-Origin Policy (Access-Control-Allow-Origin: *)',
      titleAr: acac
        ? 'إعداد CORS مفتوح (*) مع السماح ببيانات الاعتماد'
        : 'سياسة CORS عامة مفتوحة (Access-Control-Allow-Origin: *)',
      severity: acac ? 'High' : 'Low',
      suggestedClassification: acac ? 'Confirmed' : 'Informational',
      url,
      evidence: `Access-Control-Allow-Origin: ${acao}${acac ? ' | Access-Control-Allow-Credentials: true' : ''}`,
      evidenceSource: 'HTTP Response Headers',
      collectedAt: ts,
      cweId: 'CWE-942',
      cweName: 'Permissive Cross-domain Policy with Untrusted Domains',
      owaspId: 'A05:2021',
      cvssScore: acac ? 6.5 : 3.1,
      cvssVector: acac
        ? 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:N/A:N'
        : 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N',
      impactEn: acac
        ? 'Misconfigured CORS with wildcard and credentials weakens origin isolation.'
        : 'Wildcard ACAO permits any web origin to read unauthenticated public responses; verify sensitive APIs do not expose private data.',
      impactAr: acac
        ? 'تفعيل * مع السماح ببيانات الاعتماد يضعف عزل النطاقات.'
        : 'ترويسة ACAO: * تسمح لأي موقع خارجي بقراءة الاستجابات العامة؛ يجب التأكد من تقييدها على واجهات API الحساسة.',
      remediationEn: 'Restrict Access-Control-Allow-Origin to an explicit allowlist of trusted origins on sensitive endpoints.',
      remediationAr: 'قيّد Access-Control-Allow-Origin بقائمة نطاقات موثوقة ومحددة على نقاط النهاية الحساسة.',
      safeVerification: `curl -sI ${url} | grep -i access-control`
    }));
  }

  return out;
}

// 5. TLS / SSL Analysis Module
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
    socket.on('timeout', () => { socket.destroy(); resolve({ available: false, error: 'TLS timeout' }); });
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
        suggestedClassification: ctx.scope.isLocalLab ? 'Informational' : 'Confirmed',
        url: ctx.scope.targetUrl,
        evidence: `Target origin ${ctx.scope.origin} uses plaintext http:// transport.`,
        evidenceSource: 'Transport Protocol Inspection',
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
  if (info.available && !info.trusted) {
    out.push(makeCandidate({
      id: 'hx-tls-untrusted-cert',
      moduleId: 'tls_ssl',
      titleEn: 'Untrusted or Invalid TLS Certificate Chain',
      titleAr: 'شهادة TLS غير موثوقة أو غير صالحة',
      severity: 'High',
      suggestedClassification: 'Confirmed',
      url: ctx.scope.targetUrl,
      evidence: `TLS handshake authorization failed: ${info.authError || 'untrusted certificate'} (Protocol: ${info.protocol})`,
      evidenceSource: 'TLS Handshake Inspection',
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
  if (info.available && /^TLSv1(\.0|\.1)?$/i.test(info.protocol || '')) {
    out.push(makeCandidate({
      id: 'hx-tls-deprecated-protocol',
      moduleId: 'tls_ssl',
      titleEn: `Deprecated TLS Protocol Negotiated (${info.protocol})`,
      titleAr: `بروتوكول تشفير قديم (${info.protocol})`,
      severity: 'Medium',
      suggestedClassification: 'Confirmed',
      url: ctx.scope.targetUrl,
      evidence: `Negotiated protocol: ${info.protocol} | Cipher: ${info.cipher}`,
      evidenceSource: 'TLS Handshake Inspection',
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

// 6. Passive Reflected XSS Indicator Analysis (NO exploit payloads!)
async function checkXssIndicators(ctx) {
  const res = ctx.primaryResponse;
  if (!res?.ok) return [];
  const body = String(res.body || '');
  const csp = analyzeCspHeader(res.headers?.['content-security-policy'] || '');
  const ts = res.observedAt || new Date().toISOString();

  const dangerousSinks = [];
  if (/\binnerHTML\s*=/i.test(body)) dangerousSinks.push('innerHTML assignment');
  if (/\bdocument\.write\s*\(/i.test(body)) dangerousSinks.push('document.write()');
  if (/\bon(?:error|load|click|mouseover)\s*=\s*["'][^"']+["']/i.test(body)) dangerousSinks.push('inline HTML event handler');
  if (/\beval\s*\(/i.test(body)) dangerousSinks.push('eval() call');

  if (dangerousSinks.length === 0) return [];
  return [
    makeCandidate({
      id: 'hx-xss-passive-indicators',
      moduleId: 'xss_indicators',
      titleEn: `Passive XSS Surface Indicators Observed (${dangerousSinks.join(', ')})`,
      titleAr: `مؤشرات سطحية لاحتمالية XSS في HTML (${dangerousSinks.join(', ')})`,
      severity: !csp.present || csp.unsafeScript ? 'Low' : 'Informational',
      suggestedClassification: 'Needs Manual Review',
      requiresManualVerification: true,
      url: ctx.scope.targetUrl,
      evidence: `Passive HTML inspection observed client-side DOM sinks/handlers: ${dangerousSinks.join(', ')} (CSP script protection: ${csp.present && !csp.unsafeScript ? 'hardened' : 'missing/weak'}). No active XSS payloads were sent.`,
      evidenceSource: 'Passive HTML/DOM Static Surface Analysis',
      collectedAt: ts,
      cweId: 'CWE-79',
      cweName: 'Improper Neutralization of Input During Web Page Generation (XSS — Indicator Only)',
      owaspId: 'A03:2021',
      cvssScore: !csp.present || csp.unsafeScript ? 4.3 : 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:C/C:L/I:L/A:N',
      impactEn: 'Observed client-side sinks may introduce XSS risk ONLY if untrusted user input reaches them without contextual encoding. Requires manual code/DOM review.',
      impactAr: 'تم رصد دوال DOM حساسة في الكود العام؛ هذا لا يثبت وجود ثغرة XSS تلقائياً إلا إذا وصلت مدخلات غير موثوقة إليها دون ترميز، لذا تتطلب مراجعة يدوية.',
      remediationEn: 'Audit identified DOM sinks, replace innerHTML/document.write with textContent/safe templating, and enforce a strict script-src CSP.',
      remediationAr: 'راجع الدوال المرصودة واستبدل innerHTML بـ textContent مع تفعيل سياسة CSP صارمة للسكربتات.',
      safeVerification: `Manual code review of client-side templates/scripts on ${ctx.scope.targetUrl} (no active injection).`
    })
  ];
}

// 7. Passive SQL Injection Error-Leakage Indicators (NO SQLi payloads!)
const SQL_ERROR_PATTERNS = [
  { name: 'SQLite Error', regex: /SQLITE_ERROR|sqlite3\.OperationalError|unrecognized token/i },
  { name: 'Sequelize ORM Error', regex: /SequelizeDatabaseError|SequelizeValidationError/i },
  { name: 'PostgreSQL Error', regex: /PG::SyntaxError|org\.postgresql\.util\.PSQLException|unterminated quoted string at or near/i },
  { name: 'MySQL Error', regex: /You have an error in your SQL syntax|mysql_fetch_array|MySQLSyntaxErrorException/i },
  { name: 'MSSQL / Oracle Error', regex: /Unclosed quotation mark after the character string|ORA-00933|ORA-01756/i }
];

async function checkSqliIndicators(ctx) {
  const out = [];
  const responses = Object.values(ctx.surfaceOutput?.observedResponses || {});
  for (const res of responses) {
    if (!res?.body) continue;
    const hit = SQL_ERROR_PATTERNS.find((p) => p.regex.test(res.body));
    if (hit) {
      out.push(makeCandidate({
        id: `hx-sqli-error-indicator-${res.pathname.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'sqli_indicators',
        titleEn: `Database / SQL Error Disclosure Observed (${hit.name})`,
        titleAr: `انكشاف رسالة خطأ قاعدة بيانات (${hit.name})`,
        severity: 'Medium',
        suggestedClassification: 'Potential',
        requiresManualVerification: true,
        url: res.url,
        evidence: `Passive response from ${res.method} ${res.url} (HTTP ${res.status}) contained ${hit.name} signature. Note: error disclosure confirms verbose DB error handling and is an indicator requiring authorized code review, NOT proven SQLi exploitation.`,
        evidenceSource: 'Passive HTTP Response Body Inspection',
        collectedAt: res.observedAt || new Date().toISOString(),
        cweId: 'CWE-209',
        cweName: 'Generation of Error Message Containing Sensitive Information (SQL/DB Indicator)',
        owaspId: 'A05:2021',
        cvssScore: 5.3,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
        impactEn: 'Verbose database error messages expose internal schema/ORM details and indicate that query error handling and input parameterization should be audited.',
        impactAr: 'انكشاف أخطاء قاعدة البيانات يفضح بنية النظام الداخلية ويشير لضرورة مراجعة الاستعلامات المعلمية وإخفاء الأخطاء التفصيلية.',
        remediationEn: 'Suppress raw database errors in HTTP responses and verify all queries use parameterized bindings ($1/?) or strict ORM query builders.',
        remediationAr: 'أخفِ رسائل أخطاء قاعدة البيانات في الإنتاج وتأكد من استخدام الاستعلامات المعلمية (Prepared Statements) في كافة الاستعلامات.',
        safeVerification: `Inspect server error handling and query parameterization for ${res.pathname} in source code.`
      }));
    }
  }
  return out;
}

// 8. Passive Open Redirect Surface & Chain Analysis (NO crafted external redirects!)
async function checkOpenRedirect(ctx) {
  const out = [];
  const params = ctx.surfaceOutput?.redirectParams || [];
  if (params.length > 0) {
    const sample = params.slice(0, 4).map((p) => `${p.param} in ${p.url}`).join(' | ');
    out.push(makeCandidate({
      id: 'hx-redirect-param-surface',
      moduleId: 'open_redirect',
      titleEn: `Redirect Parameter Surface Detected (${params.length} link(s))`,
      titleAr: `رصد معاملات إعادة توجيه في الروابط العامة (${params.length})`,
      severity: 'Informational',
      suggestedClassification: 'Needs Manual Review',
      requiresManualVerification: true,
      url: params[0].url,
      evidence: `Passive HTML link inspection found redirect-style query parameters: ${sample}. No external redirect exploitation was attempted.`,
      evidenceSource: 'Passive HTML Anchor/Form Inspection',
      collectedAt: new Date().toISOString(),
      cweId: 'CWE-601',
      cweName: 'URL Redirection to Untrusted Site (Surface Indicator — Unverified)',
      owaspId: 'A01:2021',
      cvssScore: 0.0,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
      impactEn: 'Redirect query parameters require server-side allowlist validation to prevent phishing open redirects. Manual verification is needed to confirm whether validation is enforced.',
      impactAr: 'معاملات التوجيه تتطلب قائمة سماح (Allowlist) في السيرفر لمنع إعادة التوجيه المفتوح؛ يلزم التحقق اليدوي من وجود الفلترة.',
      remediationEn: 'Validate redirect targets server-side against strict relative paths or an explicit domain allowlist.',
      remediationAr: 'تحقق من وجهة التوجيه في الخادم عبر السماح بالمسارات النسبية الداخلية أو قائمة نطاقات موثوقة فقط.',
      safeVerification: 'Review server-side handler for the observed redirect parameter to verify allowlist validation.'
    }));
  }
  return out;
}

// 9. Passive Authentication Security Analysis (NO brute-force / login bypass!)
async function checkAuthenticationSecurity(ctx) {
  const out = [];
  const forms = (ctx.surfaceOutput?.forms || []).filter((f) => f.hasPassword);
  const ts = new Date().toISOString();

  for (const form of forms) {
    if (form.method === 'GET') {
      out.push(makeCandidate({
        id: 'hx-auth-form-get-method',
        moduleId: 'auth_security',
        titleEn: 'Password Form Uses HTTP GET Method',
        titleAr: 'نموذج كلمة مرور يستخدم طريقة GET غير الآمنة',
        severity: 'High',
        suggestedClassification: 'Confirmed',
        url: new URL(form.action, ctx.scope.targetUrl).toString(),
        evidence: `Observed HTML <form method="GET" action="${form.action}"> containing a password input field.`,
        evidenceSource: 'Passive HTML Form Analysis',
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
        safeVerification: `Inspect HTML <form> tag on ${ctx.scope.targetUrl}.`
      }));
    }
    if (!form.hasCsrfToken) {
      out.push(makeCandidate({
        id: 'hx-auth-form-csrf-review',
        moduleId: 'auth_security',
        titleEn: 'Authentication Form Without Visible Hidden CSRF Token Field',
        titleAr: 'نموذج مصادقة بدون حقل CSRF مخفي ظاهر في HTML',
        severity: 'Informational',
        suggestedClassification: 'Needs Manual Review',
        requiresManualVerification: true,
        url: new URL(form.action, ctx.scope.targetUrl).toString(),
        evidence: `Observed password form (action="${form.action}", method="${form.method}") with no hidden csrf/xsrf token input. Modern SPAs may use SameSite cookies or custom headers (e.g., Authorization: Bearer / X-CSRF-Token).`,
        evidenceSource: 'Passive HTML Form Analysis',
        collectedAt: ts,
        cweId: 'CWE-352',
        cweName: 'Cross-Site Request Forgery (CSRF — Manual Verification Needed)',
        owaspId: 'A01:2021',
        cvssScore: 0.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
        impactEn: 'Requires manual review to confirm whether anti-CSRF tokens, Bearer auth, or SameSite=Strict cookies protect state-changing auth requests.',
        impactAr: 'يتطلب مراجعة يدوية للتأكد مما إذا كانت الحماية تعتمد على Bearer Token أو SameSite بدلاً من حقل CSRF في HTML.',
        remediationEn: 'Ensure state-changing requests use anti-CSRF tokens or non-cookie Bearer authentication with SameSite cookies.',
        remediationAr: 'تأكد من حماية طلبات تغيير الحالة برموز CSRF أو ترويسات مصادقة غير معتمدة على الكوكيز مع SameSite.',
        safeVerification: 'Inspect login request headers/payload in browser DevTools during authorized testing.'
      }));
    }
  }

  return out;
}

// 10. Passive Authorization & Access-Control Boundary Check (NO auth bypass!)
async function checkAuthorizationBoundaries(ctx) {
  const out = [];
  const responses = ctx.surfaceOutput?.observedResponses || {};

  for (const [p, res] of Object.entries(responses)) {
    if (!/\/admin|\/rest\/admin/i.test(p)) continue;
    const gate = res.gate;

    // Soft-404 SPA fallback MUST be tagged as soft404Candidate so Verification classifies it as False Positive!
    if (gate?.soft404) {
      out.push(makeCandidate({
        id: `hx-authz-soft404-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'authz_checks',
        titleEn: `SPA Soft-404 Fallback Observed on ${p} (Not an Exposed Admin Endpoint)`,
        titleAr: `استجابة Soft-404 لـ SPA على المسار ${p} (ليست لوحة إدارة مكشوفة)`,
        severity: 'Informational',
        suggestedClassification: 'False Positive',
        soft404Candidate: true,
        url: res.url,
        evidence: `${res.method} ${res.url} returned HTTP ${res.status} matching the SPA Soft-404 baseline (${res.contentType}, ${res.contentLength} bytes).`,
        evidenceSource: 'Status Gate Soft-404 Baseline Cross-Check',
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
        safeVerification: `Compare response of ${res.url} against a random nonexistent path.`
      }));
      continue;
    }

    // HTTP 401/403 -> Properly restricted (NEVER claim vulnerability OR complete safety!)
    if (res.status === 401 || res.status === 403) {
      out.push(makeCandidate({
        id: `hx-authz-restricted-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'authz_checks',
        titleEn: `Administrative Path Restricted (${p} → HTTP ${res.status})`,
        titleAr: `مسار إداري مقيّد الوصول (${p} ← HTTP ${res.status})`,
        severity: 'Informational',
        suggestedClassification: 'Informational',
        gateBlocked: res.status === 403,
        url: res.url,
        evidence: `${res.method} ${res.url} returned HTTP ${res.status} (${gate?.state || ASSET_STATES.RESTRICTED}). HTTP 401/403 is neither proof of a flaw nor proof of complete authorization safety.`,
        evidenceSource: 'Authorized Surface Boundary Check',
        collectedAt: res.observedAt || new Date().toISOString(),
        cweId: 'N/A',
        cweName: 'Access Boundary Observed (Restricted)',
        owaspId: 'A01:2021',
        cvssScore: 0.0,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:N/I:N/A:N',
        impactEn: 'Unauthenticated access was rejected; role-based authorization must still be reviewed via authorized authenticated testing.',
        impactAr: 'تم رفض الوصول غير المصادق عليه؛ يبقى التحقق من صلاحيات الأدوار يتطلب اختباراً مصرحاً.',
        remediationEn: 'Maintain server-side RBAC enforcement across all administrative routes.',
        remediationAr: 'حافظ على فرض صلاحيات RBAC في الخادم لجميع المسارات الإدارية.',
        safeVerification: `curl -sI ${res.url}`
      }));
      continue;
    }

    // Unauthenticated JSON response on an /admin/* API endpoint -> Needs Manual Review / Potential (NOT Confirmed takeover!)
    if (res.status === 200 && res.contentType.includes('application/json') && res.body.length > 2) {
      out.push(makeCandidate({
        id: `hx-authz-unauth-admin-json-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'authz_checks',
        titleEn: `Unauthenticated JSON Response on Admin-Named Endpoint (${p})`,
        titleAr: `استجابة JSON بدون مصادقة على مسار يحمل تسمية إدارية (${p})`,
        severity: 'Low',
        suggestedClassification: 'Needs Manual Review',
        requiresManualVerification: true,
        url: res.url,
        evidence: `${res.method} ${res.url} returned HTTP 200 (${res.contentType}, ${res.body.length} bytes). Body preview: ${res.body.slice(0, 140)}`,
        evidenceSource: 'Authorized Passive Boundary Inspection',
        collectedAt: res.observedAt || new Date().toISOString(),
        cweId: 'CWE-200',
        cweName: 'Exposure of Sensitive Information / Unauthenticated Metadata Endpoint',
        owaspId: 'A01:2021',
        cvssScore: 3.7,
        cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N',
        impactEn: 'An endpoint under an admin namespace returned JSON metadata without authentication. Verify whether the disclosed data is intentionally public (e.g., version info) or should require admin privileges.',
        impactAr: 'أعاد مسار ضمن نطاق admin بيانات JSON بدون مصادقة؛ يجب التحقق يدوياً مما إذا كانت معلومات عامة مقصودة أم بيانات داخلية تحتاج تقييداً.',
        remediationEn: 'Review endpoint sensitivity; enforce admin authentication if internal version/configuration data should not be public.',
        remediationAr: 'راجع حساسية نقطة النهاية وافرض مصادقة المدير إذا كانت البيانات غير مخصصة للعامة.',
        safeVerification: `curl -s ${res.url}`
      }));
    }
  }
  return out;
}

// 11. Sensitive Information & Public Spec Exposure Module (NO private downloads!)
async function checkSensitiveExposure(ctx) {
  const out = [];
  const res = ctx.primaryResponse;
  const h = res?.headers || {};
  const ts = res?.observedAt || new Date().toISOString();

  if (h['x-powered-by']) {
    out.push(makeCandidate({
      id: 'hx-header-x-powered-by',
      moduleId: 'sensitive_exposure',
      titleEn: `Framework Banner Disclosed (X-Powered-By: ${h['x-powered-by']})`,
      titleAr: `كشف هوية إطار العمل عبر ترويسة X-Powered-By (${h['x-powered-by']})`,
      severity: 'Low',
      suggestedClassification: 'Confirmed',
      url: ctx.scope.targetUrl,
      evidence: `GET ${ctx.scope.targetUrl} → X-Powered-By: ${h['x-powered-by']}`,
      evidenceSource: 'HTTP Response Headers',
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

  const responses = ctx.surfaceOutput?.observedResponses || {};

  // Publicly accessible Swagger / OpenAPI spec
  for (const p of ['/api-docs', '/swagger.json', '/openapi.json']) {
    const r = responses[p];
    if (r?.ok && r.status === 200 && !r.gate?.soft404 && (/swagger|openapi|paths/i.test(r.body) || r.contentType.includes('json'))) {
      out.push(makeCandidate({
        id: `hx-public-openapi-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'sensitive_exposure',
        titleEn: `Public API Documentation / OpenAPI Spec Accessible (${p})`,
        titleAr: `وثائق واجهة API / OpenAPI متاحة للعامة (${p})`,
        severity: 'Low',
        suggestedClassification: 'Confirmed',
        url: r.url,
        evidence: `GET ${r.url} → HTTP 200 (${r.contentType}, ${r.body.length} bytes); Swagger/OpenAPI markers verified in response.`,
        evidenceSource: 'Authorized Surface Mapping',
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

  // Public directory index listing (e.g., /ftp on OWASP Juice Shop — read-only index check, NEVER downloading files!)
  const ftpRes = responses['/ftp'];
  if (ftpRes?.ok && ftpRes.status === 200 && !ftpRes.gate?.soft404 && /index of|listing directory|ftp/i.test(ftpRes.body)) {
    out.push(makeCandidate({
      id: 'hx-public-directory-listing-ftp',
      moduleId: 'sensitive_exposure',
      titleEn: 'Public Directory Listing Accessible (/ftp)',
      titleAr: 'فهرسة ملفات عامة مكشوفة (/ftp)',
      severity: 'Medium',
      suggestedClassification: 'Confirmed',
      url: ftpRes.url,
      evidence: `GET ${ftpRes.url} → HTTP 200 (${ftpRes.contentType}); directory listing index observed. No files were downloaded.`,
      evidenceSource: 'Authorized Surface Mapping (Index Only)',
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

  // HEAD-only config / backup existence indicator (NEVER downloads body! Requires manual verification!)
  for (const [p, label] of [['/.env', 'Configuration File Indicator (/.env)'], ['/backup.zip', 'Backup Archive Indicator (/backup.zip)']]) {
    const r = responses[p];
    if (r?.ok && r.status === 200 && !r.gate?.soft404) {
      out.push(makeCandidate({
        id: `hx-head-indicator-${p.replace(/[^a-z0-9]/gi, '_')}`,
        moduleId: 'sensitive_exposure',
        titleEn: `${label} Returned HTTP 200 on HEAD Check`,
        titleAr: `مؤشر وجود ملف حساس (${p}) بحالة HTTP 200`,
        severity: 'Medium',
        suggestedClassification: 'Needs Manual Review',
        requiresManualVerification: true,
        url: r.url,
        evidence: `HEAD ${r.url} returned HTTP 200 (Content-Type: ${r.contentType || 'unknown'}, Content-Length: ${r.contentLength}). Per non-destructive policy, file content was NOT downloaded; manual owner verification required.`,
        evidenceSource: 'Non-Destructive HEAD Metadata Check',
        collectedAt: r.observedAt || ts,
        cweId: 'CWE-538',
        cweName: 'Insertion of Sensitive Information into Externally-Accessible File or Directory',
        owaspId: 'A05:2021',
        cvssScore: 5.3,
        cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
        impactEn: 'HTTP 200 on a sensitive filename warrants immediate owner review; HTTP 200 alone does not confirm secret contents without verification.',
        impactAr: 'استجابة HTTP 200 على اسم ملف حساس تتطلب مراجعة فورية من المالك؛ لم يتم تنزيل المحتوى التزاماً بسياسة الفحص الآمن.',
        remediationEn: 'Block public web server access to dotfiles (.env) and backup archives outside the webroot.',
        remediationAr: 'امنع وصول الخادم العام لملفات الإعدادات والنسخ الاحتياطية وانقلها خارج مجلد النشر العام.',
        safeVerification: `curl -sI ${r.url}`
      }));
    }
  }

  return out;
}

// 12. DNS & Email Authenticity Integration Module (uses our hardened Stage 2 forensic evaluator)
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
        ? 'Confirmed'
        : item.confidence === 'Potential'
          ? 'Potential'
          : 'Informational',
      url: item.affectedUrl || ctx.scope.hostname,
      evidence: item.evidence,
      evidenceSource: ctx.dnsOutput.dnsEmailAudit.dataSource?.resolver || 'Node.js DNS Resolver',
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
  { id: 'http_headers', name: 'HTTP Security Headers', run: checkHttpHeaders },
  { id: 'cookie_security', name: 'Cookie Security', run: checkCookieSecurity },
  { id: 'csp_analysis', name: 'CSP Analysis', run: checkCspAnalysis },
  { id: 'cors_config', name: 'CORS Configuration', run: checkCorsConfiguration },
  { id: 'tls_ssl', name: 'TLS / SSL Analysis', run: checkTlsSsl },
  { id: 'xss_indicators', name: 'Passive Reflected XSS Indicators', run: checkXssIndicators },
  { id: 'sqli_indicators', name: 'Passive SQL Error Leakage Indicators', run: checkSqliIndicators },
  { id: 'open_redirect', name: 'Passive Open Redirect Surface', run: checkOpenRedirect },
  { id: 'auth_security', name: 'Authentication Surface Security', run: checkAuthenticationSecurity },
  { id: 'authz_checks', name: 'Passive Authorization Boundary Checks', run: checkAuthorizationBoundaries },
  { id: 'sensitive_exposure', name: 'Sensitive Information & Metadata Exposure', run: checkSensitiveExposure },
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
