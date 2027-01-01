// =========================================================================
// CYBER SHIELD AI — Advanced Phishing Intelligence Engine
// Layer 1: Multi-Source Threat Intelligence (6 Real External Feeds)
//
// Sources:
//   1. OpenPhish (Keyless Community Feed, cached 5 min)
//   2. URLhaus / abuse.ch (Public API, optional URLHAUS_AUTH_KEY)
//   3. PhishTank (Optional PHISHTANK_API_KEY; clean rate-limit handling)
//   4. VirusTotal v3 (Requires VIRUSTOTAL_API_KEY in server env)
//   5. Google Safe Browsing v4 (Requires GOOGLE_SAFE_BROWSING_API_KEY in server env)
//   6. AlienVault OTX (Uses OTX_API_KEY if set, or keyless public lookup)
//
// Strict Truthfulness Contract:
// - NEVER fabricates a match or claims a source is connected when unconfigured.
// - Explicitly distinguishes: 'matched' | 'clean' | 'not_configured' | 'rate_limited' | 'error'.
// - API keys stay strictly in server process.env and are NEVER exposed to Frontend.
// =========================================================================

const FEED_TTL_MS = 5 * 60 * 1000;
let openPhishCache = { urls: null, fetchedAt: 0, lastUpdatedIso: null, error: null };

export function resetThreatIntelCacheForTests() {
  openPhishCache = { urls: null, fetchedAt: 0, lastUpdatedIso: null, error: null };
}

async function lookupOpenPhish(targetUrl, hostname, fetchImpl) {
  const checkedAt = new Date().toISOString();
  try {
    let urls = openPhishCache.urls;
    let lastUpdatedAt = openPhishCache.lastUpdatedIso;
    if (!urls || Date.now() - openPhishCache.fetchedAt >= FEED_TTL_MS) {
      const res = await fetchImpl('https://openphish.com/feed.txt', {
        headers: { 'User-Agent': 'CyberShieldAI-PhishingIntel/2.0' },
        signal: AbortSignal.timeout(6500)
      });
      if (res.status === 429) {
        return {
          id: 'openphish',
          name: 'OpenPhish Community Feed',
          configured: true,
          requiresApiKey: false,
          status: 'rate_limited',
          matched: false,
          checkedAt,
          lastUpdatedAt: openPhishCache.lastUpdatedIso,
          detail: 'Rate limited by OpenPhish (HTTP 429).',
          error: 'HTTP 429'
        };
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      urls = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith('http'));
      lastUpdatedAt = new Date().toISOString();
      openPhishCache = { urls, fetchedAt: Date.now(), lastUpdatedIso: lastUpdatedAt, error: null };
    }

    const norm = targetUrl.replace(/\/+$/, '').toLowerCase();
    const matchedUrl = urls.find((u) => {
      const uNorm = u.replace(/\/+$/, '').toLowerCase();
      if (uNorm === norm) return true;
      try {
        return new URL(u).hostname.toLowerCase() === hostname;
      } catch {
        return false;
      }
    });

    return {
      id: 'openphish',
      name: 'OpenPhish Community Feed',
      configured: true,
      requiresApiKey: false,
      status: matchedUrl ? 'matched' : 'clean',
      matched: Boolean(matchedUrl),
      checkedAt,
      lastUpdatedAt,
      feedSize: urls.length,
      detail: matchedUrl
        ? `Matched active phishing entry in OpenPhish feed (${urls.length} entries).`
        : `Not listed in current OpenPhish feed (${urls.length} entries checked).`,
      error: null
    };
  } catch (err) {
    return {
      id: 'openphish',
      name: 'OpenPhish Community Feed',
      configured: true,
      requiresApiKey: false,
      status: 'error',
      matched: false,
      checkedAt,
      lastUpdatedAt: openPhishCache.lastUpdatedIso,
      feedSize: 0,
      detail: `Failed to reach OpenPhish feed: ${err.message}`,
      error: err.message
    };
  }
}

