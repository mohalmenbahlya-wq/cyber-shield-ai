// =========================================================================
// CYBER SHIELD AI — GLOBAL INTELLIGENCE SWARM X
// 6 Real Public Intelligence Data Source Connectors (Backend-Only)
//
// Sources:
//   1. NASA FIRMS  -> SATELLITE OPEN INTELLIGENCE (Requires free NASA_FIRMS_MAP_KEY)
//   2. USGS        -> WORLD WATCH, EARLY SIGNAL DETECTOR (Keyless GeoJSON API)
//   3. GDELT       -> WORLD WATCH, MIDDLE EAST INTELLIGENCE, IRAQ INTELLIGENCE (Keyless DOC 2.0 API)
//   4. ACLED       -> MIDDLE EAST INTELLIGENCE, IRAQ INTELLIGENCE (Requires ACLED_API_KEY + ACLED_EMAIL)
//   5. EASA        -> AVIATION MONITOR (Public EASA Safety Publications / CZIB RSS)
//   6. CISA KEV    -> THREAT INTELLIGENCE (Keyless Official JSON Catalog)
//
// Strict Honesty Contract:
// - NEVER displays CONNECTED unless real data was fetched and parsed successfully.
// - Clearly flags delayed, incomplete, or unavailable data.
// - Preserves original source URLs and timestamps.
// =========================================================================

const CACHE_TTL_MS = 5 * 60 * 1000;
const sourceHttpCache = new Map();
let acledOAuthCache = { token: '', expiresAt: 0 };

export const SOURCE_STATUS = Object.freeze({
  CONNECTED: 'CONNECTED',
  IDLE: 'IDLE',
  WAITING_FOR_API: 'WAITING FOR API',
  RATE_LIMITED: 'RATE LIMITED',
  UNAVAILABLE: 'UNAVAILABLE',
  ERROR: 'ERROR'
});

export const GLOBAL_SOURCE_CATALOG = [
  {
    id: 'nasa_firms',
    name: 'NASA FIRMS',
    website: 'https://firms.modaps.eosdis.nasa.gov/',
    purpose: 'Satellite-based fire and thermal anomaly monitoring (VIIRS NRT, Iraq/Middle East bbox).',
    channels: ['SATELLITE OPEN INTELLIGENCE'],
    apiAvailability: 'Free MAP_KEY required (NASA_FIRMS_MAP_KEY)',
    requiredEnvVars: ['NASA_FIRMS_MAP_KEY'],
    dataFreshnessNote: 'Near-real-time (~3h satellite overpass latency); thermal anomalies do not confirm cause without ground verification.'
  },
  {
    id: 'usgs',
    name: 'USGS Earthquake Hazards',
    website: 'https://earthquake.usgs.gov/',
    purpose: 'Earthquake and geological activity monitoring (Iraq & Middle East regional feed).',
    channels: ['WORLD WATCH', 'EARLY SIGNAL DETECTOR'],
    apiAvailability: 'Public GeoJSON API (No key required)',
    requiredEnvVars: [],
    dataFreshnessNote: 'Automatic seismic postings may be revised after seismologist review.'
  },
  {
    id: 'gdelt',
    name: 'GDELT Project',
    website: 'https://www.gdeltproject.org/',
    purpose: 'Global news and event monitoring via GDELT DOC 2.0 public API.',
    channels: ['WORLD WATCH', 'MIDDLE EAST INTELLIGENCE', 'IRAQ INTELLIGENCE'],
    apiAvailability: 'Public DOC 2.0 API (No key required; rate-limited)',
    requiredEnvVars: [],
    dataFreshnessNote: 'Updates every ~15 minutes; articles reflect media coverage and require independent verification.'
  },
  {
    id: 'acled',
    name: 'ACLED',
    website: 'https://acleddata.com/',
    purpose: 'Publicly documented conflict and event data for Iraq & Middle East.',
    channels: ['MIDDLE EAST INTELLIGENCE', 'IRAQ INTELLIGENCE'],
    apiAvailability: 'myACLED OAuth 2.0 login required (ACLED_EMAIL + ACLED_PASSWORD)',
    requiredEnvVars: ['ACLED_EMAIL', 'ACLED_PASSWORD'],
    dataFreshnessNote: 'Delayed publication (typically weekly curated releases, not real-time).'
  },
  {
    id: 'easa',
    name: 'EASA Aviation Safety',
    website: 'https://www.easa.europa.eu/',
    purpose: 'Public aviation safety information, Safety Information Bulletins & CZIB warnings.',
    channels: ['AVIATION MONITOR'],
    apiAvailability: 'Public Official RSS Feed (No key required)',
    requiredEnvVars: [],
    dataFreshnessNote: 'Official bulletins published as issued; feed availability depends on EASA public endpoint.'
  },
  {
    id: 'cisa',
    name: 'CISA KEV Catalog',
    website: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
    purpose: 'Cybersecurity advisories and Known Exploited Vulnerabilities (KEV).',
    channels: ['THREAT INTELLIGENCE'],
    apiAvailability: 'Public Official JSON Feed (No key required)',
    requiredEnvVars: [],
    dataFreshnessNote: 'Updated as CISA confirms active exploitation; does not indicate local exposure alone.'
  }
];

