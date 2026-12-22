import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import { runCyberShieldAiChat } from './aiEngine.js';

// ============================================================
// Advanced OSINT Intelligence Engine — Independent Backend Service
// Privacy & Truthfulness Guarantees:
// - ZERO facial recognition or person tracking.
// - ZERO password or raw leaked credential exposure.
// - ZERO fabricated hits: blocked / unverified / unconfigured sources are reported honestly.
// ============================================================

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_OSINT = 25;
const osintRateMap = new Map();

export function checkOsintRateLimit(ip, now = Date.now()) {
  const key = String(ip || 'unknown').split(',')[0].trim();
  const entry = osintRateMap.get(key);
  if (!entry || now - entry.windowStart >= RATE_WINDOW_MS) {
    osintRateMap.set(key, { windowStart: now, count: 1 });
    return { ok: true, remaining: RATE_MAX_OSINT - 1 };
  }
  if (entry.count >= RATE_MAX_OSINT) {
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.windowStart + RATE_WINDOW_MS - now) / 1000));
    return { ok: false, retryAfterSeconds };
  }
  entry.count += 1;
  return { ok: true, remaining: RATE_MAX_OSINT - entry.count };
}

const UA = 'CyberShieldAI-OSINT/1.0 (+educational-defensive-research)';

async function safeFetchJson(url, { timeoutMs = 5500, headers = {}, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(timeoutMs)
  });
  const text = await res.text().catch(() => '');
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, ok: res.ok, json, text };
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

// ---------- SSRF Guards for Public Image URL Inspection ----------
function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  const [a, b] = parts;
  return (
    a === 10 || a === 127 || a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) ||
    a >= 224
  );
}

function isPrivateIp(ip) {
  const fam = net.isIP(ip);
  if (fam === 4) return isPrivateIpv4(ip);
  if (fam === 6) {
    const l = ip.toLowerCase();
    return l === '::1' || l === '::' || l.startsWith('fe80:') || l.startsWith('fc') || l.startsWith('fd') || (l.startsWith('::ffff:') && isPrivateIpv4(l.slice(7)));
  }
  return true;
}

// ============================================================
// 1) USERNAME INTELLIGENCE (Official JSON APIs + Honest Probing)
// ============================================================
function sanitizeUsername(raw) {
  const clean = String(raw || '').trim().replace(/^@+/, '');
  if (!clean || !/^[a-zA-Z0-9._-]{2,40}$/.test(clean)) {
    throw Object.assign(new Error('Username must be 2–40 characters using letters, numbers, ".", "_", or "-".'), { statusCode: 400 });
  }
  return clean;
}