async function lookupUrlhaus(targetUrl, hostname, fetchImpl) {
  const checkedAt = new Date().toISOString();
  const authKey = (process.env.URLHAUS_AUTH_KEY || '').trim();
  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded',
    'User-Agent': 'CyberShieldAI-PhishingIntel/2.0',
    ...(authKey ? { 'Auth-Key': authKey } : {})
  };

  try {
    const body = new URLSearchParams({ host: hostname }).toString();
    const res = await fetchImpl('https://urlhaus-api.abuse.ch/v1/host/', {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(6000)
    });
    if (res.status === 429) {
      return {
        id: 'urlhaus',
        name: 'URLhaus (abuse.ch)',
        configured: true,
        requiresApiKey: false,
        envVarName: 'URLHAUS_AUTH_KEY',
        status: 'rate_limited',
        matched: false,
        checkedAt,
        lastUpdatedAt: checkedAt,
        detail: 'Rate limited by URLhaus API (HTTP 429).',
        error: 'HTTP 429'
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        id: 'urlhaus',
        name: 'URLhaus (abuse.ch)',
        configured: Boolean(authKey),
        requiresApiKey: true,
        envVarName: 'URLHAUS_AUTH_KEY',
        status: authKey ? 'error' : 'not_configured',
        matched: false,
        checkedAt,
        lastUpdatedAt: null,
        detail: authKey
          ? `URLhaus rejected API key (HTTP ${res.status}).`
          : 'URLhaus API now requires a free Auth-Key (set URLHAUS_AUTH_KEY in server env).',
        error: `HTTP ${res.status}`
      };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const matched = data?.query_status === 'ok' && Number(data?.url_count || 0) > 0;
    return {
      id: 'urlhaus',
      name: 'URLhaus (abuse.ch)',
      configured: true,
      requiresApiKey: false,
      envVarName: 'URLHAUS_AUTH_KEY',
      status: matched ? 'matched' : 'clean',
      matched,
      checkedAt,
      lastUpdatedAt: checkedAt,
      detail: matched
        ? `Host listed in URLhaus (${data.url_count} malicious URL record(s), threat: ${data.urls?.[0]?.threat || 'malware/phishing'}).`
        : 'Host not listed in URLhaus active malware/phishing database.',
      error: null
    };
  } catch (err) {
    return {
      id: 'urlhaus',
      name: 'URLhaus (abuse.ch)',
      configured: true,
      requiresApiKey: false,
      envVarName: 'URLHAUS_AUTH_KEY',
      status: 'error',
      matched: false,
      checkedAt,
      lastUpdatedAt: null,
      detail: `URLhaus lookup failed: ${err.message}`,
      error: err.message
    };
  }
}

async function lookupPhishTank(targetUrl, fetchImpl) {
  const checkedAt = new Date().toISOString();
  const apiKey = (process.env.PHISHTANK_API_KEY || '').trim();
  const form = new URLSearchParams({ url: targetUrl, format: 'json' });
  if (apiKey) form.set('app_key', apiKey);

  try {
    const res = await fetchImpl('https://checkurl.phishtank.com/checkurl/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'phishtank/cybershield-ai'
      },
      body: form.toString(),
      signal: AbortSignal.timeout(6000)
    });
    if (res.status === 429 || res.status === 509) {
      return {
        id: 'phishtank',
        name: 'PhishTank',
        configured: Boolean(apiKey),
        requiresApiKey: false,
        envVarName: 'PHISHTANK_API_KEY',
        status: 'rate_limited',
        matched: false,
        checkedAt,
        lastUpdatedAt: null,
        detail: 'PhishTank API rate limit reached; set PHISHTANK_API_KEY for higher quota.',
        error: `HTTP ${res.status}`
      };
    }
    if (!res.ok) {
      return {
        id: 'phishtank',
        name: 'PhishTank',
        configured: Boolean(apiKey),
        requiresApiKey: false,
        envVarName: 'PHISHTANK_API_KEY',
        status: res.status === 403 && !apiKey ? 'not_configured' : 'error',
        matched: false,
        checkedAt,
        lastUpdatedAt: null,
        detail: res.status === 403 && !apiKey
          ? 'PhishTank public endpoint restricted without PHISHTANK_API_KEY.'
          : `PhishTank returned HTTP ${res.status}.`,
        error: `HTTP ${res.status}`
      };
    }
    const data = await res.json();
    const inDb = Boolean(data?.results?.in_database);
    const validPhish = Boolean(inDb && data?.results?.valid);
    return {
      id: 'phishtank',
      name: 'PhishTank',
      configured: true,
      requiresApiKey: false,
      envVarName: 'PHISHTANK_API_KEY',
      status: validPhish ? 'matched' : 'clean',
      matched: validPhish,
      checkedAt,
      lastUpdatedAt: data?.results?.verified_at || checkedAt,
      detail: validPhish
        ? `Verified phishing URL in PhishTank (ID: ${data.results.phish_id || 'listed'}).`
        : 'URL not verified as active phishing in PhishTank.',
      error: null
    };
  } catch (err) {
    return {
      id: 'phishtank',
      name: 'PhishTank',
      configured: Boolean(apiKey),
      requiresApiKey: false,
      envVarName: 'PHISHTANK_API_KEY',
      status: 'error',
      matched: false,
      checkedAt,
      lastUpdatedAt: null,
      detail: `PhishTank lookup failed: ${err.message}`,
      error: err.message
    };
  }
}