const sourceRuntime = new Map();
for (const def of GLOBAL_SOURCE_CATALOG) {
  sourceRuntime.set(def.id, {
    ...def,
    connectionStatus: SOURCE_STATUS.IDLE,
    lastCheckedAt: null,
    lastSuccessfulUpdate: null,
    latestCollectedRecord: null,
    recordsCollectedCount: 0,
    errorStatus: null,
    latencyMs: null
  });
}

function updateSourceHealth(id, patch) {
  const cur = sourceRuntime.get(id);
  if (!cur) return null;
  const next = { ...cur, ...patch, lastCheckedAt: new Date().toISOString() };
  sourceRuntime.set(id, next);
  return next;
}

async function fetchSourceSafe(url, { headers = {}, timeoutMs = 8000, fetchImpl = fetch, bypassCache = false } = {}) {
  const now = Date.now();
  if (!bypassCache) {
    const cached = sourceHttpCache.get(url);
    if (cached && now < cached.expiresAt) {
      return { ok: true, status: cached.status, text: cached.text, fromCache: true };
    }
  }
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': 'CyberShieldAI-SwarmX/2.0', ...headers },
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (res.status === 429) {
      return { ok: false, status: 429, rateLimited: true, error: 'HTTP 429 Rate Limited' };
    }
    if (res.status === 401 || res.status === 403) {
      return { ok: false, status: res.status, authRequired: true, error: `HTTP ${res.status} Access/Key Required` };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, error: `HTTP ${res.status}` };
    }
    const text = await res.text();
    sourceHttpCache.set(url, { expiresAt: now + CACHE_TTL_MS, text, status: res.status });
    return { ok: true, status: res.status, text, fromCache: false };
  } catch (err) {
    return { ok: false, status: 0, error: err.message || 'Network unavailable' };
  }
}

function stripXml(str = '') {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRssFeed(xml = '', maxItems = 8) {
  const out = [];
  const blocks = String(xml || '').match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const raw of blocks.slice(0, maxItems)) {
    const pick = (tag) => {
      const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(raw);
      return m ? stripXml(m[1]) : '';
    };
    const title = pick('title');
    const link = pick('link');
    const pubDate = pick('pubDate') || pick('dc:date');
    const desc = pick('description');
    if (title && link) {
      out.push({
        title,
        link,
        publishedAt: pubDate && !Number.isNaN(Date.parse(pubDate)) ? new Date(pubDate).toISOString() : null,
        description: desc
      });
    }
  }
  return out;
}

function parseSimpleCsv(csvText = '', maxRows = 12) {
  const lines = String(csvText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim());
  const rows = [];
  for (const line of lines.slice(1, maxRows + 1)) {
    const cols = line.split(',').map((c) => c.trim());
    const obj = {};
    headers.forEach((h, i) => { obj[h] = cols[i] ?? ''; });
    rows.push(obj);
  }
  return rows;
}

