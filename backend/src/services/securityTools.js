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

  // Source B: AlienVault OTX File Intelligence (live when OTX_API_KEY configured on backend)
  if (process.env.OTX_API_KEY) {
    try {
      const otxRes = await fetch(`https://otx.alienvault.com/api/v1/indicators/file/${sha256}/general`, {
        headers: {
          'X-OTX-API-KEY': process.env.OTX_API_KEY.trim(),
          Accept: 'application/json',
          'User-Agent': 'CyberShieldAI-FileHash/1.0'
        },
        signal: AbortSignal.timeout(7000)
      });
      if (otxRes.ok) {
        const otxData = await otxRes.json();
        const pulseCount = Number(otxData?.pulse_info?.count || 0);
        const topPulses = (otxData?.pulse_info?.pulses || [])
          .slice(0, 2)
          .map((p) => p.name)
          .filter(Boolean);
        tiSources.push({
          name: 'AlienVault OTX (Live)',
          status: pulseCount > 0 ? 'malicious-flagged' : 'checked',
          detail:
            pulseCount > 0
              ? `Found in ${pulseCount} OTX threat pulse(s)${topPulses.length ? `: ${topPulses.join(' • ')}` : ''}`
              : '0 threat pulses found in AlienVault OTX.'
        });
      } else {
        tiSources.push({
          name: 'AlienVault OTX',
          status: 'unavailable',
          detail: `AlienVault OTX returned HTTP ${otxRes.status}`
        });
      }
    } catch (err) {
      tiSources.push({
        name: 'AlienVault OTX',
        status: 'unavailable',
        detail: err.message
      });
    }
  }

  // Source C: Optional VirusTotal v3 (only if VIRUSTOTAL_API_KEY configured on backend)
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

  const otxKey = process.env.OTX_API_KEY ? process.env.OTX_API_KEY.trim() : '';
  const otxSection = version === 6 ? 'IPv6' : 'IPv4';

  const [rdnsRes, geoRes, sansRes, feodoRes, otxRes] = await Promise.allSettled([
    dns.reverse(ip),
    resolvePublicGeoInfo(ip),
    fetch(`https://isc.sans.edu/api/ip/${encodeURIComponent(ip)}?json`, { signal: AbortSignal.timeout(7000) }).then((r) => r.json()),
    getFeodoIpSet(),
    otxKey
      ? fetch(`https://otx.alienvault.com/api/v1/indicators/${otxSection}/${encodeURIComponent(ip)}/general`, {
          headers: {
            'X-OTX-API-KEY': otxKey,
            Accept: 'application/json',
            'User-Agent': 'CyberShieldAI-IPChecker/1.0'
          },
          signal: AbortSignal.timeout(7000)
        }).then(async (r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
      : Promise.resolve(null)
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

  if (otxKey) {
    if (otxRes.status === 'fulfilled' && otxRes.value) {
      const pulseCount = Number(otxRes.value?.pulse_info?.count || 0);
      const topPulseNames = (otxRes.value?.pulse_info?.pulses || [])
        .slice(0, 2)
        .map((p) => p.name)
        .filter(Boolean);
      sources.push({
        name: 'AlienVault OTX',
        status: pulseCount > 0 ? 'pulses-found' : 'clean-no-pulses',
        pulses: pulseCount,
        detail:
          pulseCount > 0
            ? `Referenced in ${pulseCount} OTX threat pulse(s)${topPulseNames.length ? `: ${topPulseNames.join(' • ')}` : ''}`
            : '0 threat pulses found in AlienVault OTX.'
      });
    } else {
      sources.push({
        name: 'AlienVault OTX',
        status: 'unavailable',
        detail: otxRes.status === 'rejected' ? otxRes.reason?.message : 'OTX unavailable'
      });
    }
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

// 5. INCIDENT RESPONSE ASSISTANT (Plain-Language Guided Action Plan + Optional Specialist Technical Details)
const LEGACY_TYPE_MAP = {
  phishing: 'suspicious_link',
  bruteforce: 'hacked_account',
  malware: 'malware_virus',
  ddos: 'weird_device'
};

function makeStep(id, priority, titleAr, titleEn, whatAr, whatEn, whyAr, whyEn) {
  return {
    id,
    priority, // 'urgent' | 'high' | 'recommended'
    title: { ar: titleAr, en: titleEn },
    whatToDo: { ar: whatAr, en: whatEn },
    whyItMatters: { ar: whyAr, en: whyEn }
  };
}

function buildGuidedIncidentPlan(rawType, answers = {}) {
  const mappedType = LEGACY_TYPE_MAP[rawType] || rawType || 'suspicious_link';

  if (mappedType === 'suspicious_link') {
    const clicked = answers.clicked === 'yes';
    const enteredData = answers.enteredData === 'yes';
    const downloaded = answers.downloaded === 'yes';

    const steps = [];
    if (enteredData) {
      steps.push(
        makeStep(
          'change-pass-now',
          'urgent',
          'غيّر كلمة مرور الحساب الذي أدخلته فوراً',
          'Change the password of the account you entered immediately',
          'افتح الموقع أو التطبيق الرسمي مباشرةً (لا تفتحه من الرابط المشبوه) وغيّر كلمة المرور إلى كلمة جديدة قوية ومختلفة تماماً. إذا كنت تستخدم نفس الكلمة في حسابات أخرى، غيّرها أيضاً.',
          'Open the official website or app directly (never through the suspicious link) and set a new strong, unique password. Change it on any other account that reused it.',
          'الصفحات المزيفة تسرق كلمة المرور فور كتابتها، وتغييرها بسرعة يمنع المهاجم من الدخول لحسابك.',
          'Fake pages capture passwords the moment you type them; changing it fast locks the attacker out.'
        ),
        makeStep(
          'signout-all-devices',
          'urgent',
          'سجّل الخروج من جميع الأجهزة المتصلة وفعّل التحقق بخطوتين',
          'Sign out of all active devices and turn on two-step verification',
          'ادخل إلى إعدادات الأمان في حسابك، اختر «الأجهزة المسجّلة» واضغط تسجيل الخروج من كل الأجهزة غير المعروفة، ثم فعّل رمز التحقق بخطوتين (2FA) عبر تطبيق المصادقة أو رسائل الهاتف.',
          'Open your account Security settings, sign out of all unfamiliar devices, and enable two-step verification (2FA).',
          'حتى لو حفظ المهاجم كلمة المرور القديمة، لن يستطيع البقاء داخل حسابك أو الدخول إليه مجدداً.',
          'Even if the attacker captured your old password, ending sessions and adding 2FA blocks re-entry.'
        )
      );
    }

    if (downloaded) {
      steps.push(
        makeStep(
          'delete-downloaded-file',
          'urgent',
          'لا تفتح الملف المحمّل واحذفه فوراً ثم افحص الجهاز',
          'Do not open the downloaded file — delete it and scan your device',
          'توجّه إلى مجلد التنزيلات (Downloads)، احذف الملف المشبوه دون تشغيله وأفرغ سلة المحذوفات. وإذا كنت قد ثبّتّه بالفعل، افصل الإنترنت واحذف التطبيق ثم افحص الجهاز بمضاد فيروسات موثوق.',
          'Go to your Downloads folder, delete the file without opening it, and empty the trash. If already installed, disconnect from Wi-Fi/data, uninstall it, and scan with trusted antivirus.',
          'الروابط المشبوهة غالباً تحمّل برامج تجسس تعمل بمجرد فتح الملف أو تثبيته.',
          'Suspicious links often deliver spyware that activates as soon as the file is opened or installed.'
        )
      );
    }

    if (!enteredData && !downloaded && clicked) {
      steps.push(
        makeStep(
          'close-tab-clear',
          'urgent',
          'أغلق الصفحة المشبوهة فوراً وامسح بيانات التصفح الأخيرة',
          'Close the suspicious page immediately and clear recent browser data',
          'أغلق علامة التبويب التي فتحت فيها الرابط، ثم افتح إعدادات المتصفح وامسح السجل وملفات الارتباط (Cookies) لآخر ساعة، وتأكد من عدم تحميل أي ملفات غريبة.',
          'Close the browser tab right away, clear cookies and browsing data for the last hour, and check your Downloads folder for unexpected files.',
          'بمجرد عدم كتابة بياناتك وعدم تثبيت ملفات يكون الخطر منخفضاً جداً، وإغلاق الصفحة يمنع أي محاولة خداع إضافية.',
          'If you did not type credentials or install anything, risk is much lower; closing and clearing stops further prompts.'
        )
      );
    }

    if (!clicked && !enteredData && !downloaded) {
      steps.push(
        makeStep(
          'stay-safe-dont-click',
          'urgent',
          'لا تضغط على الرابط ولا ترد على الرسالة',
          'Do not click the link or reply to the message',
          'أنت في أمان طالما لم تفتح الرابط ولم تدخل أي بيانات. لا تتفاعل مع المرسل ولا تضغط على أي زر داخل الرسالة حتى لو بدت عاجلة أو باسم بنك أو جهة رسمية.',
          'You are safe as long as you did not open the link or share data. Do not reply or click any button even if it looks urgent.',
          'الرد على رسائل الاحتيال يخبر المهاجم أن رقمك أو بريدك نشط مما يزيد الرسائل المشبوهة.',
          'Replying confirms your number or email is active and invites more scam attempts.'
        )
      );
    }

    steps.push(
      makeStep(
        'block-report-sender',
        'high',
        'احظر المرسل وبلّغ عن الرسالة ثم احذفها',
        'Block and report the sender, then delete the message',
        'استخدم خيار «الإبلاغ عن رسالة مزعجة / احتيال» داخل واتساب أو البريد أو الرسائل، ثم احظر الرقم أو العنوان واحذف المحادثة.',
        'Use the Report Spam/Phishing option in your messaging or email app, block the sender, and delete the message.',
        'يحميك من الضغط على الرابط بالخطأ لاحقاً ويساعد المنصة على إيقاف حساب المحتال.',
        'Prevents accidental clicks later and helps the platform shut down the scammer.'
      ),
      makeStep(
        'monitor-alerts',
        'recommended',
        'راقب إشعارات البنك وحساباتك خلال الأيام القادمة',
        'Watch for unusual account or bank alerts over the next few days',
        'تحقّق من رسائل الدخول أو الحركات المالية، وإذا أدخلت معلومات بطاقة بنكية فاتصل بالبنك فوراً لإيقاف البطاقة وإصدار بديلة.',
        'Check login alerts and bank messages. If you typed card details, call your bank immediately to freeze and replace the card.',
        'الاكتشاف المبكر لأي محاولة استخدام لبياناتك يمنع الخسارة المالية أو فقدان الحسابات.',
        'Catching unauthorized activity early prevents financial loss or account takeover.'
      )
    );

    const riskLevel = enteredData || downloaded ? 'high' : clicked ? 'medium' : 'low';
    return {
      incidentType: 'suspicious_link',
      title: { ar: 'التعامل مع رابط أو رسالة مشبوهة', en: 'Handling a Suspicious Link or Message' },
      riskLevel,
      reassurance: {
        ar: enteredData
          ? 'تصرّف بهدوء وسرعة: ابدأ بتغيير كلمة المرور الآن ولن يستغرق الأمر سوى دقائق لتأمين حسابك.'
          : clicked
            ? 'لا تقلق: طالما لم تكتب كلمة مرورك أو تثبّت ملفاً، يكفي إغلاق الصفحة وتنفيذ الخطوات التالية للاطمئنان.'
            : 'أحسنت التصرف بعدم فتح الرابط! اتبع الخطوات السريعة التالية لحظر المرسل وحماية نفسك.',
        en: enteredData
          ? 'Stay calm and act quickly: changing your password first takes just a few minutes and secures your account.'
          : 'You are in a strong position: follow the clear steps below to stay completely safe.'
      },
      steps,
      technical: {
        category: 'Phishing & Social Engineering (NIST SP 800-61)',
        indicators: [
          'Check sender domain, SPF/DKIM/DMARC headers, and URL destination without visiting.',
          'Audit OAuth app permissions and inbox auto-forwarding rules if credentials were entered.'
        ],
        recommendedTool: { route: '/app/phishing-analyzer', labelAr: 'محلل روابط التصيد', labelEn: 'Phishing URL Analyzer' }
      }
    };
  }

  if (mappedType === 'hacked_account') {
    const stillHasAccess = answers.canAccess !== 'no';
    const reusedPassword = answers.reusedPassword === 'yes';
    const noticedChanges = answers.noticedChanges === 'yes';

    const steps = [];
    if (stillHasAccess) {
      steps.push(
        makeStep(
          'account-reset-pass',
          'urgent',
          'غيّر كلمة المرور فوراً من داخل إعدادات الحساب',
          'Change your account password immediately in Settings',
          'ادخل إلى إعدادات الأمان في الحساب الآن واختر كلمة مرور جديدة طويلة (12 حرفاً على الأقل) تجمع أحرفاً وأرقاماً ورموزاً ولم تستخدمها في أي مكان آخر.',
          'Go to your account Security settings now and create a brand-new password (12+ characters) never used anywhere else.',
          'هذا أول وأهم حاجز يمنع الشخص الآخر من الاستمرار في استخدام حسابك.',
          'This is the fastest barrier to stop the intruder from keeping control of your account.'
        )
      );
    } else {
      steps.push(
        makeStep(
          'account-official-recovery',
          'urgent',
          'ابدأ استعادة الحساب من الصفحة الرسمية للمنصة فوراً',
          'Start official account recovery immediately',
          'اضغط «نسيت كلمة المرور / حسابي مخترق» في التطبيق الرسمي (فيسبوك، إنستغرام، جيميل، تيليغرام...) واستخدم بريدك أو رقم هاتفك الأصلي لإثبات ملكيتك واستعادة الدخول. احذر من أي شخص يعرض استرجاع الحساب مقابل مال.',
          'Use the official "Forgot Password / Compromised Account" recovery page with your original email/phone. Beware of anyone charging money to recover accounts.',
          'المنصة الرسمية هي الجهة الوحيدة التي تملك صلاحية إعادة الحساب وإخراج المخترق.',
          'Only the official platform can verify ownership and forcibly remove the attacker.'
        )
      );
    }

    steps.push(
      makeStep(
        'kick-all-sessions',
        'urgent',
        'أخرج جميع الأجهزة الأخرى من حسابك',
        'Sign out all other logged-in devices',
        'في إعدادات الأمان ابحث عن «الأجهزة النشطة» أو «أماكن تسجيل الدخول»، واضغط تسجيل الخروج من كل الأجهزة التي لا تعرفها.',
        'In Security settings, find Active Sessions / Where You Are Logged In and log out every unfamiliar device.',
        'تغيير كلمة المرور وحده قد يترك بعض الأجهزة مفتوحة، وإنهاء الجلسات يقطع وصول المخترق فوراً.',
        'Changing the password alone may leave active sessions open; ending sessions cuts off access immediately.'
      ),
      makeStep(
        'enable-2fa',
        'high',
        'فعّل المصادقة بخطوتين (رمز التحقق عند الدخول)',
        'Turn on Two-Factor Authentication (2FA)',
        'فعّل التحقق بخطوتين عبر تطبيق مصادقة (مثل Google Authenticator) أو رسالة SMS، واحفظ رموز الاسترداد الاحتياطية في مكان آمن.',
        'Enable 2FA using an authenticator app (like Google Authenticator) or SMS, and store backup recovery codes safely.',
        'يجعل اختراق الحساب صعباً جداً حتى لو عرف شخص كلمة المرور.',
        'Makes account takeover very difficult even if someone learns your password.'
      )
    );

    if (reusedPassword) {
      steps.push(
        makeStep(
          'change-reused-accounts',
          'high',
          'غيّر كلمة المرور في باقي حساباتك المشابهة (خاصة البريد الإلكتروني)',
          'Update the same password on your other accounts (especially email)',
          'ابدأ ببريدك الإلكتروني الرئيسي ثم الحسابات البنكية ومواقع التواصل، واجعل لكل حساب كلمة مرور مختلفة.',
          'Start with your primary email, then banking and social accounts, giving each one its own unique password.',
          'المخترقون يجربون نفس البريد وكلمة المرور تلقائياً على بقية المواقع.',
          'Attackers automatically test stolen email/password pairs across other popular services.'
        )
      );
    }

    if (noticedChanges) {
      steps.push(
        makeStep(
          'check-recovery-warn-friends',
          'high',
          'تحقّق من رقم الهاتف والبريد البديل وحذّر أصدقاءك',
          'Check recovery email/phone and warn your contacts',
          'تأكد أن المخترق لم يضف بريده أو رقمه لاستعادة الحساب، وأخبر أصدقاءك وعائلتك بعدم فتح أي رابط أو تحويل مال إذا وصلتهم رسالة غريبة من حسابك.',
          'Verify the attacker did not add their own recovery phone/email or forwarding rules, and warn friends to ignore strange messages sent from your account.',
          'يمنع المخترق من سرقة الحساب مرة ثانية ويحمي أصدقاءك من الوقوع في الاحتيال باسمك.',
          'Stops the attacker from reclaiming the account and protects your contacts from impersonation scams.'
        )
      );
    }

    return {
      incidentType: 'hacked_account',
      title: { ar: 'استعادة وتأمين حساب مخترق', en: 'Securing & Recovering a Hacked Account' },
      riskLevel: stillHasAccess ? 'high' : 'critical',
      reassurance: {
        ar: stillHasAccess
          ? 'الخبر الجيد أنك ما زلت تستطيع الدخول للحساب! نفّذ الخطوة الأولى الآن لطرد أي شخص آخر وتأمينه بالكامل.'
          : 'لا داعي للذعر: ابدأ بخطوة الاستعادة الرسمية الآن ولا تشارك أي رمز تحقق يصل لهاتفك مع أي شخص.',
        en: stillHasAccess
          ? 'Good news: you still have access! Complete Step 1 right away to lock the intruder out.'
          : 'Stay calm: start the official platform recovery process first and never share verification codes with anyone.'
      },
      steps,
      technical: {
        category: 'Account Takeover / Credential Compromise (NIST SP 800-61)',
        indicators: [
          'Revoke all OAuth tokens, active refresh sessions, and unauthorized MFA devices.',
          'Inspect mailbox forwarding rules, delegated access, and recent login IP/ASN history.'
        ],
        recommendedTool: { route: '/app/password-security', labelAr: 'فاحص قوة كلمات المرور', labelEn: 'Password Security Checker' }
      }
    };
  }

  if (mappedType === 'malware_virus') {
    const deviceKind = answers.deviceType || 'android';
    const ransomware = answers.ransomware === 'yes';
    const sideloaded = answers.sideloaded === 'yes';

    const steps = [];
    steps.push(
      makeStep(
        'disconnect-internet',
        'urgent',
        'افصل الجهاز عن الإنترنت فوراً (الواي فاي والبيانات)',
        'Disconnect the device from the internet immediately (Wi-Fi & mobile data)',
        'فعّل وضع الطيران على الهاتف أو افصل كابل الإنترنت والواي فاي على الحاسوب فوراً قبل القيام بأي خطوة أخرى.',
        'Turn on Airplane Mode on your phone or disable Wi-Fi / unplug Ethernet on your computer right now.',
        'فصل الإنترنت يوقف البرنامج الضار عن إرسال ملفاتك أو صورك للمهاجم أو الانتشار لأجهزة أخرى في المنزل.',
        'Cutting internet access stops malware from stealing files, receiving commands, or spreading to other devices.'
      )
    );

    if (ransomware) {
      steps.push(
        makeStep(
          'do-not-pay-ransom',
          'urgent',
          'لا تدفع أي مبلغ مالي ولا تحذف الملفات المشفّرة حالياً',
          'Do not pay any ransom and do not delete encrypted files yet',
          'التقط صورة لرسالة الفدية بهاتف آخر كدليل، ولا تتواصل مع المبتز أو تدفع له لأن الدفع لا يضمن استرجاع ملفاتك. احتفظ بنسخة من الملفات المشفرة على قرص خارجي منفصل فقد تتوفر أداة فك تشفير مجانية لاحقاً.',
          'Take a photo of the ransom note using another phone, never pay (paying rarely guarantees recovery), and keep backups separate.',
          'الدفع يشجع المهاجمين على طلب المزيد وغالباً لا يعيد الملفات، بينما حفظ الدليل يفيد في الاستعادة أو الإبلاغ.',
          'Paying rarely guarantees file recovery and funds attackers; keeping evidence helps legitimate recovery.'
        )
      );
    }

    if (sideloaded || deviceKind === 'android') {
      steps.push(
        makeStep(
          'remove-suspicious-apps',
          'high',
          'احذف التطبيقات المشبوهة أو المثبّتة من خارج المتجر الرسمي',
          'Uninstall suspicious or outside-store apps',
          deviceKind === 'windows'
            ? 'افتح «التطبيقات المثبّتة» في إعدادات ويندوز ورتّبها حسب تاريخ التثبيت، ثم احذف أي برنامج غريب ثُبّت مؤخراً.'
            : 'ادخل إلى الإعدادات ← التطبيقات ← راجع آخر التطبيقات المثبّتة واحذف أي تطبيق لا تعرفه أو حمّلته كملف APK. إذا رفض الحذف، ألغِ تفعيله أولاً من «تطبيقات مسؤول الجهاز» و«إمكانية الوصول».',
          deviceKind === 'windows'
            ? 'Open Windows Settings > Installed Apps, sort by install date, and uninstall any unrecognized recent software.'
            : 'Open Settings > Apps and uninstall unrecognized or sideloaded apps. If uninstall is blocked, revoke Device Admin & Accessibility first.',
          'أغلب برامج التجسس والفيروسات على الهواتف والحواسيب تختبئ كتطبيقات عادية بأسماء مضللة.',
          'Most spyware and adware hides inside recently installed or outside-store apps.'
        )
      );
    }

    steps.push(
      makeStep(
        'run-trusted-scan',
        'high',
        'افحص الجهاز بأداة حماية رسمية وموثوقة',
        'Run a full scan with trusted built-in security software',
        deviceKind === 'windows'
          ? 'افتح «أمن Windows (Windows Security)» ← «الحماية من الفيروسات» ← اختر «فحص كامل (Full Scan)» أو «فحص Microsoft Defender دون اتصال».'
          : 'افتح متجر Google Play ← اضغط صورتك ← «Play Protect» ← اضغط «فحص (Scan)». كما يمكنك ربط هاتفك عبر أداة «فاحص الأجهزة عبر USB» في موقعنا لفحص التطبيقات والصلاحيات.',
        deviceKind === 'windows'
          ? 'Open Windows Security > Virus & threat protection > run a Full Scan or Microsoft Defender Offline scan.'
          : 'Open Google Play > Play Protect > tap Scan. You can also inspect Android apps & permissions using our USB Device Inspector.',
        'أدوات الحماية الرسمية تفحص النظام بعمق وتزيل البرامج الضارة المعروفة بأمان.',
        'Official security scanners inspect files safely and quarantine known threats.'
      ),
      makeStep(
        'change-passwords-clean-device',
        'recommended',
        'غيّر كلمات مرورك المهمة من جهاز آخر نظيف وحدّث النظام',
        'Change key passwords from another clean device and update your OS',
        'استخدم هاتفاً أو حاسوباً آخر موثوقاً لتغيير كلمة مرور بريدك وحساباتك البنكية، وبعد تنظيف الجهاز حدّث النظام والتطبيقات لآخر إصدار. وإذا استمر الاختراق فالحل الجذري هو إعادة ضبط المصنع بعد نسخ صورك وملفاتك الشخصية فقط.',
        'Use a separate clean device to change banking/email passwords. After cleanup, update your OS; if symptoms persist, back up personal photos/docs only and factory-reset.',
        'يضمن عدم سرقة كلمات مرورك الجديدة لو كان الفيروس ما زال يراقب الشاشة.',
        'Ensures your new passwords cannot be captured if malware was still watching the infected device.'
      )
    );

    return {
      incidentType: 'malware_virus',
      title: { ar: 'التخلص من فيروس أو برنامج ضار', en: 'Handling a Virus or Malicious Program' },
      riskLevel: ransomware ? 'critical' : 'high',
      reassurance: {
        ar: 'أهم خطوة تبدأ بها الآن هي فصل الإنترنت عن الجهاز لإيقاف أي ضرر فوري، ثم اتباع التنظيف خطوة بخطوة.',
        en: 'Your most important move right now is disconnecting from the internet to halt damage, then cleaning step by step.'
      },
      steps,
      technical: {
        category: 'Malware / Ransomware Containment & Eradication (NIST SP 800-61)',
        indicators: [
          'Isolate host from LAN/Wi-Fi; inspect SHA-256 hashes of suspicious files via File Hash Analyzer.',
          'Check startup persistence, Accessibility/Device Admin bindings, and unauthorized certificates.'
        ],
        recommendedTool: { route: '/app/file-hash-analyzer', labelAr: 'محلل بصمة الملفات', labelEn: 'File Hash Analyzer' }
      }
    };
  }

  if (mappedType === 'data_leak') {
    const leakType = answers.leakType || 'passwords';
    const extortion = answers.extortion === 'yes';

    const steps = [];
    if (extortion) {
      steps.push(
        makeStep(
          'stop-extortion-evidence',
          'urgent',
          'توقّف عن الرد على المبتز ولا تدفع أي مبلغ واحفظ الأدلة فوراً',
          'Stop replying to the blackmailer, never pay, and save evidence immediately',
          'التقط لقطات شاشة (Screenshots) للرسائل والحسابات والأرقام المهددة دون حذفها قبل التوثيق، ولا ترسل أي صور أو أموال إضافية. ثم احظر المبتز وتوجّه للإبلاغ لدى الجهات الرسمية المختصة بمكافحة الابتزاز الإلكتروني.',
          'Take screenshots of all threats, usernames, and phone numbers as evidence. Never pay or send more info, block the sender, and report to official cybercrime authorities.',
          'الدفع أو الخضوع للمبتز لا يوقفه أبداً بل يدفعه لطلب المزيد، وتوثيق الأدلة هو ما يحميك قانونياً.',
          'Paying blackmailers leads to repeated demands; preserving evidence protects you legally.'
        )
      );
    } else if (leakType === 'financial') {
      steps.push(
        makeStep(
          'freeze-bank-card',
          'urgent',
          'أوقف بطاقتك البنكية فوراً عبر التطبيق أو الاتصال بالبنك',
          'Freeze or cancel your bank card immediately',
          'افتح تطبيق البنك واضغط «تجميد البطاقة / Freeze Card» أو اتصل بخدمة العملاء فوراً لإيقاف البطاقة وإصدار بطاقة جديدة، وراجع آخر الحركات المالية.',
          'Open your banking app to freeze the card or call your bank right now to cancel and replace it, and review recent transactions.',
          'إيقاف البطاقة خلال دقائق يمنع سحب أي مبلغ مالي قبل استخدام البيانات المسربة.',
          'Freezing the card within minutes stops unauthorized charges before stolen details are abused.'
        )
      );
    } else {
      steps.push(
        makeStep(
          'secure-core-accounts',
          'urgent',
          'غيّر كلمات مرور بريدك وحساباتك الأساسية وفعّل التحقق بخطوتين',
          'Change passwords on your email & key accounts and turn on 2FA',
          'ابدأ بالبريد الإلكتروني الرئيسي ثم الحسابات المرتبطة به، ضع كلمة مرور قوية جديدة لكل حساب وفعّل التحقق بخطوتين فوراً.',
          'Start with your primary email and linked accounts; set strong unique passwords and enable two-step verification.',
          'البريد الإلكتروني هو مفتاح استعادة باقي الحسابات، وتأمينه يمنع استغلال المعلومات المسربة.',
          'Your email is the master key to other accounts; locking it stops attackers from exploiting leaked info.'
        )
      );
    }

    steps.push(
      makeStep(
        'privacy-lockdown',
        'high',
        'اجعل حساباتك خاصة وراجع من يستطيع رؤية معلوماتك',
        'Lock down your social media privacy settings',
        'اضبط خصوصية حساباتك (فيسبوك، إنستغرام، تيليغرام، واتساب) لإخفاء رقم هاتفك وصورك وقائمة الأصدقاء عن الغرباء، وأوقف السماح بإضافتك للمجموعات من غير جهات الاتصال.',
        'Set your social profiles to Private, hide your phone number and friend list from strangers, and restrict group invites.',
        'يقلل من قدرة أي شخص على جمع معلومات إضافية عنك أو التواصل مع معارفك.',
        'Limits how much extra personal information anyone can gather about you or your family.'
      ),
      makeStep(
        'watch-scam-calls',
        'high',
        'احذر من المكالمات والرسائل التي تدّعي أنها من البنك أو الدعم الفني',
        'Beware of follow-up calls or messages pretending to be support or your bank',
        'بعد أي تسريب بيانات، قد يتصل بك محتالون ويعرفون اسمك أو رقمك لإقناعك بإعطائهم رمز التحقق (OTP). لا تُعطِ أي رمز يصلك برسالة لأي شخص مهما كان.',
        'Scammers often use leaked names or phone numbers to sound legitimate and ask for SMS verification codes. Never share OTP codes with anyone.',
        'معرفة شخص لاسمك أو رقمك لا تعني أنه جهة رسمية؛ رمز التحقق سري لك وحدك.',
        'Knowing your name or number does not prove someone is legitimate; verification codes are strictly private.'
      ),
      makeStep(
        'remove-old-copies',
        'recommended',
        'احذف النسخ الحساسة غير الضرورية من المحادثات والسحابة',
        'Remove unnecessary copies of IDs or sensitive documents from chats',
        'راجع صور الهوية أو البطاقات المحفوظة في المحادثات أو الرسائل المحفوظة واحذفها من الأماكن التي لا تحتاجها فيها، وتأكد من قفل النسخ الاحتياطية بكلمة مرور.',
        'Delete old photos of IDs, cards, or passwords stored in chat threads and ensure cloud backups are protected with 2FA.',
        'يمنع تكرار تسريب نفس المعلومات مستقبلاً إذا تعرّض أي تطبيق لاختراق.',
        'Prevents the same sensitive documents from leaking again if an app is ever compromised.'
      )
    );

    return {
      incidentType: 'data_leak',
      title: { ar: 'التعامل مع تسريب المعلومات الشخصية', en: 'Responding to a Personal Data Leak' },
      riskLevel: extortion || leakType === 'financial' ? 'critical' : 'high',
      reassurance: {
        ar: 'خذ نفساً عميقاً واتبع الخطوات بهدوء: حماية حساباتك الأساسية وتجميد أي بطاقة متأثرة وتوثيق الأدلة هي أقوى خطوات الأمان.',
        en: 'Stay calm and work step by step: locking core accounts, freezing affected cards, and keeping evidence keeps you protected.'
      },
      steps,
      technical: {
        category: 'Personal Data Exposure & Privacy Incident (NIST SP 800-61)',
        indicators: [
          'Rotate exposed credentials, audit active sessions, and document threat actor handles/timestamps.',
          'Monitor financial statements and review connected third-party app authorizations.'
        ],
        recommendedTool: { route: '/app/password-security', labelAr: 'فاحص أمان كلمات المرور', labelEn: 'Password Security Checker' }
      }
    };
  }

  // Default / 5th Scenario: weird_device (نشاط غريب على الجهاز)
  const symptom = answers.symptom || 'battery';
  const gaveDeviceOrApp = answers.gaveDeviceOrApp === 'yes';
  const deviceKind = answers.deviceKind || 'phone';

  const steps = [];
  steps.push(
    makeStep(
      'check-recent-apps-perms',
      'urgent',
      deviceKind === 'computer'
        ? 'افحص البرامج التي تعمل تلقائياً في الخلفية واحذف أي برنامج غريب'
        : 'راجع التطبيقات المثبّتة وصلاحيات إمكانية الوصول ومسؤول الجهاز الآن',
      deviceKind === 'computer'
        ? 'Check background startup programs and remove anything unfamiliar'
        : 'Review installed apps, Accessibility, and Device Admin permissions now',
      deviceKind === 'computer'
        ? 'افتح مدير المهام (Task Manager) وتبويب «بدء التشغيل (Startup)» وعطّل أي برنامج غير معروف، ثم احذفه من «التطبيقات المثبّتة».'
        : 'افتح الإعدادات ← «إمكانية الوصول (Accessibility)» وعطّل أي تطبيق لا تعرفه، ثم افتح «تطبيقات مسؤول الجهاز (Device Admin)» وألغِ تفعيل أي تطبيق مشبوه، بعدها احذف أي تطبيق غريب من قائمة التطبيقات.',
      deviceKind === 'computer'
        ? 'Open Task Manager > Startup Apps, disable anything unfamiliar, then uninstall it from Installed Apps.'
        : 'Open Settings > Accessibility and disable unfamiliar services, check Device Admin apps, then uninstall any app you do not recognize.',
      'برامج التجسس والتتبع تعتمد على هذه الصلاحيات للعمل بالخلفية وتسبب بطئاً وسحب بطارية وحرارة غير طبيعية.',
      'Spyware and tracking apps rely on background and accessibility rights, often causing battery drain and strange behavior.'
    )
  );

  if (gaveDeviceOrApp) {
    steps.push(
      makeStep(
        'check-spyware-usb-and-sharing',
        'urgent',
        'تحقّق من مشاركة الموقع والأجهزة المرتبطة بحساباتك',
        'Check location sharing and linked devices on your accounts',
        'افتح خرائط جوجل (Google Maps) ← مشاركة الموقع، وافتح واتساب ← «الأجهزة المرتبطة (Linked Devices)»، وأزل أي جهاز أو مشاركة موقع لم توافق عليها. كما يمكنك فحص الهاتف بكابل عبر أداة «فاحص الأجهزة عبر USB» في موقعنا.',
        'Check Google Maps Location Sharing and WhatsApp Linked Devices and remove any unauthorized links. You can also scan Android via our USB Device Inspector.',
        'عندما يمسك شخص آخر هاتفك لدقائق، أسرع طريقة للمراقبة هي ربط واتساب ويب أو تفعيل مشاركة الموقع.',
        'When someone gets brief physical access to your phone, linking WhatsApp Web or location sharing is a very common trick.'
      )
    );
  }

  steps.push(
    makeStep(
      'review-mic-cam-perms',
      'high',
      symptom === 'camera_mic'
        ? 'اسحب صلاحيات الكاميرا والميكروفون والموقع من التطبيقات غير الضرورية'
        : 'راجع استهلاك البطارية ومدير الأذونات لمعرفة التطبيق المسبب للنشاط',
      symptom === 'camera_mic'
        ? 'Revoke Camera, Microphone, and Location permissions from unnecessary apps'
        : 'Check Battery usage and Permission Manager to spot the active app',
      'افتح الإعدادات ← الخصوصية ← «مدير الأذونات (Permission Manager)»، وراجع التطبيقات التي تستخدم الكاميرا والميكروفون والرسائل والموقع، واجعلها «أثناء استخدام التطبيق فقط» أو «عدم السماح».',
      'Open Settings > Privacy > Permission Manager and inspect apps with Camera, Mic, SMS, and Location access; switch them to "While using app" or "Deny".',
      'يوقف أي تطبيق فضولي من التسجيل أو التتبع في الخلفية دون علمك.',
      'Prevents intrusive apps from recording or tracking you silently in the background.'
    ),
    makeStep(
      'check-certificates-vpn',
      'high',
      'تأكد من عدم وجود VPN غريب أو شهادات أمان مضافة يدوياً',
      'Check for unfamiliar VPN apps or custom security profiles',
      'في إعدادات الشبكة / الأمان تحقّق من قسم VPN و«ملفات التعريف / شهادات المستخدم»؛ إذا وجدت VPN أو ملف تعريف لم تقم بتثبيته بنفسك فاحذفه فوراً.',
      'Check Settings > VPN and User Credentials / Device Management profiles; delete any VPN or profile you did not intentionally install.',
      'ملفات التعريف وخدمات الـ VPN المجهولة قد تمرّر اتصالاتك عبر خادم شخص آخر.',
      'Unknown VPNs or custom profiles can route your internet traffic through an attacker.'
    ),
    makeStep(
      'update-and-lock',
      'recommended',
      'حدّث النظام وغيّر رمز قفل الشاشة، وأعد ضبط المصنع عند استمرار الشك',
      'Update your OS, change your screen lock PIN, or factory-reset if doubt persists',
      'ثبّت آخر تحديث للنظام وغيّر رمز قفل الشاشة إلى رمز جديد، وإذا استمر النشاط الغريب بعد كل الخطوات فانسخ صورك وأرقامك فقط ثم قم بإعادة ضبط المصنع لتنظيف الجهاز بالكامل.',
      'Install the latest OS update and change your screen lock PIN. If suspicious behavior persists, back up personal photos/contacts only and perform a factory reset.',
      'التحديثات تغلق الثغرات الأمنية، وإعادة ضبط المصنع تزيل أغلب برامج التجسس العنيدة نهائياً.',
      'Updates patch known flaws, and a clean factory reset removes persistent spyware.'
    )
  );

  return {
    incidentType: 'weird_device',
    title: { ar: 'فحص ومعالجة نشاط غريب على الجهاز', en: 'Checking Strange Activity on Your Device' },
    riskLevel: gaveDeviceOrApp || symptom === 'camera_mic' ? 'high' : 'medium',
    reassurance: {
      ar: 'ملاحظة النشاط الغريب مبكراً خطوة ذكية! ليس كل بطء أو سخونة يعني اختراقاً، لكن تنفيذ الخطوات التالية يكشف السبب ويؤمّن جهازك.',
      en: 'Noticing strange behavior early is smart! Not every slowdown is a hack, and these clear steps will find the cause and secure your device.'
    },
    steps,
    technical: {
      category: 'Endpoint Anomaly & Potential Stalkerware Triage (NIST SP 800-61)',
      indicators: [
        'Inspect Accessibility services, Device Admin apps, User CA certs, active VPN/MDM profiles, and linked messaging sessions.',
        'Use USB Device Security Inspector (ADB / Local Agent) for read-only package & permission verification.'
      ],
      recommendedTool: { route: '/app/usb-inspector', labelAr: 'فاحص الأجهزة عبر USB', labelEn: 'USB Device Inspector' }
    }
  };
}

export async function runIncidentAssistant({
  incidentType = 'suspicious_link',
  answers = {},
  severity = 'High',
  assets = '',
  summary = '',
  question = '',
  lang = 'ar'
}) {
  const l = lang === 'ar' ? 'ar' : 'en';
  const plan = buildGuidedIncidentPlan(incidentType, answers || {});

  const numberedSteps = plan.steps.map((step, index) => ({
    ...step,
    stepNumber: index + 1,
    isFirstUrgent: index === 0
  }));

  const extraNote = String(question || summary || '').trim();
  let aiNarrative = null;
  let aiProvider = 'guided-response-engine';

  // Optional live Gemini API call if GEMINI_API_KEY is configured in backend/.env (never exposed to frontend)
  if (process.env.GEMINI_API_KEY && extraNote) {
    try {
      const prompt = `You are a friendly personal cybersecurity helper for everyday non-technical users. Respond in simple, clear ${l === 'ar' ? 'Arabic' : 'English'} without complex jargon. Never claim you automatically blocked an attacker or deleted a virus.
Problem: ${plan.title.en}
User answers: ${JSON.stringify(answers || {})}
User note: ${extraNote}
Give 3-4 short calm sentences tailored to their note.`;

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
      // Fall back cleanly to guided response engine
    }
  }

  if (!aiNarrative && extraNote) {
    aiNarrative =
      l === 'ar'
        ? `بخصوص ما ذكرته («${extraNote.slice(0, 140)}»): ابدأ فوراً بالخطوة رقم 1 المميّزة بالأعلى لأنها الأهم لإيقاف أي ضرر، ثم أكمل بقية الخطوات بالترتيب وعلّم كل خطوة عند إنهائها.`
        : `Regarding what you shared ("${extraNote.slice(0, 140)}"): start immediately with Step 1 highlighted at the top to stop any immediate harm, then work through the remaining steps in order.`;
  }

  // Keep structured NIST phases in technical response for specialist drawer & backwards compatibility
  const urgentSteps = numberedSteps.filter((s) => s.priority === 'urgent').map((s) => s.title[l]);
  const highSteps = numberedSteps.filter((s) => s.priority === 'high').map((s) => s.title[l]);
  const recSteps = numberedSteps.filter((s) => s.priority === 'recommended').map((s) => s.title[l]);

  return {
    tool: 'Incident Response Assistant',
    generatedAt: new Date().toISOString(),
    engineMode: aiProvider,
    automatedActionsPerformed: false,
    honestyNotice: {
      ar: 'ملاحظة مهمة: هذا المساعد يقدّم لك خطة إرشادية عملية تنفّذها بنفسك خطوة بخطوة لحماية جهازك وحساباتك، ولا يقوم تلقائياً بحظر المهاجمين أو حذف الفيروسات عن بُعد.',
      en: 'Important Note: This assistant provides clear, step-by-step guidance that you perform yourself. It does not automatically block attackers or remove viruses remotely.'
    },
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    incidentType: plan.incidentType,
    title: plan.title,
    riskLevel: plan.riskLevel,
    severity: severity || plan.riskLevel,
    assets: assets || (l === 'ar' ? 'غير محدد' : 'Not specified'),
    summary: extraNote || (l === 'ar' ? 'لا يوجد وصف إضافي' : 'No additional details provided'),
    reassurance: plan.reassurance,
    aiNarrative,
    steps: numberedSteps,
    technical: plan.technical,
    phases: [
      { id: 'triage', name: { en: '1. Immediate Priority', ar: '1. الأولوية الفورية' }, steps: urgentSteps.length ? urgentSteps : [numberedSteps[0]?.title[l]] },
      { id: 'containment', name: { en: '2. Protection & Cleanup', ar: '2. الحماية والتنظيف' }, steps: highSteps.length ? highSteps : [numberedSteps[1]?.title[l] || numberedSteps[0]?.title[l]] },
      { id: 'eradication', name: { en: '3. Follow-up & Prevention', ar: '3. المتابعة والوقاية' }, steps: recSteps.length ? recSteps : [numberedSteps[numberedSteps.length - 1]?.title[l]] }
    ]
  };
}