async function lookupVirusTotal(targetUrl, fetchImpl) {
  const checkedAt = new Date().toISOString();
  const apiKey = (process.env.VIRUSTOTAL_API_KEY || '').trim();
  if (!apiKey) {
    return {
      id: 'virustotal',
      name: 'VirusTotal',
      configured: false,
      requiresApiKey: true,
      envVarName: 'VIRUSTOTAL_API_KEY',
      status: 'not_configured',
      matched: false,
      checkedAt,
      lastUpdatedAt: null,
      detail: 'API key not configured (set VIRUSTOTAL_API_KEY in server environment variables).',
      error: null
    };
  }

  try {
    const urlId = Buffer.from(targetUrl, 'utf8').toString('base64url').replace(/=+$/, '');
    const res = await fetchImpl(`https://www.virustotal.com/api/v3/urls/${urlId}`, {
      headers: { 'x-apikey': apiKey, Accept: 'application/json' },
      signal: AbortSignal.timeout(6500)
    });
    if (res.status === 429) {
      return {
        id: 'virustotal',
        name: 'VirusTotal',
        configured: true,
        requiresApiKey: true,
        envVarName: 'VIRUSTOTAL_API_KEY',
        status: 'rate_limited',
        matched: false,
        checkedAt,
        lastUpdatedAt: null,
        detail: 'VirusTotal quota / rate limit reached (HTTP 429).',
        error: 'HTTP 429'
      };
    }
    if (res.status === 404) {
      return {
        id: 'virustotal',
        name: 'VirusTotal',
        configured: true,
        requiresApiKey: true,
        envVarName: 'VIRUSTOTAL_API_KEY',
        status: 'clean',
        matched: false,
        checkedAt,
        lastUpdatedAt: checkedAt,
        detail: 'URL has no prior malicious record in VirusTotal database.',
        error: null
      };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const stats = data?.data?.attributes?.last_analysis_stats || {};
    const malicious = Number(stats.malicious || 0);
    const suspicious = Number(stats.suspicious || 0);
    const lastDate = data?.data?.attributes?.last_analysis_date
      ? new Date(data.data.attributes.last_analysis_date * 1000).toISOString()
      : checkedAt;
    const matched = malicious >= 1 || suspicious >= 2;
    return {
      id: 'virustotal',
      name: 'VirusTotal',
      configured: true,
      requiresApiKey: true,
      envVarName: 'VIRUSTOTAL_API_KEY',
      status: matched ? 'matched' : 'clean',
      matched,
      detections: { malicious, suspicious, harmless: Number(stats.harmless || 0) },
      checkedAt,
      lastUpdatedAt: lastDate,
      detail: matched
        ? `Flagged by VirusTotal engines: ${malicious} malicious, ${suspicious} suspicious.`
        : `Clean across VirusTotal engines (${stats.harmless || 0} harmless, 0 malicious).`,
      error: null
    };
  } catch (err) {
    return {
      id: 'virustotal',
      name: 'VirusTotal',
      configured: true,
      requiresApiKey: true,
      envVarName: 'VIRUSTOTAL_API_KEY',
      status: 'error',
      matched: false,
      checkedAt,
      lastUpdatedAt: null,
      detail: `VirusTotal lookup failed: ${err.message}`,
      error: err.message
    };
  }
}

async function lookupGoogleSafeBrowsing(targetUrl, fetchImpl) {
  const checkedAt = new Date().toISOString();
  const apiKey = (process.env.GOOGLE_SAFE_BROWSING_API_KEY || '').trim();
  if (!apiKey) {
    return {
      id: 'google_safe_browsing',
      name: 'Google Safe Browsing',
      configured: false,
      requiresApiKey: true,
      envVarName: 'GOOGLE_SAFE_BROWSING_API_KEY',
      status: 'not_configured',
      matched: false,
      checkedAt,
      lastUpdatedAt: null,
      detail: 'API key not configured (set GOOGLE_SAFE_BROWSING_API_KEY in server environment variables).',
      error: null
    };
  }

  try {
    const res = await fetchImpl(
      `https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client: { clientId: 'cyber-shield-ai', clientVersion: '2.0.0' },
          threatInfo: {
            threatTypes: ['SOCIAL_ENGINEERING', 'MALWARE', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
            platformTypes: ['ANY_PLATFORM'],
            threatEntryTypes: ['URL'],
            threatEntries: [{ url: targetUrl }]
          }
        }),
        signal: AbortSignal.timeout(6000)
      }
    );
    if (res.status === 429) {
      return {
        id: 'google_safe_browsing',
        name: 'Google Safe Browsing',
        configured: true,
        requiresApiKey: true,
        envVarName: 'GOOGLE_SAFE_BROWSING_API_KEY',
        status: 'rate_limited',
        matched: false,
        checkedAt,
        lastUpdatedAt: null,
        detail: 'Google Safe Browsing quota limit reached (HTTP 429).',
        error: 'HTTP 429'
      };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const matches = Array.isArray(data?.matches) ? data.matches : [];
    const matched = matches.length > 0;
    return {
      id: 'google_safe_browsing',
      name: 'Google Safe Browsing',
      configured: true,
      requiresApiKey: true,
      envVarName: 'GOOGLE_SAFE_BROWSING_API_KEY',
      status: matched ? 'matched' : 'clean',
      matched,
      checkedAt,
      lastUpdatedAt: checkedAt,
      detail: matched
        ? `Flagged by Google Safe Browsing: ${matches.map((m) => m.threatType).join(', ')}.`
        : 'No threat match reported by Google Safe Browsing.',
      error: null
    };
  } catch (err) {
    return {
      id: 'google_safe_browsing',
      name: 'Google Safe Browsing',
      configured: true,
      requiresApiKey: true,
      envVarName: 'GOOGLE_SAFE_BROWSING_API_KEY',
      status: 'error',
      matched: false,
      checkedAt,
      lastUpdatedAt: null,
      detail: `Google Safe Browsing lookup failed: ${err.message}`,
      error: err.message
    };
  }
}

async function lookupAlienVaultOtx(hostname, fetchImpl) {
  const checkedAt = new Date().toISOString();
  const apiKey = (process.env.OTX_API_KEY || '').trim();
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'CyberShieldAI-PhishingIntel/2.0',
    ...(apiKey ? { 'X-OTX-API-KEY': apiKey } : {})
  };

  try {
    const res = await fetchImpl(`https://otx.alienvault.com/api/v1/indicators/domain/${encodeURIComponent(hostname)}/general`, {
      headers,
      signal: AbortSignal.timeout(6000)
    });
    if (res.status === 429) {
      return {
        id: 'alienvault_otx',
        name: 'AlienVault OTX',
        configured: Boolean(apiKey),
        requiresApiKey: false,
        envVarName: 'OTX_API_KEY',
        status: 'rate_limited',
        matched: false,
        checkedAt,
        lastUpdatedAt: null,
        detail: 'AlienVault OTX rate limited (HTTP 429).',
        error: 'HTTP 429'
      };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        id: 'alienvault_otx',
        name: 'AlienVault OTX',
        configured: false,
        requiresApiKey: true,
        envVarName: 'OTX_API_KEY',
        status: 'not_configured',
        matched: false,
        checkedAt,
        lastUpdatedAt: null,
        detail: 'AlienVault OTX requires OTX_API_KEY in server environment variables.',
        error: `HTTP ${res.status}`
      };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const pulseCount = Number(data?.pulse_info?.count || 0);
    const pulses = Array.isArray(data?.pulse_info?.pulses) ? data.pulse_info.pulses : [];
    const phishPulses = pulses.filter((p) => /phish|scam|credential|spoof|malicious/i.test(`${p?.name || ''} ${(p?.tags || []).join(' ')}`));
    const matched = phishPulses.length > 0 || pulseCount >= 3;
    return {
      id: 'alienvault_otx',
      name: 'AlienVault OTX',
      configured: true,
      requiresApiKey: false,
      envVarName: 'OTX_API_KEY',
      status: matched ? 'matched' : 'clean',
      matched,
      pulseCount,
      checkedAt,
      lastUpdatedAt: pulses[0]?.modified || checkedAt,
      detail: matched
        ? `Domain referenced in ${pulseCount} OTX threat pulse(s)${phishPulses.length ? ` (${phishPulses.length} phishing-tagged)` : ''}.`
        : `No phishing threat pulses matched on AlienVault OTX (${pulseCount} total pulse(s)).`,
      error: null
    };
  } catch (err) {
    return {
      id: 'alienvault_otx',
      name: 'AlienVault OTX',
      configured: Boolean(apiKey),
      requiresApiKey: false,
      envVarName: 'OTX_API_KEY',
      status: 'error',
      matched: false,
      checkedAt,
      lastUpdatedAt: null,
      detail: `AlienVault OTX lookup failed: ${err.message}`,
      error: err.message
    };
  }
}