function parseGdeltSeenDate(raw = '') {
  // Format: YYYYMMDDTHHMMSSZ
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/i.exec(String(raw || '').trim());
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`;
  return Number.isNaN(Date.parse(iso)) ? null : iso;
}

// =========================================================================
// INDIVIDUAL CONNECTOR RUNNERS (All 6 Real Sources)
// =========================================================================
export async function fetchGlobalDataSource(sourceId, { fetchImpl = fetch, bypassCache = false } = {}) {
  const t0 = Date.now();
  const retrievedAt = new Date().toISOString();

  try {
    // 1. NASA FIRMS (Satellite Thermal Anomalies — Iraq/Middle East bbox 38,28,50,38)
    if (sourceId === 'nasa_firms') {
      const mapKey = String(process.env.NASA_FIRMS_MAP_KEY || '').trim();
      if (!mapKey) {
        updateSourceHealth(sourceId, {
          connectionStatus: SOURCE_STATUS.WAITING_FOR_API,
          errorStatus: 'NASA_FIRMS_MAP_KEY is not configured in server environment.',
          latencyMs: Date.now() - t0
        });
        return { ok: false, status: SOURCE_STATUS.WAITING_FOR_API, items: [] };
      }
      const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(mapKey)}/VIIRS_SNPP_NRT/38,28,50,38/1`;
      const res = await fetchSourceSafe(url, { fetchImpl, bypassCache });
      if (!res.ok) {
        const st = res.authRequired ? SOURCE_STATUS.WAITING_FOR_API : res.rateLimited ? SOURCE_STATUS.RATE_LIMITED : SOURCE_STATUS.UNAVAILABLE;
        updateSourceHealth(sourceId, { connectionStatus: st, errorStatus: res.error, latencyMs: Date.now() - t0 });
        return { ok: false, status: st, items: [], error: res.error };
      }
      if (/invalid\s+map_key/i.test(res.text)) {
        updateSourceHealth(sourceId, { connectionStatus: SOURCE_STATUS.ERROR, errorStatus: 'NASA FIRMS rejected MAP_KEY', latencyMs: Date.now() - t0 });
        return { ok: false, status: SOURCE_STATUS.ERROR, items: [], error: 'Invalid MAP_KEY' };
      }
      const rows = parseSimpleCsv(res.text, 8);
      const items = rows.map((r, idx) => {
        const lat = r.latitude || 'N/A';
        const lon = r.longitude || 'N/A';
        const frp = r.frp || 'N/A';
        const conf = r.confidence || 'nominal';
        const acqDate = r.acq_date ? `${r.acq_date}T${String(r.acq_time || '0000').padStart(4, '0').replace(/(\d{2})(\d{2})/, '$1:$2')}:00Z` : null;
        return {
          title: `NASA FIRMS Thermal Anomaly (${lat}, ${lon}) — FRP ${frp} MW`,
          category: 'satellite_thermal',
          region: 'Iraq / Middle East',
          channels: ['SATELLITE OPEN INTELLIGENCE'],
          originalUrl: `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${lon},${lat},9z`,
          sourceName: 'NASA FIRMS (VIIRS NRT)',
          publishedAt: acqDate && !Number.isNaN(Date.parse(acqDate)) ? acqDate : null,
          retrievedAt,
          extractedEvidence: `VIIRS satellite thermal detection #${idx + 1} at (${lat}, ${lon}), Fire Radiative Power=${frp} MW, confidence=${conf}, satellite=${r.satellite || 'SNPP'}.`
        };
      });
      updateSourceHealth(sourceId, {
        connectionStatus: SOURCE_STATUS.CONNECTED,
        lastSuccessfulUpdate: retrievedAt,
        latestCollectedRecord: items[0] ? { title: items[0].title, url: items[0].originalUrl, publishedAt: items[0].publishedAt, retrievedAt } : null,
        recordsCollectedCount: items.length,
        errorStatus: null,
        latencyMs: Date.now() - t0
      });
      return { ok: true, status: SOURCE_STATUS.CONNECTED, items };
    }

    // 2. USGS Earthquake Hazards (Keyless Public GeoJSON API)
    if (sourceId === 'usgs') {
      const startTime = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${startTime}&minlatitude=28&maxlatitude=38&minlongitude=38&maxlongitude=50&minmagnitude=2.5&limit=8`;
      const res = await fetchSourceSafe(url, { fetchImpl, bypassCache });
      if (!res.ok) {
        const st = res.rateLimited ? SOURCE_STATUS.RATE_LIMITED : SOURCE_STATUS.UNAVAILABLE;
        updateSourceHealth(sourceId, { connectionStatus: st, errorStatus: res.error, latencyMs: Date.now() - t0 });
        return { ok: false, status: st, items: [], error: res.error };
      }
      const data = JSON.parse(res.text);
      const features = Array.isArray(data?.features) ? data.features : [];
      const items = features.map((f) => {
        const p = f.properties || {};
        const mag = Number(p.mag || 0).toFixed(1);
        const place = p.place || 'Iraq / Regional Seismic Zone';
        return {
          title: `M${mag} Earthquake — ${place}`,
          category: 'seismic_hazard',
          region: place,
          channels: ['WORLD WATCH', 'EARLY SIGNAL DETECTOR'],
          originalUrl: p.url || `https://earthquake.usgs.gov/earthquakes/eventpage/${f.id}/executive`,
          sourceName: 'USGS Earthquake Hazards Program',
          publishedAt: p.time ? new Date(p.time).toISOString() : null,
          retrievedAt,
          magnitude: Number(p.mag || 0),
          extractedEvidence: `USGS seismic sensor measurement: Magnitude ${mag} at ${place} (depth ${f.geometry?.coordinates?.[2] ?? 'N/A'} km, status: ${p.status || 'reviewed'}).`
        };
      });
      updateSourceHealth(sourceId, {
        connectionStatus: SOURCE_STATUS.CONNECTED,
        lastSuccessfulUpdate: retrievedAt,
        latestCollectedRecord: items[0] ? { title: items[0].title, url: items[0].originalUrl, publishedAt: items[0].publishedAt, retrievedAt } : null,
        recordsCollectedCount: items.length,
        errorStatus: null,
        latencyMs: Date.now() - t0
      });
      return { ok: true, status: SOURCE_STATUS.CONNECTED, items };
    }

    // 3. GDELT Project DOC 2.0 Public JSON API
    if (sourceId === 'gdelt') {
      const url = 'https://api.gdeltproject.org/api/v2/doc/doc?query=(Iraq%20OR%20%22Middle%20East%22)%20(safety%20OR%20emergency%20OR%20infrastructure%20OR%20weather)&mode=ArtList&maxrecords=8&format=json&sort=DateDesc';
      const res = await fetchSourceSafe(url, { fetchImpl, bypassCache });
      if (!res.ok) {
        const st = res.rateLimited ? SOURCE_STATUS.RATE_LIMITED : SOURCE_STATUS.UNAVAILABLE;
        updateSourceHealth(sourceId, { connectionStatus: st, errorStatus: res.error, latencyMs: Date.now() - t0 });
        return { ok: false, status: st, items: [], error: res.error };
      }
      const data = JSON.parse(res.text);
      const articles = Array.isArray(data?.articles) ? data.articles : [];
      const items = articles
        .filter((a) => a.title && a.url)
        .map((a) => ({
          title: String(a.title).trim(),
          category: 'global_event_news',
          region: /iraq|baghdad|basra|erbil|mosul/i.test(a.title) ? 'Iraq' : 'Middle East',
          channels: ['WORLD WATCH', 'MIDDLE EAST INTELLIGENCE', 'IRAQ INTELLIGENCE'],
          originalUrl: a.url,
          sourceName: a.domain || 'GDELT Project',
          publishedAt: parseGdeltSeenDate(a.seendate),
          retrievedAt,
          extractedEvidence: `GDELT DOC 2.0 indexed report from ${a.domain || 'media source'} (${a.sourcecountry || 'global'}): "${a.title}".`
        }));
      updateSourceHealth(sourceId, {
        connectionStatus: SOURCE_STATUS.CONNECTED,
        lastSuccessfulUpdate: retrievedAt,
        latestCollectedRecord: items[0] ? { title: items[0].title, url: items[0].originalUrl, publishedAt: items[0].publishedAt, retrievedAt } : null,
        recordsCollectedCount: items.length,
        errorStatus: null,
        latencyMs: Date.now() - t0
      });
      return { ok: true, status: SOURCE_STATUS.CONNECTED, items };
    }

    // 4. ACLED (Official myACLED OAuth 2.0 Token Authentication + Legacy API Key fallback)
    if (sourceId === 'acled') {
      const email = String(process.env.ACLED_EMAIL || '').trim();
      const password = String(process.env.ACLED_PASSWORD || '').trim();
      const legacyKey = String(process.env.ACLED_API_KEY || '').trim();

      if (!email || (!password && !legacyKey)) {
        updateSourceHealth(sourceId, {
          connectionStatus: SOURCE_STATUS.WAITING_FOR_API,
          errorStatus: 'ACLED_EMAIL and ACLED_PASSWORD (myACLED OAuth 2.0) are required in server env.',
          latencyMs: Date.now() - t0
        });
        return { ok: false, status: SOURCE_STATUS.WAITING_FOR_API, items: [] };
      }

      let res;
      if (password) {
        // Official myACLED OAuth 2.0 Password Grant (cached for 23h)
        let bearerToken = acledOAuthCache.token && Date.now() < acledOAuthCache.expiresAt ? acledOAuthCache.token : '';
        if (!bearerToken) {
          const tokenRes = await fetchImpl('https://acleddata.com/oauth/token', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'User-Agent': 'CyberShieldAI-SwarmX/2.0'
            },
            body: new URLSearchParams({
              username: email,
              password,
              grant_type: 'password',
              client_id: 'acled'
            }).toString(),
            signal: AbortSignal.timeout(8000)
          });
          if (!tokenRes.ok) {
            const st = tokenRes.status === 401 || tokenRes.status === 403 ? SOURCE_STATUS.WAITING_FOR_API : SOURCE_STATUS.UNAVAILABLE;
            updateSourceHealth(sourceId, {
              connectionStatus: st,
              errorStatus: `ACLED OAuth token request failed (HTTP ${tokenRes.status})`,
              latencyMs: Date.now() - t0
            });
            return { ok: false, status: st, items: [], error: `OAuth HTTP ${tokenRes.status}` };
          }
          const tokenJson = await tokenRes.json();
          bearerToken = String(tokenJson?.access_token || '').trim();
          const ttlSec = Math.max(300, Number(tokenJson?.expires_in || 82800) - 600);
          if (!bearerToken) {
            updateSourceHealth(sourceId, { connectionStatus: SOURCE_STATUS.ERROR, errorStatus: 'ACLED OAuth returned empty access_token', latencyMs: Date.now() - t0 });
            return { ok: false, status: SOURCE_STATUS.ERROR, items: [] };
          }
          acledOAuthCache = { token: bearerToken, expiresAt: Date.now() + ttlSec * 1000 };
        }
        const url = 'https://acleddata.com/api/acled/read?country=Iraq&limit=8';
        res = await fetchSourceSafe(url, {
          fetchImpl,
          bypassCache,
          headers: { Authorization: `Bearer ${bearerToken}` }
        });
      } else {
        const url = `https://api.acleddata.com/acled/read?key=${encodeURIComponent(legacyKey)}&email=${encodeURIComponent(email)}&country=Iraq&limit=8`;
        res = await fetchSourceSafe(url, { fetchImpl, bypassCache });
      }

      if (!res.ok) {
        if (res.authRequired) acledOAuthCache = { token: '', expiresAt: 0 };
        const st = res.authRequired ? SOURCE_STATUS.WAITING_FOR_API : res.rateLimited ? SOURCE_STATUS.RATE_LIMITED : SOURCE_STATUS.UNAVAILABLE;
        updateSourceHealth(sourceId, { connectionStatus: st, errorStatus: res.error, latencyMs: Date.now() - t0 });
        return { ok: false, status: st, items: [], error: res.error };
      }
      const data = JSON.parse(res.text);
      if (data?.success === false) {
        updateSourceHealth(sourceId, { connectionStatus: SOURCE_STATUS.ERROR, errorStatus: data.error?.message || 'ACLED API error', latencyMs: Date.now() - t0 });
        return { ok: false, status: SOURCE_STATUS.ERROR, items: [], error: data.error?.message };
      }
      const rows = Array.isArray(data?.data) ? data.data : [];
      const items = rows.map((r) => ({
        title: `ACLED [${r.event_type || 'Event'}]: ${r.location || r.admin1 || 'Iraq'} (${r.event_date || ''})`,
        category: 'documented_conflict',
        region: `${r.location || r.admin1 || 'Iraq'}, Iraq`,
        channels: ['MIDDLE EAST INTELLIGENCE', 'IRAQ INTELLIGENCE'],
        originalUrl: `https://acleddata.com/data-export-tool/#event=${encodeURIComponent(r.event_id_cnty || r.data_id || '')}`,
        sourceName: 'ACLED',
        publishedAt: r.event_date && !Number.isNaN(Date.parse(r.event_date)) ? new Date(r.event_date).toISOString() : null,
        retrievedAt,
        extractedEvidence: `ACLED documented record (${r.event_type} / ${r.sub_event_type || 'N/A'}) at ${r.location || 'Iraq'}. Source cited: ${r.source || 'ACLED'}. Notes: ${String(r.notes || '').slice(0, 260)}`
      }));
      updateSourceHealth(sourceId, {
        connectionStatus: SOURCE_STATUS.CONNECTED,
        lastSuccessfulUpdate: retrievedAt,
        latestCollectedRecord: items[0] ? { title: items[0].title, url: items[0].originalUrl, publishedAt: items[0].publishedAt, retrievedAt } : null,
        recordsCollectedCount: items.length,
        errorStatus: null,
        latencyMs: Date.now() - t0
      });
      return { ok: true, status: SOURCE_STATUS.CONNECTED, items };
    }

    // 5. EASA Aviation Safety Publications & CZIB Public RSS Feed
    if (sourceId === 'easa') {
      const url = 'https://www.easa.europa.eu/en/rss/safety-publications';
      const res = await fetchSourceSafe(url, { fetchImpl, bypassCache, headers: { Accept: 'application/rss+xml, application/xml, text/xml' } });
      if (!res.ok) {
        const st = res.rateLimited ? SOURCE_STATUS.RATE_LIMITED : SOURCE_STATUS.UNAVAILABLE;
        updateSourceHealth(sourceId, { connectionStatus: st, errorStatus: res.error, latencyMs: Date.now() - t0 });
        return { ok: false, status: st, items: [], error: res.error };
      }
      const rssItems = parseRssFeed(res.text, 8);
      if (rssItems.length === 0) {
        updateSourceHealth(sourceId, {
          connectionStatus: SOURCE_STATUS.UNAVAILABLE,
          errorStatus: 'EASA endpoint returned zero parseable RSS safety items.',
          latencyMs: Date.now() - t0
        });
        return { ok: false, status: SOURCE_STATUS.UNAVAILABLE, items: [], error: 'Empty RSS feed' };
      }
      const items = rssItems.map((it) => ({
        title: `EASA Aviation Bulletin: ${it.title}`,
        category: 'aviation_safety',
        region: /iraq|middle east|iran|levant|gulf/i.test(`${it.title} ${it.description}`) ? 'Middle East / Airspace' : 'International Airspace',
        channels: ['AVIATION MONITOR'],
        originalUrl: it.link,
        sourceName: 'EASA (European Union Aviation Safety Agency)',
        publishedAt: it.publishedAt,
        retrievedAt,
        extractedEvidence: `Official EASA aviation safety publication: "${it.title}". ${it.description.slice(0, 260)}`
      }));
      updateSourceHealth(sourceId, {
        connectionStatus: SOURCE_STATUS.CONNECTED,
        lastSuccessfulUpdate: retrievedAt,
        latestCollectedRecord: items[0] ? { title: items[0].title, url: items[0].originalUrl, publishedAt: items[0].publishedAt, retrievedAt } : null,
        recordsCollectedCount: items.length,
        errorStatus: null,
        latencyMs: Date.now() - t0
      });
      return { ok: true, status: SOURCE_STATUS.CONNECTED, items };
    }

    // 6. CISA KEV Catalog (Keyless Official JSON)
    if (sourceId === 'cisa') {
      const url = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
      const res = await fetchSourceSafe(url, { fetchImpl, bypassCache });
      if (!res.ok) {
        const st = res.rateLimited ? SOURCE_STATUS.RATE_LIMITED : SOURCE_STATUS.UNAVAILABLE;
        updateSourceHealth(sourceId, { connectionStatus: st, errorStatus: res.error, latencyMs: Date.now() - t0 });
        return { ok: false, status: st, items: [], error: res.error };
      }
      const data = JSON.parse(res.text);
      const vulns = Array.isArray(data?.vulnerabilities) ? data.vulnerabilities : [];
      const latest = [...vulns].sort((a, b) => String(b.dateAdded || '').localeCompare(String(a.dateAdded || ''))).slice(0, 6);
      const items = latest.map((v) => ({
        title: `CISA KEV: ${v.cveID} — ${v.vendorProject} ${v.product}`,
        category: 'cyber_infrastructure',
        region: 'Global / Critical Infrastructure',
        channels: ['THREAT INTELLIGENCE'],
        originalUrl: `https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=${encodeURIComponent(v.cveID)}`,
        sourceName: 'CISA Known Exploited Vulnerabilities',
        publishedAt: v.dateAdded ? new Date(v.dateAdded).toISOString() : null,
        retrievedAt,
        extractedEvidence: `${v.cveID}: ${v.vulnerabilityName}. ${v.shortDescription || ''} Required action: ${v.requiredAction || 'Apply vendor patch'}.`
      }));
      updateSourceHealth(sourceId, {
        connectionStatus: SOURCE_STATUS.CONNECTED,
        lastSuccessfulUpdate: retrievedAt,
        latestCollectedRecord: items[0] ? { title: items[0].title, url: items[0].originalUrl, publishedAt: items[0].publishedAt, retrievedAt } : null,
        recordsCollectedCount: items.length,
        errorStatus: null,
        latencyMs: Date.now() - t0
      });
      return { ok: true, status: SOURCE_STATUS.CONNECTED, items };
    }

    const err = new Error(`Unknown global data source: ${sourceId}`);
    err.statusCode = 404;
    throw err;
  } catch (err) {
    updateSourceHealth(sourceId, {
      connectionStatus: SOURCE_STATUS.ERROR,
      errorStatus: err.message || 'Parsing/execution error',
      latencyMs: Date.now() - t0
    });
    return { ok: false, status: SOURCE_STATUS.ERROR, items: [], error: err.message };
  }
}

export async function syncAllSixGlobalDataSources({ fetchImpl = fetch, bypassCache = false } = {}) {
  const results = await Promise.all(
    GLOBAL_SOURCE_CATALOG.map((s) => fetchGlobalDataSource(s.id, { fetchImpl, bypassCache }))
  );
  const allItems = results.flatMap((r) => r.items || []);
  return {
    sources: getGlobalSourcesHealth(),
    items: allItems
  };
}

export function getGlobalSourcesHealth() {
  return GLOBAL_SOURCE_CATALOG.map((def) => ({ ...sourceRuntime.get(def.id) }));
}

export function resetGlobalSourcesForTests() {
  sourceHttpCache.clear();
  acledOAuthCache = { token: '', expiresAt: 0 };
  for (const def of GLOBAL_SOURCE_CATALOG) {
    sourceRuntime.set(def.id, {
      ...def,
      connectionStatus: SOURCE_STATUS.IDLE,
      lastCheckedAt: null,
      lastSuccessfulUpdate: null,
      latestCollectedRecord: null,
      recordsCollectedCount: 0,
      errorStatus: null,
      latencyMs: null
    });
  }
}
