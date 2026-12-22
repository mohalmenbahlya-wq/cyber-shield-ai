import dns from 'node:dns/promises';
import net from 'node:net';
import { analyzePhishingUrl } from './securityTools.js';

// ============================================================
// Cyber Shield Lab — Independent Backend Security Engines
// 1) Safe QR Decoder Analysis (payload parsing, phishing checks, SSRF-safe redirect tracing)
// 2) Voice Deepfake Lab ML Proxy (real HF Router / custom ML endpoint — zero fake scores!)
// ============================================================

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_QR = 30;
const RATE_MAX_VOICE = 15;
const qrBuckets = new Map();
const voiceBuckets = new Map();

function checkBucket(map, ip, maxCount, now = Date.now()) {
  const key = String(ip || 'unknown').split(',')[0].trim();
  const entry = map.get(key);
  if (!entry || now - entry.windowStart >= RATE_WINDOW_MS) {
    map.set(key, { windowStart: now, count: 1 });
    return { ok: true, remaining: maxCount - 1 };
  }
  if (entry.count >= maxCount) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.windowStart + RATE_WINDOW_MS - now) / 1000));
    return { ok: false, retryAfterSeconds };
  }
  entry.count += 1;
  return { ok: true, remaining: maxCount - entry.count };
}

export function checkSafeQrRateLimit(ip, now) {
  return checkBucket(qrBuckets, ip, RATE_MAX_QR, now);
}

export function checkVoiceMlRateLimit(ip, now) {
  return checkBucket(voiceBuckets, ip, RATE_MAX_VOICE, now);
}

// Strict SSRF helpers for redirect chain tracing (checks EVERY hop)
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

export function isPrivateOrReservedIp(ip) {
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

function isBlockedHostname(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.+$/, '');
  if (!h) return true;
  if (net.isIP(h)) return isPrivateOrReservedIp(h);
  if (!h.includes('.')) return true;
  return (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h.endsWith('.lan') ||
    h.endsWith('.home.arpa') ||
    h.endsWith('.localdomain')
  );
}

async function resolveAndValidatePublicHost(hostname) {
  if (isBlockedHostname(hostname)) {
    return { allowed: false, reason: 'Blocked local, internal, or private hostname/IP.' };
  }
  if (net.isIP(hostname)) {
    return { allowed: true, ip: hostname };
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    if (!records || !records.length) {
      return { allowed: false, reason: 'DNS resolution returned no records.' };
    }
    for (const r of records) {
      if (isPrivateOrReservedIp(r.address)) {
        return { allowed: false, reason: `Domain resolves to private/reserved IP (${r.address}).` };
      }
    }
    return { allowed: true, ip: records[0].address };
  } catch (err) {
    return { allowed: false, reason: `DNS lookup failed: ${err.code || err.message}` };
  }
}

const URL_SHORTENERS = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'rb.gy', 'is.gd', 'ow.ly', 'cutt.ly',
  'shorturl.at', 'rebrand.ly', 'goo.gl', 'lnkd.in', 'tiny.cc', 'buff.ly', 's.id'
]);

const LOGIN_LURE_RE = /(login|log-in|signin|sign-in|verify|password|passwd|credential|account|banking|wallet|otp|2fa|reset|unlock|suspended|webmail|secure-login|auth|تسجيل|دخول|تأكيد|تحديث|مصرف|حساب)/i;
const REDIRECT_PARAM_NAMES = new Set(['url', 'redirect', 'redirect_uri', 'next', 'dest', 'destination', 'goto', 'target', 'r', 'to', 'continue', 'return']);