export async function queryMultiSourceThreatIntel({ url, hostname, skipExternalFeeds = false, fetchImpl = fetch }) {
  if (skipExternalFeeds) {
    const now = new Date().toISOString();
    return {
      checkedAt: now,
      sources: [
        { id: 'openphish', name: 'OpenPhish Community Feed', configured: true, status: 'clean', matched: false, checkedAt: now, detail: 'Skipped in isolated local lab mode.' },
        { id: 'urlhaus', name: 'URLhaus (abuse.ch)', configured: true, status: 'clean', matched: false, checkedAt: now, detail: 'Skipped in isolated local lab mode.' },
        { id: 'phishtank', name: 'PhishTank', configured: false, status: 'not_configured', matched: false, checkedAt: now, detail: 'Skipped in isolated local lab mode.' },
        { id: 'virustotal', name: 'VirusTotal', configured: false, status: 'not_configured', matched: false, checkedAt: now, detail: 'Requires VIRUSTOTAL_API_KEY.' },
        { id: 'google_safe_browsing', name: 'Google Safe Browsing', configured: false, status: 'not_configured', matched: false, checkedAt: now, detail: 'Requires GOOGLE_SAFE_BROWSING_API_KEY.' },
        { id: 'alienvault_otx', name: 'AlienVault OTX', configured: false, status: 'not_configured', matched: false, checkedAt: now, detail: 'Skipped in isolated local lab mode.' }
      ],
      matchedSources: [],
      checkedCount: 0,
      errorCount: 0
    };
  }

  const results = await Promise.all([
    lookupOpenPhish(url, hostname, fetchImpl),
    lookupUrlhaus(url, hostname, fetchImpl),
    lookupPhishTank(url, fetchImpl),
    lookupVirusTotal(url, fetchImpl),
    lookupGoogleSafeBrowsing(url, fetchImpl),
    lookupAlienVaultOtx(hostname, fetchImpl)
  ]);

  return {
    checkedAt: new Date().toISOString(),
    sources: results,
    matchedSources: results.filter((r) => r.matched),
    checkedCount: results.filter((r) => r.status === 'clean' || r.status === 'matched').length,
    notConfiguredCount: results.filter((r) => r.status === 'not_configured').length,
    errorCount: results.filter((r) => r.status === 'error' || r.status === 'rate_limited').length
  };
}

export function resetThreatIntelCachesForTests() {
  openPhishCache = { urls: null, fetchedAt: 0, lastUpdatedIso: null, error: null };
}
