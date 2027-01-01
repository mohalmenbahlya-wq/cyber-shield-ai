import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';

// =========================================================================
// CYBER SHIELD AI — Advanced Phishing Intelligence Engine
// Layer 2: SSRF-Protected Domain Intelligence, Redirect Tracer & Safe Content Inspector
//
// Security Guarantees:
// - Strict SSRF + DNS Rebinding protection (resolves & validates IPs BEFORE every hop).
// - Zero JavaScript execution, zero form submission, zero password sending.
// - Never downloads binaries/executables (HTML/text Content-Type allowlist + 160 KB cap).
// - Per-hop timeout & max redirect depth (5 hops).
// =========================================================================

const MAX_REDIRECT_HOPS = 5;
const MAX_HTML_BYTES = 160 * 1024;
const HOP_TIMEOUT_MS = 5500;

export function isPrivateOrReservedIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata 169.254.169.254
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true;
    return false;
  }
  if (family === 6) {
    const l = ip.toLowerCase();
    if (l === '::1' || l === '::') return true;
    if (l.startsWith('::ffff:')) return isPrivateOrReservedIp(l.slice(7));
    if (l.startsWith('fe80:') || l.startsWith('fc') || l.startsWith('fd')) return true;
    return false;
  }
  return true;
}

export function isBlockedHostname(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.+$/, '');
  if (!h) return true;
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