function buildUsernamePlatforms(u) {
  const enc = encodeURIComponent(u);
  return [
    {
      platform: 'GitHub',
      category: 'Developer',
      mode: 'api',
      profileUrl: `https://github.com/${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://api.github.com/users/${enc}`, { fetchImpl });
        if (r.status === 404) return { status: 'not_found', matchScore: 0 };
        if (r.status === 403 || r.status === 429) return { status: 'unverified', matchScore: 0, note: 'Rate limited by GitHub API' };
        if (!r.ok || !r.json?.login) return { status: 'error', matchScore: 0, note: `HTTP ${r.status}` };
        const exact = r.json.login.toLowerCase() === u.toLowerCase();
        return {
          status: exact ? 'confirmed' : 'probable',
          matchScore: exact ? 98 : 80,
          profileUrl: r.json.html_url || `https://github.com/${enc}`,
          meta: {
            displayName: r.json.name || r.json.login,
            bio: r.json.bio || null,
            avatarUrl: r.json.avatar_url || null,
            publicRepos: r.json.public_repos ?? null,
            followers: r.json.followers ?? null,
            createdAt: r.json.created_at || null
          }
        };
      }
    },
    {
      platform: 'GitLab',
      category: 'Developer',
      mode: 'api',
      profileUrl: `https://gitlab.com/${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://gitlab.com/api/v4/users?username=${enc}`, { fetchImpl });
        if (!r.ok || !Array.isArray(r.json)) return { status: 'error', matchScore: 0, note: `HTTP ${r.status}` };
        const exact = r.json.find((x) => String(x.username || '').toLowerCase() === u.toLowerCase());
        if (!exact) return { status: 'not_found', matchScore: 0 };
        return {
          status: 'confirmed',
          matchScore: 96,
          profileUrl: exact.web_url || `https://gitlab.com/${enc}`,
          meta: { displayName: exact.name || exact.username, avatarUrl: exact.avatar_url || null, state: exact.state || null }
        };
      }
    },
    {
      platform: 'Hacker News',
      category: 'Tech Community',
      mode: 'api',
      profileUrl: `https://news.ycombinator.com/user?id=${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://hacker-news.firebaseio.com/v0/user/${enc}.json`, { fetchImpl });
        if (!r.ok) return { status: 'error', matchScore: 0, note: `HTTP ${r.status}` };
        if (!r.json || !r.json.id) return { status: 'not_found', matchScore: 0 };
        return {
          status: 'confirmed',
          matchScore: 96,
          meta: { displayName: r.json.id, karma: r.json.karma ?? null, createdAt: r.json.created ? new Date(r.json.created * 1000).toISOString() : null }
        };
      }
    },
    {
      platform: 'DEV.to',
      category: 'Developer',
      mode: 'api',
      profileUrl: `https://dev.to/${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://dev.to/api/users/by_username?url=${enc}`, { fetchImpl });
        if (r.status === 404) return { status: 'not_found', matchScore: 0 };
        if (!r.ok || !r.json?.username) return { status: 'error', matchScore: 0, note: `HTTP ${r.status}` };
        return {
          status: 'confirmed',
          matchScore: r.json.username.toLowerCase() === u.toLowerCase() ? 97 : 82,
          meta: { displayName: r.json.name || r.json.username, bio: r.json.summary || null, avatarUrl: r.json.profile_image || null, joined: r.json.joined_at || null }
        };
      }
    },
    {
      platform: 'Keybase',
      category: 'Security / Crypto',
      mode: 'api',
      profileUrl: `https://keybase.io/${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://keybase.io/_/api/1.0/user/lookup.json?usernames=${enc}`, { fetchImpl });
        if (!r.ok || !Array.isArray(r.json?.them)) return { status: 'error', matchScore: 0, note: `HTTP ${r.status}` };
        const hit = r.json.them.find((x) => x && x.basics?.username?.toLowerCase() === u.toLowerCase());
        if (!hit) return { status: 'not_found', matchScore: 0 };
        return {
          status: 'confirmed',
          matchScore: 98,
          meta: { displayName: hit.profile?.full_name || hit.basics.username, bio: hit.profile?.bio || null }
        };
      }
    },
    {
      platform: 'Docker Hub',
      category: 'Developer',
      mode: 'api',
      profileUrl: `https://hub.docker.com/u/${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://hub.docker.com/v2/users/${enc}/`, { fetchImpl });
        if (r.status === 404) return { status: 'not_found', matchScore: 0 };
        if (!r.ok || !r.json?.username) return { status: 'error', matchScore: 0, note: `HTTP ${r.status}` };
        return {
          status: 'confirmed',
          matchScore: 95,
          meta: { displayName: r.json.full_name || r.json.username, company: r.json.company || null, createdAt: r.json.date_joined || null }
        };
      }
    },
    {
      platform: 'Hugging Face',
      category: 'AI / ML',
      mode: 'api',
      profileUrl: `https://huggingface.co/${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://huggingface.co/api/users/${enc}/overview`, { fetchImpl });
        if (r.status === 404) return { status: 'not_found', matchScore: 0 };
        if (!r.ok || !r.json?.user) return { status: 'unverified', matchScore: 0, note: `HTTP ${r.status}` };
        return {
          status: 'confirmed',
          matchScore: 96,
          meta: { displayName: r.json.fullname || r.json.user, avatarUrl: r.json.avatarUrl || null }
        };
      }
    },
    {
      platform: 'Mastodon (social)',
      category: 'Social',
      mode: 'api',
      profileUrl: `https://mastodon.social/@${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://mastodon.social/api/v1/accounts/lookup?acct=${enc}`, { fetchImpl });
        if (r.status === 404) return { status: 'not_found', matchScore: 0 };
        if (!r.ok || !r.json?.username) return { status: 'unverified', matchScore: 0, note: `HTTP ${r.status}` };
        return {
          status: 'confirmed',
          matchScore: r.json.username.toLowerCase() === u.toLowerCase() ? 95 : 75,
          profileUrl: r.json.url || `https://mastodon.social/@${enc}`,
          meta: { displayName: r.json.display_name || r.json.username, followers: r.json.followers_count ?? null, avatarUrl: r.json.avatar || null }
        };
      }
    },
    {
      platform: 'Wikipedia',
      category: 'Knowledge',
      mode: 'api',
      profileUrl: `https://en.wikipedia.org/wiki/User:${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://en.wikipedia.org/w/api.php?action=query&list=users&ususers=${enc}&format=json`, { fetchImpl });
        const userObj = r.json?.query?.users?.[0];
        if (!r.ok || !userObj) return { status: 'error', matchScore: 0, note: `HTTP ${r.status}` };
        if (userObj.missing !== undefined || userObj.invalid !== undefined) return { status: 'not_found', matchScore: 0 };
        return { status: 'confirmed', matchScore: 90, meta: { displayName: userObj.name } };
      }
    },
    {
      platform: 'Gravatar',
      category: 'Identity',
      mode: 'api',
      profileUrl: `https://gravatar.com/${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://gravatar.com/${enc}.json`, { fetchImpl });
        if (r.status === 404) return { status: 'not_found', matchScore: 0 };
        if (!r.ok || !Array.isArray(r.json?.entry) || !r.json.entry.length) return { status: 'unverified', matchScore: 0, note: `HTTP ${r.status}` };
        const e = r.json.entry[0];
        return {
          status: 'confirmed',
          matchScore: 92,
          meta: { displayName: e.displayName || e.preferredUsername, avatarUrl: e.thumbnailUrl || null }
        };
      }
    },
    {
      platform: 'Stack Overflow',
      category: 'Developer',
      mode: 'api',
      profileUrl: `https://stackoverflow.com/users?tab=users&search=${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://api.stackexchange.com/2.3/users?inname=${enc}&site=stackoverflow&pagesize=3&sort=reputation`, { fetchImpl });
        if (!r.ok || !Array.isArray(r.json?.items)) return { status: 'error', matchScore: 0, note: `HTTP ${r.status}` };
        const exact = r.json.items.find((x) => String(x.display_name || '').toLowerCase() === u.toLowerCase());
        if (!exact) {
          if (r.json.items.length > 0) {
            return {
              status: 'probable',
              matchScore: 52,
              profileUrl: r.json.items[0].link,
              meta: { displayName: r.json.items[0].display_name, reputation: r.json.items[0].reputation ?? null },
              note: 'Partial display-name match only (not unique handle).'
            };
          }
          return { status: 'not_found', matchScore: 0 };
        }
        return {
          status: 'probable',
          matchScore: 76,
          profileUrl: exact.link,
          meta: { displayName: exact.display_name, reputation: exact.reputation ?? null, avatarUrl: exact.profile_image || null },
          note: 'Display names on Stack Overflow are not unique.'
        };
      }
    },
    {
      platform: 'Reddit',
      category: 'Social',
      mode: 'api',
      profileUrl: `https://www.reddit.com/user/${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://www.reddit.com/user/${enc}/about.json`, { fetchImpl });
        if (r.status === 404) return { status: 'not_found', matchScore: 0 };
        if (r.status === 403 || r.status === 429) {
          return { status: 'unverified', matchScore: 0, note: 'Reddit blocks automated datacenter lookups (manual check required).' };
        }
        if (!r.ok || !r.json?.data?.name) return { status: 'unverified', matchScore: 0, note: `HTTP ${r.status}` };
        return {
          status: 'confirmed',
          matchScore: 95,
          meta: { displayName: r.json.data.name, karma: (r.json.data.total_karma ?? 0), avatarUrl: r.json.data.icon_img || null }
        };
      }
    },
    {
      platform: 'PyPI',
      category: 'Developer',
      mode: 'http',
      profileUrl: `https://pypi.org/user/${enc}/`,
      check: async (fetchImpl) => {
        const res = await fetchImpl(`https://pypi.org/user/${enc}/`, {
          method: 'GET',
          headers: { 'User-Agent': UA, Accept: 'text/html' },
          signal: AbortSignal.timeout(5000)
        });
        if (res.status === 404) return { status: 'not_found', matchScore: 0 };
        const html = await res.text().catch(() => '');
        if (!res.ok) return { status: 'unverified', matchScore: 0, note: `HTTP ${res.status}` };
        // PyPI Fastly bot-challenge returns 200 OK without real profile markup!
        if (/Client Challenge|Making sure you're not a bot|Page Not Found/i.test(html)) {
          return { status: 'unverified', matchScore: 0, note: 'Protected by bot challenge — cannot confirm automatically.' };
        }
        if (/author-profile__name|profile-section/i.test(html) && html.toLowerCase().includes(u.toLowerCase())) {
          return { status: 'confirmed', matchScore: 93, note: 'Verified PyPI author profile HTML.' };
        }
        return { status: 'unverified', matchScore: 0, note: 'Could not confirm profile markup.' };
      }
    },
    {
      platform: 'NPM',
      category: 'Developer',
      mode: 'api',
      profileUrl: `https://www.npmjs.com/~${enc}`,
      check: async (fetchImpl) => {
        const r = await safeFetchJson(`https://registry.npmjs.org/-/v1/search?text=maintainer:${enc}&size=1`, { fetchImpl });
        if (!r.ok || !Array.isArray(r.json?.objects)) return { status: 'unverified', matchScore: 0, note: `HTTP ${r.status}` };
        if (r.json.objects.length > 0) {
          return { status: 'probable', matchScore: 78, note: `Maintainer of at least ${r.json.total || 1} public NPM package(s).` };
        }
        return { status: 'unverified', matchScore: 0, note: 'No public packages indexed (account may still exist without packages).' };
      }
    },
    // All Major Social Media, Messaging, Video & Creative Networks (checked via SerpAPI / Brave Search Index)
    { platform: 'Instagram', category: 'Social', mode: 'index', profileUrl: `https://www.instagram.com/${enc}/` },
    { platform: 'TikTok', category: 'Social', mode: 'index', profileUrl: `https://www.tiktok.com/@${enc}` },
    { platform: 'X / Twitter', category: 'Social', mode: 'index', profileUrl: `https://x.com/${enc}` },
    { platform: 'Facebook', category: 'Social', mode: 'index', profileUrl: `https://www.facebook.com/${enc}` },
    { platform: 'Snapchat', category: 'Social', mode: 'index', profileUrl: `https://www.snapchat.com/add/${enc}` },
    { platform: 'Threads', category: 'Social', mode: 'index', profileUrl: `https://www.threads.net/@${enc}` },
    { platform: 'Pinterest', category: 'Social', mode: 'index', profileUrl: `https://www.pinterest.com/${enc}/` },
    { platform: 'Twitch', category: 'Video & Media', mode: 'index', profileUrl: `https://www.twitch.tv/${enc}` },
    { platform: 'LinkedIn', category: 'Professional', mode: 'index', profileUrl: `https://www.linkedin.com/in/${enc}/` },
    { platform: 'YouTube', category: 'Video & Media', mode: 'index', profileUrl: `https://www.youtube.com/@${enc}` },
    { platform: 'Telegram', category: 'Messaging', mode: 'index', profileUrl: `https://t.me/${enc}` },
    { platform: 'Medium', category: 'Writing', mode: 'index', profileUrl: `https://medium.com/@${enc}` },
    { platform: 'Behance', category: 'Creative', mode: 'index', profileUrl: `https://www.behance.net/${enc}` },
    { platform: 'Dribbble', category: 'Creative', mode: 'index', profileUrl: `https://dribbble.com/${enc}` },
    { platform: 'SoundCloud', category: 'Audio', mode: 'index', profileUrl: `https://soundcloud.com/${enc}` },
    { platform: 'Spotify', category: 'Audio', mode: 'index', profileUrl: `https://open.spotify.com/user/${enc}` }
  ];
}

