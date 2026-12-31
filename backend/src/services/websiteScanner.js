import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import crypto from 'node:crypto';
import { isZapConfigured, runZapPassiveScan } from './zapClient.js';
import { checkIpReputation, analyzePhishingUrl } from './securityTools.js';

const REQUEST_TIMEOUT_MS = 12000;
const SUB_REQUEST_TIMEOUT_MS = 5500;
const MAX_HTML_INSPECT_BYTES = 256 * 1024;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_MAX_SCANS = 25;

const scannerRateBuckets = new Map();

export const SIMPLE_SCAN_STAGES = [
  { id: 'scope-dns', label: { en: 'SSRF Validation & DNS Resolution', ar: 'التحقق الأمني (SSRF) وحل DNS' } },
  { id: 'https-verify', label: { en: 'HTTPS Enforcement & Redirect Analysis', ar: 'فحص HTTPS وتحويل HTTP وإعادة التوجيه' } },
  { id: 'tls-analysis', label: { en: 'TLS/SSL Certificate & Cipher Analysis', ar: 'تحليل شهادة TLS ومستوى التشفير' } },
  { id: 'headers-cookies', label: { en: 'OWASP Security Headers & Cookies', ar: 'تحليل ترويسات الأمان والكوكيز' } },
  { id: 'http-config', label: { en: 'Defensive Posture Compilation', ar: 'تصنيف النتائج وحساب تقييم الأمان' } },
  { id: 'report-prep', label: { en: 'Report & PDF Preparation', ar: 'تجهيز التقرير الموثق' } }
];

export const DEEP_SCAN_STAGES = [
  ...SIMPLE_SCAN_STAGES.slice(0, 4),
  { id: 'dns-email', label: { en: 'DNS & Email Anti-Spoofing (SPF/DMARC/CAA)', ar: 'تدقيق DNS ومكافحة انتحال البريد (SPF/DMARC/CAA)' } },
  { id: 'html-standards', label: { en: 'Passive HTML Hygiene & RFC 9116 Disclosure', ar: 'فحص نظافة HTML السلبية وملف security.txt' } },
  { id: 'threat-intel', label: { en: 'Live Threat Intelligence Cross-Check', ar: 'فحص سمعة الخادم عبر مصادر التهديدات الحية' } },
  { id: 'http-config', label: { en: 'Defensive Posture Grade & Compilation', ar: 'حساب التقييم الدفاعي وتجميع الأدلة' } },
  { id: 'report-prep', label: { en: 'Executive Report & PDF Preparation', ar: 'تجهيز التقرير التنفيذي وPDF' } }
];

// Backward-compatible export
export const SCAN_STAGES = SIMPLE_SCAN_STAGES;

export function checkWebsiteScannerRateLimit(clientIp, now = Date.now()) {
  const key = String(clientIp || 'unknown').split(',')[0].trim();
  const entry = scannerRateBuckets.get(key);
  if (!entry || now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
    scannerRateBuckets.set(key, { windowStart: now, count: 1 });
    return { ok: true, remaining: RATE_LIMIT_MAX_SCANS - 1 };
  }
  if (entry.count >= RATE_LIMIT_MAX_SCANS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - entry.windowStart)) / 1000));
    return { ok: false, retryAfterSeconds };
  }
  entry.count += 1;
  return { ok: true, remaining: RATE_LIMIT_MAX_SCANS - entry.count };
}

export function resetWebsiteScannerRateLimitForTests() {
  scannerRateBuckets.clear();
}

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

function isBlockedLocalHostname(hostname) {
  const h = hostname.toLowerCase().replace(/\.+$/, '');
  if (!h || !h.includes('.')) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.lan') ||
    h.endsWith('.home.arpa') ||
    h.endsWith('.localdomain')
  ) {
    return true;
  }
  if (net.isIP(h) && isPrivateOrReservedIp(h)) return true;
  return false;
}

export function assertValidPublicHttpsTarget(rawUrl) {
  let trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    const err = new Error('Target URL is required.');
    err.statusCode = 400;
    throw err;
  }

  // Allow users to type bare domain like "uomus.edu.iq" cleanly by defaulting to HTTPS
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    const err = new Error('Invalid URL format. Enter a valid public HTTPS website (e.g., https://uomus.edu.iq/).');
    err.statusCode = 400;
    throw err;
  }

  if (parsed.protocol !== 'https:') {
    const err = new Error('Only HTTPS websites are permitted for passive defensive assessment (use https://).');
    err.statusCode = 400;
    throw err;
  }

  if (parsed.username || parsed.password || parsed.port) {
    const err = new Error('Custom ports or embedded credentials are not permitted.');
    err.statusCode = 400;
    throw err;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (isBlockedLocalHostname(hostname)) {
    const err = new Error('Local, internal, or private network targets are blocked by SSRF protection.');
    err.statusCode = 403;
    throw err;
  }

  // Normalize to clean origin root (passive defensive check — no path fuzzing or parameter injection)
  const normalizedRootUrl = `https://${hostname}/`;
  return { parsed, hostname, targetUrl: normalizedRootUrl };
}

async function resolvePublicIps(hostname) {
  let records;
  try {
    records = await dns.lookup(hostname, { all: true });
  } catch {
    const err = new Error(`DNS resolution failed for ${hostname}. Verify the domain exists.`);
    err.statusCode = 400;
    throw err;
  }
  if (!records || records.length === 0) {
    const err = new Error(`No public DNS records found for ${hostname}.`);
    err.statusCode = 400;
    throw err;
  }
  const ips = [...new Set(records.map((r) => r.address))];
  for (const ip of ips) {
    if (isPrivateOrReservedIp(ip)) {
      const err = new Error(`Resolved address (${ip}) is private or reserved and blocked by SSRF protection.`);
      err.statusCode = 403;
      throw err;
    }
  }
  return ips;
}

const SHARED_PAAS_SUFFIXES = [
  'onrender.com',
  'vercel.app',
  'netlify.app',
  'pages.dev',
  'herokuapp.com',
  'railway.app',
  'fly.dev',
  'github.io',
  'gitlab.io',
  'web.app',
  'firebaseapp.com',
  'azurewebsites.net',
  'cloudfront.net',
  'workers.dev'
];

export function isSharedPaasHostname(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.+$/, '');
  if (!h) return null;
  for (const suffix of SHARED_PAAS_SUFFIXES) {
    if (h.endsWith(`.${suffix}`)) return suffix;
  }
  return null;
}

export function analyzeCspHeader(cspHeader) {
  const raw = String(cspHeader || '').trim();
  if (!raw) {
    return { present: false, wildcardScript: false, unsafeScript: false, unsafeStyleOnly: false, scriptPolicy: '' };
  }
  const directives = {};
  for (const part of raw.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const tokens = trimmed.split(/\s+/);
    const name = tokens[0].toLowerCase();
    if (!(name in directives)) {
      directives[name] = tokens.slice(1).join(' ');
    }
  }
  const scriptPolicy = directives['script-src'] !== undefined ? directives['script-src'] : (directives['default-src'] || '');
  const stylePolicy = directives['style-src'] || '';
  const wildcardScript = /(?:^|\s)\*(?:\s|$)/.test(scriptPolicy);
  const hasScriptEval = /'unsafe-eval'/i.test(scriptPolicy);
  const hasScriptInline = /'unsafe-inline'/i.test(scriptPolicy);
  const hasScriptNonceOrHash = /'(?:nonce-|sha256-|sha384-|sha512-)/i.test(scriptPolicy);
  const unsafeScript = hasScriptEval || (hasScriptInline && !hasScriptNonceOrHash);
  const unsafeStyleOnly = !unsafeScript && !wildcardScript && /'unsafe-inline'/i.test(stylePolicy);
  return { present: true, wildcardScript, unsafeScript, unsafeStyleOnly, scriptPolicy };
}

