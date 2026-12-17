import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import { isZapConfigured, runZapPassiveScan } from './zapClient.js';

const REQUEST_TIMEOUT_MS = 12000;
const ALLOWED_EXACT_HOSTNAME = 'uomus.edu.iq';
const ALLOWED_TARGET_URL = 'https://uomus.edu.iq/';

export const SCAN_STAGES = [
  { id: 'scope-dns', label: { en: 'Scope Validation & DNS Resolution', ar: 'التحقق من النطاق وحل DNS' } },
  { id: 'https-verify', label: { en: 'HTTPS Verification & Redirect Analysis', ar: 'التحقق من HTTPS وتحليل إعادة التوجيه' } },
  { id: 'tls-analysis', label: { en: 'TLS Certificate Analysis', ar: 'تحليل شهادة TLS' } },
  { id: 'headers-cookies', label: { en: 'Security Headers & Cookie Analysis', ar: 'تحليل ترويسات الأمان والكوكيز' } },
  { id: 'http-config', label: { en: 'HTTP Configuration & Findings Compilation', ar: 'تحليل إعدادات HTTP وتجميع النتائج' } },
  { id: 'report-prep', label: { en: 'Report Generation', ar: 'تجهيز التقرير' } }
];

function checkAborted(signal) {
  if (signal?.aborted) {
    const err = new Error('Scan cancelled by user.');
    err.statusCode = 499;
    err.isCancelled = true;
    throw err;
  }
}

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrReservedIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateIpv4(ip);
  if (family === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('::ffff:')) return isPrivateIpv4(lower.slice(7));
    if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
    return false;
  }
  return true;
}

function assertAllowedPassiveTarget(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    const err = new Error('Target URL is required.');
    err.statusCode = 400;
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    const err = new Error('Invalid URL format. Only https://uomus.edu.iq/ is configured for passive assessment.');
    err.statusCode = 400;
    throw err;
  }

  if (parsed.protocol !== 'https:') {
    const err = new Error('Only HTTPS is permitted for the passive baseline assessment of https://uomus.edu.iq/.');
    err.statusCode = 400;
    throw err;
  }

  if (parsed.username || parsed.password || parsed.port) {
    const err = new Error('Custom ports or embedded credentials are not permitted.');
    err.statusCode = 400;
    throw err;
  }

  if (parsed.hostname.toLowerCase() !== ALLOWED_EXACT_HOSTNAME) {
    const err = new Error(
      `Target scope restricted: only ${ALLOWED_TARGET_URL} is allowed (subdomains and external hosts are disabled).`
    );
    err.statusCode = 403;
    throw err;
  }

  if (parsed.pathname !== '/' && parsed.pathname !== '') {
    const err = new Error(`Target scope restricted to root baseline ${ALLOWED_TARGET_URL} (no path crawling or fuzzing).`);
    err.statusCode = 403;
    throw err;
  }

  return parsed;
}

async function resolvePublicIps(hostname) {
  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error(`DNS resolution failed for ${hostname}`);
  }
  if (!records || records.length === 0) {
    throw new Error(`No DNS records found for ${hostname}`);
  }
  const ips = records.map((r) => r.address);
  for (const ip of ips) {
    if (isPrivateOrReservedIp(ip)) {
      throw new Error(`Resolved address (${ip}) is private or reserved and blocked by SSRF protection.`);
    }
  }
  return ips;
}