export function getOsintProvidersStatus() {
  const serpApi = Boolean(String(process.env.SERPAPI_API_KEY || '').trim());
  const braveApi = Boolean(String(process.env.BRAVE_SEARCH_API_KEY || '').trim());
  const hibpApi = Boolean(String(process.env.HIBP_API_KEY || '').trim());
  return {
    socialIndexProvider: serpApi ? 'serpapi' : braveApi ? 'brave' : 'none',
    serpApiConfigured: serpApi,
    braveSearchConfigured: braveApi,
    hibpConfigured: hibpApi,
    xposedOrNotFree: true,
    imageLensConfigured: serpApi
  };
}

function classifyIndexError(status, json) {
  const apiErr = String(json?.error || json?.message || '').trim();
  if (apiErr && /hasn't returned any results|no results found/i.test(apiErr)) {
    return { status: 'ok', statusDetail: 'no_results', errorMessage: null };
  }
  if (status === 429 || /rate limit|too many requests/i.test(apiErr)) {
    return { status: 'rate_limited', statusDetail: `http_${status}`, errorMessage: apiErr || 'Search index rate limit reached (HTTP 429).' };
  }
  if (/run out of searches|quota|credits|billing|plan limit/i.test(apiErr)) {
    return { status: 'quota_exceeded', statusDetail: 'quota_exceeded', errorMessage: apiErr || 'Search index monthly quota exceeded.' };
  }
  if (status === 401 || status === 403 || /invalid api key|unauthorized/i.test(apiErr)) {
    return { status: 'auth_error', statusDetail: `http_${status}`, errorMessage: apiErr || 'Search index API key rejected.' };
  }
  if (apiErr) {
    return { status: 'error', statusDetail: `http_${status}`, errorMessage: apiErr };
  }
  return { status: `http_${status}`, statusDetail: `http_${status}`, errorMessage: `Search index returned HTTP ${status}.` };
}

function dedupeIndexHits(hits = []) {
  const seen = new Set();
  const out = [];
  for (const h of hits) {
    const rawUrl = String(h?.url || '').trim();
    if (!rawUrl) continue;
    let key = rawUrl.toLowerCase().replace(/\/+$/, '');
    try {
      const parsed = new URL(rawUrl);
      parsed.hash = '';
      parsed.searchParams.delete('utm_source');
      parsed.searchParams.delete('utm_medium');
      parsed.searchParams.delete('utm_campaign');
      parsed.searchParams.delete('hl');
      parsed.searchParams.delete('lang');
      key = parsed.toString().toLowerCase().replace(/\/+$/, '');
    } catch {
      // keep raw normalized key
    }
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(h);
  }
  return out;
}

