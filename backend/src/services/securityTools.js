import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

// Shared short-lived caches for public CTI feeds
let openPhishCache = { urls: null, fetchedAt: 0, error: null };
let feodoCache = { ips: null, raw: null, fetchedAt: 0, error: null };
const FEED_TTL_MS = 5 * 60 * 1000;

const EICAR_SHA256 = '275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f';

function defangUrl(raw) {
  return String(raw || '').replace(/^http/i, 'hxxp').replace(/\./g, '[.]');
}

async function getOpenPhishSet() {
  if (openPhishCache.urls && Date.now() - openPhishCache.fetchedAt < FEED_TTL_MS) {
    return { ok: true, urls: openPhishCache.urls, source: 'OpenPhish Community Feed' };
  }
  try {
    const res = await fetch('https://openphish.com/feed.txt', {
      headers: { 'User-Agent': 'CyberShieldAI-PhishingAnalyzer/1.0' },
      signal: AbortSignal.timeout(7000)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const list = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.startsWith('http'));
    openPhishCache = { urls: list, fetchedAt: Date.now(), error: null };
    return { ok: true, urls: list, source: 'OpenPhish Community Feed' };
  } catch (err) {
    return { ok: false, urls: [], source: 'OpenPhish Community Feed', error: err.message };
  }
}

async function getFeodoIpSet() {
  if (feodoCache.ips && Date.now() - feodoCache.fetchedAt < FEED_TTL_MS) {
    return { ok: true, ips: feodoCache.ips, raw: feodoCache.raw };
  }
  try {
    const res = await fetch('https://feodotracker.abuse.ch/downloads/ipblocklist_recommended.json', {
      headers: { Accept: 'application/json', 'User-Agent': 'CyberShieldAI-IPChecker/1.0' },
      signal: AbortSignal.timeout(7000)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const map = new Map();
    if (Array.isArray(data)) {
      data.forEach((item) => {
        if (item.ip_address) map.set(item.ip_address, item);
      });
    }
    feodoCache = { ips: map, raw: data, fetchedAt: Date.now(), error: null };
    return { ok: true, ips: map, raw: data };
  } catch (err) {
    return { ok: false, ips: new Map(), raw: [], error: err.message };
  }
}

// 1. PHISHING URL ANALYZER
export async function analyzePhishingUrl(rawUrl) {
  const input = String(rawUrl || '').trim();
  if (!input) {
    const err = new Error('Target URL is required.');
    err.statusCode = 400;
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(input.startsWith('http://') || input.startsWith('https://') ? input : `https://${input}`);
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

  const hostname = parsed.hostname.toLowerCase();
  const indicators = [];

  if (net.isIP(hostname)) {
    indicators.push({
      id: 'ip-host',
      severity: 'High',
      title: { en: 'Raw IP Address Used Instead of Domain', ar: 'استخدام عنوان IP مباشر بدلاً من اسم نطاق' },
      reason: {
        en: `Hostname is an IP address (${hostname}), a common evasion pattern in phishing links.`,
        ar: `الرابط يستخدم عنوان IP (${hostname}) بدلاً من نطاق رسمي، وهو مؤشر شائع في روابط التصيد.`
      }
    });
  }

  if (hostname.includes('xn--')) {
    indicators.push({
      id: 'punycode-idn',
      severity: 'High',
      title: { en: 'Punycode / IDN Homograph Pattern (xn--)', ar: 'نمط نطاق دولي Punycode (xn--)' },
      reason: {
        en: 'Domain contains xn-- punycode labels, which can visually imitate trusted brands.',
        ar: 'يحتوي النطاق على ترميز xn-- الذي قد يُستخدم لمحاكاة أسماء علامات تجارية بأحرف متشابهة.'
      }
    });
  }

  if (parsed.username || parsed.password || input.includes('@')) {
    indicators.push({
      id: 'at-symbol',
      severity: 'High',
      title: { en: 'Embedded Credentials / "@" Trick in URL', ar: 'وجود رمز @ أو بيانات مضمنة في الرابط' },
      reason: {
        en: 'The "@" symbol in a URL authority can disguise the true destination domain.',
        ar: 'وجود رمز @ قبل النطاق قد يُستخدم لخداع المستخدم وإخفاء الوجهة الحقيقية.'
      }
    });
  }

  if (parsed.protocol === 'http:') {
    indicators.push({
      id: 'plain-http',
      severity: 'Medium',
      title: { en: 'Unencrypted HTTP Transport', ar: 'نقل غير مشفر عبر HTTP' },
      reason: {
        en: 'Link uses plain HTTP instead of HTTPS, exposing any submitted form data in transit.',
        ar: 'الرابط لا يستخدم HTTPS المشفر مما يعرض أي بيانات مدخلة للانكشاف أثناء النقل.'
      }
    });
  }

  const labels = hostname.split('.').filter(Boolean);
  if (labels.length >= 4) {
    indicators.push({
      id: 'deep-subdomains',
      severity: 'Medium',
      title: { en: `Excessive Subdomain Depth (${labels.length} labels)`, ar: `تعدد النطاقات الفرعية بشكل مفرط (${labels.length} أجزاء)` },
      reason: {
        en: 'Phishing links often stack brand names as subdomains before an unrelated root domain.',
        ar: 'تعتمد روابط التصيد أحياناً على تكديس أسماء معروفة كنطاقات فرعية قبل نطاق مختلف.'
      }
    });
  }

  if (parsed.toString().length > 90) {
    indicators.push({
      id: 'long-url',
      severity: 'Low',
      title: { en: `Unusually Long URL (${parsed.toString().length} chars)`, ar: `رابط طويل بشكل غير معتاد (${parsed.toString().length} حرف)` },
      reason: {
        en: 'Long query strings and redirect parameters can obscure the target host on mobile screens.',
        ar: 'الروابط الطويلة جداً تُستخدم أحياناً لإخفاء اسم النطاق الحقيقي في شاشات الهواتف.'
      }
    });
  }

  const suspiciousTlds = new Set(['tk', 'ml', 'ga', 'cf', 'gq', 'xyz', 'top', 'click', 'zip', 'mov']);
  const tld = labels[labels.length - 1] || '';
  if (suspiciousTlds.has(tld)) {
    indicators.push({
      id: 'high-risk-tld',
      severity: 'Medium',
      title: { en: `High-Abuse TLD (.${tld})`, ar: `امتداد نطاق عالي المخاطر (.${tld})` },
      reason: {
        en: `The .${tld} TLD is frequently observed in disposable phishing campaigns.`,
        ar: `الامتداد .${tld} يُستغل بكثرة في حملات التصيد المؤقتة.`
      }
    });
  }

  const shorteners = new Set(['bit.ly', 'tinyurl.com', 't.co', 'rb.gy', 'is.gd', 'ow.ly', 'cutt.ly']);
  if (shorteners.has(hostname)) {
    indicators.push({
      id: 'url-shortener',
      severity: 'Medium',
      title: { en: 'URL Shortener Obscures Final Destination', ar: 'خدمة اختصار روابط تخفي الوجهة النهائية' },
      reason: {
        en: 'Shortened links hide the actual landing domain until opened.',
        ar: 'الروابط المختصرة تخفي النطاق النهائي الحقيقي قبل فتحها.'
      }
    });
  }

  const lureMatch = /(login|verify|signin|account|update|secure|wallet|banking|microsoft|paypal|apple|office365)/i.exec(
    `${hostname}${parsed.pathname}`
  );
  const officialWhitelist = new Set(['login.microsoftonline.com', 'appleid.apple.com', 'www.paypal.com', 'accounts.google.com']);
  if (lureMatch && !officialWhitelist.has(hostname)) {
    indicators.push({
      id: 'lure-keywords',
      severity: 'Medium',
      title: { en: `Credential-Lure Keyword Detected ("${lureMatch[1]}")`, ar: `رصد كلمة استدراج حساسة ("${lureMatch[1]}")` },
      reason: {
        en: `URL contains authentication/brand keyword "${lureMatch[1]}" outside an allowlisted official login host.`,
        ar: `يحتوي الرابط على كلمة "${lureMatch[1]}" خارج النطاقات الرسمية الموثوقة، لذا يجب التحقق من هوية النطاق بدقة.`
      }
    });
  }

  // Real OpenPhish Community Feed Lookup
  const openPhish = await getOpenPhishSet();
  const normalizedNoSlash = parsed.toString().replace(/\/+$/, '').toLowerCase();
  const openPhishMatched = openPhish.ok
    ? openPhish.urls.some((u) => {
        const uNorm = u.replace(/\/+$/, '').toLowerCase();
        try {
          return uNorm === normalizedNoSlash || new URL(u).hostname.toLowerCase() === hostname;
        } catch {
          return uNorm === normalizedNoSlash;
        }
      })
    : false;

  if (openPhishMatched) {
    indicators.unshift({
      id: 'openphish-match',
      severity: 'Critical',
      title: { en: 'Confirmed Match in OpenPhish Live Feed', ar: 'تطابق مؤكد في قاعدة OpenPhish المباشرة' },
      reason: {
        en: 'This URL or hostname appears in the live OpenPhish active phishing feed.',
        ar: 'تم العثور على هذا الرابط أو النطاق ضمن تغذية OpenPhish النشطة للتصيد الإلكتروني.'
      }
    });
  }

  const highOrCrit = indicators.filter((i) => i.severity === 'Critical' || i.severity === 'High').length;
  let riskLevel = 'low';
  if (openPhishMatched || highOrCrit >= 2 || indicators.length >= 3) riskLevel = 'high';
  else if (indicators.length >= 1) riskLevel = 'medium';

  return {
    tool: 'Phishing URL Analyzer',
    analyzedAt: new Date().toISOString(),
    defangedUrl: defangUrl(parsed.toString()),
    hostname,
    protocol: parsed.protocol.replace(':', '').toUpperCase(),
    riskLevel,
    indicatorCount: indicators.length,
    indicators,
    externalFeeds: [
      {
        name: 'OpenPhish Community Feed',
        status: openPhish.ok ? 'checked' : 'unavailable',
        matched: openPhishMatched,
        feedSize: openPhish.ok ? openPhish.urls.length : 0,
        error: openPhish.error || null
      }
    ]
  };
}

// 2. FILE HASH ANALYZER
export async function analyzeFileHash({ fileBuffer, fileName, fileSize, sha256Input }) {
  let sha256 = '';
  let sha1 = null;
  let md5 = null;
  let sourceType = 'hash';

  if (fileBuffer && Buffer.isBuffer(fileBuffer) && fileBuffer.length > 0) {
    sourceType = 'file-upload';
    sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');
    sha1 = crypto.createHash('sha1').update(fileBuffer).digest('hex');
    md5 = crypto.createHash('md5').update(fileBuffer).digest('hex');
  } else if (sha256Input) {
    const clean = String(sha256Input).trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(clean)) {
      const err = new Error('Invalid SHA-256 hash. Expected 64 hexadecimal characters.');
      err.statusCode = 400;
      throw err;
    }
    sha256 = clean;
  } else {
    const err = new Error('Upload a file or enter a valid SHA-256 hash.');
    err.statusCode = 400;
    throw err;
  }

  const isEicar = sha256 === EICAR_SHA256;
  const tiSources = [];

  // Source A: CIRCL Hashlookup (Keyless public CERT known-software / NSRL DB)
  try {
    const circlRes = await fetch(`https://hashlookup.circl.lu/lookup/sha256/${sha256}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'CyberShieldAI-HashAnalyzer/1.0' },
      signal: AbortSignal.timeout(7000)
    });
    if (circlRes.status === 200) {
      const info = await circlRes.json();
      tiSources.push({
        name: 'CIRCL Hashlookup (CERT-LU)',
        status: 'matched-known-software',
        detail: info.FileName
          ? `Known file in CIRCL/NSRL DB: ${info.FileName} (${info['ProductCode']?.ProductName || info.source || 'verified catalog'})`
          : 'Found in CIRCL known-software database.',
        raw: { fileName: info.FileName, source: info.source, trust: info['hashlookup:trust'] }
      });
    } else if (circlRes.status === 404) {
      tiSources.push({
        name: 'CIRCL Hashlookup (CERT-LU)',
        status: 'not-found',
        detail: 'Hash not present in CIRCL known-software (NSRL) catalog (this is normal for custom/private files).'
      });
    } else {
      tiSources.push({
        name: 'CIRCL Hashlookup (CERT-LU)',
        status: 'unavailable',
        detail: `External API returned HTTP ${circlRes.status}`
      });
    }
  } catch (err) {
    tiSources.push({
      name: 'CIRCL Hashlookup (CERT-LU)',
      status: 'unavailable',
      detail: `External lookup failed: ${err.message}`
    });
  }

  // Source B: Optional VirusTotal v3 (only if VIRUSTOTAL_API_KEY configured on backend)
  if (process.env.VIRUSTOTAL_API_KEY) {
    try {
      const vtRes = await fetch(`https://www.virustotal.com/api/v3/files/${sha256}`, {
        headers: { 'x-apikey': process.env.VIRUSTOTAL_API_KEY.trim() },
        signal: AbortSignal.timeout(8000)
      });
      if (vtRes.status === 200) {
        const vtData = await vtRes.json();
        const stats = vtData?.data?.attributes?.last_analysis_stats || {};
        tiSources.push({
          name: 'VirusTotal v3',
          status: stats.malicious > 0 ? 'malicious-flagged' : 'checked',
          detail: `Malicious: ${stats.malicious ?? 0}, Suspicious: ${stats.suspicious ?? 0}, Undetected: ${stats.undetected ?? 0}`
        });
      } else if (vtRes.status === 404) {
        tiSources.push({
          name: 'VirusTotal v3',
          status: 'not-found',
          detail: 'Hash not found in VirusTotal.'
        });
      } else {
        tiSources.push({
          name: 'VirusTotal v3',
          status: 'unavailable',
          detail: `VirusTotal returned HTTP ${vtRes.status}`
        });
      }
    } catch (err) {
      tiSources.push({
        name: 'VirusTotal v3',
        status: 'unavailable',
        detail: err.message
      });
    }
  } else {
    tiSources.push({
      name: 'VirusTotal v3',
      status: 'not-configured',
      detail: 'API key not configured on backend (set VIRUSTOTAL_API_KEY to enable).'
    });
  }

  // Source C: Optional abuse.ch MalwareBazaar (only if ABUSECH_AUTH_KEY configured)
  if (process.env.ABUSECH_AUTH_KEY) {
    try {
      const body = new URLSearchParams({ query: 'get_info', hash: sha256 });
      const mbRes = await fetch('https://mb-api.abuse.ch/api/v1/', {
        method: 'POST',
        headers: { 'Auth-Key': process.env.ABUSECH_AUTH_KEY.trim() },
        body,
        signal: AbortSignal.timeout(8000)
      });
      const mbData = await mbRes.json();
      tiSources.push({
        name: 'abuse.ch MalwareBazaar',
        status: mbData.query_status === 'ok' ? 'malicious-flagged' : mbData.query_status || 'checked',
        detail:
          mbData.query_status === 'ok'
            ? `Matched malware sample: ${mbData.data?.[0]?.signature || 'Flagged'}`
            : `Query status: ${mbData.query_status}`
      });
    } catch (err) {
      tiSources.push({
        name: 'abuse.ch MalwareBazaar',
        status: 'unavailable',
        detail: err.message
      });
    }
  } else {
    tiSources.push({
      name: 'abuse.ch MalwareBazaar',
      status: 'not-configured',
      detail: 'Auth-Key not configured on backend (set ABUSECH_AUTH_KEY to enable).'
    });
  }

  return {
    tool: 'File Hash Analyzer',
    analyzedAt: new Date().toISOString(),
    sourceType,
    fileName: fileName || null,
    fileSizeBytes: fileSize ?? (fileBuffer ? fileBuffer.length : null),
    hashes: { sha256, sha1, md5 },
    isEicarTestHash: isEicar,
    tiSources
  };
}

// 3. SECURITY LOG ANALYZER
export function analyzeSecurityLogs({ content, fileName }) {
  const raw = String(content || '');
  if (!raw.trim()) {
    const err = new Error('Log file content is empty.');
    err.statusCode = 400;
    throw err;
  }

  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const ipRegex = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

  let failedAuthCount = 0;
  let successAuthCount = 0;
  let httpErrorCount = 0;
  let suspiciousPathCount = 0;

  const ipStats = new Map();
  const targetedUsers = new Map();
  const suspiciousPaths = new Map();
  const flaggedLines = [];

  const ensureIp = (ip) => {
    if (!ipStats.has(ip)) {
      ipStats.set(ip, { ip, totalEvents: 0, failedAuth: 0, httpErrors: 0, suspiciousProbes: 0 });
    }
    return ipStats.get(ip);
  };

  lines.forEach((line, idx) => {
    const ips = line.match(ipRegex) || [];
    const primaryIp = ips[0] || null;
    if (primaryIp) ensureIp(primaryIp).totalEvents += 1;

    const isFailedAuth =
      /failed password|authentication failure|invalid user|eventid[":\s=]+4625|login failed|401\b/i.test(line);
    const isSuccessAuth = /accepted password|accepted publickey|eventid[":\s=]+4624|login succeeded/i.test(line);
    const isHttpError = /\s(401|403|404|500|502)\s/.test(line);
    const pathMatch = /(\/\.env|\/wp-login\.php|\/wp-admin|\/phpmyadmin|\/etc\/passwd|\.\.\/|<script|union\s+select)/i.exec(line);

    if (isFailedAuth) {
      failedAuthCount += 1;
      if (primaryIp) ensureIp(primaryIp).failedAuth += 1;

      const userMatch = /(?:invalid user|for(?: invalid user)?|user[=:\s]+)\s*([a-zA-Z0-9._-]+)/i.exec(line);
      if (userMatch?.[1]) {
        const u = userMatch[1].toLowerCase();
        targetedUsers.set(u, (targetedUsers.get(u) || 0) + 1);
      }
      if (flaggedLines.length < 15) {
        flaggedLines.push({ lineNumber: idx + 1, category: 'Failed Auth', ip: primaryIp, text: line.slice(0, 180) });
      }
    }

    if (isSuccessAuth) {
      successAuthCount += 1;
    }

    if (isHttpError) {
      httpErrorCount += 1;
      if (primaryIp) ensureIp(primaryIp).httpErrors += 1;
    }

    if (pathMatch) {
      suspiciousPathCount += 1;
      const p = pathMatch[1].toLowerCase();
      suspiciousPaths.set(p, (suspiciousPaths.get(p) || 0) + 1);
      if (primaryIp) ensureIp(primaryIp).suspiciousProbes += 1;
      if (flaggedLines.length < 15) {
        flaggedLines.push({ lineNumber: idx + 1, category: 'Suspicious Probe', ip: primaryIp, text: line.slice(0, 180) });
      }
    }
  });

  const ipSummary = Array.from(ipStats.values())
    .map((entry) => ({
      ...entry,
      riskScore: entry.failedAuth * 3 + entry.suspiciousProbes * 4 + entry.httpErrors,
      flagged: entry.failedAuth >= 3 || entry.suspiciousProbes >= 1 || entry.httpErrors >= 10
    }))
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 15);

  const topTargetedUsers = Array.from(targetedUsers.entries())
    .map(([username, count]) => ({ username, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const topSuspiciousPaths = Array.from(suspiciousPaths.entries())
    .map(([path, count]) => ({ path, count }))
    .sort((a, b) => b.count - a.count);

  return {
    tool: 'Security Log Analyzer',
    analyzedAt: new Date().toISOString(),
    fileName: fileName || 'pasted-log.txt',
    totalLines: lines.length,
    summary: {
      failedAuthCount,
      successAuthCount,
      httpErrorCount,
      suspiciousPathCount,
      uniqueIps: ipStats.size,
      flaggedIpsCount: ipSummary.filter((i) => i.flagged).length
    },
    topIps: ipSummary,
    targetedUsers: topTargetedUsers,
    suspiciousPaths: topSuspiciousPaths,
    sampleFlaggedLines: flaggedLines
  };
}

// 4. IP REPUTATION CHECKER
function isPrivateIpAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  const lower = ip.toLowerCase();
  return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd');
}

export async function resolvePublicGeoInfo(ip) {
  // 1. Primary: ipwho.is
  try {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(5000) });
    const g = await r.json();
    if (g?.success && g.country) {
      return {
        ok: true,
        provider: 'ipwho.is ASN & Geo',
        country: g.country,
        countryCode: g.country_code || null,
        region: g.region || null,
        city: g.city || null,
        asn: g.connection?.asn ? `AS${g.connection.asn}` : null,
        isp: g.connection?.isp || g.connection?.org || null,
        domain: g.connection?.domain || null
      };
    }
  } catch {
    // Fallback below
  }

  // 2. Fallback: ip-api.com (reliable from shared cloud IPs like Render)
  try {
    const r = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,regionName,city,isp,org,as`,
      { signal: AbortSignal.timeout(5000) }
    );
    const g = await r.json();
    if (g?.status === 'success' && g.country) {
      const asnMatch = /^(AS\d+)/i.exec(String(g.as || ''));
      return {
        ok: true,
        provider: 'ip-api ASN & Geo',
        country: g.country,
        countryCode: g.countryCode || null,
        region: g.regionName || null,
        city: g.city || null,
        asn: asnMatch ? asnMatch[1].toUpperCase() : null,
        isp: g.isp || g.org || null,
        domain: null
      };
    }
  } catch {
    // Fallback below
  }

  // 3. Secondary Fallback: ipapi.co
  try {
    const r = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, { signal: AbortSignal.timeout(5000) });
    const g = await r.json();
    if (!g?.error && g?.country_name) {
      return {
        ok: true,
        provider: 'ipapi.co ASN & Geo',
        country: g.country_name,
        countryCode: g.country_code || null,
        region: g.region || null,
        city: g.city || null,
        asn: g.asn || null,
        isp: g.org || null,
        domain: null
      };
    }
  } catch {
    // Exhausted fallbacks
  }

  return { ok: false, provider: 'Public ASN & Geo', error: 'Lookup unavailable from external providers' };
}

export async function checkIpReputation(rawIp) {
  const ip = String(rawIp || '').trim();
  const version = net.isIP(ip);
  if (!version) {
    const err = new Error('Invalid IPv4 or IPv6 address.');
    err.statusCode = 400;
    throw err;
  }

  const isPrivate = isPrivateIpAddress(ip);
  if (isPrivate) {
    return {
      tool: 'IP Reputation Checker',
      analyzedAt: new Date().toISOString(),
      ip,
      ipVersion: `IPv${version}`,
      scope: 'private-reserved',
      reverseDns: [],
      geolocation: null,
      sources: [
        {
          name: 'Scope Check',
          status: 'private',
          detail: 'Private / Reserved / Loopback IP address (RFC 1918 / Loopback). Not queried against public threat feeds.'
        }
      ]
    };
  }

  const [rdnsRes, geoRes, sansRes, feodoRes] = await Promise.allSettled([
    dns.reverse(ip),
    resolvePublicGeoInfo(ip),
    fetch(`https://isc.sans.edu/api/ip/${encodeURIComponent(ip)}?json`, { signal: AbortSignal.timeout(7000) }).then((r) => r.json()),
    getFeodoIpSet()
  ]);

  const sources = [];
  let geolocation = null;

  if (geoRes.status === 'fulfilled' && geoRes.value?.ok) {
    const g = geoRes.value;
    geolocation = {
      country: g.country,
      countryCode: g.countryCode,
      region: g.region,
      city: g.city,
      asn: g.asn,
      isp: g.isp,
      domain: g.domain
    };
    sources.push({
      name: g.provider,
      status: 'reachable',
      detail: `${g.country || 'Unknown'} • ${geolocation.asn || ''} ${geolocation.isp || ''}`.trim()
    });
  } else {
    sources.push({
      name: 'Public ASN & Geo',
      status: 'unavailable',
      detail: geoRes.status === 'rejected' ? geoRes.reason?.message : geoRes.value?.error || 'Lookup unsuccessful'
    });
  }

  if (sansRes.status === 'fulfilled' && sansRes.value?.ip) {
    const s = sansRes.value.ip;
    const reports = Number(s.count || 0);
    const attacks = Number(s.attacks || 0);
    sources.push({
      name: 'SANS ISC DShield',
      status: reports > 0 || attacks > 0 ? 'activity-observed' : 'clean-no-reports',
      reports,
      attacks,
      asName: s.asname || null,
      abuseContact: s.asabusecontact || null,
      detail: `Sensor reports: ${reports}, Targets attacked: ${attacks}${s.asname ? ` • AS: ${s.asname}` : ''}`
    });
  } else {
    sources.push({
      name: 'SANS ISC DShield',
      status: 'unavailable',
      detail: sansRes.status === 'rejected' ? sansRes.reason?.message : 'No data returned'
    });
  }

  if (feodoRes.status === 'fulfilled' && feodoRes.value?.ok) {
    const match = feodoRes.value.ips.get(ip);
    sources.push({
      name: 'abuse.ch Feodo Tracker',
      status: match ? 'listed-c2' : 'not-listed',
      detail: match
        ? `Listed in Feodo Botnet C2 blocklist (${match.malware || 'Botnet'}, port ${match.port || 'N/A'})`
        : 'Not listed in current Feodo Tracker C2 blocklist.'
    });
  } else {
    sources.push({
      name: 'abuse.ch Feodo Tracker',
      status: 'unavailable',
      detail: feodoRes.status === 'fulfilled' ? feodoRes.value.error : 'Feed unreachable'
    });
  }

  return {
    tool: 'IP Reputation Checker',
    analyzedAt: new Date().toISOString(),
    ip,
    ipVersion: `IPv${version}`,
    scope: 'public',
    reverseDns: rdnsRes.status === 'fulfilled' ? rdnsRes.value : [],
    geolocation,
    sources
  };
}

// 5. INCIDENT RESPONSE ASSISTANT (NIST SP 800-61 Engine + Optional Backend Gemini API)
const PLAYBOOKS = {
  phishing: {
    title: { en: 'Phishing & Credential Compromise', ar: 'تصيد إلكتروني وتسرب بيانات اعتماد' },
    triage: {
      en: ['Inspect email headers (SPF/DKIM/DMARC) and sender infrastructure.', 'Identify all recipients who clicked links or submitted credentials.'],
      ar: ['فحص ترويسات البريد الإلكتروني (SPF/DKIM/DMARC) ونطاق المرسل.', 'حصر جميع المستخدمين الذين فتحوا الرابط أو أدخلوا بياناتهم.']
    },
    containment: {
      en: ['Quarantine the malicious message across all mailboxes.', 'Revoke active sessions/tokens and reset passwords for impacted accounts.', 'Block verified malicious sender domains/URLs at the email & web proxy.'],
      ar: ['عزل الرسالة الخبيثة من جميع صناديق البريد فوراً.', 'إلغاء جميع الجلسات النشطة وتغيير كلمات مرور الحسابات المتأثرة.', 'حظر نطاقات وروابط التصيد المؤكدة في بوابة البريد والوكيل الشبكي.']
    },
    eradication: {
      en: ['Audit inbox forwarding rules and OAuth app grants for persistence.', 'Enforce phishing-resistant MFA (FIDO2 / Authenticator) on affected accounts.'],
      ar: ['تدقيق قواعد إعادة توجيه البريد وتفويضات تطبيقات OAuth.', 'تفعيل المصادقة متعددة العوامل المقاومة للتصيد.']
    }
  },
  malware: {
    title: { en: 'Malware / Ransomware Containment', ar: 'برمجيات خبيثة أو فدية' },
    triage: {
      en: ['Compute SHA-256 hash of suspicious binaries and inspect active network connections.', 'Identify patient-zero endpoint and lateral movement indicators.'],
      ar: ['حساب بصمة SHA-256 للملفات المشبوهة وفحص الاتصالات النشطة.', 'تحديد الجهاز الأول المصاب ومؤشرات الانتقال الجانبي.']
    },
    containment: {
      en: ['Isolate affected host(s) from corporate network/VLAN without powering off volatile memory.', 'Disable compromised service accounts and block observed C2 IPs/domains.'],
      ar: ['عزل الأجهزة المصابة عن الشبكة فوراً مع إبقاء الذاكرة الحية للفحص الجنائي.', 'تعطيل الحسابات المخترقة وحظر عناوين التحكم والسيطرة (C2).']
    },
    eradication: {
      en: ['Preserve forensic logs/hashes, wipe and re-image compromised endpoints from clean golden images.', 'Verify immutable offline backups before restoring production data.'],
      ar: ['حفظ الأدلة والسجلات وإعادة تهيئة الأنظمة المصابة من نسخ نظيفة.', 'التحقق من سلامة النسخ الاحتياطية المعزولة قبل الاستعادة.']
    }
  },
  bruteforce: {
    title: { en: 'Brute Force / Unauthorized Access', ar: 'هجوم تخمين دخول أو وصول غير مصرح به' },
    triage: {
      en: ['Review authentication logs for high-frequency failed logins followed by accepted sessions.', 'Check IP reputation and ASN ownership of attacking sources.'],
      ar: ['مراجعة سجلات الدخول لرصد محاولات الفشل المتكررة وما إذا تبعها دخول ناجح.', 'فحص سمعة عناوين IP المهاجمة والجهة المالكة لها.']
    },
    containment: {
      en: ['Apply rate limiting / Fail2Ban or temporary WAF/firewall IP blocks.', 'Lock or reset any account with suspicious successful logins from unfamiliar IPs.'],
      ar: ['تفعيل تقييد المحاولات أو حظر العناوين المهاجمة في الجدار الناري.', 'تجميد أو إعادة تعيين أي حساب سجل دخولاً ناجحاً من موقع غير معتاد.']
    },
    eradication: {
      en: ['Disable password-only SSH/RDP exposure; require VPN + SSH keys + MFA.', 'Rotate exposed API keys or secrets on impacted hosts.'],
      ar: ['إيقاف الدخول بكلمة مرور فقط على SSH/RDP واشتراط VPN والمفاتيح والمصادقة الثنائية.', 'تدوير أي مفاتيح API أو أسرار على الخوادم المتأثرة.']
    }
  },
  ddos: {
    title: { en: 'DDoS / Service Availability Disruption', ar: 'هجوم حجب خدمة (DDoS)' },
    triage: {
      en: ['Identify targeted endpoints/ports and distinguish volumetric vs Layer-7 HTTP floods.', 'Capture sample edge traffic metrics and top offending ASNs/IPs.'],
      ar: ['تحديد المنافذ أو المسارات المستهدفة والتمييز بين هجمات الحجم والطبقة السابعة.', 'رصد إحصائيات الترافيك وأكثر المصادر المسببة للضغط.']
    },
    containment: {
      en: ['Enable upstream CDN/WAF DDoS mitigation ("Under Attack" challenge or rate limits).', 'Drop malformed/non-essential UDP/port traffic at perimeter firewall.'],
      ar: ['تفعيل حماية DDoS وتقييد المعدل عبر WAF أو مزود الخدمة.', 'إسقاط الحزم غير الضرورية على الجدار الناري المحيطي.']
    },
    eradication: {
      en: ['Harden origin server IPs behind CDN allowlists so origin cannot be hit directly.', 'Configure autoscaling and strict request timeouts.'],
      ar: ['إخفاء عنوان الخادم الأصلي وحصر الوصول إليه عبر نطاقات CDN فقط.', 'ضبط مهلات الطلبات وحدود الاتصالات المتزامنة.']
    }
  }
};

export async function runIncidentAssistant({ incidentType = 'phishing', severity = 'High', assets = '', summary = '', question = '', lang = 'en' }) {
  const key = PLAYBOOKS[incidentType] ? incidentType : 'phishing';
  const pb = PLAYBOOKS[key];
  const l = lang === 'ar' ? 'ar' : 'en';

  let aiNarrative = null;
  let aiProvider = 'nist-800-61-engine';

  // Optional live Gemini API call if GEMINI_API_KEY is configured in backend/.env (never exposed to frontend)
  if (process.env.GEMINI_API_KEY && question.trim()) {
    try {
      const prompt = `You are a defensive Cybersecurity Incident Response Assistant (NIST SP 800-61). Respond concisely in ${l === 'ar' ? 'Arabic' : 'English'}.
Incident Type: ${pb.title.en}
Severity: ${severity}
Affected Assets: ${assets || 'Not specified'}
Summary: ${summary || 'Not specified'}
Analyst Question: ${question}`;

      const gemRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          signal: AbortSignal.timeout(12000)
        }
      );
      if (gemRes.ok) {
        const gemJson = await gemRes.json();
        const text = gemJson?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          aiNarrative = text;
          aiProvider = 'gemini-api-backend';
        }
      }
    } catch {
      // Fall back cleanly to structured NIST 800-61 engine without failing the request
    }
  }

  if (!aiNarrative && question.trim()) {
    aiNarrative =
      l === 'ar'
        ? `[محرك الاستجابة NIST SP 800-61] بخصوص استفسارك حول (${pb.title.ar}) بدرجة خطورة (${severity}): ابدأ بعزل الأصل المتأثر (${assets || 'غير محدد'})، ثم نفّذ خطوات الاحتواء والاستئصال الموثقة أدناه واحفظ جميع الأدلة الزمنية.`
        : `[NIST SP 800-61 Playbook Engine] Regarding "${question.trim()}" for ${pb.title.en} (${severity}): prioritize isolating affected assets (${assets || 'unspecified'}), preserving volatile evidence/timestamps, and executing the containment & eradication checklist below.`;
  }

  return {
    tool: 'Incident Response Assistant',
    generatedAt: new Date().toISOString(),
    engineMode: aiProvider,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    incidentType: key,
    title: pb.title,
    severity,
    assets: assets || (l === 'ar' ? 'غير محدد' : 'Not specified'),
    summary: summary || (l === 'ar' ? 'لا يوجد وصف إضافي' : 'No additional summary provided'),
    aiNarrative,
    phases: [
      { id: 'triage', name: { en: '1. Detection & Triage', ar: '1. الرصد والفرز الأولي' }, steps: pb.triage[l] },
      { id: 'containment', name: { en: '2. Containment', ar: '2. الاحتواء والعزل' }, steps: pb.containment[l] },
      { id: 'eradication', name: { en: '3. Eradication & Recovery', ar: '3. الاستئصال والتعافي' }, steps: pb.eradication[l] }
    ]
  };
}
