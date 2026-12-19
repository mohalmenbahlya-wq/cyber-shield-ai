import crypto from 'node:crypto';
import net from 'node:net';
import {
  dbUpsertIraqCtiRecords,
  dbListIraqCtiRecords,
  dbSaveIraqSyncState,
  dbGetIraqSyncStates,
  checkDatabaseHealth
} from './db.js';

export const IRAQ_GOVERNORATE_LIST = [
  { id: 'baghdad', nameAr: 'بغداد', nameEn: 'Baghdad', patterns: [/\bbaghdad\b/i, /بغداد/] },
  { id: 'basra', nameAr: 'البصرة', nameEn: 'Basra', patterns: [/\bbasrah?\b/i, /البصرة|بصرة/] },
  { id: 'nineveh', nameAr: 'نينوى', nameEn: 'Nineveh', patterns: [/\bnineveh\b/i, /\bmosul\b/i, /نينوى|الموصل/] },
  { id: 'erbil', nameAr: 'أربيل', nameEn: 'Erbil', patterns: [/\berbil\b/i, /\barbil\b/i, /أربيل|اربيل/] },
  { id: 'sulaymaniyah', nameAr: 'السليمانية', nameEn: 'Sulaymaniyah', patterns: [/\bsulaymaniyah\b/i, /\bsulaimaniyah\b/i, /السليمانية/] },
  { id: 'dohuk', nameAr: 'دهوك', nameEn: 'Dohuk', patterns: [/\bdohuk\b/i, /\bduhok\b/i, /دهوك/] },
  { id: 'kirkuk', nameAr: 'كركوك', nameEn: 'Kirkuk', patterns: [/\bkirkuk\b/i, /كركوك/] },
  { id: 'babil', nameAr: 'بابل', nameEn: 'Babil', patterns: [/\bbabil\b/i, /\bbabylon\b/i, /\bhillah?\b/i, /بابل|الحلة/] },
  { id: 'najaf', nameAr: 'النجف', nameEn: 'Najaf', patterns: [/\bnajaf\b/i, /النجف/] },
  { id: 'karbala', nameAr: 'كربلاء', nameEn: 'Karbala', patterns: [/\bkarbala\b/i, /كربلاء/] },
  { id: 'anbar', nameAr: 'الأنبار', nameEn: 'Al-Anbar', patterns: [/\banbar\b/i, /\bramadi\b/i, /\bfallujah\b/i, /الأنبار|الانبار|الرمادي/] },
  { id: 'diyala', nameAr: 'ديالى', nameEn: 'Diyala', patterns: [/\bdiyala\b/i, /\bbaqubah?\b/i, /ديالى|بعقوبة/] },
  { id: 'saladin', nameAr: 'صلاح الدين', nameEn: 'Saladin', patterns: [/\bsaladin\b/i, /\bsalah\s*ad[- ]?din\b/i, /\btikrit\b/i, /صلاح الدين|تكريت/] },
  { id: 'wasit', nameAr: 'واسط', nameEn: 'Wasit', patterns: [/\bwasit\b/i, /\bal[- ]?kut\b/i, /واسط|الكوت/] },
  { id: 'qadisiyyah', nameAr: 'القادسية', nameEn: 'Al-Qadisiyyah', patterns: [/\bqadisiyyah?\b/i, /\bdiwaniyah?\b/i, /القادسية|الديوانية/] },
  { id: 'dhi-qar', nameAr: 'ذي قار', nameEn: 'Dhi Qar', patterns: [/\bdhi\s*qar\b/i, /\bnasiriyah?\b/i, /ذي قار|الناصرية/] },
  { id: 'maysan', nameAr: 'ميسان', nameEn: 'Maysan', patterns: [/\bmaysan\b/i, /\bamarah?\b/i, /ميسان|العمارة/] },
  { id: 'muthanna', nameAr: 'المثنى', nameEn: 'Al-Muthanna', patterns: [/\bmuthanna\b/i, /\bsamawah?\b/i, /المثنى|السماوة/] }
];

export const VALID_GOVERNORATE_IDS = new Set(IRAQ_GOVERNORATE_LIST.map((g) => g.id));

export const VALID_CLASSIFICATIONS = new Set([
  'Verified Incident',
  'Threat Intelligence',
  'Suspicious Activity',
  'Unverified'
]);

export const VALID_ATTRIBUTION_SCOPES = new Set([
  'iraq_targeted_incident',
  'iraq_targeted_indicator',
  'iraq_origin_ip',
  'malicious_ip',
  'global_threat'
]);