export function parseQrPayload(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    return { type: 'empty', summary: { ar: 'محتوى فارغ', en: 'Empty payload' }, fields: {} };
  }

  const lower = text.toLowerCase();

  // Dangerous executable / browser URI schemes
  if (/^(javascript|vbscript|data|file):/i.test(text)) {
    return {
      type: 'dangerous_scheme',
      scheme: text.split(':')[0].toLowerCase(),
      summary: { ar: 'مخطط URI خطير قابل للتنفيذ أو إخفاء المحتوى', en: 'Potentially dangerous executable/data URI scheme' },
      fields: { scheme: text.split(':')[0].toLowerCase() }
    };
  }

  // HTTP / HTTPS URL
  if (/^https?:\/\//i.test(text)) {
    return {
      type: 'url',
      url: text,
      summary: { ar: 'رابط ويب (URL)', en: 'Web URL' },
      fields: { url: text }
    };
  }

  // Wi-Fi configuration payload
  if (/^WIFI:/i.test(text)) {
    const getField = (k) => {
      const m = new RegExp(`(?:^|[;:])${k}:((?:\\\\.|[^;])*)`, 'i').exec(text.slice(5));
      return m ? m[1].replace(/\\([\\;,:"'])/g, '$1') : '';
    };
    const ssid = getField('S');
    const auth = getField('T') || 'nopass';
    const hidden = /^true$/i.test(getField('H'));
    const hasPassword = Boolean(getField('P'));
    return {
      type: 'wifi',
      summary: { ar: `إعدادات شبكة Wi-Fi (${ssid || 'بدون اسم'})`, en: `Wi-Fi Config (${ssid || 'unnamed'})` },
      fields: { ssid, encryption: auth, hidden, hasPassword }
    };
  }

  // vCard contact
  if (/^BEGIN:VCARD/i.test(text)) {
    const fn = (/^FN:(.*)$/im.exec(text)?.[1] || '').trim();
    const org = (/^ORG:(.*)$/im.exec(text)?.[1] || '').trim();
    const url = (/^URL:(.*)$/im.exec(text)?.[1] || '').trim();
    return {
      type: 'vcard',
      url: /^https?:\/\//i.test(url) ? url : null,
      summary: { ar: `بطاقة اتصال vCard (${fn || 'غير مسمى'})`, en: `vCard Contact (${fn || 'unnamed'})` },
      fields: { name: fn, org, url: url || null }
    };
  }

  // Email / Phone / SMS / Geo / Payment
  if (lower.startsWith('mailto:')) {
    return { type: 'mailto', summary: { ar: 'رابط إرسال بريد إلكتروني', en: 'Email URI' }, fields: { address: text.slice(7).split('?')[0] } };
  }
  if (lower.startsWith('tel:')) {
    return { type: 'tel', summary: { ar: 'رقم هاتف للاتصال المباشر', en: 'Phone Call URI' }, fields: { number: text.slice(4) } };
  }
  if (lower.startsWith('sms:') || lower.startsWith('smsto:')) {
    return { type: 'sms', summary: { ar: 'رسالة نصية SMS جاهزة للإرسال', en: 'Pre-filled SMS URI' }, fields: { raw: text.slice(0, 180) } };
  }
  if (lower.startsWith('geo:')) {
    return { type: 'geo', summary: { ar: 'إحداثيات موقع جغرافي', en: 'Geographic Coordinates URI' }, fields: { coordinates: text.slice(4).split('?')[0] } };
  }
  if (/^(upi|bitcoin|ethereum|pay):/i.test(text)) {
    return {
      type: 'payment',
      scheme: text.split(':')[0].toLowerCase(),
      summary: { ar: 'طلب دفع مالي عبر QR', en: 'Payment URI Request' },
      fields: { scheme: text.split(':')[0].toLowerCase() }
    };
  }

  // Embedded URL inside plain text
  const embeddedUrl = /https?:\/\/[^\s<>"']+/i.exec(text)?.[0] || null;
  if (embeddedUrl) {
    return {
      type: 'text_with_url',
      url: embeddedUrl,
      summary: { ar: 'نص يحتوي على رابط ويب مضمّن', en: 'Plain text containing an embedded URL' },
      fields: { embeddedUrl }
    };
  }

  return {
    type: 'text',
    summary: { ar: 'نص عادي بدون روابط', en: 'Plain text (no URL)' },
    fields: { length: text.length }
  };
}

function defangUrl(raw) {
  return String(raw || '').replace(/^http/i, 'hxxp').replace(/\./g, '[.]');
}

export async function traceSafeRedirects(startUrl, { maxHops = 5, timeoutMs = 4500, fetchImpl = fetch } = {}) {
  const hops = [];
  let currentUrl = startUrl;
  let reachedEnd = false;
  let blockedReason = null;
  let error = null;

  for (let i = 0; i <= maxHops; i += 1) {
    let parsed;
    try {
      parsed = new URL(currentUrl);
    } catch {
      error = 'Malformed URL in redirect chain.';
      break;
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      blockedReason = `Redirected to non-HTTP scheme (${parsed.protocol}).`;
      hops.push({ hop: i, url: currentUrl, defangedUrl: defangUrl(currentUrl), status: null, blocked: true, reason: blockedReason });
      break;
    }

    if (parsed.username || parsed.password) {
      blockedReason = 'Blocked URL containing embedded credentials.';
      hops.push({ hop: i, url: currentUrl, defangedUrl: defangUrl(currentUrl), status: null, blocked: true, reason: blockedReason });
      break;
    }

    if (parsed.port && !['80', '443'].includes(parsed.port)) {
      blockedReason = `Blocked non-standard port (:${parsed.port}).`;
      hops.push({ hop: i, url: currentUrl, defangedUrl: defangUrl(currentUrl), status: null, blocked: true, reason: blockedReason });
      break;
    }

    const guard = await resolveAndValidatePublicHost(parsed.hostname);
    if (!guard.allowed) {
      blockedReason = guard.reason;
      hops.push({ hop: i, url: currentUrl, defangedUrl: defangUrl(currentUrl), status: null, blocked: true, reason: guard.reason });
      break;
    }

    let res;
    try {
      res = await fetchImpl(currentUrl, {
        method: 'HEAD',
        redirect: 'manual',
        headers: { 'User-Agent': 'CyberShieldAI-SafeQR/1.0 (+defensive-link-inspector)' },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (res.status === 405 || res.status === 403 || res.status === 400) {
        res = await fetchImpl(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          headers: { 'User-Agent': 'CyberShieldAI-SafeQR/1.0 (+defensive-link-inspector)', Range: 'bytes=0-0' },
          signal: AbortSignal.timeout(timeoutMs)
        });
        try { await res.body?.cancel(); } catch { /* ignore */ }
      }
    } catch (err) {
      error = err.name === 'TimeoutError' ? 'Connection timed out' : err.message;
      hops.push({ hop: i, url: currentUrl, defangedUrl: defangUrl(currentUrl), status: null, error });
      break;
    }

    const status = res.status;
    const location = res.headers?.get?.('location') || '';
    const isRedirect = [301, 302, 303, 307, 308].includes(status) && Boolean(location);

    hops.push({
      hop: i,
      url: currentUrl,
      defangedUrl: defangUrl(currentUrl),
      hostname: parsed.hostname.toLowerCase(),
      status,
      isRedirect,
      location: isRedirect ? location : null
    });

    if (!isRedirect) {
      reachedEnd = true;
      break;
    }

    if (i === maxHops) {
      error = `Redirect chain exceeded maximum ${maxHops} hops.`;
      break;
    }

    try {
      currentUrl = new URL(location, currentUrl).toString();
    } catch {
      error = 'Invalid Location header in redirect response.';
      break;
    }
  }

  return {
    hops,
    hopCount: Math.max(0, hops.filter((h) => h.isRedirect).length),
    finalUrl: hops.length ? hops[hops.length - 1].url : startUrl,
    reachedEnd,
    blockedReason,
    error
  };
}

function inspectUrlHeuristics(rawUrl, prefix = 'initial') {
  const findings = [];
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return findings;
  }

  const host = parsed.hostname.toLowerCase();
  const fullPath = `${host}${parsed.pathname}${parsed.search}`;

  if (URL_SHORTENERS.has(host)) {
    findings.push({
      id: `${prefix}-shortener`,
      severity: 'medium',
      title: { en: `URL Shortener Detected (${host})`, ar: `استخدام خدمة اختصار روابط (${host})` },
      reason: {
        en: 'Shortened URLs hide the true landing domain until resolved.',
        ar: 'الروابط المختصرة تُخفي اسم الموقع الحقيقي ولا يجب الوثوق بها قبل كشف وجهتها.'
      }
    });
  }

  if (LOGIN_LURE_RE.test(fullPath)) {
    const isMajorOfficial = new Set([
      'accounts.google.com', 'login.microsoftonline.com', 'appleid.apple.com',
      'www.paypal.com', 'github.com', 'www.facebook.com', 'www.instagram.com'
    ]).has(host);
    if (!isMajorOfficial) {
      findings.push({
        id: `${prefix}-login-lure`,
        severity: 'high',
        title: { en: 'Suspicious Login / Credential Prompt Pattern', ar: 'مؤشر توجيه إلى صفحة تسجيل دخول أو تحقق حساسة' },
        reason: {
          en: `URL (${host}) contains authentication or account-verification wording outside major verified login portals.`,
          ar: `الرابط (${host}) يحتوي كلمات مرتبطة بتسجيل الدخول أو تأكيد الحساب خارج البوابات الرسمية المعروفة.`
        }
      });
    }
  }

  // Open-redirect / nested URL parameters
  for (const [k, v] of parsed.searchParams.entries()) {
    if (REDIRECT_PARAM_NAMES.has(k.toLowerCase()) && (/^https?:\/\//i.test(v) || v.includes('%2F%2F'))) {
      findings.push({
        id: `${prefix}-nested-redirect-${k}`,
        severity: 'medium',
        title: { en: `Nested Redirect Parameter ("${k}")`, ar: `معامل إعادة توجيه مضمّن ("${k}")` },
        reason: {
          en: 'Query string forwards users to another URL, which can obscure the final destination.',
          ar: 'معاملات الرابط توجّه المستخدم إلى عنوان آخر قد يختلف عن النطاق الظاهر أولاً.'
        }
      });
      break;
    }
  }

  return findings;
}

export async function analyzeQrPayload({ rawContent, traceRedirects = true, fetchImpl = fetch }) {
  const clean = String(rawContent || '');
  if (!clean.trim()) {
    throw Object.assign(new Error('QR content is empty.'), { statusCode: 400 });
  }
  if (clean.length > 8192) {
    throw Object.assign(new Error('QR payload exceeds safe inspection length (8192 chars).'), { statusCode: 400 });
  }

  const parsed = parseQrPayload(clean);
  const findings = [];
  let urlAnalysis = null;
  let finalUrlAnalysis = null;
  let redirectTrace = null;
  let verdict = 'insufficient_data'; // 'high_risk' | 'medium_risk' | 'low_indicators' | 'insufficient_data'

  if (parsed.type === 'dangerous_scheme') {
    findings.push({
      id: 'dangerous-scheme',
      severity: 'high',
      title: { en: `Dangerous URI Scheme (${parsed.scheme}:)`, ar: `مخطط URI خطير (${parsed.scheme}:)` },
      reason: {
        en: 'QR contains a javascript:, vbscript:, data:, or file: payload that should never be opened or executed.',
        ar: 'يحتوي الرمز على مخطط قد يُنفّذ شيفرة برمجية أو يفتح بيانات مضمّنة — لا تفتحه نهائياً.'
      }
    });
    verdict = 'high_risk';
  } else if (parsed.type === 'wifi') {
    if (String(parsed.fields.encryption).toLowerCase() === 'nopass') {
      findings.push({
        id: 'wifi-open',
        severity: 'medium',
        title: { en: 'Open Unencrypted Wi-Fi Network', ar: 'شبكة Wi-Fi مفتوحة بدون تشفير' },
        reason: {
          en: 'Connecting automatically to an open network exposes unencrypted traffic to interception.',
          ar: 'الاتصال التلقائي بشبكة مفتوحة يعرّض بياناتك غير المشفرة للتنصت.'
        }
      });
      verdict = 'medium_risk';
    } else if (/wep/i.test(String(parsed.fields.encryption))) {
      findings.push({
        id: 'wifi-wep',
        severity: 'high',
        title: { en: 'Obsolete WEP Wi-Fi Encryption', ar: 'تشفير Wi-Fi قديم وضعيف (WEP)' },
        reason: {
          en: 'WEP encryption can be broken rapidly and is unsafe for sensitive connections.',
          ar: 'بروتوكول WEP يمكن كسره بسرعة ولا يوفّر حماية كافية.'
        }
      });
      verdict = 'high_risk';
    } else {
      verdict = 'insufficient_data';
      findings.push({
        id: 'wifi-verify',
        severity: 'info',
        title: { en: 'Verify Physical Network Identity', ar: 'تحقق من هوية الشبكة قبل الاتصال' },
        reason: {
          en: 'Confirm the SSID belongs to a trusted venue before joining.',
          ar: 'تأكد من أن اسم الشبكة يعود فعلاً للجهة الموثوقة قبل الاتصال بها.'
        }
      });
    }
  } else if (parsed.type === 'payment') {
    verdict = 'medium_risk';
    findings.push({
      id: 'payment-verify',
      severity: 'medium',
      title: { en: 'Financial Payment URI — Manual Verification Required', ar: 'طلب دفع مالي — يتطلب تحققاً يدوياً' },
      reason: {
        en: 'QR initiates a payment instruction. Always verify the recipient account and amount before confirming.',
        ar: 'الرمز يفتح طلب دفع مالي؛ تحقق دائماً من هوية المستلم والمبلغ قبل التأكيد.'
      }
    });
  } else if (parsed.url) {
    // Reuse existing real Phishing URL Analyzer engine!
    try {
      urlAnalysis = await analyzePhishingUrl(parsed.url);
      (urlAnalysis.indicators || []).forEach((ind) => {
        findings.push({
          id: `phish-${ind.id}`,
          severity: String(ind.severity || 'medium').toLowerCase(),
          title: ind.title,
          reason: ind.reason
        });
      });
    } catch (err) {
      findings.push({
        id: 'url-parse-error',
        severity: 'medium',
        title: { en: 'Malformed or Unsupported URL', ar: 'صيغة الرابط غير صالحة أو غير مدعومة' },
        reason: { en: err.message, ar: err.message }
      });
    }

    inspectUrlHeuristics(parsed.url, 'initial').forEach((f) => {
      if (!findings.some((x) => x.id.includes('shortener') && f.id.includes('shortener'))) {
        findings.push(f);
      }
    });

    if (traceRedirects && /^https?:\/\//i.test(parsed.url)) {
      redirectTrace = await traceSafeRedirects(parsed.url, { fetchImpl });
      if (redirectTrace.blockedReason) {
        findings.push({
          id: 'redirect-blocked-ssrf',
          severity: 'high',
          title: { en: 'Redirect Chain Blocked (Private/Unsafe Target)', ar: 'تم حظر سلسلة إعادة التوجيه (هدف داخلي أو غير آمن)' },
          reason: {
            en: redirectTrace.blockedReason,
            ar: `حظر الأمان متابعة التوجيه: ${redirectTrace.blockedReason}`
          }
        });
      } else if (redirectTrace.hopCount > 0 && redirectTrace.finalUrl !== parsed.url) {
        if (redirectTrace.hopCount >= 3) {
          findings.push({
            id: 'multi-redirect',
            severity: 'medium',
            title: { en: `Multiple Redirects (${redirectTrace.hopCount} hops)`, ar: `تعدد إعادة التوجيه (${redirectTrace.hopCount} قفزات)` },
            reason: {
              en: 'Multiple hops are often used to evade link filters or obscure the final destination.',
              ar: 'كثرة التحويلات قد تُستخدم لإخفاء الوجهة النهائية أو تجاوز الفلاتر.'
            }
          });
        }
        if (/^https?:\/\//i.test(redirectTrace.finalUrl)) {
          try {
            finalUrlAnalysis = await analyzePhishingUrl(redirectTrace.finalUrl);
            (finalUrlAnalysis.indicators || []).forEach((ind) => {
              const dup = findings.some((x) => x.id === `phish-${ind.id}`);
              if (!dup) {
                findings.push({
                  id: `final-phish-${ind.id}`,
                  severity: String(ind.severity || 'medium').toLowerCase(),
                  title: {
                    en: `[Final Destination] ${ind.title.en}`,
                    ar: `[الوجهة النهائية] ${ind.title.ar}`
                  },
                  reason: ind.reason
                });
              }
            });
          } catch {
            // Non-fatal
          }
          inspectUrlHeuristics(redirectTrace.finalUrl, 'final').forEach((f) => findings.push(f));
        }
      }
    }

    // Strict, honest 4-tier verdict — NEVER claims "100% safe"!
    const hasCritOrHigh = findings.some((f) => f.severity === 'critical' || f.severity === 'high');
    const hasMedium = findings.some((f) => f.severity === 'medium');
    const openPhishUnavailable = urlAnalysis?.externalFeeds?.some((f) => f.status !== 'checked');
    const redirectUnresolved = Boolean(redirectTrace && !redirectTrace.reachedEnd);
    const isShortenerUnresolved = URL_SHORTENERS.has((() => {
      try { return new URL(parsed.url).hostname.toLowerCase(); } catch { return ''; }
    })()) && (!redirectTrace || !redirectTrace.reachedEnd || redirectTrace.finalUrl === parsed.url);

    if (hasCritOrHigh) {
      verdict = 'high_risk';
    } else if (hasMedium) {
      verdict = 'medium_risk';
    } else if (redirectUnresolved || isShortenerUnresolved || openPhishUnavailable) {
      verdict = 'insufficient_data';
    } else {
      verdict = 'low_indicators';
    }
  } else {
    // Plain text / contact / tel / sms / geo without URL
    verdict = parsed.type === 'text' ? 'insufficient_data' : 'low_indicators';
    if (LOGIN_LURE_RE.test(clean) || /(password|otp|bank|urgent|prize|winner|كلمة مرور|رمز التحقق|جائزة)/i.test(clean)) {
      findings.push({
        id: 'text-social-engineering',
        severity: 'medium',
        title: { en: 'Potential Social-Engineering Wording', ar: 'عبارات قد تشير إلى هندسة اجتماعية' },
        reason: {
          en: 'Text mentions sensitive account, verification, or urgency keywords.',
          ar: 'النص يتضمن كلمات حساسة تتعلق بالتحقق أو كلمات المرور أو العجلة.'
        }
      });
      verdict = 'medium_risk';
    }
  }

  return {
    tool: 'Safe QR Decoder',
    analyzedAt: new Date().toISOString(),
    rawContent: clean,
    defangedPreview: parsed.url ? defangUrl(parsed.url) : null,
    payload: parsed,
    verdict,
    verdictLabel: {
      high_risk: { ar: 'خطر مرتفع', en: 'High Risk' },
      medium_risk: { ar: 'خطر متوسط', en: 'Medium Risk' },
      low_indicators: { ar: 'مؤشرات منخفضة (ليست ضماناً للأمان)', en: 'Low Indicators (Not Guaranteed Safe)' },
      insufficient_data: { ar: 'غير كافٍ للحكم', en: 'Insufficient Data' }
    }[verdict],
    neverSafeGuarantee: {
      ar: 'عدم اكتشاف مؤشرات خطر لا يعني أن الرابط آمن بنسبة 100%. راجع النطاق الأصلي قبل الفتح.',
      en: 'Zero detected indicators does NOT guarantee a link is safe. Verify the exact domain before opening.'
    },
    findingsCount: findings.filter((f) => f.severity !== 'info').length,
    findings,
    urlAnalysis,
    finalUrlAnalysis,
    redirectTrace
  };
}

// ============================================================
// 2) VOICE DEEPFAKE LAB — Honest External ML Proxy Integration
// ============================================================
const DEFAULT_HF_DEEPFAKE_MODEL = 'mo-thecreator/Deepfake-audio-detection';
const MAX_AUDIO_ML_BYTES = 10 * 1024 * 1024; // 10 MB

export function detectAudioMagic(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  // WAV: RIFF....WAVE
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WAVE') {
    return { format: 'wav', mime: 'audio/wav' };
  }
  // MP3: ID3 tag or MPEG frame sync
  if (buf.subarray(0, 3).toString('ascii') === 'ID3' || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
    return { format: 'mp3', mime: 'audio/mpeg' };
  }
  // M4A/MP4: ....ftyp
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return { format: 'm4a', mime: 'audio/mp4' };
  }
  // OGG: OggS
  if (buf.subarray(0, 4).toString('ascii') === 'OggS') {
    return { format: 'ogg', mime: 'audio/ogg' };
  }
  // FLAC: fLaC
  if (buf.subarray(0, 4).toString('ascii') === 'fLaC') {
    return { format: 'flac', mime: 'audio/flac' };
  }
  // WebM: EBML header
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { format: 'webm', mime: 'audio/webm' };
  }
  return null;
}

export function getVoiceMlStatus() {
  const customUrl = String(process.env.VOICE_DEEPFAKE_API_URL || '').trim();
  const hfToken = String(process.env.HF_API_TOKEN || process.env.HF_TOKEN || '').trim();
  const hfModel = String(process.env.HF_VOICE_DEEPFAKE_MODEL || DEFAULT_HF_DEEPFAKE_MODEL).trim();

  if (customUrl) {
    return {
      configured: true,
      provider: 'custom-endpoint',
      model: 'Custom Audio Deepfake Model',
      endpointConfigured: true
    };
  }
  if (hfToken) {
    return {
      configured: true,
      provider: 'huggingface-router',
      model: hfModel,
      endpointConfigured: true
    };
  }
  return {
    configured: false,
    provider: 'none',
    model: hfModel,
    requiredEnvVars: ['HF_API_TOKEN', 'VOICE_DEEPFAKE_API_URL (optional alternative)'],
    endpointConfigured: false
  };
}

function normalizeModelPredictions(rawJson) {
  // Expects standard HF array: [{ label: 'fake'|'spoof'|'real'|'bonafide', score: 0..1 }, ...]
  const list = Array.isArray(rawJson) ? rawJson : Array.isArray(rawJson?.predictions) ? rawJson.predictions : null;
  if (!list || !list.length) return null;

  let fakeProb = null;
  let realProb = null;
  const cleaned = list
    .map((item) => ({
      label: String(item?.label || '').trim(),
      score: Number(item?.score)
    }))
    .filter((item) => item.label && Number.isFinite(item.score));

  if (!cleaned.length) return null;

  for (const item of cleaned) {
    const l = item.label.toLowerCase();
    if (/(fake|spoof|synthetic|ai|generated|cloned|deepfake)/.test(l)) {
      fakeProb = fakeProb === null ? item.score : Math.max(fakeProb, item.score);
    } else if (/(real|bonafide|bona_fide|human|authentic|genuine)/.test(l)) {
      realProb = realProb === null ? item.score : Math.max(realProb, item.score);
    }
  }

  if (fakeProb === null && realProb !== null) fakeProb = Math.max(0, Math.min(1, 1 - realProb));
  if (realProb === null && fakeProb !== null) realProb = Math.max(0, Math.min(1, 1 - fakeProb));

  return {
    rawLabels: cleaned,
    fakeProbability: fakeProb !== null ? Number(fakeProb.toFixed(4)) : null,
    realProbability: realProb !== null ? Number(realProb.toFixed(4)) : null,
    confidence: fakeProb !== null && realProb !== null ? Number(Math.max(fakeProb, realProb).toFixed(4)) : null
  };
}

export async function analyzeVoiceWithMl(audioBuffer, { fetchImpl = fetch } = {}) {
  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    throw Object.assign(new Error('Audio payload is empty.'), { statusCode: 400 });
  }
  if (audioBuffer.length > MAX_AUDIO_ML_BYTES) {
    throw Object.assign(new Error('Audio snippet exceeds 10 MB ML inference limit.'), { statusCode: 413 });
  }
  const magic = detectAudioMagic(audioBuffer);
  if (!magic) {
    throw Object.assign(new Error('Unsupported or corrupted audio binary signature (expected WAV, MP3, M4A, OGG, FLAC, or WebM).'), { statusCode: 400 });
  }

  const status = getVoiceMlStatus();
  if (!status.configured) {
    return {
      configured: false,
      status: 'not_configured',
      provider: 'none',
      model: status.model,
      detectedFormat: magic.format,
      fakeProbability: null,
      realProbability: null,
      confidence: null,
      requiredEnvVars: status.requiredEnvVars,
      message: {
        ar: 'نموذج كشف التزييف الصوتي (ML) غير مهيأ على الخادم بعد. أضف متغير البيئة HF_API_TOKEN (أو VOICE_DEEPFAKE_API_URL) لتفعيل التنبؤ الحقيقي. لم يتم توليد أي نسبة تزييف وهمية.',
        en: 'External ML deepfake model is not configured on this server. Set HF_API_TOKEN (or VOICE_DEEPFAKE_API_URL) to enable real inference. No synthetic probability was fabricated.'
      }
    };
  }

  const customUrl = String(process.env.VOICE_DEEPFAKE_API_URL || '').trim();
  const hfToken = String(process.env.HF_API_TOKEN || process.env.HF_TOKEN || '').trim();
  const targetUrl = customUrl || `https://router.huggingface.co/hf-inference/models/${encodeURIComponent(status.model).replace(/%2F/g, '/')}`;

  const headers = { 'Content-Type': magic.mime };
  if (customUrl && process.env.VOICE_DEEPFAKE_API_KEY) {
    headers.Authorization = `Bearer ${process.env.VOICE_DEEPFAKE_API_KEY}`;
  } else if (!customUrl && hfToken) {
    headers.Authorization = `Bearer ${hfToken}`;
  }

  let res;
  try {
    res = await fetchImpl(targetUrl, {
      method: 'POST',
      headers,
      body: audioBuffer,
      signal: AbortSignal.timeout(25000)
    });
  } catch (err) {
    return {
      configured: true,
      status: 'upstream_error',
      provider: status.provider,
      model: status.model,
      detectedFormat: magic.format,
      fakeProbability: null,
      realProbability: null,
      confidence: null,
      message: {
        ar: `تعذر الاتصال بمحرك الذكاء الاصطناعي الصوتي: ${err.message}`,
        en: `Failed to reach ML inference endpoint: ${err.message}`
      }
    };
  }

  const bodyJson = await res.json().catch(() => null);

  if (res.status === 503 && bodyJson?.estimated_time) {
    return {
      configured: true,
      status: 'model_loading',
      provider: status.provider,
      model: status.model,
      detectedFormat: magic.format,
      estimatedSeconds: Math.ceil(Number(bodyJson.estimated_time) || 20),
      fakeProbability: null,
      realProbability: null,
      confidence: null,
      message: {
        ar: `نموذج الكشف يبدأ التشغيل حالياً (Cold Start). حاول مجدداً بعد ${Math.ceil(Number(bodyJson.estimated_time) || 20)} ثانية.`,
        en: `ML model is warming up. Retry in ~${Math.ceil(Number(bodyJson.estimated_time) || 20)}s.`
      }
    };
  }

  if (!res.ok) {
    return {
      configured: true,
      status: res.status === 401 || res.status === 403 ? 'auth_error' : res.status === 429 ? 'rate_limited' : 'upstream_error',
      httpStatus: res.status,
      provider: status.provider,
      model: status.model,
      detectedFormat: magic.format,
      fakeProbability: null,
      realProbability: null,
      confidence: null,
      message: {
        ar: `أرجع مزود النموذج خطأ HTTP ${res.status}. ${bodyJson?.error || ''}`.trim(),
        en: `ML provider returned HTTP ${res.status}. ${bodyJson?.error || ''}`.trim()
      }
    };
  }

  const normalized = normalizeModelPredictions(bodyJson);
  if (!normalized || normalized.fakeProbability === null) {
    return {
      configured: true,
      status: 'unexpected_response',
      provider: status.provider,
      model: status.model,
      detectedFormat: magic.format,
      fakeProbability: null,
      realProbability: null,
      confidence: null,
      message: {
        ar: 'أرجع النموذج استجابة غير متوقعة لا تحتوي على تصنيفات real/fake واضحة.',
        en: 'Model returned an unrecognized payload without real/fake probability labels.'
      }
    };
  }

  return {
    configured: true,
    status: 'ok',
    provider: status.provider,
    model: status.model,
    detectedFormat: magic.format,
    ...normalized,
    probabilisticNotice: {
      ar: 'النتيجة احتمالية ومبنية على نموذج تعلم آلي وقد تتأثر بضغط الصوت أو الضوضاء — وليست إثباتاً قطعياً لهوية المتحدث أو مصدره.',
      en: 'Results are probabilistic ML estimates affected by compression/noise and are NOT definitive proof of speaker identity or origin.'
    }
  };
}