function getRootDomain(hostname) {
  const parts = hostname.toLowerCase().split('.').filter(Boolean);
  if (parts.length <= 2) return hostname.toLowerCase();
  const multiTlds = new Set(['edu.iq', 'gov.iq', 'com.iq', 'org.iq', 'net.iq', 'co.uk', 'ac.uk', 'com.au', 'org.uk']);
  const lastTwo = parts.slice(-2).join('.');
  if (multiTlds.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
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
          const sanList = cert?.subjectaltname
            ? String(cert.subjectaltname)
                .split(',')
                .map((s) => s.trim().replace(/^DNS:/i, ''))
                .filter(Boolean)
            : [];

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
            sanCount: sanList.length,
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
    socket.on('close', () => signal?.removeEventListener('abort', onAbort));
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

async function checkHttpToHttpsUpgrade(hostname, signal) {
  try {
    const combined = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(SUB_REQUEST_TIMEOUT_MS)])
      : AbortSignal.timeout(SUB_REQUEST_TIMEOUT_MS);
    const res = await fetch(`http://${hostname}/`, {
      method: 'HEAD',
      redirect: 'manual',
      headers: { 'User-Agent': 'CyberShieldAI-Passive-Auditor/2.0' },
      signal: combined
    });
    const loc = res.headers.get('location') || '';
    const upgradesToHttps = res.status >= 300 && res.status < 400 && loc.toLowerCase().startsWith('https://');
    return { checked: true, status: res.status, location: loc, upgradesToHttps };
  } catch (err) {
    return { checked: false, upgradesToHttps: null, error: err.message };
  }
}

async function auditDnsAndEmailSecurity(hostname) {
  const rootDomain = getRootDomain(hostname);
  const sharedPaasSuffix = isSharedPaasHostname(hostname);
  const emailQueryDomains = sharedPaasSuffix ? [hostname] : (rootDomain === hostname ? [hostname] : [hostname, rootDomain]);
  const infraQueryDomains = rootDomain === hostname ? [hostname] : [hostname, rootDomain];

  const [txtResults, dmarcResults, caaResults, mxResults, nsResults] = await Promise.all([
    Promise.allSettled(emailQueryDomains.map((d) => dns.resolveTxt(d))),
    Promise.allSettled(emailQueryDomains.map((d) => dns.resolveTxt(`_dmarc.${d}`))),
    Promise.allSettled(infraQueryDomains.map((d) => dns.resolveCaa(d))),
    Promise.allSettled(emailQueryDomains.map((d) => dns.resolveMx(d))),
    Promise.allSettled(infraQueryDomains.map((d) => dns.resolveNs(d)))
  ]);

  const flattenTxt = (settledList) => {
    for (const item of settledList) {
      if (item.status === 'fulfilled' && Array.isArray(item.value) && item.value.length > 0) {
        return item.value.map((chunks) => chunks.join('')).filter(Boolean);
      }
    }
    return [];
  };

  const txtRecords = flattenTxt(txtResults);
  const spfRecord = txtRecords.find((r) => /^v=spf1\b/i.test(r.trim())) || null;
  let spfStrength = 'missing';
  if (spfRecord) {
    if (/\+all\b/i.test(spfRecord)) spfStrength = 'weak-pass-all';
    else if (/-all\b/i.test(spfRecord)) spfStrength = 'strict';
    else if (/~all\b/i.test(spfRecord)) spfStrength = 'softfail';
    else spfStrength = 'neutral';
  }

  const dmarcTxts = flattenTxt(dmarcResults);
  const dmarcRecord = dmarcTxts.find((r) => /^v=dmarc1\b/i.test(r.trim())) || null;
  let dmarcPolicy = 'missing';
  if (dmarcRecord) {
    const pMatch = /\bp=(reject|quarantine|none)\b/i.exec(dmarcRecord);
    dmarcPolicy = pMatch ? pMatch[1].toLowerCase() : 'unknown';
  }

  let caaRecords = [];
  for (const item of caaResults) {
    if (item.status === 'fulfilled' && Array.isArray(item.value) && item.value.length > 0) {
      caaRecords = item.value;
      break;
    }
  }

  let mxRecords = [];
  for (const item of mxResults) {
    if (item.status === 'fulfilled' && Array.isArray(item.value) && item.value.length > 0) {
      mxRecords = item.value;
      break;
    }
  }

  let nsRecords = [];
  for (const item of nsResults) {
    if (item.status === 'fulfilled' && Array.isArray(item.value) && item.value.length > 0) {
      nsRecords = item.value;
      break;
    }
  }

  return {
    rootDomain,
    sharedPaasSuffix,
    spf: { present: Boolean(spfRecord), record: spfRecord, strength: spfStrength },
    dmarc: { present: Boolean(dmarcRecord), record: dmarcRecord, policy: dmarcPolicy },
    caa: {
      present: caaRecords.length > 0,
      count: caaRecords.length,
      issuers: caaRecords.map((r) => r.issue || r.issuewild || r.iodef).filter(Boolean).slice(0, 6)
    },
    mxCount: mxRecords.length,
    nsCount: nsRecords.length
  };
}