function extractHostname(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

// Credit-safe sequential indexed search covering ALL 16 major social, video, messaging, pro & creative networks!
async function runSingleIndexQuery(dork, serpKey, braveKey, fetchImpl) {
  if (serpKey) {
    const r = await safeFetchJson(
      `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(dork)}&num=10&api_key=${encodeURIComponent(serpKey)}`,
      { fetchImpl, timeoutMs: 12000 }
    );
    if (r.json?.error) {
      const classified = classifyIndexError(r.status, r.json);
      return { ...classified, hits: [] };
    }
    if (!r.ok || !Array.isArray(r.json?.organic_results)) {
      const classified = classifyIndexError(r.status, r.json);
      return { ...classified, hits: [] };
    }
    return {
      status: 'ok',
      statusDetail: r.json.organic_results.length ? 'ok' : 'empty',
      errorMessage: null,
      hits: r.json.organic_results.map((x) => ({
        title: x.title || '',
        url: x.link || '',
        snippet: x.snippet || '',
        thumbnail: x.thumbnail || x.rich_snippet?.top?.extensions?.[0]?.thumbnail || null
      }))
    };
  }

  const r = await safeFetchJson(
    `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(dork)}&count=12`,
    { fetchImpl, timeoutMs: 12000, headers: { 'X-Subscription-Token': braveKey } }
  );
  if (!r.ok || !Array.isArray(r.json?.web?.results)) {
    const classified = classifyIndexError(r.status, r.json);
    return { ...classified, hits: [] };
  }
  return {
    status: 'ok',
    statusDetail: r.json.web.results.length ? 'ok' : 'empty',
    errorMessage: null,
    hits: r.json.web.results.map((x) => ({
      title: x.title || '',
      url: x.url || '',
      snippet: x.description || '',
      thumbnail: x.thumbnail?.src || null
    }))
  };
}

const SOCIAL_INDEX_PLATFORMS = [
  'Instagram', 'TikTok', 'X / Twitter', 'Facebook', 'Snapchat', 'Threads',
  'Pinterest', 'Twitch', 'LinkedIn', 'YouTube', 'Telegram', 'Medium',
  'Behance', 'Dribbble', 'SoundCloud', 'Spotify'
];

function countMatchedSocialPlatforms(username, hits) {
  let count = 0;
  for (const name of SOCIAL_INDEX_PLATFORMS) {
    if (matchSocialHitToPlatform(name, username, hits)) count += 1;
  }
  return count;
}

async function querySocialSearchIndex(username, fetchImpl = fetch) {
  const serpKey = String(process.env.SERPAPI_API_KEY || '').trim();
  const braveKey = String(process.env.BRAVE_SEARCH_API_KEY || '').trim();
  if (!serpKey && !braveKey) {
    return { provider: 'none', status: 'api_key_required', errorMessage: null, statusDetail: 'api_key_required', queriesRan: 0, fallbackRan: false, hits: [] };
  }

  const provider = serpKey ? 'serpapi' : 'brave';
  // Proven 1-credit primary query (sequential to avoid free-tier burst rate limits & wasted credits!)
  const primaryDork = `"${username}" (site:instagram.com OR site:tiktok.com OR site:x.com OR site:twitter.com OR site:facebook.com OR site:linkedin.com/in OR site:t.me OR site:youtube.com)`;

  let queriesRan = 0;
  let fallbackRan = false;
  let combined = [];
  let lastStatus = 'error';
  let lastStatusDetail = null;
  let lastErrorMessage = null;

  try {
    queriesRan += 1;
    const res1 = await runSingleIndexQuery(primaryDork, serpKey, braveKey, fetchImpl);
    lastStatus = res1.status;
    lastStatusDetail = res1.statusDetail;
    lastErrorMessage = res1.errorMessage;
    combined = dedupeIndexHits(res1.hits);

    // Never hammer the API when quota/auth/rate-limit is hit!
    if (['rate_limited', 'quota_exceeded', 'auth_error'].includes(res1.status)) {
      return {
        provider,
        status: res1.status,
        statusDetail: res1.statusDetail,
        errorMessage: res1.errorMessage,
        queriesRan,
        fallbackRan,
        hits: []
      };
    }

    // If primary query found 0 exact/title social matches (common for handles with underscores/digits or other networks),
    // run 1 broad quoted query sequentially so Google returns real indexed profiles across ALL platforms.
    if (countMatchedSocialPlatforms(username, combined) === 0) {
      fallbackRan = true;
      queriesRan += 1;
      const res2 = await runSingleIndexQuery(`"${username}"`, serpKey, braveKey, fetchImpl);
      if (res2.status === 'ok') {
        lastStatus = 'ok';
        lastStatusDetail = res2.statusDetail;
        lastErrorMessage = null;
        combined = dedupeIndexHits([...combined, ...res2.hits]);
      } else if (['rate_limited', 'quota_exceeded', 'auth_error'].includes(res2.status) && combined.length === 0) {
        return {
          provider,
          status: res2.status,
          statusDetail: res2.statusDetail,
          errorMessage: res2.errorMessage,
          queriesRan,
          fallbackRan,
          hits: []
        };
      }

      // Final unquoted fallback only if we STILL have 0 total hits (handles fuzzy underscore/dot indexing).
      if (combined.length === 0 && res2.status === 'ok') {
        queriesRan += 1;
        const res3 = await runSingleIndexQuery(username, serpKey, braveKey, fetchImpl);
        if (res3.status === 'ok') {
          lastStatus = 'ok';
          lastStatusDetail = res3.statusDetail;
          lastErrorMessage = null;
          combined = dedupeIndexHits(res3.hits);
        } else if (combined.length === 0 && !lastErrorMessage) {
          lastStatus = res3.status;
          lastStatusDetail = res3.statusDetail;
          lastErrorMessage = res3.errorMessage;
        }
      }
    }

    return {
      provider,
      status: lastStatus === 'ok' || combined.length > 0 ? 'ok' : lastStatus,
      statusDetail: lastStatusDetail,
      errorMessage: lastStatus === 'ok' || combined.length > 0 ? null : lastErrorMessage,
      queriesRan,
      fallbackRan,
      hits: combined
    };
  } catch (err) {
    return {
      provider,
      status: 'error',
      statusDetail: err.name || 'exception',
      errorMessage: err.name === 'TimeoutError' ? 'Social search index request timed out.' : (err.message || 'Social search index failed.'),
      queriesRan,
      fallbackRan,
      hits: []
    };
  }
}

function extractPublicStatsFromSnippet(snippet = '') {
  const s = String(snippet || '');
  const followers = /([\d.,]+\s*[KMBkmb]?)\s*(?:Followers|followers|متابع|subscribers|Subscribers|مشترك)/i.exec(s)?.[1]?.trim() || null;
  const following = /([\d.,]+\s*[KMBkmb]?)\s*(?:Following|following|يتابع)/i.exec(s)?.[1]?.trim() || null;
  const posts = /([\d.,]+\s*[KMBkmb]?)\s*(?:Posts|posts|منشور|Videos|videos|فيديو|Likes|likes)/i.exec(s)?.[1]?.trim() || null;
  return { followers, following, posts };
}

function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function textMentionsExactHandle(text, username) {
  const t = String(text || '');
  if (!t) return false;
  const esc = escapeRegExp(username);
  // Matches (@handle), @handle, or standalone handle bounded by non-identifier chars
  return new RegExp(`(^|[^a-zA-Z0-9._-])@?${esc}([^a-zA-Z0-9._-]|$)`, 'i').test(t);
}

const PLATFORM_DOMAIN_PATTERNS = {
  Instagram: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*instagram\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*instagram\.com\/(?:_u\/)?([^/?#]+)/i
  },
  TikTok: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*tiktok\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*tiktok\.com\/@?([^/?#]+)/i
  },
  'X / Twitter': {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*(?:x|twitter)\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*(?:x|twitter)\.com\/([^/?#]+)/i
  },
  Facebook: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*facebook\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*facebook\.com\/(?:profile\.php\?id=|people\/)?([^/?#]+)/i
  },
  Snapchat: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*snapchat\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*snapchat\.com\/add\/([^/?#]+)/i
  },
  Threads: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*threads\.net\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*threads\.net\/@?([^/?#]+)/i
  },
  Pinterest: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*pinterest\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*pinterest\.com\/([^/?#]+)/i
  },
  Twitch: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*twitch\.tv\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*twitch\.tv\/([^/?#]+)/i
  },
  LinkedIn: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*linkedin\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*linkedin\.com\/in\/([^/?#]+)/i
  },
  YouTube: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*youtube\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*youtube\.com\/(?:@|c\/|user\/)?([^/?#]+)/i
  },
  Telegram: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*t\.me\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*t\.me\/(?:s\/)?([^/?#]+)/i
  },
  Medium: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*medium\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*medium\.com\/@?([^/?#]+)/i
  },
  Behance: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*behance\.net\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*behance\.net\/([^/?#]+)/i
  },
  Dribbble: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*dribbble\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*dribbble\.com\/([^/?#]+)/i
  },
  SoundCloud: {
    domainRe: /^https?:\/\/(?:[a-z0-9-]+\.)*soundcloud\.com\//i,
    slugRe: /^https?:\/\/(?:[a-z0-9-]+\.)*soundcloud\.com\/([^/?#]+)/i
  },
  Spotify: {
    domainRe: /^https?:\/\/open\.spotify\.com\//i,
    slugRe: /^https?:\/\/open\.spotify\.com\/user\/([^/?#]+)/i
  }
};

const IGNORED_SOCIAL_SLUGS = new Set([
  'p', 'reel', 'reels', 'explore', 'stories', 'tv', 'status', 'share',
  'watch', 'video', 'shorts', 'channel', 'hashtag', 'search', 'tag',
  'login', 'accounts', 'groups', 'pages', 'events', 'marketplace', 'popular', 'discover'
]);

function matchSocialHitToPlatform(platformName, username, hits = []) {
  const uLow = username.toLowerCase();
  const cfg = PLATFORM_DOMAIN_PATTERNS[platformName];
  if (!cfg) return null;

  let titleMatch = null;
  for (const h of hits) {
    const url = String(h.url || '');
    if (!cfg.domainRe.test(url)) continue;

    const m = cfg.slugRe.exec(url);
    const rawSlug = m ? decodeURIComponent(m[m.length - 1] || '').replace(/^@/, '').toLowerCase() : '';
    const isContentPath = rawSlug && IGNORED_SOCIAL_SLUGS.has(rawSlug);

    // 1) Exact profile slug match (highest confidence!)
    if (rawSlug && !isContentPath && rawSlug === uLow) {
      return { exact: true, matchType: 'exact_url', matchScore: 92, hit: h };
    }

    // 2) Profile-like hit on the platform domain where title explicitly mentions (@username) or handle
    // (Skip pure posts/reels/watch/login paths — those belong in otherIndexedHits!)
    if (!titleMatch && !isContentPath && textMentionsExactHandle(h.title, username)) {
      titleMatch = { exact: false, matchType: 'title_handle', matchScore: 84, hit: h };
    }
  }
  return titleMatch;
}

const GENERIC_NOISE_URL_RE = /\/(?:accounts\/login|explore\/|download\/|invites\/contact|terms\/|privacy\/|legal\/|about\/|help\/|safety\/|press\/|blog\/|cookies\/|settings\/)(?:$|[/?#])/i;
const GENERIC_NOISE_HOST_RE = /^(?:help|about|business|developers|legal|support|status|press)\.(?:instagram|facebook|twitter|x|tiktok|linkedin|youtube|snapchat|threads|pinterest)\.com$/i;

function isGenericPlatformNoiseUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return true;
  const host = extractHostname(url);
  if (GENERIC_NOISE_HOST_RE.test(host)) return true;
  if (GENERIC_NOISE_URL_RE.test(url)) return true;
  try {
    const p = new URL(url);
    // Drop bare homepage results like https://www.instagram.com/
    if ((!p.pathname || p.pathname === '/') && !p.search) return true;
  } catch {
    return true;
  }
  return false;
}

function collectOtherIndexedHits(username, allHits = [], matchedUrls = new Set()) {
  const out = [];
  for (const h of allHits) {
    const url = String(h.url || '').trim();
    if (!url || isGenericPlatformNoiseUrl(url)) continue;
    const norm = url.toLowerCase().replace(/\/+$/, '');
    if (matchedUrls.has(norm)) continue;
    const mentions = textMentionsExactHandle(h.title, username) || textMentionsExactHandle(h.snippet, username) || url.toLowerCase().includes(username.toLowerCase());
    if (!mentions) continue;
    out.push({
      title: String(h.title || url).trim(),
      url,
      domain: extractHostname(url),
      snippet: String(h.snippet || '').trim() || null,
      thumbnail: h.thumbnail || null
    });
    if (out.length >= 8) break;
  }
  return out;
}

function findPostEvidenceForPlatform(platformName, username, hits = []) {
  const cfg = PLATFORM_DOMAIN_PATTERNS[platformName];
  if (!cfg) return null;
  const matching = hits.filter((h) => {
    const url = String(h.url || '');
    if (!cfg.domainRe.test(url) || isGenericPlatformNoiseUrl(url)) return false;
    return textMentionsExactHandle(h.title, username) || textMentionsExactHandle(h.snippet, username);
  });
  if (matching.length === 0) return null;
  const first = matching[0];
  return {
    count: matching.length,
    sampleTitle: String(first.title || '').trim(),
    sampleSnippet: String(first.snippet || '').trim() || null,
    sampleUrl: first.url,
    thumbnail: first.thumbnail || null
  };
}

export async function runUsernameOsint({ username, includeUnverified = false, fetchImpl = fetch }) {
  const cleanUser = sanitizeUsername(username);
  const collectedAt = new Date().toISOString();
  const platforms = buildUsernamePlatforms(cleanUser);

  const [rawResults, indexRes] = await Promise.all([
    mapWithConcurrency(platforms, 6, async (p) => {
      if (p.mode === 'index') {
        return {
          platform: p.platform,
          category: p.category,
          profileUrl: p.profileUrl,
          verificationMode: 'index_pending',
          status: 'unverified',
          matchScore: 0,
          meta: null,
          note: null,
          collectedAt
        };
      }
      try {
        const outcome = await p.check(fetchImpl);
        return {
          platform: p.platform,
          category: p.category,
          profileUrl: outcome.profileUrl || p.profileUrl,
          verificationMode: p.mode,
          status: outcome.status,
          matchScore: outcome.matchScore || 0,
          meta: outcome.meta || null,
          note: outcome.note || null,
          collectedAt
        };
      } catch (err) {
        return {
          platform: p.platform,
          category: p.category,
          profileUrl: p.profileUrl,
          verificationMode: p.mode,
          status: 'error',
          matchScore: 0,
          note: err.name === 'TimeoutError' ? 'Request timed out' : (err.message || 'Lookup failed'),
          collectedAt
        };
      }
    }),
    querySocialSearchIndex(cleanUser, fetchImpl)
  ]);

  const indexHealthy = indexRes.status === 'ok';
  const matchedUrls = new Set();
  let matchedSocialCount = 0;

  const merged = rawResults.map((entry) => {
    if (entry.verificationMode !== 'index_pending') return entry;
    if (indexRes.provider === 'none') {
      return {
        ...entry,
        status: 'unverified',
        verificationMode: 'api_key_required',
        note: 'Requires SERPAPI_API_KEY or BRAVE_SEARCH_API_KEY on server.'
      };
    }
    const matched = matchSocialHitToPlatform(entry.platform, cleanUser, indexRes.hits);
    if (matched) {
      matchedSocialCount += 1;
      if (matched.hit.url) matchedUrls.add(String(matched.hit.url).trim().toLowerCase().replace(/\/+$/, ''));
      const stats = extractPublicStatsFromSnippet(matched.hit.snippet);
      return {
        ...entry,
        status: 'probable',
        matchScore: matched.matchScore,
        verificationMode: `index_${indexRes.provider}`,
        profileUrl: matched.hit.url || entry.profileUrl,
        meta: {
          displayName: String(matched.hit.title || cleanUser).replace(/\s*[•|–-]\s*(Instagram|TikTok|X|Twitter|LinkedIn|YouTube|Telegram|Facebook|Snapchat|Threads|Pinterest|Twitch).*$/i, '').trim() || cleanUser,
          bio: matched.hit.snippet || null,
          avatarUrl: matched.hit.thumbnail || null,
          followersText: stats.followers,
          followingText: stats.following,
          postsText: stats.posts
        },
        note: matched.matchType === 'exact_url'
          ? `Verified via ${indexRes.provider.toUpperCase()} public search index.`
          : `Matched handle in ${indexRes.provider.toUpperCase()} indexed profile title (verify ownership manually).`
      };
    }
    // Check if the real search index returned public posts/reels explicitly mentioning @username on this platform
    const postEvidence = findPostEvidenceForPlatform(entry.platform, cleanUser, indexRes.hits);
    if (postEvidence) {
      matchedSocialCount += 1;
      const stats = extractPublicStatsFromSnippet(postEvidence.sampleSnippet || '');
      return {
        ...entry,
        status: 'probable',
        matchScore: Math.min(82, 68 + postEvidence.count * 2),
        verificationMode: `index_${indexRes.provider}_posts`,
        profileUrl: entry.profileUrl,
        meta: {
          displayName: `@${cleanUser} (${postEvidence.count} indexed post${postEvidence.count > 1 ? 's' : ''})`,
          bio: postEvidence.sampleSnippet || postEvidence.sampleTitle || null,
          avatarUrl: postEvidence.thumbnail || null,
          followersText: stats.followers,
          followingText: stats.following,
          postsText: `${postEvidence.count} indexed`,
          samplePostUrl: postEvidence.sampleUrl
        },
        note: `Found via ${postEvidence.count} indexed public post(s)/mention(s) on ${entry.platform} — verify profile ownership.`
      };
    }
    // Honest status: NEVER claim "not_found" when the search index API errored / hit rate-limit / quota!
    if (!indexHealthy) {
      return {
        ...entry,
        status: 'unverified',
        verificationMode: `index_${indexRes.provider}`,
        note: indexRes.errorMessage || `Social search index status: ${indexRes.status}.`
      };
    }
    return {
      ...entry,
      status: 'not_found',
      verificationMode: `index_${indexRes.provider}`,
      note: 'No exact indexed public profile found.'
    };
  });

  const otherIndexedHits = collectOtherIndexedHits(cleanUser, indexRes.hits, matchedUrls);
  const sampleDomains = [...new Set(indexRes.hits.map((h) => extractHostname(h.url)).filter(Boolean))].slice(0, 8);

  const sorted = merged.sort((a, b) => {
    const rank = { confirmed: 4, probable: 3, unverified: 2, error: 1, not_found: 0 };
    if (rank[b.status] !== rank[a.status]) return rank[b.status] - rank[a.status];
    return b.matchScore - a.matchScore;
  });

  const found = sorted.filter((r) => r.status === 'confirmed' || r.status === 'probable');
  const results = includeUnverified ? sorted : found;

  // Category breakdown for found accounts only
  const categoryBreakdown = {};
  found.forEach((f) => {
    categoryBreakdown[f.category] = (categoryBreakdown[f.category] || 0) + 1;
  });

  const avgConfidence = found.length
    ? Math.round(found.reduce((sum, r) => sum + (r.matchScore || 0), 0) / found.length)
    : 0;

  return {
    engine: 'Username Intelligence',
    query: cleanUser,
    collectedAt,
    socialIndexProvider: indexRes.provider,
    socialIndexStatus: indexRes.status || (indexRes.provider === 'none' ? 'api_key_required' : 'ok'),
    socialIndexError: indexRes.errorMessage || null,
    socialIndexDebug: {
      rawHitsCount: indexRes.hits.length,
      matchedSocialCount,
      otherHitsCount: otherIndexedHits.length,
      queriesRan: indexRes.queriesRan || 0,
      fallbackRan: Boolean(indexRes.fallbackRan),
      sampleDomains,
      statusDetail: indexRes.statusDetail || null
    },
    summary: {
      totalChecked: merged.length,
      foundCount: found.length,
      confirmed: merged.filter((r) => r.status === 'confirmed').length,
      probable: merged.filter((r) => r.status === 'probable').length,
      unverified: merged.filter((r) => r.status === 'unverified').length,
      notFound: merged.filter((r) => r.status === 'not_found').length,
      errors: merged.filter((r) => r.status === 'error').length,
      otherHitsCount: otherIndexedHits.length,
      avgConfidence,
      categoryBreakdown
    },
    found,
    otherIndexedHits,
    checkedPlatforms: sorted.map((r) => ({
      platform: r.platform,
      category: r.category,
      status: r.status,
      mode: r.verificationMode
    })),
    results
  };
}

// ============================================================
// 2) EMAIL INTELLIGENCE (DNS/MX/SPF/DKIM/DMARC + XposedOrNot / HIBP)
// ============================================================
const FREE_MAIL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com',
  'icloud.com', 'proton.me', 'protonmail.com', 'aol.com', 'yandex.com', 'mail.ru', 'zoho.com'
]);

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', '10minutemail.com', 'temp-mail.org',
  'tempmail.com', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'throwawaymail.com',
  'getnada.com', 'dispostable.com', 'fakeinbox.com', 'maildrop.cc'
]);

const COMMON_DKIM_SELECTORS = ['default', 'google', 'selector1', 'selector2', 'k1', 's1', 'mail', 'dkim'];

function identifyMailProvider(mxHosts = []) {
  const joined = mxHosts.map((m) => String(m.exchange || '').toLowerCase()).join(' ');
  if (/google|gmail|aspmx/.test(joined)) return 'Google Workspace / Gmail';
  if (/outlook|protection\.outlook\.com|microsoft/.test(joined)) return 'Microsoft 365 / Outlook';
  if (/protonmail|proton\.ch/.test(joined)) return 'Proton Mail';
  if (/zoho/.test(joined)) return 'Zoho Mail';
  if (/yahoodns|yahoo/.test(joined)) return 'Yahoo Mail';
  if (/icloud|me\.com/.test(joined)) return 'Apple iCloud Mail';
  if (/cloudflare/.test(joined)) return 'Cloudflare Email Routing';
  if (/yandex/.test(joined)) return 'Yandex Mail';
  return mxHosts.length ? 'Custom / Self-Hosted Mail Server' : 'None detected';
}

export async function runEmailOsint({ email, fetchImpl = fetch, dnsImpl = dns }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!cleanEmail || cleanEmail.length > 254 || !emailRe.test(cleanEmail)) {
    throw Object.assign(new Error('Please enter a valid email address (e.g. name@example.com).'), { statusCode: 400 });
  }

  const [localPart, domain] = cleanEmail.split('@');
  const plusTag = localPart.includes('+') ? localPart.split('+').slice(1).join('+') : null;
  const emailSha256 = crypto.createHash('sha256').update(cleanEmail).digest('hex');

  // Parallel live DNS queries
  const [mxRes, txtRes, dmarcRes, aRes] = await Promise.allSettled([
    dnsImpl.resolveMx(domain),
    dnsImpl.resolveTxt(domain),
    dnsImpl.resolveTxt(`_dmarc.${domain}`),
    dnsImpl.resolve4(domain)
  ]);

  const mxRecords = mxRes.status === 'fulfilled'
    ? [...mxRes.value].sort((a, b) => a.priority - b.priority).map((r) => ({ exchange: r.exchange, priority: r.priority }))
    : [];

  const flatTxt = txtRes.status === 'fulfilled' ? txtRes.value.map((parts) => parts.join('')) : [];
  const spfRecord = flatTxt.find((t) => /^v=spf1\b/i.test(t)) || null;
  const spfPolicy = spfRecord
    ? /-all\b/i.test(spfRecord) ? 'strict_reject (-all)'
      : /~all\b/i.test(spfRecord) ? 'softfail (~all)'
      : /\?all\b/i.test(spfRecord) ? 'neutral (?all)'
      : /\+all\b/i.test(spfRecord) ? 'permissive_risk (+all)'
      : 'unspecified'
    : 'missing';

  const dmarcFlat = dmarcRes.status === 'fulfilled' ? dmarcRes.value.map((parts) => parts.join('')) : [];
  const dmarcRecord = dmarcFlat.find((t) => /^v=DMARC1\b/i.test(t)) || null;
  const dmarcPolicyMatch = dmarcRecord ? /p=(reject|quarantine|none)/i.exec(dmarcRecord) : null;
  const dmarcPolicy = dmarcPolicyMatch ? dmarcPolicyMatch[1].toLowerCase() : (dmarcRecord ? 'unspecified' : 'missing');

  // Check common DKIM selectors honestly
  const dkimChecks = await Promise.allSettled(
    COMMON_DKIM_SELECTORS.map(async (sel) => {
      const rows = await dnsImpl.resolveTxt(`${sel}._domainkey.${domain}`);
      const joined = rows.map((p) => p.join('')).find((t) => /v=DKIM1|p=/i.test(t));
      return joined ? { selector: sel, found: true, recordPreview: joined.slice(0, 120) } : null;
    })
  );
  const dkimSelectorsFound = dkimChecks
    .filter((c) => c.status === 'fulfilled' && c.value)
    .map((c) => c.value);

  const aRecords = aRes.status === 'fulfilled' ? aRes.value.slice(0, 5) : [];

  // Public Gravatar check via SHA-256 hash (no plaintext email exposed!)
  let gravatar = { status: 'not_found', profileUrl: null, displayName: null, avatarUrl: null };
  try {
    const gr = await safeFetchJson(`https://gravatar.com/${emailSha256}.json`, { fetchImpl, timeoutMs: 4000 });
    if (gr.ok && Array.isArray(gr.json?.entry) && gr.json.entry.length) {
      const e = gr.json.entry[0];
      gravatar = {
        status: 'confirmed',
        profileUrl: e.profileUrl || `https://gravatar.com/${emailSha256}`,
        displayName: e.displayName || e.preferredUsername || null,
        avatarUrl: e.thumbnailUrl || null
      };
    } else if (!gr.ok && gr.status !== 404) {
      gravatar.status = 'unavailable';
    }
  } catch {
    gravatar.status = 'unavailable';
  }

  // Authorized Public Breach Check 1: XposedOrNot (free, breach NAMES only — ZERO passwords/rows!)
  const breachSources = [];
  let xonBreaches = [];
  try {
    const xon = await safeFetchJson(`https://api.xposedornot.com/v1/check-email/${encodeURIComponent(cleanEmail)}`, {
      fetchImpl,
      timeoutMs: 6000
    });
    if (xon.status === 404 || xon.json?.Error === 'Not found') {
      breachSources.push({ source: 'XposedOrNot Public API', status: 'checked_clean', count: 0, breaches: [] });
    } else if (xon.ok && Array.isArray(xon.json?.breaches)) {
      const flat = xon.json.breaches.flat().filter((x) => typeof x === 'string' && x.trim());
      xonBreaches = [...new Set(flat)];
      breachSources.push({ source: 'XposedOrNot Public API', status: 'checked_exposed', count: xonBreaches.length, breaches: xonBreaches.slice(0, 40) });
    } else {
      breachSources.push({ source: 'XposedOrNot Public API', status: 'unavailable', count: null, breaches: [], note: `HTTP ${xon.status}` });
    }
  } catch (err) {
    breachSources.push({ source: 'XposedOrNot Public API', status: 'unavailable', count: null, breaches: [], note: err.message });
  }

  // Authorized Public Breach Check 2: Have I Been Pwned API v3 (only if HIBP_API_KEY configured)
  const hibpKey = String(process.env.HIBP_API_KEY || '').trim();
  if (hibpKey) {
    try {
      const hibp = await safeFetchJson(
        `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(cleanEmail)}?truncateResponse=false`,
        { fetchImpl, timeoutMs: 7000, headers: { 'hibp-api-key': hibpKey } }
      );
      if (hibp.status === 404) {
        breachSources.push({ source: 'Have I Been Pwned v3', status: 'checked_clean', count: 0, breaches: [] });
      } else if (hibp.ok && Array.isArray(hibp.json)) {
        breachSources.push({
          source: 'Have I Been Pwned v3',
          status: 'checked_exposed',
          count: hibp.json.length,
          // Strictly names, dates & data-class labels ONLY — zero passwords or private rows!
          breaches: hibp.json.slice(0, 30).map((b) => ({
            name: b.Name,
            date: b.BreachDate,
            dataClasses: Array.isArray(b.DataClasses) ? b.DataClasses.slice(0, 8) : []
          }))
        });
      } else {
        breachSources.push({ source: 'Have I Been Pwned v3', status: 'unavailable', count: null, breaches: [], note: `HTTP ${hibp.status}` });
      }
    } catch (err) {
      breachSources.push({ source: 'Have I Been Pwned v3', status: 'unavailable', count: null, breaches: [], note: err.message });
    }
  } else {
    breachSources.push({
      source: 'Have I Been Pwned v3',
      status: 'api_key_required',
      count: null,
      breaches: [],
      note: 'Configure HIBP_API_KEY on the backend to enable official HIBP v3 checks.'
    });
  }

  // Domain Email Security Posture Score (0..100, transparent breakdown)
  let postureScore = 0;
  if (mxRecords.length > 0) postureScore += 25;
  if (spfRecord) postureScore += spfPolicy === 'strict_reject (-all)' ? 25 : spfPolicy === 'softfail (~all)' ? 20 : 10;
  if (dmarcRecord) postureScore += dmarcPolicy === 'reject' ? 30 : dmarcPolicy === 'quarantine' ? 22 : 12;
  if (dkimSelectorsFound.length > 0) postureScore += 20;

  return {
    engine: 'Email Intelligence',
    emailMasked: `${localPart.slice(0, 2)}${'*'.repeat(Math.max(1, localPart.length - 2))}@${domain}`,
    domain,
    collectedAt: new Date().toISOString(),
    structure: {
      validSyntax: true,
      hasPlusTag: Boolean(plusTag),
      isFreeProvider: FREE_MAIL_DOMAINS.has(domain),
      isDisposable: DISPOSABLE_DOMAINS.has(domain),
      isAcademicOrGov: /(\.edu|\.gov|\.ac\.[a-z]{2}|\.edu\.[a-z]{2})$/i.test(domain)
    },
    dns: {
      aRecords,
      mxRecords,
      mailProvider: identifyMailProvider(mxRecords),
      spf: { present: Boolean(spfRecord), record: spfRecord, policy: spfPolicy },
      dmarc: { present: Boolean(dmarcRecord), record: dmarcRecord, policy: dmarcPolicy },
      dkim: {
        checkedSelectors: COMMON_DKIM_SELECTORS,
        foundSelectors: dkimSelectorsFound,
        note: dkimSelectorsFound.length
          ? 'Standard DKIM selector verified.'
          : 'No standard selector matched (domain may still use a custom DKIM selector).'
      }
    },
    postureScore,
    gravatar,
    breachExposure: {
      privacyNotice: 'Displays breach NAMES and data-class labels only — never passwords or private records.',
      sources: breachSources
    }
  };
}

// ============================================================
// 3) IMAGE INTELLIGENCE (Public URL Reverse Search — NO Face Recognition!)
// ============================================================
export async function runImageReverseOsint({ imageUrl, fetchImpl = fetch }) {
  const cleanUrl = String(imageUrl || '').trim();
  const launchers = (url) => ({
    googleLens: url ? `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(url)}` : 'https://lens.google.com/',
    bingVisual: url ? `https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:${encodeURIComponent(url)}` : 'https://www.bing.com/visualsearch',
    yandex: url ? `https://yandex.com/images/search?rpt=imageview&url=${encodeURIComponent(url)}` : 'https://yandex.com/images/',
    tineye: url ? `https://tineye.com/search?url=${encodeURIComponent(url)}` : 'https://tineye.com/'
  });

  if (!cleanUrl) {
    return {
      engine: 'Image Intelligence',
      mode: 'local_only',
      faceRecognitionUsed: false,
      reverseSearchStatus: 'manual_launchers_ready',
      launchers: launchers(''),
      matches: [],
      note: 'No external URL submitted. Uploaded images stay strictly in your browser; use the official reverse-search links below if you choose to upload manually.'
    };
  }

  let parsed;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    throw Object.assign(new Error('Invalid public image URL.'), { statusCode: 400 });
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw Object.assign(new Error('Only HTTP/HTTPS public image URLs are allowed.'), { statusCode: 400 });
  }

  // SSRF block check
  const host = parsed.hostname.toLowerCase();
  if (net.isIP(host) && isPrivateIp(host)) {
    throw Object.assign(new Error('Private or internal IP URLs are blocked.'), { statusCode: 403 });
  }
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw Object.assign(new Error('Local/internal hostnames are blocked.'), { statusCode: 403 });
  }

  const serpKey = String(process.env.SERPAPI_API_KEY || '').trim();
  if (!serpKey) {
    return {
      engine: 'Image Intelligence',
      mode: 'public_url_manual',
      imageUrl: cleanUrl,
      faceRecognitionUsed: false,
      reverseSearchStatus: 'api_key_required',
      requiredEnvVar: 'SERPAPI_API_KEY',
      launchers: launchers(cleanUrl),
      matches: [],
      note: 'Configure SERPAPI_API_KEY on the server for automated Google Lens matches. Official reverse-search links are ready below.'
    };
  }

  try {
    const r = await safeFetchJson(
      `https://serpapi.com/search.json?engine=google_lens&url=${encodeURIComponent(cleanUrl)}&api_key=${encodeURIComponent(serpKey)}`,
      { fetchImpl, timeoutMs: 12000 }
    );
    if (!r.ok) {
      return {
        engine: 'Image Intelligence',
        mode: 'serpapi_lens',
        imageUrl: cleanUrl,
        faceRecognitionUsed: false,
        reverseSearchStatus: 'upstream_error',
        launchers: launchers(cleanUrl),
        matches: [],
        note: `SerpAPI returned HTTP ${r.status}.`
      };
    }
    const visual = Array.isArray(r.json?.visual_matches) ? r.json.visual_matches : [];
    const matches = visual.slice(0, 15).map((m) => ({
      title: m.title || 'Matched Source',
      source: m.source || 'Web',
      link: m.link || null,
      thumbnail: m.thumbnail || null,
      collectedAt: new Date().toISOString(),
      verificationStatus: 'unverified'
    }));
    return {
      engine: 'Image Intelligence',
      mode: 'serpapi_lens',
      imageUrl: cleanUrl,
      faceRecognitionUsed: false,
      reverseSearchStatus: 'ok',
      launchers: launchers(cleanUrl),
      matches
    };
  } catch (err) {
    return {
      engine: 'Image Intelligence',
      mode: 'serpapi_lens',
      imageUrl: cleanUrl,
      faceRecognitionUsed: false,
      reverseSearchStatus: 'upstream_error',
      launchers: launchers(cleanUrl),
      matches: [],
      note: err.message
    };
  }
}

// ============================================================
// 4) ADVANCED MULTI-SOURCE SEARCH ENGINE (Deduped + Ranked)
// ============================================================
function scoreRelevance(query, title = '', snippet = '') {
  const q = String(query || '').toLowerCase().trim();
  const hay = `${title} ${snippet}`.toLowerCase();
  if (!q) return 50;
  if (title.toLowerCase() === q) return 99;
  if (title.toLowerCase().includes(q)) return 90;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (!tokens.length) return 60;
  const hits = tokens.filter((t) => hay.includes(t)).length;
  return Math.max(25, Math.min(88, Math.round(35 + (hits / tokens.length) * 53)));
}

function canonicalizeUrl(raw) {
  try {
    const u = new URL(raw);
    u.hash = '';
    return u.toString().replace(/\/+$/, '').toLowerCase();
  } catch {
    return String(raw || '').trim().toLowerCase();
  }
}

export async function runAdvancedOsintSearch({ query, fetchImpl = fetch }) {
  const cleanQ = String(query || '').trim().slice(0, 160);
  if (cleanQ.length < 2) {
    throw Object.assign(new Error('Search query must be at least 2 characters.'), { statusCode: 400 });
  }
  const enc = encodeURIComponent(cleanQ);
  const collectedAt = new Date().toISOString();
  const looksLikeDomain = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(cleanQ);

  const sourceDefs = [
    {
      name: 'GitHub Repositories',
      run: async () => {
        const r = await safeFetchJson(`https://api.github.com/search/repositories?q=${enc}&per_page=6`, { fetchImpl });
        if (!r.ok) return { status: `http_${r.status}`, items: [] };
        return {
          status: 'ok',
          items: (r.json?.items || []).map((repo) => ({
            title: repo.full_name,
            url: repo.html_url,
            snippet: repo.description || `Stars: ${repo.stargazers_count} • Language: ${repo.language || 'N/A'}`,
            source: 'GitHub Repositories',
            verificationStatus: 'confirmed',
            matchScore: scoreRelevance(cleanQ, repo.full_name, repo.description || ''),
            collectedAt
          }))
        };
      }
    },
    {
      name: 'Wikipedia (EN)',
      run: async () => {
        const r = await safeFetchJson(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${enc}&srlimit=5&format=json`, { fetchImpl });
        if (!r.ok) return { status: `http_${r.status}`, items: [] };
        return {
          status: 'ok',
          items: (r.json?.query?.search || []).map((hit) => ({
            title: hit.title,
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
            snippet: String(hit.snippet || '').replace(/<[^>]+>/g, ''),
            source: 'Wikipedia (EN)',
            verificationStatus: 'confirmed',
            matchScore: scoreRelevance(cleanQ, hit.title, hit.snippet || ''),
            collectedAt
          }))
        };
      }
    },
    {
      name: 'Wikipedia (AR)',
      run: async () => {
        const r = await safeFetchJson(`https://ar.wikipedia.org/w/api.php?action=query&list=search&srsearch=${enc}&srlimit=5&format=json`, { fetchImpl });
        if (!r.ok) return { status: `http_${r.status}`, items: [] };
        return {
          status: 'ok',
          items: (r.json?.query?.search || []).map((hit) => ({
            title: hit.title,
            url: `https://ar.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
            snippet: String(hit.snippet || '').replace(/<[^>]+>/g, ''),
            source: 'Wikipedia (AR)',
            verificationStatus: 'confirmed',
            matchScore: scoreRelevance(cleanQ, hit.title, hit.snippet || ''),
            collectedAt
          }))
        };
      }
    },
    {
      name: 'Hacker News (Algolia)',
      run: async () => {
        const r = await safeFetchJson(`https://hn.algolia.com/api/v1/search?query=${enc}&hitsPerPage=6`, { fetchImpl });
        if (!r.ok) return { status: `http_${r.status}`, items: [] };
        return {
          status: 'ok',
          items: (r.json?.hits || [])
            .filter((h) => h.url || h.objectID)
            .map((h) => ({
              title: h.title || h.story_title || 'Hacker News Discussion',
              url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
              snippet: `Author: ${h.author || 'N/A'} • Points: ${h.points ?? 0} • Comments: ${h.num_comments ?? 0}`,
              source: 'Hacker News (Algolia)',
              verificationStatus: 'unverified',
              matchScore: scoreRelevance(cleanQ, h.title || '', h.author || ''),
              collectedAt
            }))
        };
      }
    },
    {
      name: 'DuckDuckGo Instant Answer',
      run: async () => {
        const r = await safeFetchJson(`https://api.duckduckgo.com/?q=${enc}&format=json&no_html=1&skip_disambig=1`, { fetchImpl });
        if (!r.ok || !r.json) return { status: `http_${r.status}`, items: [] };
        const items = [];
        if (r.json.AbstractURL && r.json.Heading) {
          items.push({
            title: r.json.Heading,
            url: r.json.AbstractURL,
            snippet: r.json.AbstractText || r.json.Heading,
            source: 'DuckDuckGo Instant Answer',
            verificationStatus: 'confirmed',
            matchScore: scoreRelevance(cleanQ, r.json.Heading, r.json.AbstractText || ''),
            collectedAt
          });
        }
        (r.json.RelatedTopics || []).slice(0, 5).forEach((t) => {
          if (t?.FirstURL && t?.Text) {
            items.push({
              title: t.Text.slice(0, 80),
              url: t.FirstURL,
              snippet: t.Text,
              source: 'DuckDuckGo Instant Answer',
              verificationStatus: 'unverified',
              matchScore: scoreRelevance(cleanQ, t.Text, ''),
              collectedAt
            });
          }
        });
        return { status: 'ok', items };
      }
    }
  ];

  if (looksLikeDomain) {
    sourceDefs.push({
      name: 'crt.sh Certificate Transparency',
      run: async () => {
        const r = await safeFetchJson(`https://crt.sh/?q=%25.${enc}&output=json`, { fetchImpl, timeoutMs: 8000 });
        if (!r.ok || !Array.isArray(r.json)) return { status: `http_${r.status}`, items: [] };
        const uniqueHosts = [...new Set(r.json.flatMap((x) => String(x.name_value || '').split('\n').map((s) => s.trim().toLowerCase())).filter(Boolean))].slice(0, 10);
        return {
          status: 'ok',
          items: uniqueHosts.map((h) => ({
            title: h,
            url: `https://crt.sh/?q=${encodeURIComponent(h)}`,
            snippet: `Observed inside public TLS Certificate Transparency logs for ${cleanQ}.`,
            source: 'crt.sh Certificate Transparency',
            verificationStatus: 'confirmed',
            matchScore: 93,
            collectedAt
          }))
        };
      }
    });
  }

  const serpKey = String(process.env.SERPAPI_API_KEY || '').trim();
  if (serpKey) {
    sourceDefs.push({
      name: 'Google Search (SerpAPI)',
      run: async () => {
        const r = await safeFetchJson(
          `https://serpapi.com/search.json?engine=google&q=${enc}&num=8&api_key=${encodeURIComponent(serpKey)}`,
          { fetchImpl, timeoutMs: 10000 }
        );
        if (!r.ok || !Array.isArray(r.json?.organic_results)) return { status: `http_${r.status}`, items: [] };
        return {
          status: 'ok',
          items: r.json.organic_results.map((hit) => ({
            title: hit.title || hit.link,
            url: hit.link,
            snippet: hit.snippet || '',
            source: 'Google Search (SerpAPI)',
            verificationStatus: 'confirmed',
            matchScore: scoreRelevance(cleanQ, hit.title || '', hit.snippet || ''),
            collectedAt
          }))
        };
      }
    });
  }

  const braveKey = String(process.env.BRAVE_SEARCH_API_KEY || '').trim();
  if (braveKey) {
    sourceDefs.push({
      name: 'Brave Web Search',
      run: async () => {
        const r = await safeFetchJson(
          `https://api.search.brave.com/res/v1/web/search?q=${enc}&count=8`,
          { fetchImpl, timeoutMs: 10000, headers: { 'X-Subscription-Token': braveKey } }
        );
        if (!r.ok || !Array.isArray(r.json?.web?.results)) return { status: `http_${r.status}`, items: [] };
        return {
          status: 'ok',
          items: r.json.web.results.map((hit) => ({
            title: hit.title || hit.url,
            url: hit.url,
            snippet: hit.description || '',
            source: 'Brave Web Search',
            verificationStatus: 'confirmed',
            matchScore: scoreRelevance(cleanQ, hit.title || '', hit.description || ''),
            collectedAt
          }))
        };
      }
    });
  }

  const settled = await Promise.all(
    sourceDefs.map(async (s) => {
      try {
        const res = await s.run();
        return { name: s.name, status: res.status, count: res.items.length, items: res.items };
      } catch (err) {
        return { name: s.name, status: 'error', count: 0, error: err.message, items: [] };
      }
    })
  );

  const rawItems = settled.flatMap((s) => s.items);
  const seen = new Set();
  const deduped = [];
  for (const item of rawItems) {
    const key = canonicalizeUrl(item.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  deduped.sort((a, b) => b.matchScore - a.matchScore);

  return {
    engine: 'Advanced Multi-Source Search',
    query: cleanQ,
    isDomainQuery: looksLikeDomain,
    collectedAt,
    sources: settled.map(({ name, status, count, error }) => ({ name, status, count, error: error || null })),
    totalRaw: rawItems.length,
    duplicatesRemoved: rawItems.length - deduped.length,
    results: deduped
  };
}

// ============================================================
// 5) AI INTELLIGENCE ANALYSIS (Grounded Strictly in Real Findings)
// ============================================================
export async function runOsintAiAnalysis({ target, osintType = 'general', findings, lang = 'ar', style = 'formal' }) {
  const safeJson = JSON.stringify(findings || {}).slice(0, 5500);
  const prompt =
    lang === 'ar'
      ? `أنت محلل استخبارات رقمية (OSINT) دفاعي. حلّل البيانات الحقيقية التالية فقط للهدف "${target}" (نوع التحقيق: ${osintType}) دون اختراع أي معلومة غير موجودة:\n${safeJson}\n\nقدّم ملخصاً استخباراتياً منظماً يتضمن:\n1. ملخص النتائج المؤكدة.\n2. التناقضات أو الفجوات بين المصادر (إن وجدت).\n3. درجة الثقة وحدود التحليل (وملاحظة النتائج غير المؤكدة).\n4. توصيات أمنية عملية.`
      : `You are a defensive OSINT analyst. Analyze ONLY the real collected data below for "${target}" (type: ${osintType}) without inventing any facts:\n${safeJson}\n\nProvide a structured brief:\n1. Summary of confirmed findings.\n2. Contradictions or gaps between sources (if any).\n3. Confidence level & limitations (highlight unverified entries).\n4. Practical defensive recommendations.`;

  try {
    const res = await runCyberShieldAiChat({
      message: prompt,
      lang: lang === 'en' ? 'en' : 'ar',
      style: style === 'iraqi' ? 'iraqi' : 'formal',
      voiceMode: false,
      provider: 'auto',
      powerMode: 'fast',
      history: []
    });
    return {
      ok: true,
      model: res.model || 'ai-engine',
      providerName: res.providerName || res.providerId || 'CYBER SHIELD AI',
      analysis: res.reply,
      generatedAt: new Date().toISOString()
    };
  } catch (err) {
    return {
      ok: false,
      model: 'unavailable',
      analysis:
        lang === 'ar'
          ? `تعذر تشغيل تحليل الذكاء الاصطناعي حالياً (${err.message}). تبقى جميع النتائج الحقيقية متاحة بالأسفل للمراجعة اليدوية.`
          : `AI analysis is currently unavailable (${err.message}). All raw verified findings remain available for manual review.`,
      generatedAt: new Date().toISOString()
    };
  }
}