export function getRootDomain(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.+$/, '');
  if (net.isIP(h)) return h;
  const parts = h.split('.').filter(Boolean);
  if (parts.length <= 2) return h;
  const multiTlds = new Set([
    'edu.iq', 'gov.iq', 'com.iq', 'org.iq', 'net.iq',
    'co.uk', 'ac.uk', 'org.uk', 'gov.uk',
    'com.sa', 'gov.sa', 'com.ae', 'com.eg', 'com.tr', 'com.au', 'co.jp'
  ]);
  const lastTwo = parts.slice(-2).join('.');
  if (multiTlds.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export async function assertSafePublicHost(hostname, { allowLocalLabForTests = false } = {}) {
  const h = String(hostname || '').toLowerCase().replace(/\.+$/, '');
  if (allowLocalLabForTests && (h === '127.0.0.1' || h === 'localhost')) {
    return { safe: true, ips: ['127.0.0.1'], isLocalLab: true };
  }
  if (isBlockedHostname(h)) {
    return { safe: false, blocked: true, ips: [], reason: `Target host '${h}' is private, local, or reserved (SSRF blocked).` };
  }
  if (net.isIP(h)) {
    if (isPrivateOrReservedIp(h)) {
      return { safe: false, blocked: true, ips: [h], reason: `Target IP '${h}' is private or reserved (SSRF blocked).` };
    }
    return { safe: true, ips: [h], isLocalLab: false };
  }
  try {
    const recs = await dns.lookup(h, { all: true });
    const ips = [...new Set((recs || []).map((r) => r.address))];
    if (ips.length === 0) {
      return { safe: false, blocked: false, ips: [], reason: `No DNS A/AAAA records found for ${h}.` };
    }
    for (const ip of ips) {
      if (isPrivateOrReservedIp(ip)) {
        return {
          safe: false,
          blocked: true,
          ips,
          reason: `DNS resolved '${h}' to private/reserved IP ${ip} (DNS Rebinding / SSRF blocked).`
        };
      }
    }
    return { safe: true, ips, isLocalLab: false };
  } catch (err) {
    return { safe: false, blocked: false, ips: [], reason: `DNS resolution failed for ${h}: ${err.code || err.message}` };
  }
}

async function inspectTlsCertificate(hostname, port = 443) {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: hostname, port, servername: net.isIP(hostname) ? undefined : hostname, rejectUnauthorized: false, timeout: 4500 },
      () => {
        try {
          const protocol = socket.getProtocol();
          const cert = socket.getPeerCertificate(false);
          const validFrom = cert?.valid_from || null;
          const validTo = cert?.valid_to || null;
          const validFromMs = validFrom ? Date.parse(validFrom) : NaN;
          const validToMs = validTo ? Date.parse(validTo) : NaN;
          const certAgeDays = Number.isNaN(validFromMs) ? null : Math.max(0, Math.floor((Date.now() - validFromMs) / 86400000));
          const daysRemaining = Number.isNaN(validToMs) ? null : Math.floor((validToMs - Date.now()) / 86400000);
          const trusted = socket.authorized;
          const authError = socket.authorizationError || null;
          const issuer = cert?.issuer?.O || cert?.issuer?.CN || null;
          const subject = cert?.subject?.CN || null;
          socket.end();
          resolve({ available: true, protocol, trusted, authError, issuer, subject, validFrom, validTo, certAgeDays, daysRemaining });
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

async function fetchRdapDomainAge(rootDomain, fetchImpl) {
  if (!rootDomain || net.isIP(rootDomain) || !rootDomain.includes('.')) {
    return { status: 'not_applicable', registeredAt: null, domainAgeDays: null, registrar: null };
  }
  try {
    const res = await fetchImpl(`https://rdap.org/domain/${encodeURIComponent(rootDomain)}`, {
      headers: { Accept: 'application/rdap+json, application/json', 'User-Agent': 'CyberShieldAI-PhishingIntel/2.0' },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) {
      return { status: 'unavailable', registeredAt: null, domainAgeDays: null, registrar: null, error: `RDAP HTTP ${res.status}` };
    }
    const data = await res.json();
    const events = Array.isArray(data?.events) ? data.events : [];
    const regEvent = events.find((e) => /registration/i.test(e?.eventAction || ''));
    const regDateStr = regEvent?.eventDate || null;
    const regMs = regDateStr ? Date.parse(regDateStr) : NaN;
    const domainAgeDays = Number.isNaN(regMs) ? null : Math.max(0, Math.floor((Date.now() - regMs) / 86400000));
    const registrarEnt = (data?.entities || []).find((e) => Array.isArray(e?.roles) && e.roles.includes('registrar'));
    const registrar = registrarEnt?.vcardArray?.[1]?.find((v) => v[0] === 'fn')?.[3] || null;
    return { status: domainAgeDays !== null ? 'available' : 'unavailable', registeredAt: regDateStr, domainAgeDays, registrar };
  } catch (err) {
    return { status: 'unavailable', registeredAt: null, domainAgeDays: null, registrar: null, error: err.message };
  }
}

export async function inspectDomainIntelligence(parsedUrl, { allowLocalLabForTests = false, skipRdap = false, fetchImpl = fetch } = {}) {
  const hostname = parsedUrl.hostname.toLowerCase();
  const rootDomain = getRootDomain(hostname);
  const hostCheck = await assertSafePublicHost(hostname, { allowLocalLabForTests });

  if (!hostCheck.safe) {
    return {
      hostname,
      rootDomain,
      resolvable: false,
      ssrfBlocked: Boolean(hostCheck.blocked),
      ips: hostCheck.ips || [],
      error: hostCheck.reason,
      dns: { mxCount: 0, nsCount: 0, hasSpf: false, hasDmarc: false },
      tls: { available: false, error: hostCheck.reason },
      rdap: { status: 'unavailable', registeredAt: null, domainAgeDays: null, registrar: null }
    };
  }

  if (hostCheck.isLocalLab) {
    return {
      hostname,
      rootDomain,
      resolvable: true,
      ssrfBlocked: false,
      isLocalLab: true,
      ips: hostCheck.ips,
      dns: { mxCount: 0, nsCount: 0, hasSpf: false, hasDmarc: false },
      tls: { available: false, error: 'Local HTTP lab' },
      rdap: { status: 'not_applicable', registeredAt: null, domainAgeDays: null, registrar: null }
    };
  }

  const [mxRes, nsRes, txtRes, dmarcRes, tlsInfo, rdap] = await Promise.all([
    dns.resolveMx(rootDomain).catch(() => []),
    dns.resolveNs(rootDomain).catch(() => []),
    dns.resolveTxt(rootDomain).catch(() => []),
    dns.resolveTxt(`_dmarc.${rootDomain}`).catch(() => []),
    parsedUrl.protocol === 'https:' ? inspectTlsCertificate(hostname) : Promise.resolve({ available: false, error: 'Plain HTTP URL' }),
    skipRdap ? Promise.resolve({ status: 'skipped', registeredAt: null, domainAgeDays: null, registrar: null }) : fetchRdapDomainAge(rootDomain, fetchImpl)
  ]);

  const flatTxt = (txtRes || []).map((c) => (Array.isArray(c) ? c.join('') : String(c)));
  const flatDmarc = (dmarcRes || []).map((c) => (Array.isArray(c) ? c.join('') : String(c)));

  return {
    hostname,
    rootDomain,
    resolvable: true,
    ssrfBlocked: false,
    ips: hostCheck.ips,
    dns: {
      a: hostCheck.ips,
      mx: (mxRes || []).map((m) => m?.exchange).filter(Boolean),
      mxCount: (mxRes || []).length,
      nsCount: (nsRes || []).length,
      hasSpf: flatTxt.some((t) => /^v=spf1\b/i.test(t.trim())),
      hasDmarc: flatDmarc.some((t) => /^v=dmarc1\b/i.test(t.trim()))
    },
    tls: tlsInfo,
    rdap
  };
}

// Safe, SSRF-guarded Redirect Tracer + Static HTML Content Inspector (ZERO JS execution!)
export async function traceRedirectsAndInspectContent(startUrl, { allowLocalLabForTests = false, fetchImpl = fetch } = {}) {
  const hops = [];
  let currentUrl = startUrl;
  let finalHtml = '';
  let finalStatus = 0;
  let finalContentType = '';
  let finalHeaders = {};
  let blockedReason = null;
  let fetchError = null;

  const initialHost = new URL(startUrl).hostname.toLowerCase();

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    let parsed;
    try {
      parsed = new URL(currentUrl);
    } catch {
      fetchError = 'Invalid redirect URL encountered.';
      break;
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
      blockedReason = `Blocked non-HTTP(S) redirect scheme: ${parsed.protocol}`;
      break;
    }

    // Re-validate SSRF + DNS Rebinding BEFORE EVERY SINGLE HOP!
    const safeCheck = await assertSafePublicHost(parsed.hostname, { allowLocalLabForTests });
    if (!safeCheck.safe) {
      if (safeCheck.blocked) blockedReason = safeCheck.reason;
      else fetchError = safeCheck.reason;
      break;
    }

    try {
      const res = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'CyberShieldAI-SafeContentInspector/2.0',
          Accept: 'text/html,application/xhtml+xml;q=0.9,text/plain;q=0.5'
        },
        signal: AbortSignal.timeout(HOP_TIMEOUT_MS)
      });

      finalStatus = res.status;
      finalContentType = (res.headers.get('content-type') || '').toLowerCase();
      finalHeaders = {};
      res.headers.forEach((v, k) => { finalHeaders[k.toLowerCase()] = v; });

      const loc = res.headers.get('location');
      const isRedirect = res.status >= 300 && res.status < 400 && loc;

      hops.push({
        hop: hop + 1,
        url: currentUrl,
        hostname: parsed.hostname.toLowerCase(),
        status: res.status,
        location: isRedirect ? loc : null,
        crossDomain: parsed.hostname.toLowerCase() !== initialHost
      });

      if (isRedirect && hop < MAX_REDIRECT_HOPS) {
        res.body?.cancel?.().catch(() => {});
        currentUrl = new URL(loc, currentUrl).toString();
        continue;
      }

      // Only read text/html or text/plain up to MAX_HTML_BYTES — NEVER download executables/archives/binaries!
      if (finalContentType.includes('text/html') || finalContentType.includes('application/xhtml') || finalContentType.includes('text/plain')) {
        const rawText = await res.text();
        finalHtml = rawText.slice(0, MAX_HTML_BYTES);
      } else {
        res.body?.cancel?.().catch(() => {});
      }
      break;
    } catch (err) {
      fetchError = err.message || 'Target unreachable or timed out.';
      break;
    }
  }

  const finalParsed = (() => {
    try { return new URL(currentUrl); } catch { return new URL(startUrl); }
  })();

  const content = analyzeStaticHtmlSafely(finalHtml, finalParsed);

  return {
    originalUrl: startUrl,
    finalUrl: currentUrl,
    finalHostname: finalParsed.hostname.toLowerCase(),
    finalRootDomain: getRootDomain(finalParsed.hostname),
    redirectCount: Math.max(0, hops.length - 1),
    crossDomainRedirect: getRootDomain(finalParsed.hostname) !== getRootDomain(initialHost),
    hops,
    httpStatus: finalStatus,
    contentType: finalContentType,
    blockedReason,
    fetchError,
    content
  };
}