function inspectTlsCertificate(hostname, port = 443, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      return resolve({ available: false, error: 'Scan cancelled by user.' });
    }

    const socket = tls.connect(
      {
        host: hostname,
        port,
        servername: hostname,
        rejectUnauthorized: false,
        timeout: 8000
      },
      () => {
        try {
          const protocol = socket.getProtocol();
          const cipher = socket.getCipher();
          const cert = socket.getPeerCertificate(false);
          const validToMs = cert?.valid_to ? Date.parse(cert.valid_to) : NaN;
          const daysRemaining = Number.isNaN(validToMs)
            ? null
            : Math.floor((validToMs - Date.now()) / (1000 * 60 * 60 * 24));

          const info = {
            available: true,
            trusted: Boolean(socket.authorized),
            authorizationError: socket.authorizationError || null,
            protocol: protocol || 'unknown',
            cipher: cipher ? `${cipher.name} (${cipher.version})` : 'unknown',
            subject: cert?.subject?.CN || hostname,
            issuer: cert?.issuer?.O || cert?.issuer?.CN || 'Unknown Issuer',
            validFrom: cert?.valid_from || null,
            validTo: cert?.valid_to || null,
            daysRemaining,
            isExpired: daysRemaining !== null ? daysRemaining < 0 : false
          };
          socket.end();
          resolve(info);
        } catch (err) {
          socket.destroy();
          resolve({ available: false, error: err.message });
        }
      }
    );

    const onAbort = () => {
      socket.destroy();
      resolve({ available: false, error: 'Scan cancelled by user.' });
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    socket.on('close', () => {
      signal?.removeEventListener('abort', onAbort);
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve({ available: false, error: 'TLS handshake timed out.' });
    });

    socket.on('error', (err) => {
      resolve({ available: false, error: err.message });
    });
  });
}

function getSetCookieHeaders(headers) {
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie();
  }
  const raw = headers.get('set-cookie');
  return raw ? [raw] : [];
}

function validateAdvancedScanConfig(advancedScan) {
  if (!advancedScan || !advancedScan.enabled) {
    return { requested: false, permitted: false };
  }
  if (advancedScan.adminAuthorized !== true) {
    const err = new Error('Administrator authorization confirmation is required for Advanced Scan.');
    err.statusCode = 403;
    throw err;
  }
  if (String(advancedScan.approvedScope || '').trim() !== ALLOWED_TARGET_URL) {
    const err = new Error(`Approved testing scope must match ${ALLOWED_TARGET_URL}.`);
    err.statusCode = 403;
    throw err;
  }
  const methods = Array.isArray(advancedScan.permittedMethods) ? advancedScan.permittedMethods : [];
  if (methods.length === 0) {
    const err = new Error('Select at least one permitted passive/ZAP inspection method.');
    err.statusCode = 400;
    throw err;
  }
  return { requested: true, permitted: true, methods };
}

/**
 * Performs a safe, non-intrusive passive baseline assessment of https://uomus.edu.iq/ only.
 * Reports real stage progress via onProgress without artificial delays.
 */