export const VALID_DATE_RANGES = new Set(['all', '7d', '30d', '90d', '365d']);

const AUTHORITATIVE_OTX_AUTHORS = new Set([
  'alienvault',
  'cisa',
  'unit42',
  'talos',
  'mandiant',
  'eset',
  'kaspersky',
  'microsoft',
  'crowdstrike',
  'checkpoint',
  'cert',
  'recordedfuture',
  'sentinelone'
]);

const AUTO_SYNC_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes to respect API rate limits
const MANUAL_SYNC_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes between forced admin syncs
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 45;

let lastSyncCompletedAt = 0;
let inFlightSyncPromise = null;
const queryRateLimitByIp = new Map();

export function resetIraqCtiRateLimitForTests() {
  queryRateLimitByIp.clear();
  lastSyncCompletedAt = 0;
  inFlightSyncPromise = null;
}

export function checkIraqCtiRateLimit(clientIp, now = Date.now()) {
  const key = String(clientIp || 'unknown').split(',')[0].trim() || 'unknown';
  const entry = queryRateLimitByIp.get(key);
  if (!entry || now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
    queryRateLimitByIp.set(key, { count: 1, windowStart: now });
    return { ok: true, remaining: RATE_LIMIT_MAX_REQUESTS - 1, retryAfterSeconds: 0 };
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.windowStart + RATE_LIMIT_WINDOW_MS - now) / 1000));
    return { ok: false, remaining: 0, retryAfterSeconds };
  }
  entry.count += 1;
  return { ok: true, remaining: RATE_LIMIT_MAX_REQUESTS - entry.count, retryAfterSeconds: 0 };
}