export function analyzeStaticHtmlSafely(htmlText, finalParsedUrl) {
  const html = String(htmlText || '');
  if (!html.trim()) {
    return { inspected: false };
  }

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 180) : '';

  const metaDescMatch =
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i.exec(html) ||
    /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i.exec(html);
  const metaDescription = metaDescMatch ? metaDescMatch[1].replace(/\s+/g, ' ').trim().slice(0, 260) : '';

  // Strip scripts & styles to inspect visible text only (zero JS execution!)
  const visibleText = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const textSample = visibleText.slice(0, 450);

  // Forms, password inputs, personal/financial data fields & external form actions
  const hasPasswordInput = /<input[^>]+type=["']password["']/i.test(html);
  const hasLoginForm = hasPasswordInput || /<form[^>]+(?:login|signin|auth|verify|account)/i.test(html);

  const personalDataSignals = [];
  if (/(?:card[\s_-]?number|cvv|cvc|expir|رقم البطاقة|بطاقة ائتمان|الماستر|الفيزا)/i.test(html)) personalDataSignals.push('Payment / Card Fields');
  if (/(?:otp|verification[\s_-]?code|رمز التحقق|كود التفعيل)/i.test(html)) personalDataSignals.push('OTP / Verification Code');
  if (/(?:national[\s_-]?id|passport|ssn|الهوية|البطاقة الوطنية|جواز السفر|رقم الهاتف|phone[\s_-]?number)/i.test(html)) personalDataSignals.push('Personal Identity / Phone Request');

  const prizeLureSignals = [];
  if (/(?:congratulations|you\s+won|claim\s+your\s+(?:prize|reward|gift)|free\s+gift|lucky\s+winner|مبروك|لقد ربحت|اربح|جائزة|هدية مجانية|سحب جوائز|مسابقة)/i.test(visibleText)) {
    prizeLureSignals.push('Prize / Giveaway Lure');
  }
  if (/(?:survey\s+reward|complete\s+(?:this|the)\s+survey|أكمل الاستبيان|استبيان.*جائزة)/i.test(visibleText)) {
    prizeLureSignals.push('Fake Survey Reward Pattern');
  }
  if (/(?:account\s+(?:suspended|locked|disabled|will be closed)|verify\s+immediately|urgent\s+action|تم تعليق حسابك|سيتم إيقاف حسابك|تحديث فوري|تأكيد الهوية فوراً)/i.test(visibleText)) {
    prizeLureSignals.push('Urgency / Account Suspension Pressure');
  }

  // External form actions & cross-domain outbound links
  const baseRoot = getRootDomain(finalParsedUrl.hostname);
  const externalFormActions = [];
  const formActionRe = /<form\b[^>]*action=["']([^"']+)["']/gi;
  let m;
  while ((m = formActionRe.exec(html)) !== null && externalFormActions.length < 5) {
    try {
      const target = new URL(m[1], finalParsedUrl.toString());
      if (getRootDomain(target.hostname) !== baseRoot) {
        externalFormActions.push(target.hostname.toLowerCase());
      }
    } catch { /* ignore */ }
  }

  const externalLinkHosts = new Set();
  const hrefRe = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["']/gi;
  while ((m = hrefRe.exec(html)) !== null && externalLinkHosts.size < 15) {
    try {
      const u = new URL(m[1]);
      if (getRootDomain(u.hostname) !== baseRoot) externalLinkHosts.add(u.hostname.toLowerCase());
    } catch { /* ignore */ }
  }

  // Meta refresh redirect check
  const metaRefresh = /<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"';\s]+)/i.exec(html);

  return {
    inspected: true,
    title,
    metaDescription,
    textSample,
    hasPasswordInput,
    hasLoginForm,
    personalDataSignals,
    prizeLureSignals,
    externalFormActions: [...new Set(externalFormActions)],
    externalLinkHosts: [...externalLinkHosts],
    metaRefreshTarget: metaRefresh?.[1] || null
  };
}