function analyzePassiveHtmlHygiene(htmlText, hostname) {
  const snippet = String(htmlText || '').slice(0, MAX_HTML_INSPECT_BYTES);
  if (!snippet || !/<html|<head|<body|<script|<a\s/i.test(snippet)) {
    return { inspected: false };
  }

  // 1. Mixed content external http:// script/link/iframe sources
  const mixedMatches = [];
  const mixedRegex = /<(?:script|link|iframe)\b[^>]+?(?:src|href)=["'](http:\/\/[^"']+)["']/gi;
  let m;
  while ((m = mixedRegex.exec(snippet)) !== null && mixedMatches.length < 10) {
    mixedMatches.push(m[1]);
  }

  // 2. Third-party external <script src="https://..."> missing Subresource Integrity (SRI)
  const scriptsMissingSri = [];
  const scriptRegex = /<script\b([^>]*\bsrc=["'](https:\/\/[^"']+)["'][^>]*)>/gi;
  while ((m = scriptRegex.exec(snippet)) !== null && scriptsMissingSri.length < 15) {
    const attrs = m[1];
    const srcUrl = m[2];
    try {
      const srcHost = new URL(srcUrl).hostname.toLowerCase();
      if (srcHost !== hostname && !srcHost.endsWith(`.${hostname}`) && !/\bintegrity=/i.test(attrs)) {
        scriptsMissingSri.push(srcHost);
      }
    } catch {
      // ignore malformed script url
    }
  }

  // 3. External target="_blank" links missing rel="noopener"
  let unsafeBlankLinks = 0;
  const blankRegex = /<a\b([^>]*target=["']_blank["'][^>]*)>/gi;
  while ((m = blankRegex.exec(snippet)) !== null) {
    const attrs = m[1];
    if (!/\brel=["'][^"']*(?:noopener|noreferrer)/i.test(attrs)) {
      unsafeBlankLinks += 1;
    }
  }

  // 4. Forms submitting over plain http://
  const insecureForms = [];
  const formRegex = /<form\b[^>]*action=["'](http:\/\/[^"']+)["']/gi;
  while ((m = formRegex.exec(snippet)) !== null && insecureForms.length < 5) {
    insecureForms.push(m[1]);
  }

  return {
    inspected: true,
    mixedContentCount: mixedMatches.length,
    mixedContentSamples: mixedMatches.slice(0, 3),
    missingSriHosts: [...new Set(scriptsMissingSri)].slice(0, 5),
    missingSriCount: scriptsMissingSri.length,
    unsafeBlankLinks,
    insecureFormsCount: insecureForms.length
  };
}

async function checkPublicStandardDisclosureFiles(targetUrl, signal) {
  const fetchStandardText = async (pathSuffix) => {
    try {
      const combined = signal
        ? AbortSignal.any([signal, AbortSignal.timeout(SUB_REQUEST_TIMEOUT_MS)])
        : AbortSignal.timeout(SUB_REQUEST_TIMEOUT_MS);
      const res = await fetch(`${targetUrl}${pathSuffix}`, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': 'CyberShieldAI-Passive-Auditor/2.0' },
        signal: combined
      });
      if (res.status !== 200) return { found: false, status: res.status };
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) return { found: false, status: res.status };
      const text = (await res.text()).slice(0, 4096);
      return { found: text.trim().length > 0, status: res.status, text };
    } catch {
      return { found: false, status: 0 };
    }
  };

  const [secTxt, robotsTxt] = await Promise.all([
    fetchStandardText('.well-known/security.txt'),
    fetchStandardText('robots.txt')
  ]);

  let securityContactFound = false;
  if (secTxt.found && /Contact:/i.test(secTxt.text || '')) {
    securityContactFound = true;
  }

  let robotsDisallowCount = 0;
  if (robotsTxt.found && robotsTxt.text) {
    robotsDisallowCount = (robotsTxt.text.match(/^Disallow:\s*\S+/gim) || []).length;
  }

  return {
    securityTxt: { found: secTxt.found && securityContactFound, status: secTxt.status },
    robotsTxt: { found: robotsTxt.found, disallowRulesCount: robotsDisallowCount }
  };
}

function computeTransparentDefensiveGrade(summary, passedCount) {
  // Transparent, auditable deduction model strictly tied to observed verified controls
  let points = 100;
  points -= summary.critical * 28;
  points -= summary.high * 18;
  points -= summary.medium * 10;
  points -= summary.low * 4;
  points = Math.max(0, Math.min(100, points));

  let grade = 'F';
  if (points >= 92 && summary.critical === 0 && summary.high === 0) grade = 'A+';
  else if (points >= 84 && summary.critical === 0 && summary.high === 0) grade = 'A';
  else if (points >= 72 && summary.critical === 0) grade = 'B';
  else if (points >= 56) grade = 'C';
  else if (points >= 38) grade = 'D';

  const labelAr =
    grade === 'A+' || grade === 'A'
      ? 'ممتاز — مستوى تحصين دفاعي قوي'
      : grade === 'B'
        ? 'جيد — يحتاج تحسينات محدودة'
        : grade === 'C'
          ? 'متوسط — توجد ضوابط أمان مفقودة'
          : 'يحتاج تحسيناً عاجلاً لترويسات وضوابط الأمان';

  const labelEn =
    grade === 'A+' || grade === 'A'
      ? 'Strong Defensive Posture'
      : grade === 'B'
        ? 'Good Posture — Minor Hardening Suggested'
        : grade === 'C'
          ? 'Moderate Posture — Key Controls Missing'
          : 'Needs Hardening — Multiple Controls Missing';

  return {
    grade,
    score: points,
    passedControls: passedCount,
    basis: {
      ar: `تقييم شفاف محسوب من ${passedCount} ضابط متحقق وخصم ثابت وفق شدة النتائج المؤكدة (Critical -28, High -18, Medium -10, Low -4).`,
      en: `Transparent calculation based on ${passedCount} verified controls and fixed severity weights (Critical -28, High -18, Medium -10, Low -4).`
    },
    label: { ar: labelAr, en: labelEn }
  };
}

/**
 * Performs a safe, strictly defensive passive security audit of any authorized public HTTPS website.
 * Supports two modes:
 *  - 'simple': Quick Passive Baseline (DNS/SSRF, HTTPS/Redirect, TLS, Core OWASP Headers, Cookies)
 *  - 'deep': Deep Defensive Audit (+ DNS SPF/DMARC/CAA, Modern Isolation/CORS/CSP, Passive HTML Hygiene, RFC 9116 security.txt, Live Threat Intel)
 * Strictly NO attacks, NO fuzzing, NO brute-force, NO exploitation, and NO site crawling.
 */
export async function performWebsiteScan({ url, authorized, signal, onProgress, scanMode = 'simple', advancedScan }) {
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

  const isDeepMode = scanMode === 'deep' || Boolean(advancedScan?.enabled);
  const stages = isDeepMode ? DEEP_SCAN_STAGES : SIMPLE_SCAN_STAGES;

  // Stage 1: SSRF Validation & DNS Resolution
  checkAborted(signal);
  emit('scope-dns', 'running', 8, {
    en: 'Validating public HTTPS target (SSRF defense) and resolving DNS...',
    ar: 'التحقق الأمني من النطاق (حماية SSRF) وحل عنوان DNS...'
  });
  const { hostname, targetUrl } = assertValidPublicHttpsTarget(url);
  const resolvedIps = await resolvePublicIps(hostname);
  checkAborted(signal);
  emit('scope-dns', 'completed', 16, {
    en: `Public DNS resolved safely to ${resolvedIps[0]}`,
    ar: `تم حل DNS العام بأمان إلى ${resolvedIps[0]}`
  });

  // Stage 2: HTTPS Verification, HTTP→HTTPS Upgrade & Redirect Analysis
  emit('https-verify', 'running', 22, {
    en: 'Sending passive HTTPS GET request and checking HTTP→HTTPS upgrade...',
    ar: 'إرسال طلب HTTPS سلبي وفحص التحويل التلقائي من HTTP إلى HTTPS...'
  });

  const combinedSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    : AbortSignal.timeout(REQUEST_TIMEOUT_MS);

  const startedAt = Date.now();
  let response;
  let rootHtmlText = '';
  const httpUpgradePromise = checkHttpToHttpsUpgrade(hostname, signal);

  try {
    response = await fetch(targetUrl, {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'CyberShieldAI-Passive-Auditor/2.0',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8'
      },
      signal: combinedSignal
    });
    if (isDeepMode) {
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        rootHtmlText = (await response.text()).slice(0, MAX_HTML_INSPECT_BYTES);
      }
    } else {
      // Drain body cleanly to keep connections tidy
      response.body?.cancel?.().catch(() => {});
    }
  } catch (err) {
    checkAborted(signal);
    const e = new Error(`Unable to reach ${targetUrl}: ${err.message}`);
    e.statusCode = 502;
    throw e;
  }

  const responseTimeMs = Date.now() - startedAt;
  const httpUpgrade = await httpUpgradePromise;
  const redirectLocation = response.headers.get('location');
  const redirects = redirectLocation
    ? [{ from: targetUrl, to: redirectLocation, status: response.status }]
    : [];

  checkAborted(signal);
  emit('https-verify', 'completed', 32, {
    en: `HTTPS responded with HTTP ${response.status} in ${responseTimeMs}ms`,
    ar: `استجاب HTTPS بحالة HTTP ${response.status} خلال ${responseTimeMs}ms`
  });

  // Stage 3: TLS Certificate Analysis
  emit('tls-analysis', 'running', 38, {
    en: 'Inspecting TLS protocol, cipher suite, issuer, and certificate expiry...',
    ar: 'فحص بروتوكول TLS ومجموعة التشفير والجهة المصدرة وتاريخ الانتهاء...'
  });
  const tlsInfo = await inspectTlsCertificate(hostname, 443, signal);
  checkAborted(signal);
  emit('tls-analysis', 'completed', 48, {
    en: tlsInfo.available ? `TLS ${tlsInfo.protocol} inspected (${tlsInfo.issuer})` : 'TLS inspection finished',
    ar: tlsInfo.available ? `تم فحص ${tlsInfo.protocol} (${tlsInfo.issuer})` : 'اكتمل فحص TLS'
  });

  // Stage 4: Security Headers & Cookies
  emit('headers-cookies', 'running', 54, {
    en: 'Analyzing OWASP HTTP security headers, CORS, and cookie flags...',
    ar: 'تحليل ترويسات الأمان القياسية (OWASP) وCORS وخصائص الكوكيز...'
  });

  const headers = response.headers;
  const contentType = headers.get('content-type') || 'Not specified';
  const hsts = headers.get('strict-transport-security');
  const csp = headers.get('content-security-policy');
  const xfo = headers.get('x-frame-options');
  const xcto = headers.get('x-content-type-options');
  const referrerPolicy = headers.get('referrer-policy');
  const permissionsPolicy = headers.get('permissions-policy');
  const coop = headers.get('cross-origin-opener-policy');
  const corp = headers.get('cross-origin-resource-policy');
  const acao = headers.get('access-control-allow-origin');
  const acac = headers.get('access-control-allow-credentials');
  const serverHeader = headers.get('server');
  const poweredBy = headers.get('x-powered-by');
  const cookies = getSetCookieHeaders(headers);

  emit('headers-cookies', 'completed', isDeepMode ? 60 : 82, {
    en: 'Security headers and cookie attributes parsed',
    ar: 'تم تحليل ترويسات الأمان والكوكيز'
  });

  // Deep Mode Optional Stages (Strictly Read-Only / Passive)
  let dnsEmailAudit = null;
  let htmlHygiene = null;
  let disclosureFiles = null;
  let threatIntelSummary = null;

  if (isDeepMode) {
    checkAborted(signal);
    emit('dns-email', 'running', 64, {
      en: 'Auditing public DNS SPF, DMARC, CAA, MX & NS records...',
      ar: 'تدقيق سجلات DNS العامة: SPF وDMARC وCAA لمنع انتحال البريد والشهادات...'
    });
    dnsEmailAudit = await auditDnsAndEmailSecurity(hostname);
    checkAborted(signal);
    emit('dns-email', 'completed', 72, {
      en: `DNS audited (SPF: ${dnsEmailAudit.spf.strength}, DMARC: ${dnsEmailAudit.dmarc.policy})`,
      ar: `تم تدقيق DNS (SPF: ${dnsEmailAudit.spf.present ? 'موجود' : 'مفقود'}، DMARC: ${dnsEmailAudit.dmarc.present ? dnsEmailAudit.dmarc.policy : 'مفقود'})`
    });

    emit('html-standards', 'running', 76, {
      en: 'Inspecting root HTML hygiene (SRI / Mixed Content) & RFC 9116 security.txt...',
      ar: 'فحص نظافة HTML السلبية (SRI والمحتوى المختلط) وملف security.txt القياسي...'
    });
    htmlHygiene = analyzePassiveHtmlHygiene(rootHtmlText, hostname);
    disclosureFiles = await checkPublicStandardDisclosureFiles(targetUrl, signal);
    checkAborted(signal);
    emit('html-standards', 'completed', 82, {
      en: 'Passive HTML hygiene & public disclosure checks completed',
      ar: 'اكتمل فحص نظافة HTML وملفات الإفصاح القياسية'
    });

    emit('threat-intel', 'running', 85, {
      en: 'Cross-checking host IP & URL against live DShield, Feodo, OTX & OpenPhish...',
      ar: 'فحص سمعة خادم الموقع عبر SANS DShield وFeodo وAlienVault OTX وOpenPhish...'
    });
    const [ipRepRes, phishRes] = await Promise.allSettled([
      checkIpReputation(resolvedIps[0]),
      analyzePhishingUrl(targetUrl)
    ]);
    threatIntelSummary = {
      ipReputation: ipRepRes.status === 'fulfilled' ? ipRepRes.value : null,
      phishingCheck: phishRes.status === 'fulfilled' ? phishRes.value : null
    };
    checkAborted(signal);
    emit('threat-intel', 'completed', 90, {
      en: 'Live Threat Intelligence cross-check finished',
      ar: 'اكتمل فحص السمعة عبر مصادر التهديدات الحية'
    });
  }

  // Stage: Compilation & Findings Classification
  emit('http-config', 'running', 93, {
    en: 'Classifying confirmed findings, verified controls, and defensive grade...',
    ar: 'تصنيف النتائج المؤكدة والضوابط المتحققة وحساب التقييم الدفاعي...'
  });

  const findings = [];
  const observations = [];
  const passedControls = [];

  // 1. HTTPS Reachability
  if (response.status >= 200 && response.status < 400) {
    passedControls.push({
      id: 'https-availability',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'HTTPS Endpoint Reachable', ar: 'توفر نقطة الاتصال المشفرة HTTPS' },
      evidence: `GET ${targetUrl} → HTTP ${response.status} (${responseTimeMs}ms)`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  } else {
    findings.push({
      id: 'https-status-abnormal',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: `Unexpected HTTP Status (${response.status})`, ar: `حالة HTTP غير معتادة (${response.status})` },
      evidence: `GET ${targetUrl} returned HTTP ${response.status}`,
      remediation: { en: 'Verify HTTPS service availability and gateway health.', ar: 'تحقق من جاهزية خدمة HTTPS وحالة البوابة.' }
    });
  }

  // 2. HTTP → HTTPS Redirect Enforcement
  if (httpUpgrade.checked) {
    if (httpUpgrade.upgradesToHttps) {
      passedControls.push({
        id: 'http-to-https-upgrade',
        kind: 'passed',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: `http://${hostname}/`,
        title: { en: 'Automatic HTTP → HTTPS Redirect Enforced', ar: 'التحويل التلقائي من HTTP إلى HTTPS مفعّل' },
        evidence: `HTTP ${httpUpgrade.status} Location: ${httpUpgrade.location}`,
        remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
      });
    } else if (httpUpgrade.status >= 200 && httpUpgrade.status < 300) {
      findings.push({
        id: 'http-plaintext-served',
        kind: 'finding',
        severity: 'Medium',
        confidence: 'Confirmed',
        affectedUrl: `http://${hostname}/`,
        title: { en: 'Plaintext HTTP Does Not Redirect to HTTPS', ar: 'الموقع يستجيب عبر HTTP غير المشفر دون تحويل تلقائي إلى HTTPS' },
        evidence: `HEAD http://${hostname}/ returned HTTP ${httpUpgrade.status} without HTTPS redirect`,
        remediation: {
          en: 'Configure a permanent 301/308 redirect from HTTP (port 80) to HTTPS (port 443).',
          ar: 'أضف إعادة توجيه دائمة (301/308) من منفذ HTTP 80 إلى HTTPS 443.'
        }
      });
    }
  }

  // 3. TLS Certificate Checks
  if (!tlsInfo.available) {
    findings.push({
      id: 'tls-unavailable',
      kind: 'finding',
      severity: 'High',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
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
      affectedUrl: targetUrl,
      title: { en: 'TLS Certificate Trust or Expiry Issue', ar: 'مشكلة في موثوقية أو صلاحية شهادة TLS' },
      evidence: `Issuer: ${tlsInfo.issuer} | Valid To: ${tlsInfo.validTo} | Error: ${tlsInfo.authorizationError || 'Expired'}`,
      remediation: { en: 'Renew and install a valid publicly trusted TLS certificate.', ar: 'جدّد وثبّت شهادة TLS صالحة وموثوقة من جهة اعتماد عامة.' }
    });
  } else {
    if (tlsInfo.protocol && /^TLSv1(\.0|\.1)?$/i.test(tlsInfo.protocol)) {
      findings.push({
        id: 'tls-legacy-protocol',
        kind: 'finding',
        severity: 'High',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: `Deprecated TLS Protocol (${tlsInfo.protocol})`, ar: `بروتوكول TLS قديم وغير آمن (${tlsInfo.protocol})` },
        evidence: `Negotiated protocol: ${tlsInfo.protocol}`,
        remediation: { en: 'Disable TLS 1.0/1.1 and enforce TLS 1.2 and TLS 1.3 only.', ar: 'عطّل TLS 1.0/1.1 واعتمد TLS 1.2 وTLS 1.3 فقط.' }
      });
    }
    if (tlsInfo.daysRemaining !== null && tlsInfo.daysRemaining < 21) {
      findings.push({
        id: 'tls-expiring-soon',
        kind: 'finding',
        severity: 'Low',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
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
      affectedUrl: targetUrl,
      title: { en: `Valid TLS Certificate (${tlsInfo.protocol})`, ar: `شهادة TLS صالحة وموثوقة (${tlsInfo.protocol})` },
      evidence: `${tlsInfo.protocol} | ${tlsInfo.cipher} | Issuer: ${tlsInfo.issuer} | ${tlsInfo.daysRemaining ?? '?'}d left`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  }

  // 4. Core OWASP Headers (HSTS, CSP, Clickjacking, nosniff, Permissions-Policy, Referrer-Policy)
  const hstsMaxAgeMatch = hsts ? /max-age=(\d+)/i.exec(hsts) : null;
  const hstsMaxAge = hstsMaxAgeMatch ? Number(hstsMaxAgeMatch[1]) : 0;
  if (!hsts) {
    findings.push({
      id: 'missing-hsts',
      kind: 'finding',
      severity: 'Medium',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Missing Strict-Transport-Security (HSTS) Header', ar: 'غياب ترويسة Strict-Transport-Security (HSTS)' },
      evidence: 'Strict-Transport-Security header not present in HTTPS response',
      remediation: {
        en: 'Configure Strict-Transport-Security: max-age=31536000; includeSubDomains on the HTTPS server or edge proxy.',
        ar: 'أضف ترويسة Strict-Transport-Security: max-age=31536000; includeSubDomains على الخادم.'
      }
    });
  } else if (hstsMaxAge < 15552000) {
    findings.push({
      id: 'short-hsts',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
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
      affectedUrl: targetUrl,
      title: { en: 'Strict-Transport-Security (HSTS) Enforced', ar: 'ترويسة HSTS مفعّلة بقوة' },
      evidence: `Strict-Transport-Security: ${hsts}`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  }

  const cspAnalysis = analyzeCspHeader(csp);
  if (!cspAnalysis.present) {
    findings.push({
      id: 'missing-csp',
      kind: 'finding',
      severity: 'Medium',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Missing Content-Security-Policy (CSP) Header', ar: 'غياب ترويسة Content-Security-Policy (CSP)' },
      evidence: 'Content-Security-Policy header not present in HTTP response',
      remediation: {
        en: 'Define a Content-Security-Policy restricting script, style, and frame sources to defend against XSS.',
        ar: 'عرّف سياسة Content-Security-Policy لتقييد مصادر السكربتات والتنسيقات والإطارات للحماية من XSS.'
      }
    });
  } else if (cspAnalysis.wildcardScript) {
    findings.push({
      id: 'csp-wildcard-script',
      kind: 'finding',
      severity: 'Medium',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Overly Permissive Wildcard (*) in CSP script-src', ar: 'تعميم خطير (*) في قاعدة script-src داخل CSP' },
      evidence: csp.length > 220 ? `${csp.slice(0, 220)}...` : csp,
      remediation: {
        en: 'Replace wildcard (*) in script-src with explicit trusted origins or cryptographic nonces.',
        ar: 'استبدل الرمز (*) في script-src بنطاقات موثوقة محددة أو nonces.'
      }
    });
  } else if (cspAnalysis.unsafeScript) {
    findings.push({
      id: 'csp-unsafe-directives',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: "Content-Security-Policy Allows 'unsafe-inline' or 'unsafe-eval' in Scripts", ar: "سياسة CSP تسمح بـ 'unsafe-inline' أو 'unsafe-eval' للسكربتات" },
      evidence: csp.length > 220 ? `${csp.slice(0, 220)}...` : csp,
      remediation: {
        en: "Replace 'unsafe-inline'/'unsafe-eval' in script-src with cryptographic nonces or hashes.",
        ar: "استبدل 'unsafe-inline'/'unsafe-eval' في script-src برموز nonce أو hashes."
      }
    });
  } else {
    passedControls.push({
      id: 'csp-valid',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Content-Security-Policy (CSP) Script Execution Hardened', ar: 'ترويسة CSP مفعّلة ومحصّنة للسكربتات' },
      evidence: csp.length > 220 ? `${csp.slice(0, 220)}...` : csp,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
    if (cspAnalysis.unsafeStyleOnly) {
      observations.push({
        id: 'csp-style-inline-note',
        kind: 'observation',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: "CSP Allows Inline Styles Only (script-src Strictly Locked)", ar: "سياسة CSP تقفل السكربتات بالكامل وتسمح بالتنسيقات المضمنة فقط" },
        evidence: `script-src: ${cspAnalysis.scriptPolicy || "'self'"} | style-src allows 'unsafe-inline' for UI styling`,
        remediation: {
          en: 'Acceptable for modern SPA frameworks; script execution remains strictly restricted against XSS.',
          ar: 'إعداد قياسي ومقبول لتطبيقات الويب الحديثة؛ تنفيذ السكربتات مقيّد بالكامل ضد هجمات XSS.'
        }
      });
    }
  }

  const hasFrameAncestors = csp ? /frame-ancestors\s+/i.test(csp) : false;
  if (xfo || hasFrameAncestors) {
    passedControls.push({
      id: 'clickjacking-protected',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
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
      affectedUrl: targetUrl,
      title: { en: 'Missing Clickjacking Protection Header', ar: 'غياب ترويسة الحماية من Clickjacking' },
      evidence: 'Neither X-Frame-Options nor CSP frame-ancestors present',
      remediation: {
        en: "Set X-Frame-Options: SAMEORIGIN (or DENY) and CSP frame-ancestors 'self'.",
        ar: "أضف X-Frame-Options: SAMEORIGIN أو قاعدة CSP frame-ancestors 'self'."
      }
    });
  }

  const nosniff = xcto && xcto.toLowerCase().includes('nosniff');
  if (nosniff) {
    passedControls.push({
      id: 'nosniff-valid',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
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
      affectedUrl: targetUrl,
      title: { en: 'Missing X-Content-Type-Options: nosniff', ar: 'غياب ترويسة X-Content-Type-Options: nosniff' },
      evidence: xcto ? `X-Content-Type-Options: ${xcto}` : 'X-Content-Type-Options header not present',
      remediation: {
        en: 'Add X-Content-Type-Options: nosniff to prevent browser MIME-type sniffing.',
        ar: 'أضف ترويسة X-Content-Type-Options: nosniff لمنع تخمين نوع الملفات في المتصفح.'
      }
    });
  }

  if (!permissionsPolicy) {
    findings.push({
      id: 'missing-permissions-policy',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Missing Permissions-Policy Header', ar: 'غياب ترويسة Permissions-Policy' },
      evidence: `Permissions-Policy: not present (Referrer-Policy: ${referrerPolicy || 'not present'})`,
      remediation: {
        en: 'Configure Permissions-Policy to restrict unused browser APIs (camera, microphone, geolocation).',
        ar: 'أضف ترويسة Permissions-Policy لتقييد صلاحيات المتصفح غير المستخدمة.'
      }
    });
  } else {
    passedControls.push({
      id: 'permissions-policy-valid',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Permissions-Policy Header Present', ar: 'ترويسة Permissions-Policy مفعّلة' },
      evidence: `Permissions-Policy: ${permissionsPolicy}`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  }

  if (referrerPolicy) {
    passedControls.push({
      id: 'referrer-policy-observed',
      kind: 'passed',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Referrer-Policy Header Configured', ar: 'ترويسة Referrer-Policy مفعّلة' },
      evidence: `Referrer-Policy: ${referrerPolicy}`,
      remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
    });
  }

  // CORS & Browser Isolation Checks (Deep Mode + Critical Misconfiguration Always)
  if (acao === '*' && String(acac || '').toLowerCase() === 'true') {
    findings.push({
      id: 'cors-wildcard-credentials',
      kind: 'finding',
      severity: 'High',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Dangerous CORS Wildcard Combined With Credentials', ar: 'إعداد CORS خطر: تعميم (*) مع السماح ببيانات الاعتماد' },
      evidence: `Access-Control-Allow-Origin: ${acao} | Access-Control-Allow-Credentials: ${acac}`,
      remediation: {
        en: 'Restrict Access-Control-Allow-Origin to explicit trusted origins when credentials are allowed.',
        ar: 'قيّد Access-Control-Allow-Origin بنطاقات موثوقة محددة بدلاً من (*).'
      }
    });
  }

  if (isDeepMode) {
    if (coop) {
      passedControls.push({
        id: 'coop-valid',
        kind: 'passed',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: 'Cross-Origin-Opener-Policy (COOP) Present', ar: 'ترويسة عزل النوافذ COOP مفعّلة' },
        evidence: `Cross-Origin-Opener-Policy: ${coop}`,
        remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
      });
    } else {
      observations.push({
        id: 'coop-missing',
        kind: 'observation',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: 'Cross-Origin-Opener-Policy (COOP) Not Set', ar: 'ترويسة العزل الحديثة COOP غير مضبوطة' },
        evidence: `COOP: not present | CORP: ${corp || 'not present'}`,
        remediation: {
          en: 'Consider setting Cross-Origin-Opener-Policy: same-origin for stronger cross-origin process isolation.',
          ar: 'يُوصى بإضافة Cross-Origin-Opener-Policy: same-origin لتقوية عزل التبويبات ضد الهجمات الجانبية.'
        }
      });
    }
  }

  if (poweredBy) {
    findings.push({
      id: 'x-powered-by-exposure',
      kind: 'finding',
      severity: 'Low',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'Backend Technology Disclosed via X-Powered-By', ar: 'كشف التقنية الخلفية عبر ترويسة X-Powered-By' },
      evidence: `X-Powered-By: ${poweredBy}${serverHeader ? ` | Server: ${serverHeader}` : ''}`,
      remediation: {
        en: 'Remove X-Powered-By response header at the web server / application framework level.',
        ar: 'أزل ترويسة X-Powered-By من إعدادات الخادم لتقليل بصمة النظام.'
      }
    });
  }
  if (serverHeader) {
    observations.push({
      id: 'server-header-observed',
      kind: 'observation',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
      title: { en: 'HTTP Server Banner Observed', ar: 'رصد ترويسة Server في الاستجابة' },
      evidence: `Server: ${serverHeader}`,
      remediation: { en: 'Informational observation.', ar: 'ملاحظة معلوماتية.' }
    });
  }

  // Cookies
  if (cookies.length === 0) {
    observations.push({
      id: 'no-cookies-observed',
      kind: 'observation',
      severity: 'Informational',
      confidence: 'Confirmed',
      affectedUrl: targetUrl,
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
        affectedUrl: targetUrl,
        title: {
          en: `Cookies Missing Secure, HttpOnly, or SameSite Flags (${insecureCookies.length}/${cookies.length})`,
          ar: `كوكيز تفتقر لخصائص الحماية (${insecureCookies.length}/${cookies.length})`
        },
        evidence: `Cookies missing Secure, HttpOnly, or SameSite: ${cookieNames}`,
        remediation: {
          en: 'Ensure session and security-sensitive cookies include Secure, HttpOnly, and SameSite=Lax or Strict.',
          ar: 'أضف خصائص Secure وHttpOnly وSameSite إلى جميع الكوكيز الحساسة.'
        }
      });
    } else {
      passedControls.push({
        id: 'cookies-hardened',
        kind: 'passed',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: `Observed Cookies Hardened (${cookies.length})`, ar: `جميع الكوكيز محصّنة (${cookies.length})` },
        evidence: `${cookies.length}/${cookies.length} Set-Cookie headers include Secure, HttpOnly, and SameSite`,
        remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
      });
    }
  }

  // 5. Deep Mode Findings: DNS & Email Spoofing, Passive HTML Hygiene, RFC 9116, Live TI
  if (dnsEmailAudit) {
    if (dnsEmailAudit.sharedPaasSuffix && !dnsEmailAudit.spf.present && !dnsEmailAudit.dmarc.present) {
      observations.push({
        id: 'dns-shared-paas-email-na',
        kind: 'observation',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: hostname,
        title: {
          en: `Shared Cloud Subdomain (*.${dnsEmailAudit.sharedPaasSuffix}) — Email DNS Controls Apply to Custom Domains`,
          ar: `نطاق استضافة سحابية مشترك (*.${dnsEmailAudit.sharedPaasSuffix}) — سجلات SPF/DMARC تُطبّق عند ربط دومين خاص`
        },
        evidence: `Hosted on multi-tenant PaaS (${dnsEmailAudit.sharedPaasSuffix}); root DNS SPF/DMARC records belong to the cloud provider and are configured only when attaching a custom domain.`,
        remediation: {
          en: 'When connecting a custom domain, publish strict SPF (-all) and DMARC (p=reject) DNS TXT records.',
          ar: 'عند ربط دومين خاص بالمنصة لاحقاً، يُنصح بإضافة سجلات SPF (-all) وDMARC (p=reject) في إعدادات الـ DNS.'
        }
      });
    } else {
      if (!dnsEmailAudit.spf.present) {
        findings.push({
          id: 'dns-missing-spf',
          kind: 'finding',
          severity: 'Medium',
          confidence: 'Confirmed',
          affectedUrl: dnsEmailAudit.rootDomain,
          title: { en: 'Missing SPF Record (Email Spoofing Risk)', ar: 'غياب سجل SPF (خطر انتحال البريد الإلكتروني)' },
          evidence: `No TXT v=spf1 record found for ${dnsEmailAudit.rootDomain}`,
          remediation: {
            en: 'Publish an SPF TXT record (e.g., v=spf1 ... -all) authorizing legitimate mail servers.',
            ar: 'أضف سجل SPF في DNS لتحديد الخوادم المخوّلة بإرسال البريد باسم النطاق ومنع الانتحال.'
          }
        });
      } else if (dnsEmailAudit.spf.strength === 'weak-pass-all') {
        findings.push({
          id: 'dns-weak-spf',
          kind: 'finding',
          severity: 'High',
          confidence: 'Confirmed',
          affectedUrl: dnsEmailAudit.rootDomain,
          title: { en: 'Permissive SPF Record (+all Allows Any Sender)', ar: 'سجل SPF ضعيف (+all يسمح لأي مرسل بانتحال النطاق)' },
          evidence: dnsEmailAudit.spf.record,
          remediation: { en: 'Replace +all with -all (hard fail) or ~all (soft fail).', ar: 'استبدل +all بـ -all أو ~all في سجل SPF.' }
        });
      } else {
        passedControls.push({
          id: 'dns-spf-valid',
          kind: 'passed',
          severity: 'Informational',
          confidence: 'Confirmed',
          affectedUrl: dnsEmailAudit.rootDomain,
          title: { en: `SPF Anti-Spoofing Record Active (${dnsEmailAudit.spf.strength})`, ar: 'سجل SPF لمكافحة انتحال البريد مفعّل' },
          evidence: dnsEmailAudit.spf.record,
          remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
        });
      }

      if (!dnsEmailAudit.dmarc.present) {
        findings.push({
          id: 'dns-missing-dmarc',
          kind: 'finding',
          severity: 'Medium',
          confidence: 'Confirmed',
          affectedUrl: `_dmarc.${dnsEmailAudit.rootDomain}`,
          title: { en: 'Missing DMARC Policy (_dmarc)', ar: 'غياب سياسة DMARC لحماية البريد من التصيد' },
          evidence: `No TXT v=DMARC1 record found at _dmarc.${dnsEmailAudit.rootDomain}`,
          remediation: {
            en: 'Publish a DMARC record starting with p=quarantine or p=reject to block spoofed domain emails.',
            ar: 'أنشئ سجل DMARC في DNS بسياسة p=quarantine أو p=reject لحظر الرسائل المنتحلة.'
          }
        });
      } else if (dnsEmailAudit.dmarc.policy === 'none') {
        findings.push({
          id: 'dns-dmarc-monitor-only',
          kind: 'finding',
          severity: 'Low',
          confidence: 'Confirmed',
          affectedUrl: `_dmarc.${dnsEmailAudit.rootDomain}`,
          title: { en: 'DMARC Policy Set to Monitoring Only (p=none)', ar: 'سياسة DMARC في وضع المراقبة فقط (p=none)' },
          evidence: dnsEmailAudit.dmarc.record,
          remediation: {
            en: 'Upgrade DMARC policy from p=none to p=quarantine or p=reject once reports are reviewed.',
            ar: 'رقّ سياسة DMARC من p=none إلى p=quarantine أو p=reject لمنع الانتحال فعلياً.'
          }
        });
      } else {
        passedControls.push({
          id: 'dns-dmarc-enforced',
          kind: 'passed',
          severity: 'Informational',
          confidence: 'Confirmed',
          affectedUrl: `_dmarc.${dnsEmailAudit.rootDomain}`,
          title: { en: `DMARC Enforced (p=${dnsEmailAudit.dmarc.policy})`, ar: `سياسة DMARC مفعّلة بقوة (p=${dnsEmailAudit.dmarc.policy})` },
          evidence: dnsEmailAudit.dmarc.record,
          remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
        });
      }
    }

    if (dnsEmailAudit.caa.present) {
      passedControls.push({
        id: 'dns-caa-present',
        kind: 'passed',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: dnsEmailAudit.rootDomain,
        title: { en: 'DNS CAA Certificate Restriction Configured', ar: 'سجل CAA لتقييد جهات إصدار الشهادات مفعّل' },
        evidence: `Authorized CAs: ${dnsEmailAudit.caa.issuers.join(', ') || `${dnsEmailAudit.caa.count} record(s)`}`,
        remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
      });
    } else {
      observations.push({
        id: 'dns-caa-missing',
        kind: 'observation',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: dnsEmailAudit.rootDomain,
        title: { en: 'No DNS CAA Record Found', ar: 'لا يوجد سجل CAA لتقييد جهات إصدار شهادات SSL' },
        evidence: `No CAA records published for ${dnsEmailAudit.rootDomain}`,
        remediation: {
          en: 'Add DNS CAA records specifying which Certificate Authorities are allowed to issue certificates.',
          ar: 'أضف سجل CAA في DNS لتحديد الجهات المخوّلة فقط بإصدار شهادات SSL لنطاقك.'
        }
      });
    }
  }

  if (htmlHygiene?.inspected) {
    if (htmlHygiene.mixedContentCount > 0) {
      findings.push({
        id: 'html-mixed-content',
        kind: 'finding',
        severity: 'Medium',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: `Mixed Content Detected (${htmlHygiene.mixedContentCount} HTTP resources)`, ar: `رصد محتوى مختلط غير مشفر (${htmlHygiene.mixedContentCount} موارد HTTP)` },
        evidence: htmlHygiene.mixedContentSamples.join(' | '),
        remediation: {
          en: 'Update all external script, stylesheet, and iframe references to HTTPS.',
          ar: 'حدّث جميع روابط السكربتات والتنسيقات داخل الصفحة لتستخدم HTTPS بدلاً من HTTP.'
        }
      });
    }
    if (htmlHygiene.insecureFormsCount > 0) {
      findings.push({
        id: 'html-insecure-form',
        kind: 'finding',
        severity: 'High',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: 'HTML Form Submits Over Plaintext HTTP', ar: 'نموذج HTML يرسل البيانات عبر HTTP غير مشفر' },
        evidence: `${htmlHygiene.insecureFormsCount} form(s) with http:// action`,
        remediation: { en: 'Change all form action URLs to HTTPS.', ar: 'غيّر جميع روابط إرسال النماذج (form action) إلى HTTPS.' }
      });
    }
    if (htmlHygiene.missingSriCount > 0) {
      observations.push({
        id: 'html-missing-sri',
        kind: 'observation',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: `Third-Party Scripts Without Subresource Integrity (${htmlHygiene.missingSriCount})`, ar: `سكربتات خارجية بدون فحص سلامة SRI (${htmlHygiene.missingSriCount})` },
        evidence: `External hosts: ${htmlHygiene.missingSriHosts.join(', ')}`,
        remediation: {
          en: 'Add integrity="sha384-..." and crossorigin="anonymous" attributes to static CDN scripts.',
          ar: 'أضف سمة integrity (SRI) لسكربتات CDN الخارجية لضمان عدم التلاعب بها.'
        }
      });
    }
  }

  if (disclosureFiles) {
    if (disclosureFiles.securityTxt.found) {
      passedControls.push({
        id: 'rfc9116-security-txt',
        kind: 'passed',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: `${targetUrl}.well-known/security.txt`,
        title: { en: 'RFC 9116 security.txt Disclosure Policy Present', ar: 'ملف الإفصاح الأمني القياسي security.txt متوفر' },
        evidence: 'GET /.well-known/security.txt → HTTP 200 (Contact directive verified)',
        remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
      });
    } else {
      observations.push({
        id: 'rfc9116-security-txt-missing',
        kind: 'observation',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: `${targetUrl}.well-known/security.txt`,
        title: { en: 'RFC 9116 security.txt Not Published', ar: 'ملف الإفصاح الأمني security.txt غير منشور' },
        evidence: `/.well-known/security.txt returned HTTP ${disclosureFiles.securityTxt.status || 'N/A'}`,
        remediation: {
          en: 'Publish /.well-known/security.txt so security researchers know how to report issues responsibly.',
          ar: 'انشر ملف /.well-known/security.txt لتسهيل تواصل الباحثين الأمنيين معك عند اكتشاف أي خلل.'
        }
      });
    }
  }

  if (threatIntelSummary) {
    const ipSources = threatIntelSummary.ipReputation?.sources || [];
    const feodoListed = ipSources.some((s) => s.status === 'listed-c2');
    const openPhishMatched = (threatIntelSummary.phishingCheck?.externalFeeds || []).some((f) => f.matched);
    if (feodoListed || openPhishMatched) {
      findings.push({
        id: 'ti-reputation-listed',
        kind: 'finding',
        severity: 'Critical',
        confidence: 'Confirmed',
        affectedUrl: targetUrl,
        title: { en: 'Host Flagged in Live Public Threat Intelligence Feed', ar: 'تحذير: الموقع أو خادمه مُدرج في قائمة تهديدات عامة حية' },
        evidence: `${feodoListed ? 'Feodo C2 Blocklist match' : ''} ${openPhishMatched ? 'OpenPhish match' : ''}`.trim(),
        remediation: {
          en: 'Investigate server compromise immediately and request delisting after cleanup.',
          ar: 'راجع الخادم فوراً للتأكد من عدم وجود اختراق أو استضافة صفحات تصيد ثم اطلب رفع الحظر.'
        }
      });
    } else {
      passedControls.push({
        id: 'ti-reputation-clean',
        kind: 'passed',
        severity: 'Informational',
        confidence: 'Confirmed',
        affectedUrl: resolvedIps[0],
        title: { en: 'Clean Public Threat Intelligence Standing', ar: 'سمعة الخادم نظيفة في قواعد التهديدات العالمية' },
        evidence: `IP ${resolvedIps[0]} not listed in Feodo C2 or OpenPhish live feeds`,
        remediation: { en: 'No action needed.', ar: 'لا يلزم إجراء.' }
      });
    }
  }

  // Optional OWASP ZAP Passive Alerts ONLY when explicitly configured on backend
  let zapResult = {
    configured: isZapConfigured(),
    executed: false,
    status: 'not_used',
    alerts: [],
    message: {
      en: 'OWASP ZAP was not used. Passive defensive checks completed directly by CYBER SHIELD AI.',
      ar: 'تم إكمال الفحص الدفاعي السلبي مباشرة عبر محرك CYBER SHIELD AI دون الحاجة لخادم ZAP خارجي.'
    }
  };
  if (isDeepMode && isZapConfigured() && advancedScan?.permittedMethods?.includes('zap-passive-alerts')) {
    zapResult = await runZapPassiveScan(targetUrl);
  }

  const summary = {
    critical: findings.filter((f) => f.severity === 'Critical').length,
    high: findings.filter((f) => f.severity === 'High').length,
    medium: findings.filter((f) => f.severity === 'Medium').length,
    low: findings.filter((f) => f.severity === 'Low').length,
    informational: observations.length,
    passedControls: passedControls.length
  };

  const postureGrade = computeTransparentDefensiveGrade(summary, passedControls.length);

  emit('http-config', 'completed', 96, {
    en: `Compiled ${findings.length} verified findings and Grade ${postureGrade.grade}`,
    ar: `تم تجميع ${findings.length} نتيجة مؤكدة وحساب التقييم ${postureGrade.grade}`
  });

  emit('report-prep', 'running', 98, {
    en: 'Finalizing verified report payload and PDF-ready structure...',
    ar: 'تجهيز التقرير النهائي والملف الجاهز للتصدير بصيغة PDF...'
  });

  const reportPayload = {
    mode: 'live',
    scanMode: isDeepMode ? 'deep' : 'simple',
    scanType: isDeepMode ? 'Deep Defensive Passive Audit' : 'Simple Passive Scan',
    simulated: false,
    scanId: `${isDeepMode ? 'DEEP' : 'PASSIVE'}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    requestedUrl: targetUrl,
    finalUrl: targetUrl,
    hostname,
    resolvedIp: resolvedIps[0],
    resolvedIps,
    httpStatus: response.status,
    contentType,
    responseTimeMs,
    redirects,
    httpUpgrade,
    timestamp: new Date().toISOString(),
    tls: tlsInfo,
    postureGrade,
    dnsEmailAudit,
    htmlHygiene,
    disclosureFiles,
    threatIntel: threatIntelSummary
      ? {
          ipSources: threatIntelSummary.ipReputation?.sources || [],
          geolocation: threatIntelSummary.ipReputation?.geolocation || null,
          openPhishFeeds: threatIntelSummary.phishingCheck?.externalFeeds || []
        }
      : null,
    stages,
    summary,
    findings,
    observations,
    passedControls,
    limitations: [
      `Authorized passive defensive inspection of ${targetUrl} only (read-only HTTPS, TLS, public DNS & CTI reputation).`,
      'Strictly non-intrusive: zero active exploitation, zero fuzzing, zero brute-forcing, and zero site crawling performed.'
    ],
    zap: zapResult
  };

  emit('report-prep', 'completed', 100, {
    en: 'Defensive security audit report ready',
    ar: 'تقرير التدقيق الدفاعي جاهز الآن'
  });

  return reportPayload;
}