export async function performWebsiteScan({ url, authorized, signal, onProgress, advancedScan }) {
  const emit = (stageId, status, percent, operation) => {
    if (typeof onProgress === 'function') {
      onProgress({ stageId, status, percent, operation });
    }
  };

  if (authorized !== true) {
    const err = new Error('Explicit authorization confirmation is required before running the passive scan.');
    err.statusCode = 400;
    throw err;
  }

  const advConfig = validateAdvancedScanConfig(advancedScan);

  // Stage 1: Scope Validation & DNS Resolution
  checkAborted(signal);
  emit('scope-dns', 'running', 8, {
    en: 'Validating scope (https://uomus.edu.iq/ only) and resolving DNS...',
    ar: 'التحقق من النطاق (https://uomus.edu.iq/ فقط) وحل عنوان DNS...'
  });
  const parsed = assertAllowedPassiveTarget(url);
  const resolvedIps = await resolvePublicIps(parsed.hostname);
  checkAborted(signal);
  emit('scope-dns', 'completed', 18, {
    en: `DNS resolved to ${resolvedIps[0]}`,
    ar: `تم حل DNS إلى ${resolvedIps[0]}`
  });

  // Stage 2: HTTPS Verification & Redirect Analysis
  emit('https-verify', 'running', 24, {
    en: 'Sending passive HTTPS GET request and checking redirect behavior...',
    ar: 'إرسال طلب HTTPS GET سلبي وفحص سلوك إعادة التوجيه...'
  });

  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    : AbortSignal.timeout(REQUEST_TIMEOUT_MS);

  const startedAt = Date.now();
  let response;
  try {
    response = await fetch(ALLOWED_TARGET_URL, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'CyberShieldAI-Passive-Baseline/1.0',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'
      },
      signal: combinedSignal
    });
  } catch (err) {
    checkAborted(signal);
    throw err;
  }
  const responseTimeMs = Date.now() - startedAt;
  const redirectLocation = response.headers.get('location');
  const redirects = redirectLocation
    ? [{ from: ALLOWED_TARGET_URL, to: redirectLocation, status: response.status }]
    : [];

  checkAborted(signal);
  emit('https-verify', 'completed', 42, {
    en: `HTTPS responded with HTTP ${response.status} in ${responseTimeMs}ms`,
    ar: `استجاب HTTPS بحالة HTTP ${response.status} خلال ${responseTimeMs}ms`
  });

  // Stage 3: TLS Certificate Analysis
  emit('tls-analysis', 'running', 48, {
    en: 'Inspecting TLS protocol, cipher suite, issuer, and certificate expiry...',
    ar: 'فحص بروتوكول TLS ومجموعة التشفير والجهة المصدرة وتاريخ الانتهاء...'
  });
  const tlsInfo = await inspectTlsCertificate(parsed.hostname, 443, signal);
  checkAborted(signal);
  emit('tls-analysis', 'completed', 64, {
    en: tlsInfo.available ? `TLS ${tlsInfo.protocol} inspected (${tlsInfo.issuer})` : 'TLS inspection finished',
    ar: tlsInfo.available ? `تم فحص ${tlsInfo.protocol} (${tlsInfo.issuer})` : 'اكتمل فحص TLS'
  });

  // Stage 4: Security Headers & Cookie Analysis
  emit('headers-cookies', 'running', 70, {
    en: 'Analyzing observed HTTP security headers and Set-Cookie attributes...',
    ar: 'تحليل ترويسات الأمان وخصائص الكوكيز المرصودة...'
  });

  const headers = response.headers;
  const contentType = headers.get('content-type') || 'Not specified';
  const hsts = headers.get('strict-transport-security');
  const csp = headers.get('content-security-policy');
  const xfo = headers.get('x-frame-options');
  const xcto = headers.get('x-content-type-options');
  const referrerPolicy = headers.get('referrer-policy');
  const permissionsPolicy = headers.get('permissions-policy');
  const serverHeader = headers.get('server');
  const poweredBy = headers.get('x-powered-by');
  const cookies = getSetCookieHeaders(headers);

  emit('headers-cookies', 'completed', 84, {
    en: 'Security headers and cookie attributes parsed',
    ar: 'تم تحليل ترويسات الأمان والكوكيز'
  });

  // Stage 5: HTTP Configuration & Findings Compilation
  emit('http-config', 'running', 88, {
    en: 'Classifying confirmed findings vs informational observations...',
    ar: 'تصنيف النتائج المؤكدة والملاحظات المعلوماتية...'
  });

  const findings = [];
  const observations = [];
  const passedControls = [];

  // HTTPS Availability (Informational / Verified Control)
  if (response.status >= 200 && response.status < 400) {
    passedControls.push({
      id: 'https-availability',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'HTTPS Endpoint Reachable', ar: 'توفر نقطة الاتصال المشفرة HTTPS' },
      evidence: `GET ${ALLOWED_TARGET_URL} → HTTP ${response.status} (${responseTimeMs}ms)`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  } else {
    findings.push({
      id: 'https-status-abnormal',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: `Unexpected HTTP Status (${response.status})`, ar: `حالة HTTP غير معتادة (${response.status})` },
      evidence: `GET ${ALLOWED_TARGET_URL} returned HTTP ${response.status}`,
      remediation: { en: 'Verify HTTPS service availability and gateway health.', ar: 'تحقق من جاهزية خدمة HTTPS وحالة البوابة.' }
    });
  }

  // Redirect Behavior Observation
  if (redirectLocation) {
    observations.push({
      id: 'redirect-observed',
      kind: 'observation',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'HTTP Redirect Header Observed', ar: 'رصد ترويسة إعادة توجيه HTTP' },
      evidence: `HTTP ${response.status} Location: ${redirectLocation}`,
      remediation: { en: 'Verify redirect destination matches intended canonical domain.', ar: 'تأكد من أن وجهة إعادة التوجيه تطابق النطاق الرسمي المعتمد.' }
    });
  } else {
    observations.push({
      id: 'no-redirect',
      kind: 'observation',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Direct Response Without Redirect', ar: 'استجابة مباشرة دون إعادة توجيه' },
      evidence: `HTTP ${response.status} (no Location redirect header on root GET)`,
      remediation: { en: 'Informational observation only.', ar: 'ملاحظة معلوماتية فقط.' }
    });
  }

  // TLS Certificate Findings
  if (!tlsInfo.available) {
    findings.push({
      id: 'tls-unavailable',
      kind: 'finding',
      severity: 'High',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'TLS Handshake Inspection Failed', ar: 'فشل فحص مصافحة TLS' },
      evidence: tlsInfo.error || 'TLS socket error',
      remediation: { en: 'Ensure port 443 serves a valid TLS 1.2/1.3 certificate chain.', ar: 'تأكد من أن المنفذ 443 يقدم شهادة TLS 1.2/1.3 صالحة.' }
    });
  } else if (!tlsInfo.trusted || tlsInfo.isExpired) {
    findings.push({
      id: 'tls-untrusted-or-expired',
      kind: 'finding',
      severity: 'Critical',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'TLS Certificate Trust or Expiry Issue', ar: 'مشكلة في موثوقية أو صلاحية شهادة TLS' },
      evidence: `Issuer: ${tlsInfo.issuer} | Valid To: ${tlsInfo.validTo} | Error: ${tlsInfo.authorizationError || 'Expired'}`,
      remediation: { en: 'Renew and install a valid publicly trusted TLS certificate.', ar: 'جدّد وثبّت شهادة TLS صالحة وموثوقة من جهة اعتماد عامة.' }
    });
  } else {
    if (tlsInfo.daysRemaining !== null && tlsInfo.daysRemaining < 21) {
      findings.push({
        id: 'tls-expiring-soon',
        kind: 'finding',
        severity: 'Low',
        confidence: 'Confirmed',
        affectedUrl: ALLOWED_TARGET_URL,
        title: { en: 'TLS Certificate Nearing Expiration', ar: 'شهادة TLS تقترب من تاريخ الانتهاء' },
        evidence: `Valid To: ${tlsInfo.validTo} (${tlsInfo.daysRemaining} days remaining)`,
        remediation: { en: 'Confirm automated certificate renewal is scheduled before expiry.', ar: 'تأكد من جدولة التجديد التلقائي للشهادة قبل انتهائها.' }
      });
    }
    passedControls.push({
      id: 'tls-valid',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: `Valid TLS Certificate (${tlsInfo.protocol})`, ar: `شهادة TLS صالحة (${tlsInfo.protocol})` },
      evidence: `${tlsInfo.protocol} | ${tlsInfo.cipher} | Issuer: ${tlsInfo.issuer} | ${tlsInfo.daysRemaining ?? '?'}d left`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  }

  // HSTS
  const hstsMaxAgeMatch = hsts ? /max-age=(\d+)/i.exec(hsts) : null;
  const hstsMaxAge = hstsMaxAgeMatch ? Number(hstsMaxAgeMatch[1]) : 0;
  if (!hsts) {
    findings.push({
      id: 'missing-hsts',
      kind: 'finding',
      severity: 'Medium',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Missing Strict-Transport-Security (HSTS) Header', ar: 'غياب ترويسة Strict-Transport-Security (HSTS)' },
      evidence: 'Strict-Transport-Security header not present in HTTPS response',
      remediation: {
        en: 'Configure Strict-Transport-Security: max-age=31536000; includeSubDomains on the HTTPS server or edge proxy.',
        ar: 'أضف ترويسة Strict-Transport-Security: max-age=31536000; includeSubDomains على خادم الويب أو البوابة.'
      }
    });
  } else if (hstsMaxAge < 15552000) {
    findings.push({
      id: 'short-hsts',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Short HSTS max-age Directive', ar: 'مدة max-age قصيرة في ترويسة HSTS' },
      evidence: `Strict-Transport-Security: ${hsts}`,
      remediation: {
        en: 'Increase HSTS max-age to at least 15552000 seconds (6 months) or 31536000 seconds (1 year).',
        ar: 'ارفع قيمة max-age في HSTS إلى 15552000 ثانية (6 أشهر) أو 31536000 ثانية (سنة).'
      }
    });
  } else {
    passedControls.push({
      id: 'hsts-valid',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Strict-Transport-Security (HSTS) Enforced', ar: 'ترويسة HSTS مفعّلة' },
      evidence: `Strict-Transport-Security: ${hsts}`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  }

  // CSP
  const cspHasUnsafe = csp ? /'unsafe-inline'|'unsafe-eval'/i.test(csp) : false;
  if (!csp) {
    findings.push({
      id: 'missing-csp',
      kind: 'finding',
      severity: 'Medium',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Missing Content-Security-Policy (CSP) Header', ar: 'غياب ترويسة Content-Security-Policy (CSP)' },
      evidence: 'Content-Security-Policy header not present in HTTP response',
      remediation: {
        en: 'Define a Content-Security-Policy restricting script, style, and frame sources.',
        ar: 'عرّف سياسة Content-Security-Policy لتقييد مصادر السكربتات والتنسيقات والإطارات.'
      }
    });
  } else if (cspHasUnsafe) {
    findings.push({
      id: 'csp-unsafe-directives',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: "Content-Security-Policy Allows 'unsafe-inline' or 'unsafe-eval'", ar: "سياسة CSP تسمح بـ 'unsafe-inline' أو 'unsafe-eval'" },
      evidence: csp.length > 220 ? `${csp.slice(0, 220)}...` : csp,
      remediation: {
        en: "Replace 'unsafe-inline'/'unsafe-eval' with cryptographic nonces or hashes where feasible.",
        ar: "استبدل 'unsafe-inline'/'unsafe-eval' برموز nonce أو hashes متى أمكن ذلك."
      }
    });
  } else {
    passedControls.push({
      id: 'csp-valid',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Content-Security-Policy (CSP) Present', ar: 'ترويسة CSP مفعّلة' },
      evidence: csp.length > 220 ? `${csp.slice(0, 220)}...` : csp,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  }

  // Clickjacking Protection
  const hasFrameAncestors = csp ? /frame-ancestors\s+/i.test(csp) : false;
  if (xfo || hasFrameAncestors) {
    passedControls.push({
      id: 'clickjacking-protected',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Clickjacking Defense Header Present', ar: 'حماية Clickjacking مفعّلة' },
      evidence: xfo ? `X-Frame-Options: ${xfo}` : 'CSP frame-ancestors directive present',
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  } else {
    findings.push({
      id: 'missing-clickjacking',
      kind: 'finding',
      severity: 'Medium',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Missing Clickjacking Protection Header', ar: 'غياب ترويسة الحماية من Clickjacking' },
      evidence: 'Neither X-Frame-Options nor CSP frame-ancestors present',
      remediation: {
        en: "Set X-Frame-Options: SAMEORIGIN (or DENY) and CSP frame-ancestors 'self'.",
        ar: "أضف X-Frame-Options: SAMEORIGIN أو قاعدة CSP frame-ancestors 'self'."
      }
    });
  }

  // X-Content-Type-Options
  const nosniff = xcto && xcto.toLowerCase().includes('nosniff');
  if (nosniff) {
    passedControls.push({
      id: 'nosniff-valid',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'X-Content-Type-Options: nosniff Enforced', ar: 'تفعيل X-Content-Type-Options: nosniff' },
      evidence: `X-Content-Type-Options: ${xcto}`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  } else {
    findings.push({
      id: 'missing-nosniff',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Missing X-Content-Type-Options: nosniff', ar: 'غياب ترويسة X-Content-Type-Options: nosniff' },
      evidence: xcto ? `X-Content-Type-Options: ${xcto}` : 'X-Content-Type-Options header not present',
      remediation: {
        en: 'Add X-Content-Type-Options: nosniff to prevent browser MIME-type sniffing.',
        ar: 'أضف ترويسة X-Content-Type-Options: nosniff لمنع تخمين نوع الملفات في المتصفح.'
      }
    });
  }

  // Permissions-Policy / Referrer-Policy
  if (!permissionsPolicy) {
    findings.push({
      id: 'missing-permissions-policy',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Missing Permissions-Policy Header', ar: 'غياب ترويسة Permissions-Policy' },
      evidence: `Permissions-Policy: not present (Referrer-Policy: ${referrerPolicy || 'not present'})`,
      remediation: {
        en: 'Configure Permissions-Policy to disable unused browser features (e.g., camera=(), microphone=(), geolocation=()).',
        ar: 'أضف ترويسة Permissions-Policy لتقييد صلاحيات المتصفح غير المستخدمة.'
      }
    });
  } else {
    passedControls.push({
      id: 'permissions-policy-valid',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Permissions-Policy Header Present', ar: 'ترويسة Permissions-Policy مفعّلة' },
      evidence: `Permissions-Policy: ${permissionsPolicy}`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  }

  if (referrerPolicy) {
    observations.push({
      id: 'referrer-policy-observed',
      kind: 'observation',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Referrer-Policy Header Observed', ar: 'رصد ترويسة Referrer-Policy' },
      evidence: `Referrer-Policy: ${referrerPolicy}`,
      remediation: { en: 'Informational observation.', ar: 'ملاحظة معلوماتية.' }
    });
  }

  // Server / X-Powered-By Exposure
  if (poweredBy) {
    findings.push({
      id: 'x-powered-by-exposure',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'Backend Technology Disclosed via X-Powered-By', ar: 'كشف التقنية الخلفية عبر ترويسة X-Powered-By' },
      evidence: `X-Powered-By: ${poweredBy}${serverHeader ? ` | Server: ${serverHeader}` : ''}`,
      remediation: {
        en: 'Remove X-Powered-By response header at the web server / application framework level.',
        ar: 'أزل ترويسة X-Powered-By من إعدادات خادم الويب أو إطار العمل.'
      }
    });
  }
  if (serverHeader) {
    observations.push({
      id: 'server-header-observed',
      kind: 'observation',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'HTTP Server Banner Observed', ar: 'رصد ترويسة Server في الاستجابة' },
      evidence: `Server: ${serverHeader}`,
      remediation: { en: 'Informational observation.', ar: 'ملاحظة معلوماتية.' }
    });
  }

  // Set-Cookie Flags
  if (cookies.length === 0) {
    observations.push({
      id: 'no-cookies-observed',
      kind: 'observation',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: ALLOWED_TARGET_URL,
      title: { en: 'No Set-Cookie Headers Returned', ar: 'لم تُرسل كوكيز في الاستجابة الأولية' },
      evidence: '0 Set-Cookie headers in passive GET response',
      remediation: { en: 'Informational observation.', ar: 'ملاحظة معلوماتية.' }
    });
  } else {
    const insecureCookies = cookies.filter(
      (c) => !/;\s*secure\b/i.test(c) || !/;\s*httponly\b/i.test(c) || !/;\s*samesite=/i.test(c)
    );
    if (insecureCookies.length > 0) {
      const cookieNames = insecureCookies.map((c) => c.split(';')[0].split('=')[0].trim()).join(', ');
      findings.push({
        id: 'cookie-flags-incomplete',
        kind: 'finding',
        severity: 'Medium',
        confidence: 'Confirmed',
        affectedUrl: ALLOWED_TARGET_URL,
        title: { en: `Cookies Missing Secure, HttpOnly, or SameSite Flags (${insecureCookies.length}/${cookies.length})`, ar: `كوكيز تفتقر لخصائص الحماية (${insecureCookies.length}/${cookies.length})` },
        evidence: `Cookies missing one or more attributes (Secure, HttpOnly, SameSite): ${cookieNames}`,
        remediation: {
          en: 'Ensure session and security-sensitive cookies include Secure, HttpOnly, and SameSite=Lax or Strict.',
          ar: 'أضف خصائص Secure و HttpOnly و SameSite إلى جميع الكوكيز الحساسة.'
        }
      });
    } else {
      passedControls.push({
        id: 'cookies-hardened',
        kind: 'passed',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: ALLOWED_TARGET_URL,
        title: { en: `Observed Cookies Hardened (${cookies.length})`, ar: `جميع الكوكيز محصّنة (${cookies.length})` },
        evidence: `${cookies.length}/${cookies.length} Set-Cookie headers include Secure, HttpOnly, and SameSite`,
        remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
      });
    }
  }

  // Optional Advanced Scan (OWASP ZAP ONLY if configured and authorized by admin)
  let zapResult = {
    configured: isZapConfigured(),
    executed: false,
    status: 'not_used',
    alerts: [],
    message: {
      en: 'OWASP ZAP was not used. Passive baseline checks completed directly.',
      ar: 'لم يتم استخدام OWASP ZAP. اكتمل الفحص السلبي المباشر.'
    }
  };

  if (advConfig.requested) {
    if (!isZapConfigured()) {
      zapResult = {
        configured: false,
        executed: false,
        status: 'not_configured',
        alerts: [],
        message: {
          en: 'Advanced Scan requested, but OWASP ZAP is not configured on the backend (ZAP_API_URL unset). No ZAP scan was run.',
          ar: 'تم طلب الفحص المتقدم لكن OWASP ZAP غير مهيأ في الخادم (ZAP_API_URL غير مضبوط). لم يتم تشغيل ZAP.'
        }
      };
    } else if (advConfig.methods.includes('zap-passive-alerts')) {
      zapResult = await runZapPassiveScan(ALLOWED_TARGET_URL);
    }
  }

  const summary = {
    critical: findings.filter((f) => f.severity === 'Critical').length,
    high: findings.filter((f) => f.severity === 'High').length,
    medium: findings.filter((f) => f.severity === 'Medium').length,
    low: findings.filter((f) => f.severity === 'Low').length,
    informational: observations.length,
    passedControls: passedControls.length
  };

  emit('http-config', 'completed', 94, {
    en: `Compiled ${findings.length} verified findings and ${observations.length} observations`,
    ar: `تم تجميع ${findings.length} نتيجة مؤكدة و${observations.length} ملاحظة معلوماتية`
  });

  // Stage 6: Report Generation
  emit('report-prep', 'running', 97, {
    en: 'Finalizing verified report payload and PDF-ready structure...',
    ar: 'تجهيز هيكل التقرير الموثق والجاهز للتصدير بصيغة PDF...'
  });

  const reportPayload = {
    mode: 'live',
    scanType: 'Passive Scan',
    simulated: false,
    scanId: `PASSIVE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    requestedUrl: ALLOWED_TARGET_URL,
    finalUrl: ALLOWED_TARGET_URL,
    hostname: parsed.hostname,
    institution: 'Al-Mustaqbal University, Babylon, Hilla, Iraq',
    resolvedIp: resolvedIps[0],
    httpStatus: response.status,
    contentType,
    responseTimeMs,
    redirects,
    timestamp: new Date().toISOString(),
    tls: tlsInfo,
    summary,
    findings,
    observations,
    passedControls,
    limitations: [
      'Passive baseline inspection of https://uomus.edu.iq/ only.',
      'No crawling, fuzzing, brute force, subdomain enumeration, or active exploitation performed.'
    ],
    zap: zapResult
  };

  emit('report-prep', 'completed', 100, {
    en: 'Passive Scan report ready',
    ar: 'تقرير الفحص السلبي جاهز'
  });

  return reportPayload;
}