export function scrubPii(input) {
  return String(input || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}/g, (match) => {
      // Preserve CVE IDs and dates (YYYY-MM-DD) while redacting phone-like sequences
      if (/^\d{4}-\d{2}-\d{2}$/.test(match.trim())) return match;
      const digits = match.replace(/\D/g, '');
      return digits.length >= 9 && digits.length <= 15 ? '[REDACTED_PHONE]' : match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function validatePublicIp(rawIp) {
  const ip = String(rawIp || '').trim();
  const version = net.isIP(ip);
  if (version === 0) return { valid: false, version: 0, ip: null };

  if (version === 4) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    const isPrivateOrReserved =
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224;
    if (isPrivateOrReserved) return { valid: false, version: 4, ip: null, reason: 'private_or_reserved' };
    return { valid: true, version: 4, ip };
  }

  const lower = ip.toLowerCase();
  const isReservedV6 =
    lower === '::' ||
    lower === '::1' ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    lower.startsWith('fe80') ||
    lower.startsWith('ff');
  if (isReservedV6) return { valid: false, version: 6, ip: null, reason: 'private_or_reserved' };
  return { valid: true, version: 6, ip };
}

export function defangIndicatorValue(indicatorType, value) {
  const clean = scrubPii(value);
  if (indicatorType === 'url') {
    return clean
      .replace(/^https:\/\//i, 'hxxps://')
      .replace(/^http:\/\//i, 'hxxp://')
      .replace(/\./g, '[.]')
      .slice(0, 180);
  }
  if (indicatorType === 'domain') {
    return clean.replace(/\./g, '[.]').slice(0, 140);
  }
  return clean.slice(0, 140);
}

export function computeDedupeKey({ sourceKey, indicatorType, indicatorValue, title }) {
  const canonical = [
    String(sourceKey || '').toLowerCase().trim(),
    String(indicatorType || '').toLowerCase().trim(),
    String(indicatorValue || '').toLowerCase().trim(),
    String(title || '').toLowerCase().trim().slice(0, 120)
  ].join('|');
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Extracts a governorate ONLY when explicit, credible textual evidence links
 * a cyber incident/target to a specific Iraqi governorate.
 * NEVER call this on IP geolocation strings.
 */
export function extractExplicitGovernorateEvidence(text, { allowAttribution = false } = {}) {
  if (!allowAttribution) {
    return { governorate: null, governorateEvidence: null };
  }
  const sourceText = scrubPii(text);
  if (!sourceText) return { governorate: null, governorateEvidence: null };

  // Require clear incident/targeting context around the governorate mention
  const hasTargetContext =
    /\b(target(?:ed|ing|s)?|victim|entity|ministry|municipality|bank|university|telecom|oil|energy|airport|hospital|infrastructure|agency|sector|attack(?:ed|s)?|breach|intrusion|ransomware|compromised)\b/i.test(
      sourceText
    ) || /(استهداف|استهدف|اختراق|جهة|وزارة|جامعة|مؤسسة|بنية تحتية|قطاع|محافظة)/.test(sourceText);

  if (!hasTargetContext) {
    return { governorate: null, governorateEvidence: null };
  }

  for (const gov of IRAQ_GOVERNORATE_LIST) {
    for (const rx of gov.patterns) {
      const match = sourceText.match(rx);
      if (match) {
        const idx = match.index || 0;
        const snippetStart = Math.max(0, idx - 40);
        const snippetEnd = Math.min(sourceText.length, idx + match[0].length + 60);
        const excerpt = sourceText.slice(snippetStart, snippetEnd).trim();
        return {
          governorate: gov.id,
          governorateEvidence: `Matched explicit location reference ("${match[0]}") in attributed report: "${excerpt}"`
        };
      }
    }
  }

  return { governorate: null, governorateEvidence: null };
}

function inferThreatType(text, fallback = 'Suspicious Activity') {
  const t = String(text || '').toLowerCase();
  if (/ransomware|lockbit|blackcat|akira|clop|ransom/.test(t)) return 'Ransomware';
  if (/phish|credential|spoof|lure|smishing/.test(t)) return 'Phishing';
  if (/apt|espionage|oilrig|muddywater|apt34|apt33|intrusion|backdoor/.test(t)) return 'APT / Intrusion';
  if (/botnet|c2|command and control|cobalt|trojan|malware|stealer|rat\b/.test(t)) return 'Malware';
  if (/ddos|denial of service|flood|amplification/.test(t)) return 'DDoS';
  if (/brute|ssh|rdp|scanner|port scan|credential stuffing/.test(t)) return 'Brute Force / Scanning';
  if (/cve-\d{4}-\d+|vulnerabilit|zero-day|rce|exploit/.test(t)) return 'Exploited Vulnerability';
  return fallback;
}

function confidenceLabelFromScore(score) {
  if (score >= 80) return 'High';
  if (score >= 55) return 'Medium';
  return 'Low';
}

function safeIsoDate(value) {
  const d = value ? new Date(value) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function safeHttpUrl(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Normalize an AbuseIPDB v2 blacklist record.
 * Strict attribution rule: countryCode === 'IQ' ONLY indicates IP origin in Iraq.
 * It NEVER implies an attack targeted Iraq and NEVER maps to a governorate.
 */
export function normalizeAbuseIpRecord(entry, ingestedAt = new Date().toISOString()) {
  if (!entry || typeof entry !== 'object') return null;
  const countryCode = String(entry.countryCode || '').toUpperCase();
  if (countryCode !== 'IQ') return null;

  const ipCheck = validatePublicIp(entry.ipAddress);
  if (!ipCheck.valid) return null;

  const score = Math.max(0, Math.min(100, Number(entry.abuseConfidenceScore || 0)));
  if (score < 50) return null;

  const indicatorType = ipCheck.version === 6 ? 'ipv6' : 'ipv4';
  const classification = score >= 90 ? 'Threat Intelligence' : 'Suspicious Activity';
  const title = `AbuseIPDB Reported IP (${ipCheck.ip})`;
  const summary = `AbuseIPDB v2 blacklist entry geolocated to Iraq (countryCode=IQ) with ${score}% abuse confidence. IP origin indicates ASN/country only and is NOT evidence of an attack targeting Iraqi infrastructure.`;
  const dedupeKey = computeDedupeKey({
    sourceKey: 'abuseipdb',
    indicatorType,
    indicatorValue: ipCheck.ip,
    title
  });

  return {
    id: `iqcti-${dedupeKey.slice(0, 14)}`,
    dedupeKey,
    source: 'AbuseIPDB v2',
    sourceKey: 'abuseipdb',
    classification,
    attributionScope: 'iraq_origin_ip',
    threatType: 'Brute Force / Scanning',
    indicatorType,
    indicatorValue: ipCheck.ip,
    title,
    summary,
    governorate: null,
    governorateEvidence: null,
    confidenceScore: score,
    confidenceLabel: confidenceLabelFromScore(score),
    observedAt: safeIsoDate(entry.lastReportedAt),
    ingestedAt,
    referenceUrl: `https://www.abuseipdb.com/check/${encodeURIComponent(ipCheck.ip)}`
  };
}

/**
 * Normalize an AlienVault OTX Pulse with strict Iraq targeting verification.
 */
export function normalizeOtxPulse(pulse, ingestedAt = new Date().toISOString()) {
  if (!pulse || typeof pulse !== 'object') return null;
  const rawTitle = scrubPii(pulse.name || '').slice(0, 180);
  const rawDesc = scrubPii(pulse.description || '').slice(0, 420);
  if (!rawTitle) return null;

  const targetedCountries = Array.isArray(pulse.targeted_countries)
    ? pulse.targeted_countries.map((c) => String(c || '').trim().toLowerCase())
    : [];
  const tags = Array.isArray(pulse.tags) ? pulse.tags.map((t) => String(t || '').trim().toLowerCase()) : [];
  const author = String(pulse.author_name || '').trim().toLowerCase();

  const explicitlyTargetsIraq = targetedCountries.some((c) => c === 'iraq' || c === 'iq');
  const combinedText = `${rawTitle} ${rawDesc} ${tags.join(' ')}`;
  const mentionsIraq = /\b(iraq|iraqi|\.iq\b|gov\.iq|baghdad|basra|erbil|mosul|kurdistan)\b/i.test(combinedText);
  const mentionsAttackTargeting =
    /\b(target(?:ed|ing|s)?|campaign|apt|phishing|malware|ransomware|intrusion|breach|compromise|espionage)\b/i.test(
      combinedText
    );

  // Ignore noise that doesn't actually relate to Iraq
  if (!explicitlyTargetsIraq && !mentionsIraq) return null;

  const isAuthoritative = AUTHORITATIVE_OTX_AUTHORS.has(author) || Boolean(pulse.tlp === 'white' && Number(pulse.subscriber_count || 0) >= 250);
  const hasIncidentLanguage = /\b(confirmed incident|breach|compromised|ransomware attack|intrusion into)\b/i.test(combinedText);

  let classification = 'Unverified';
  let attributionScope = 'iraq_targeted_indicator';
  let confidenceScore = 45;

  if (explicitlyTargetsIraq && isAuthoritative && hasIncidentLanguage) {
    classification = 'Verified Incident';
    attributionScope = 'iraq_targeted_incident';
    confidenceScore = 88;
  } else if (explicitlyTargetsIraq || (mentionsIraq && mentionsAttackTargeting)) {
    classification = 'Threat Intelligence';
    attributionScope = 'iraq_targeted_indicator';
    confidenceScore = explicitlyTargetsIraq ? 76 : 62;
  } else {
    classification = 'Unverified';
    attributionScope = 'iraq_targeted_indicator';
    confidenceScore = 40;
  }

  // Extract first validated indicator (if embedded) or reference pulse ID
  let indicatorType = 'pulse';
  let indicatorValue = `OTX-${String(pulse.id || rawTitle).slice(0, 24)}`;
  const indicators = Array.isArray(pulse.indicators) ? pulse.indicators : [];
  for (const ind of indicators) {
    const t = String(ind?.type || '').toLowerCase();
    const val = String(ind?.indicator || '').trim();
    if (!val) continue;
    if (t === 'ipv4' || t === 'ipv6') {
      const check = validatePublicIp(val);
      if (check.valid) {
        indicatorType = check.version === 6 ? 'ipv6' : 'ipv4';
        indicatorValue = check.ip;
        break;
      }
    } else if (t === 'domain' || t === 'hostname') {
      indicatorType = 'domain';
      indicatorValue = defangIndicatorValue('domain', val);
      break;
    } else if (t === 'url') {
      indicatorType = 'url';
      indicatorValue = defangIndicatorValue('url', val);
      break;
    } else if (t === 'filehash-sha256' && /^[a-f0-9]{64}$/i.test(val)) {
      indicatorType = 'sha256';
      indicatorValue = val.toLowerCase();
      break;
    } else if (t === 'cve' && /^CVE-\d{4}-\d{4,}$/i.test(val)) {
      indicatorType = 'cve';
      indicatorValue = val.toUpperCase();
      break;
    }
  }

  // Strict governorate rule: ONLY extract governorate if attribution is verified or explicitly targeted with clear textual evidence
  const govCheck = extractExplicitGovernorateEvidence(`${rawTitle}. ${rawDesc}`, {
    allowAttribution: classification === 'Verified Incident' || (classification === 'Threat Intelligence' && explicitlyTargetsIraq)
  });

  const threatType = inferThreatType(combinedText, 'APT / Intrusion');
  const dedupeKey = computeDedupeKey({
    sourceKey: 'otx',
    indicatorType,
    indicatorValue,
    title: rawTitle
  });

  return {
    id: `iqcti-${dedupeKey.slice(0, 14)}`,
    dedupeKey,
    source: 'AlienVault OTX',
    sourceKey: 'otx',
    classification,
    attributionScope,
    threatType,
    indicatorType,
    indicatorValue,
    title: rawTitle,
    summary:
      rawDesc ||
      `AlienVault OTX pulse authored by ${scrubPii(pulse.author_name || 'community')} referencing Iraq-related threat indicators.`,
    governorate: govCheck.governorate,
    governorateEvidence: govCheck.governorateEvidence,
    confidenceScore,
    confidenceLabel: confidenceLabelFromScore(confidenceScore),
    observedAt: safeIsoDate(pulse.modified || pulse.created),
    ingestedAt,
    referenceUrl: pulse.id ? safeHttpUrl(`https://otx.alienvault.com/pulse/${encodeURIComponent(pulse.id)}`) : null
  };
}

/**
 * Normalize a CISA Known Exploited Vulnerabilities (KEV) catalog entry.
 * Always classified strictly as 'global_threat' + 'Threat Intelligence' (never an Iraq incident or governorate pin).
 */
export function normalizeCisaKevEntry(vuln, ingestedAt = new Date().toISOString()) {
  if (!vuln || typeof vuln !== 'object') return null;
  const cve = String(vuln.cveID || '').trim().toUpperCase();
  if (!/^CVE-\d{4}-\d{4,}$/.test(cve)) return null;

  const vendor = scrubPii(vuln.vendorProject || 'Vendor');
  const product = scrubPii(vuln.product || 'Product');
  const name = scrubPii(vuln.vulnerabilityName || `${vendor} ${product} Vulnerability`);
  const desc = scrubPii(vuln.shortDescription || '');
  const action = scrubPii(vuln.requiredAction || '');
  const isRansomware = String(vuln.knownRansomwareCampaignUse || '').toLowerCase() === 'known';

  const title = `${cve} — ${vendor} ${product}: ${name}`.slice(0, 180);
  const summary = `${desc}${action ? ` Required action: ${action}` : ''} [Global CISA KEV advisory — relevant for defensive patching in Iraq; not an Iraq-specific breach.]`.slice(
    0,
    460
  );

  const dedupeKey = computeDedupeKey({
    sourceKey: 'cisa_kev',
    indicatorType: 'cve',
    indicatorValue: cve,
    title: cve
  });

  return {
    id: `iqcti-${dedupeKey.slice(0, 14)}`,
    dedupeKey,
    source: 'CISA KEV',
    sourceKey: 'cisa_kev',
    classification: 'Threat Intelligence',
    attributionScope: 'global_threat',
    threatType: isRansomware ? 'Ransomware' : 'Exploited Vulnerability',
    indicatorType: 'cve',
    indicatorValue: cve,
    title,
    summary,
    governorate: null,
    governorateEvidence: null,
    confidenceScore: 95,
    confidenceLabel: 'High',
    observedAt: safeIsoDate(vuln.dateAdded),
    ingestedAt,
    referenceUrl: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(cve)}`
  };
}

async function fetchJsonWithTimeout(url, headers = {}, timeoutMs = 8000) {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'CyberShieldAI-IraqCTI/1.0',
      ...headers
    },
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}`);
    err.statusCode = res.status;
    throw err;
  }
  return res.json();
}

async function syncCisaKevSource(ingestedAt) {
  const sourceKey = 'cisa_kev';
  const sourceName = 'CISA KEV';
  try {
    const data = await fetchJsonWithTimeout(
      'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
      {},
      8500
    );
    const vulns = Array.isArray(data?.vulnerabilities) ? data.vulnerabilities : [];
    const sorted = vulns
      .slice()
      .sort((a, b) => new Date(b.dateAdded || 0).getTime() - new Date(a.dateAdded || 0).getTime())
      .slice(0, 25);

    const records = sorted.map((v) => normalizeCisaKevEntry(v, ingestedAt)).filter(Boolean);
    await dbUpsertIraqCtiRecords(records);
    return dbSaveIraqSyncState({
      sourceKey,
      sourceName,
      status: 'live',
      recordsCount: records.length,
      lastSyncedAt: ingestedAt,
      errorMessage: null
    });
  } catch (err) {
    return dbSaveIraqSyncState({
      sourceKey,
      sourceName,
      status: err.statusCode === 429 ? 'rate_limited' : 'error',
      recordsCount: 0,
      lastSyncedAt: ingestedAt,
      errorMessage: `CISA KEV fetch failed: ${err.message}`
    });
  }
}

async function syncOtxSource(ingestedAt) {
  const sourceKey = 'otx';
  const sourceName = 'AlienVault OTX';
  const apiKey = String(process.env.OTX_API_KEY || '').trim();
  if (!apiKey) {
    return dbSaveIraqSyncState({
      sourceKey,
      sourceName,
      status: 'api_key_required',
      recordsCount: 0,
      lastSyncedAt: ingestedAt,
      errorMessage: 'OTX_API_KEY is not configured in backend environment variables.'
    });
  }

  try {
    const data = await fetchJsonWithTimeout(
      'https://otx.alienvault.com/api/v1/search/pulses?q=Iraq&limit=25&sort=-modified',
      { 'X-OTX-API-KEY': apiKey },
      8500
    );
    const pulses = Array.isArray(data?.results) ? data.results : [];
    const records = pulses.map((p) => normalizeOtxPulse(p, ingestedAt)).filter(Boolean);
    await dbUpsertIraqCtiRecords(records);
    return dbSaveIraqSyncState({
      sourceKey,
      sourceName,
      status: 'live',
      recordsCount: records.length,
      lastSyncedAt: ingestedAt,
      errorMessage: null
    });
  } catch (err) {
    return dbSaveIraqSyncState({
      sourceKey,
      sourceName,
      status: err.statusCode === 429 ? 'rate_limited' : 'error',
      recordsCount: 0,
      lastSyncedAt: ingestedAt,
      errorMessage: `AlienVault OTX fetch failed: ${err.message}`
    });
  }
}

async function syncAbuseIpDbSource(ingestedAt) {
  const sourceKey = 'abuseipdb';
  const sourceName = 'AbuseIPDB v2';
  const apiKey = String(process.env.ABUSEIPDB_API_KEY || '').trim();
  if (!apiKey) {
    return dbSaveIraqSyncState({
      sourceKey,
      sourceName,
      status: 'api_key_required',
      recordsCount: 0,
      lastSyncedAt: ingestedAt,
      errorMessage: 'ABUSEIPDB_API_KEY is not configured in backend environment variables.'
    });
  }

  try {
    const data = await fetchJsonWithTimeout(
      'https://api.abuseipdb.com/api/v2/blacklist?confidenceMinimum=75&limit=1000',
      { Key: apiKey },
      8500
    );
    const entries = Array.isArray(data?.data) ? data.data : [];
    const records = entries
      .map((e) => normalizeAbuseIpRecord(e, ingestedAt))
      .filter(Boolean)
      .slice(0, 60);
    await dbUpsertIraqCtiRecords(records);
    return dbSaveIraqSyncState({
      sourceKey,
      sourceName,
      status: 'live',
      recordsCount: records.length,
      lastSyncedAt: ingestedAt,
      errorMessage: null
    });
  } catch (err) {
    return dbSaveIraqSyncState({
      sourceKey,
      sourceName,
      status: err.statusCode === 429 ? 'rate_limited' : 'error',
      recordsCount: 0,
      lastSyncedAt: ingestedAt,
      errorMessage: `AbuseIPDB v2 fetch failed: ${err.message}`
    });
  }
}

export async function syncIraqThreatIntel({ force = false } = {}) {
  const now = Date.now();
  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }
  if (force && lastSyncCompletedAt && now - lastSyncCompletedAt < MANUAL_SYNC_COOLDOWN_MS) {
    const waitSec = Math.ceil((MANUAL_SYNC_COOLDOWN_MS - (now - lastSyncCompletedAt)) / 1000);
    const err = new Error(`Sync cooldown active. Try again in ${waitSec}s to respect upstream CTI API rate limits.`);
    err.statusCode = 429;
    err.retryAfterSeconds = waitSec;
    throw err;
  }

  const ingestedAt = new Date(now).toISOString();
  inFlightSyncPromise = (async () => {
    try {
      const results = await Promise.all([
        syncOtxSource(ingestedAt),
        syncAbuseIpDbSource(ingestedAt),
        syncCisaKevSource(ingestedAt)
      ]);
      lastSyncCompletedAt = Date.now();
      return {
        syncedAt: ingestedAt,
        sources: results
      };
    } finally {
      inFlightSyncPromise = null;
    }
  })();

  return inFlightSyncPromise;
}

export function sanitizeIraqCtiFilters(rawQuery = {}) {
  const dateRangeRaw = String(rawQuery.dateRange || 'all').trim();
  const dateRange = VALID_DATE_RANGES.has(dateRangeRaw) ? dateRangeRaw : 'all';

  const classificationRaw = String(rawQuery.classification || 'all').trim();
  const classification =
    classificationRaw === 'all' || VALID_CLASSIFICATIONS.has(classificationRaw) ? classificationRaw : 'all';

  const attributionRaw = String(rawQuery.attributionScope || 'all').trim();
  const attributionScope =
    attributionRaw === 'all' || VALID_ATTRIBUTION_SCOPES.has(attributionRaw) ? attributionRaw : 'all';

  const govRaw = String(rawQuery.governorate || 'all').trim().toLowerCase();
  const governorate =
    govRaw === 'all' || govRaw === 'unattributed' || VALID_GOVERNORATE_IDS.has(govRaw) ? govRaw : 'all';

  const threatTypeRaw = scrubPii(rawQuery.threatType || 'all').slice(0, 40);
  const threatType = threatTypeRaw || 'all';

  const search = scrubPii(rawQuery.search || '').slice(0, 80);

  return {
    dateRange,
    classification,
    attributionScope,
    governorate,
    threatType,
    search
  };
}

function applyFiltersToRecords(records, filters, nowMs = Date.now()) {
  const daysMap = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 };
  const cutoffMs = daysMap[filters.dateRange] ? nowMs - daysMap[filters.dateRange] * 86400000 : 0;
  const searchLower = filters.search.toLowerCase();

  return records.filter((rec) => {
    if (cutoffMs > 0) {
      const obsMs = new Date(rec.observedAt).getTime();
      if (!Number.isFinite(obsMs) || obsMs < cutoffMs) return false;
    }
    if (filters.classification !== 'all' && rec.classification !== filters.classification) return false;
    if (filters.attributionScope !== 'all' && rec.attributionScope !== filters.attributionScope) return false;
    if (filters.threatType !== 'all' && rec.threatType.toLowerCase() !== filters.threatType.toLowerCase()) return false;
    if (filters.governorate === 'unattributed') {
      if (rec.governorate) return false;
    } else if (filters.governorate !== 'all') {
      if (rec.governorate !== filters.governorate) return false;
    }
    if (searchLower) {
      const hay = `${rec.title} ${rec.summary} ${rec.indicatorValue} ${rec.source} ${rec.threatType}`.toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    return true;
  });
}

function buildDefaultSourceStates(existingStates = []) {
  const byKey = new Map(existingStates.map((s) => [s.sourceKey, s]));
  const defs = [
    { sourceKey: 'otx', sourceName: 'AlienVault OTX', envVar: 'OTX_API_KEY', docsUrl: 'https://otx.alienvault.com/' },
    { sourceKey: 'abuseipdb', sourceName: 'AbuseIPDB v2', envVar: 'ABUSEIPDB_API_KEY', docsUrl: 'https://docs.abuseipdb.com/api/v2' },
    { sourceKey: 'cisa_kev', sourceName: 'CISA KEV', envVar: null, docsUrl: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog' }
  ];

  return defs.map((d) => {
    const saved = byKey.get(d.sourceKey);
    const keyConfigured = d.envVar ? Boolean(process.env[d.envVar] && process.env[d.envVar].trim()) : true;
    return {
      sourceKey: d.sourceKey,
      sourceName: d.sourceName,
      docsUrl: d.docsUrl,
      requiresApiKey: Boolean(d.envVar),
      apiKeyConfigured: keyConfigured,
      status: saved?.status || (keyConfigured ? 'never_synced' : 'api_key_required'),
      recordsCount: saved?.recordsCount ?? 0,
      lastSyncedAt: saved?.lastSyncedAt || null,
      errorMessage: saved?.errorMessage || null
    };
  });
}

export async function getIraqThreatIntelOverview(rawFilters = {}, { skipAutoSync = false } = {}) {
  const filters = sanitizeIraqCtiFilters(rawFilters);

  // Trigger non-blocking / rate-limited sync if data is stale (> 30 min) or empty
  const isStale = !lastSyncCompletedAt || Date.now() - lastSyncCompletedAt > AUTO_SYNC_INTERVAL_MS;
  if (!skipAutoSync && isStale) {
    try {
      await syncIraqThreatIntel({ force: false });
    } catch {
      // Sync errors are recorded per-source in sync_state; serve stored DB records gracefully
    }
  }

  const [allRecords, rawSyncStates, database] = await Promise.all([
    dbListIraqCtiRecords({ limit: 400 }),
    dbGetIraqSyncStates(),
    checkDatabaseHealth()
  ]);

  const sources = buildDefaultSourceStates(rawSyncStates);
  const filteredRecords = applyFiltersToRecords(allRecords, filters);

  // Strict metrics separation (never conflate global CVEs or Iraqi-origin IPs with Verified Iraq Incidents!)
  const verifiedIraqIncidentsCount = allRecords.filter(
    (r) => r.classification === 'Verified Incident' && r.attributionScope === 'iraq_targeted_incident'
  ).length;

  const iraqThreatIndicatorsCount = allRecords.filter(
    (r) => r.attributionScope === 'iraq_targeted_indicator' || r.attributionScope === 'iraq_targeted_incident'
  ).length;

  const suspiciousIpsCount = allRecords.filter(
    (r) =>
      (r.indicatorType === 'ipv4' || r.indicatorType === 'ipv6') &&
      (r.attributionScope === 'iraq_origin_ip' ||
        r.attributionScope === 'malicious_ip' ||
        r.classification === 'Suspicious Activity')
  ).length;

  const globalAdvisoriesCount = allRecords.filter((r) => r.attributionScope === 'global_threat').length;

  // Governorate map markers: STRICTLY records with verified/explicit governorate AND governorateEvidence
  const governorateStats = {};
  for (const gov of IRAQ_GOVERNORATE_LIST) {
    governorateStats[gov.id] = {
      id: gov.id,
      nameAr: gov.nameAr,
      nameEn: gov.nameEn,
      verifiedIncidents: 0,
      threatIndicators: 0,
      suspiciousActivity: 0,
      total: 0
    };
  }

  const mapPins = [];
  for (const rec of filteredRecords) {
    if (rec.governorate && rec.governorateEvidence && governorateStats[rec.governorate]) {
      const bucket = governorateStats[rec.governorate];
      bucket.total += 1;
      if (rec.classification === 'Verified Incident') bucket.verifiedIncidents += 1;
      else if (rec.classification === 'Threat Intelligence') bucket.threatIndicators += 1;
      else bucket.suspiciousActivity += 1;

      mapPins.push({
        id: rec.id,
        governorate: rec.governorate,
        classification: rec.classification,
        attributionScope: rec.attributionScope,
        title: rec.title,
        threatType: rec.threatType,
        source: rec.source,
        observedAt: rec.observedAt,
        confidenceScore: rec.confidenceScore,
        governorateEvidence: rec.governorateEvidence
      });
    }
  }

  // Threat type breakdown across stored records
  const typeCounts = new Map();
  for (const rec of allRecords) {
    typeCounts.set(rec.threatType, (typeCounts.get(rec.threatType) || 0) + 1);
  }
  const threatTypes = Array.from(typeCounts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count);

  const classificationCounts = {
    'Verified Incident': 0,
    'Threat Intelligence': 0,
    'Suspicious Activity': 0,
    Unverified: 0
  };
  for (const rec of allRecords) {
    if (classificationCounts[rec.classification] !== undefined) {
      classificationCounts[rec.classification] += 1;
    }
  }

  const latestUpdates = allRecords.slice(0, 10);

  return {
    simulated: false,
    module: 'IRAQ CYBER THREAT INTELLIGENCE MAP',
    generatedAt: new Date().toISOString(),
    database,
    filters,
    sources,
    metrics: {
      verifiedIraqIncidents: verifiedIraqIncidentsCount,
      iraqThreatIndicators: iraqThreatIndicatorsCount,
      suspiciousIps: suspiciousIpsCount,
      globalAdvisories: globalAdvisoriesCount,
      totalStoredRecords: allRecords.length,
      filteredTotal: filteredRecords.length,
      verifiedGovernoratePins: mapPins.filter((p) => p.classification === 'Verified Incident').length,
      attributedGovernorateRecords: mapPins.length
    },
    classificationCounts,
    threatTypes,
    governorateStats,
    mapPins,
    latestUpdates,
    records: filteredRecords.slice(0, 100),
    attributionPolicy: {
      en: 'Only incidents with verified evidence linking them to Iraqi entities or governorates are plotted on the map. Iraqi-origin IPs (AbuseIPDB) and global exploited vulnerabilities (CISA KEV) are strictly separated and never misrepresented as attacks targeting Iraq.',
      ar: 'لا يُعرض أي حادث على خريطة المحافظات إلا بوجود أدلة موثوقة تربطه بتلك المحافظة. يتم فصل عناوين IP العراقية المصدر (AbuseIPDB) والتهديدات العالمية (CISA KEV) بشكل كامل عن الحوادث الموثقة المستهدفة للعراق، ولا تُختلق أي مواقع أو أرقام عند نقص البيانات.'
    }
  };
}
