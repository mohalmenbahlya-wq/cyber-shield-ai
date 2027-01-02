import crypto from 'node:crypto';
import {
  AGENT_STATES,
  INTEL_STATUSES,
  deduplicateAndClusterItems,
  evaluateSourceReliability,
  classifyClusterVerification,
  validateProvenanceAntiHallucination,
  upsertVaultIntelligenceRecord,
  listVaultRecords,
  logCivicAudit
} from './evidenceAndVerification.js';
import {
  syncAllSixGlobalDataSources,
  getGlobalSourcesHealth,
  resetGlobalSourcesForTests
} from './globalDataSources.js';

// =========================================================================
// CYBER SHIELD AI — 12-AGENT CIVIC SAFETY & INTELLIGENCE ORCHESTRATION ENGINE
//
// Coordinates 12 specialized agents with real execution logic, I/O contracts,
// TTL caching, exponential backoff retries, rate-limit handling, honest status
// reporting (ACTIVE / IDLE / ERROR / WAITING FOR API / SOURCE UNAVAILABLE),
// and a scheduled backend worker (zero fake real-time simulation).
// =========================================================================

const CACHE_TTL_MS = 5 * 60 * 1000;
const fetchCache = new Map(); // url -> { expiresAt, text, status }

async function fetchWithRetryAndCache(url, { headers = {}, timeoutMs = 7000, maxRetries = 2, fetchImpl = fetch, bypassCache = false } = {}) {
  const now = Date.now();
  if (!bypassCache) {
    const cached = fetchCache.get(url);
    if (cached && now < cached.expiresAt) {
      return { ok: true, status: cached.status, text: cached.text, fromCache: true };
    }
  }

  let lastErr = null;
  let lastStatus = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetchImpl(url, {
        headers: { 'User-Agent': 'CyberShieldAI-CivicIntel/1.0', ...headers },
        signal: AbortSignal.timeout(timeoutMs)
      });
      lastStatus = res.status;

      if (res.status === 429) {
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
          continue;
        }
        return { ok: false, status: 429, rateLimited: true, error: 'HTTP 429 Rate Limited' };
      }

      if (res.status === 401 || res.status === 403) {
        return { ok: false, status: res.status, authRequired: true, error: `HTTP ${res.status} Authorization Required` };
      }

      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        if (attempt < maxRetries && res.status >= 500) {
          await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
          continue;
        }
        return { ok: false, status: res.status, error: `HTTP ${res.status}` };
      }

      const text = await res.text();
      fetchCache.set(url, { expiresAt: Date.now() + CACHE_TTL_MS, text, status: res.status });
      return { ok: true, status: res.status, text, fromCache: false };
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 200 * (attempt + 1)));
        continue;
      }
    }
  }

  return { ok: false, status: lastStatus, error: lastErr?.message || 'Network unreachable' };
}

function stripXmlTags(str = '') {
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

export function parseRssItems(xmlText = '', maxItems = 10) {
  const items = [];
  const itemMatches = String(xmlText || '').match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const raw of itemMatches.slice(0, maxItems)) {
    const pick = (tag) => {
      const m = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(raw);
      return m ? stripXmlTags(m[1]) : '';
    };
    const title = pick('title');
    const link = pick('link');
    const pubDate = pick('pubDate') || pick('dc:date');
    const description = pick('description');
    if (title && link) {
      items.push({
        title,
        link,
        publishedAt: pubDate && !Number.isNaN(Date.parse(pubDate)) ? new Date(pubDate).toISOString() : null,
        description
      });
    }
  }
  return items;
}

// =========================================================================
// DEFINITIONS OF ALL 12 AUTONOMOUS AGENTS
// =========================================================================
export const AGENT_DEFINITIONS = [
  {
    id: 'agent-01-official-feeds',
    order: 1,
    nameEn: 'Official Humanitarian & ReliefWeb Collector',
    nameAr: 'وكيل البيانات الرسمية والإغاثية (ReliefWeb)',
    responsibilityEn: 'Collects official UN OCHA ReliefWeb Iraq public advisories and situation reports.',
    responsibilityAr: 'يجمع البيانات والتقارير الرسمية المنشورة عن العراق من UN OCHA ReliefWeb.',
    scheduleMinutes: 15,
    inputSchema: '{ fetchImpl, bypassCache }',
    outputSchema: '{ items: RawIntelItem[], sourceStatus }'
  },
  {
    id: 'agent-02-seismic-weather',
    order: 2,
    nameEn: 'Seismic & Natural Hazard Monitor',
    nameAr: 'وكيل رصد الزلازل والكوارث الطبيعية (USGS / GDACS)',
    responsibilityEn: 'Polls USGS Earthquake API (Iraq/Middle East bounding box) and GDACS emergency alerts.',
    responsibilityAr: 'يراقب واجهة USGS للزلازل في العراق والمنطقة وتنبيهات GDACS للكوارث.',
    scheduleMinutes: 10,
    inputSchema: '{ fetchImpl, bypassCache }',
    outputSchema: '{ items: RawIntelItem[], seismicEventsCount }'
  },
  {
    id: 'agent-03-cyber-advisories',
    order: 3,
    nameEn: 'Critical Infrastructure Cyber Advisory Agent',
    nameAr: 'وكيل تحذيرات البنية التحتية السيبرانية (CISA KEV)',
    responsibilityEn: 'Monitors CISA Known Exploited Vulnerabilities affecting public and civilian infrastructure.',
    responsibilityAr: 'يراقب قائمة CISA KEV للثغرات المستغلة فعلياً والتي تؤثر على البنى التحتية المدنية.',
    scheduleMinutes: 30,
    inputSchema: '{ fetchImpl, bypassCache }',
    outputSchema: '{ items: RawIntelItem[], catalogVersion }'
  },
  {
    id: 'agent-04-news-wire',
    order: 4,
    nameEn: 'Public News & OSINT Wire Collector',
    nameAr: 'وكيل الأخبار العامة والمصادر المفتوحة (News API)',
    responsibilityEn: 'Queries configured GNews/NewsAPI key-authenticated news endpoints for Iraq civic safety updates.',
    responsibilityAr: 'يستعلم من واجهات الأخبار المربوطة بمفتاح API (GNews / NewsAPI) لمتابعة السلامة العامة.',
    scheduleMinutes: 15,
    inputSchema: '{ env.GNEWS_API_KEY | env.NEWS_API_KEY, fetchImpl }',
    outputSchema: '{ items: RawIntelItem[], provider }'
  },
  {
    id: 'agent-05-dedup-syndication',
    order: 5,
    nameEn: 'Deduplication & Syndication Origin Detector',
    nameAr: 'وكيل إزالة التكرار وكشف النسخ المنقولة (Syndication)',
    responsibilityEn: 'Removes duplicate URLs and groups wire-syndicated copies so they are never counted as independent confirmation.',
    responsibilityAr: 'يزيل التكرار ويكشف الأخبار المنقولة عن نفس الوكالة لمنع احتسابها كتأكيد مستقل.',
    scheduleMinutes: 15,
    inputSchema: '{ rawItems: RawIntelItem[] }',
    outputSchema: '{ clusters: EventCluster[], syndicatedExcluded }'
  },
  {
    id: 'agent-06-source-reliability',
    order: 6,
    nameEn: '5-Factor Source Reliability Evaluator',
    nameAr: 'وكيل تقييم موثوقية المصادر (5 معايير)',
    responsibilityEn: 'Evaluates authenticity, historical accuracy, independence, transparency, and direct evidence of every source.',
    responsibilityAr: 'يقيّم الأصالة، الدقة التاريخية، الاستقلالية، الشفافية، والدليل المباشر لكل مصدر.',
    scheduleMinutes: 15,
    inputSchema: '{ clusters: EventCluster[] }',
    outputSchema: '{ reliabilityMatrix, averageScore }'
  },
  {
    id: 'agent-07-fact-verification',
    order: 7,
    nameEn: 'Cross-Source Verification & Classification Engine',
    nameAr: 'وكيل التحقق والتصنيف الاستخباراتي (5 حالات)',
    responsibilityEn: 'Assigns OFFICIALLY CONFIRMED, MULTI-SOURCE VERIFIED, DEVELOPING, UNVERIFIED, or FALSE / CORRECTED strictly from independent evidence.',
    responsibilityAr: 'يُصدر التصنيفات الخمسة الدقيقة حصراً بناءً على الأدلة المستقلة دون استبدال التحقق بثقة الذكاء الاصطناعي.',
    scheduleMinutes: 15,
    inputSchema: '{ clusters: EventCluster[] }',
    outputSchema: '{ verifiedCandidates: VerifiedRecord[] }'
  },
  {
    id: 'agent-08-anti-hallucination',
    order: 8,
    nameEn: 'Anti-Hallucination & Provenance Guard',
    nameAr: 'وكيل الحماية من الهلوسة والتحقق من المصدر',
    responsibilityEn: 'Rejects fictional/unsourced claims and forcibly downgrades any record lacking URL, timestamp, or extracted evidence to UNVERIFIED.',
    responsibilityAr: 'يمنع اختلاق الأحداث أو الروابط ويخفض أي سجل يفتقر للدليل أو المصدر الأصلي إلى UNVERIFIED.',
    scheduleMinutes: 15,
    inputSchema: '{ verifiedCandidates: VerifiedRecord[] }',
    outputSchema: '{ validatedRecords, downgradedCount }'
  },
  {
    id: 'agent-09-evidence-vault',
    order: 9,
    nameEn: 'Immutable Evidence Vault Archivist',
    nameAr: 'وكيل خزنة الأدلة وسجل التعديلات (Evidence Vault)',
    responsibilityEn: 'Persists original URLs, source metadata, timestamps, SHA-256 hashes, verification history, and revision audit trails.',
    responsibilityAr: 'يحفظ الروابط الأصلية، بيانات المصدر، التوقيتات، بصمة SHA-256، وتاريخ التحقق والتعديلات بقاعدة البيانات.',
    scheduleMinutes: 15,
    inputSchema: '{ validatedRecords }',
    outputSchema: '{ archivedCount, records }'
  },
  {
    id: 'agent-10-early-warning',
    order: 10,
    nameEn: 'Civilian Safety Early Warning Engine',
    nameAr: 'محرك الإنذار المبكر للسلامة المدنية',
    responsibilityEn: 'Detects unusual public safety risk patterns and explains what was detected, supporting sources, impact, uncertainty, and check time.',
    responsibilityAr: 'يرصد الأنماط غير الاعتيادية لمخاطر السلامة المدنية مع شرح ما رُصد والمصادر والأثر وما يزال غير مؤكد.',
    scheduleMinutes: 10,
    inputSchema: '{ archivedRecords }',
    outputSchema: '{ warnings: EarlyWarning[] }'
  },
  {
    id: 'agent-11-synthesis-briefing',
    order: 11,
    nameEn: 'Grounded Intelligence Synthesis Agent',
    nameAr: 'وكيل الملخص الاستخباراتي الموثق',
    responsibilityEn: 'Generates strictly evidence-bound Arabic/English situation briefings referencing only archived Evidence Vault IDs.',
    responsibilityAr: 'ينتج ملخصاً تنفيذياً بالعربية والإنجليزية مرتبطاً حصراً بمعرفات خزنة الأدلة دون أي استنتاج غير موثق.',
    scheduleMinutes: 15,
    inputSchema: '{ archivedRecords, warnings }',
    outputSchema: '{ briefingAr, briefingEn, referencedEvidenceIds }'
  },
  {
    id: 'agent-12-health-watchdog',
    order: 12,
    nameEn: 'Operational Watchdog & Scheduler Monitor',
    nameAr: 'وكيل المراقبة التشغيلية والجدولة',
    responsibilityEn: 'Audits honest operational state of all 12 agents (ACTIVE/IDLE/ERROR/WAITING FOR API/SOURCE UNAVAILABLE) and manages worker schedule.',
    responsibilityAr: 'يراقب الحالة التشغيلية الحقيقية للوكلاء الـ 12 ويدير الجدولة الزمنية ومعالجة الأخطاء وحدود الطلبات.',
    scheduleMinutes: 5,
    inputSchema: '{ agentRuntimeMap }',
    outputSchema: '{ summaryCounts, nextScheduledRunAt }'
  }
];

// ---------- Runtime Operational State (Starts honestly as IDLE — NEVER fake ACTIVE!) ----------
const agentRuntime = new Map();
for (const def of AGENT_DEFINITIONS) {
  agentRuntime.set(def.id, {
    ...def,
    status: AGENT_STATES.IDLE,
    lastRunAt: null,
    lastSuccessAt: null,
    lastDurationMs: null,
    itemsProcessed: 0,
    detail: 'Idle — awaiting scheduled or manual execution.',
    lastError: null
  });
}

let lastCycleSummary = {
  runId: null,
  startedAt: null,
  completedAt: null,
  rawCollected: 0,
  clustersFormed: 0,
  syndicatedExcluded: 0,
  downgradedUnverified: 0,
  archivedCount: 0,
  warningsCount: 0,
  briefing: null
};
let activeWarnings = [];
let schedulerTimer = null;
let nextScheduledRunAt = null;

function setAgentStatus(agentId, { status, durationMs = 0, itemsProcessed = 0, detail = '', error = null }) {
  const cur = agentRuntime.get(agentId);
  if (!cur) return null;
  const now = new Date().toISOString();
  const updated = {
    ...cur,
    status,
    lastRunAt: now,
    lastSuccessAt: status === AGENT_STATES.ACTIVE ? now : cur.lastSuccessAt,
    lastDurationMs: durationMs,
    itemsProcessed,
    detail,
    lastError: error
  };
  agentRuntime.set(agentId, updated);
  return updated;
}

// =========================================================================
// INDIVIDUAL AGENT EXECUTORS (Each independently callable & testable!)
// =========================================================================
export async function executeAgentById(agentId, ctx = {}) {
  const fetchImpl = ctx.fetchImpl || fetch;
  const bypassCache = Boolean(ctx.bypassCache);
  const t0 = Date.now();
  const retrievedAt = new Date().toISOString();

  try {
    // AGENT 1: Official ReliefWeb Iraq Advisories
    if (agentId === 'agent-01-official-feeds') {
      const appName = (process.env.RELIEFWEB_APPNAME || 'cybershield-ai-iraq').trim();
      const url = `https://api.reliefweb.int/v1/reports?appname=${encodeURIComponent(appName)}&query[value]=Iraq&limit=6&preset=latest`;
      const res = await fetchWithRetryAndCache(url, { fetchImpl, bypassCache, timeoutMs: 7000 });
      if (!res.ok) {
        const st = res.authRequired ? AGENT_STATES.WAITING_FOR_API : AGENT_STATES.SOURCE_UNAVAILABLE;
        setAgentStatus(agentId, { status: st, durationMs: Date.now() - t0, detail: `ReliefWeb unreachable: ${res.error}`, error: res.error });
        return { ok: false, status: st, items: [], error: res.error };
      }
      const json = JSON.parse(res.text);
      const rows = Array.isArray(json?.data) ? json.data : [];
      const items = rows
        .map((r) => {
          const title = r?.fields?.title || '';
          const link = r?.fields?.url || `https://reliefweb.int/node/${r?.id}`;
          const pub = r?.fields?.date?.created || null;
          if (!title || !link) return null;
          return {
            title,
            category: 'humanitarian_advisory',
            region: 'Iraq',
            originalUrl: link,
            sourceName: 'UN OCHA ReliefWeb',
            publishedAt: pub ? new Date(pub).toISOString() : null,
            retrievedAt,
            extractedEvidence: `Official ReliefWeb report: "${title}" (ID: ${r?.id}).`
          };
        })
        .filter(Boolean);
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: items.length,
        detail: `Collected ${items.length} official ReliefWeb Iraq report(s)${res.fromCache ? ' (cached)' : ''}.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, items };
    }

    // AGENT 2: Seismic & Natural Hazard Monitor (USGS Earthquake API — Iraq/Middle East bbox)
    if (agentId === 'agent-02-seismic-weather') {
      const startTime = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const url = `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=${startTime}&minlatitude=28&maxlatitude=38&minlongitude=38&maxlongitude=50&minmagnitude=2.5&limit=8`;
      const res = await fetchWithRetryAndCache(url, { fetchImpl, bypassCache, timeoutMs: 7000 });
      if (!res.ok) {
        setAgentStatus(agentId, { status: AGENT_STATES.SOURCE_UNAVAILABLE, durationMs: Date.now() - t0, detail: `USGS feed unavailable: ${res.error}`, error: res.error });
        return { ok: false, status: AGENT_STATES.SOURCE_UNAVAILABLE, items: [], error: res.error };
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
          originalUrl: p.url || `https://earthquake.usgs.gov/earthquakes/eventpage/${f.id}/executive`,
          sourceName: 'USGS Earthquake Hazards Program',
          publishedAt: p.time ? new Date(p.time).toISOString() : null,
          retrievedAt,
          magnitude: Number(p.mag || 0),
          extractedEvidence: `USGS seismic sensor measurement: Magnitude ${mag} at ${place} (depth ${f.geometry?.coordinates?.[2] ?? 'N/A'} km, status: ${p.status || 'reviewed'}).`
        };
      });
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: items.length,
        detail: `Polled USGS regional seismic feed: ${items.length} event(s) in last 7 days.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, items, seismicEventsCount: items.length };
    }

    // AGENT 3: Critical Infrastructure Cyber Advisories (CISA KEV Public JSON)
    if (agentId === 'agent-03-cyber-advisories') {
      const url = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
      const res = await fetchWithRetryAndCache(url, { fetchImpl, bypassCache, timeoutMs: 8000 });
      if (!res.ok) {
        setAgentStatus(agentId, { status: AGENT_STATES.SOURCE_UNAVAILABLE, durationMs: Date.now() - t0, detail: `CISA KEV unavailable: ${res.error}`, error: res.error });
        return { ok: false, status: AGENT_STATES.SOURCE_UNAVAILABLE, items: [], error: res.error };
      }
      const data = JSON.parse(res.text);
      const vulns = Array.isArray(data?.vulnerabilities) ? data.vulnerabilities : [];
      const latest = [...vulns]
        .sort((a, b) => String(b.dateAdded || '').localeCompare(String(a.dateAdded || '')))
        .slice(0, 5);
      const items = latest.map((v) => ({
        title: `CISA KEV: ${v.cveID} — ${v.vendorProject} ${v.product}`,
        category: 'cyber_infrastructure',
        region: 'Global / Critical Infrastructure',
        originalUrl: `https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=${encodeURIComponent(v.cveID)}`,
        sourceName: 'CISA Known Exploited Vulnerabilities',
        publishedAt: v.dateAdded ? new Date(v.dateAdded).toISOString() : null,
        retrievedAt,
        extractedEvidence: `${v.cveID}: ${v.vulnerabilityName}. ${v.shortDescription || ''} Required action: ${v.requiredAction || 'Apply vendor mitigation'}.`
      }));
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: items.length,
        detail: `Synced CISA KEV catalog (${data?.catalogVersion || 'live'}): ${items.length} newest active advisories.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, items, catalogVersion: data?.catalogVersion || null };
    }

    // AGENT 4: Independent News Wire Collector (Requires GNEWS_API_KEY or NEWS_API_KEY)
    if (agentId === 'agent-04-news-wire') {
      const gnewsKey = String(process.env.GNEWS_API_KEY || '').trim();
      const newsApiKey = String(process.env.NEWS_API_KEY || '').trim();
      if (!gnewsKey && !newsApiKey) {
        setAgentStatus(agentId, {
          status: AGENT_STATES.WAITING_FOR_API,
          durationMs: Date.now() - t0,
          itemsProcessed: 0,
          detail: 'Waiting for GNEWS_API_KEY or NEWS_API_KEY in server environment variables.'
        });
        return { ok: false, status: AGENT_STATES.WAITING_FOR_API, items: [], provider: null };
      }

      const url = gnewsKey
        ? `https://gnews.io/api/v4/search?q=Iraq+safety+OR+emergency&lang=en&max=5&apikey=${encodeURIComponent(gnewsKey)}`
        : `https://newsapi.org/v2/everything?q=Iraq+(safety+OR+emergency)&pageSize=5&sortBy=publishedAt&apiKey=${encodeURIComponent(newsApiKey)}`;
      const provider = gnewsKey ? 'GNews' : 'NewsAPI';
      const res = await fetchWithRetryAndCache(url, { fetchImpl, bypassCache, timeoutMs: 7000 });
      if (!res.ok) {
        const st = res.authRequired ? AGENT_STATES.WAITING_FOR_API : AGENT_STATES.SOURCE_UNAVAILABLE;
        setAgentStatus(agentId, { status: st, durationMs: Date.now() - t0, detail: `${provider} fetch failed: ${res.error}`, error: res.error });
        return { ok: false, status: st, items: [], provider, error: res.error };
      }
      const data = JSON.parse(res.text);
      const articles = Array.isArray(data?.articles) ? data.articles : [];
      const items = articles
        .map((a) => ({
          title: a.title || '',
          category: 'public_news',
          region: 'Iraq',
          originalUrl: a.url || '',
          sourceName: a.source?.name || provider,
          publishedAt: a.publishedAt ? new Date(a.publishedAt).toISOString() : null,
          retrievedAt,
          extractedEvidence: `${a.description || a.title || ''}`
        }))
        .filter((x) => x.title && x.originalUrl);

      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: items.length,
        detail: `Retrieved ${items.length} article(s) via ${provider}.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, items, provider };
    }

    // AGENT 5: Deduplication & Syndication Origin Detector
    if (agentId === 'agent-05-dedup-syndication') {
      const rawItems = Array.isArray(ctx.rawItems) ? ctx.rawItems : [];
      const clusters = deduplicateAndClusterItems(rawItems);
      const syndicatedExcluded = clusters.reduce((sum, c) => sum + c.syndicatedCopiesCount, 0);
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: rawItems.length,
        detail: `Clustered ${rawItems.length} item(s) into ${clusters.length} unique event(s); ${syndicatedExcluded} syndicated copy/copies excluded from independent confirmation.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, clusters, syndicatedExcluded };
    }

    // AGENT 6: 5-Factor Source Reliability Evaluator
    if (agentId === 'agent-06-source-reliability') {
      const clusters = Array.isArray(ctx.clusters) ? ctx.clusters : [];
      const evaluations = clusters.flatMap((c) => c.items.map((it) => evaluateSourceReliability(it)));
      const avg = evaluations.length
        ? Math.round(evaluations.reduce((s, e) => s + e.overallScore, 0) / evaluations.length)
        : 0;
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: evaluations.length,
        detail: `Evaluated ${evaluations.length} source record(s) on 5 reliability factors (avg score: ${avg}/100).`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, evaluations, averageScore: avg };
    }

    // AGENT 7: Cross-Source Verification & Classification Engine
    if (agentId === 'agent-07-fact-verification') {
      const clusters = Array.isArray(ctx.clusters) ? ctx.clusters : [];
      const verifiedCandidates = clusters.map((c) => {
        const ver = classifyClusterVerification(c);
        return {
          clusterId: c.clusterId,
          title: c.primaryItem.title,
          category: c.primaryItem.category || 'general',
          region: c.primaryItem.region || 'Iraq',
          status: ver.status,
          verificationRationale: ver.rationale,
          originalUrl: c.primaryItem.originalUrl,
          sourceMetadata: {
            sourceName: ver.sources[0]?.reliability?.sourceName || c.primaryItem.sourceName,
            hostname: c.primaryItem.hostname,
            isOfficial: Boolean(ver.sources[0]?.reliability?.isOfficial),
            reliabilityFactors: ver.sources[0]?.reliability?.factors || null
          },
          publishedAt: c.primaryItem.publishedAt || null,
          retrievedAt: c.primaryItem.retrievedAt || retrievedAt,
          extractedEvidence: c.primaryItem.extractedEvidence,
          magnitude: c.primaryItem.magnitude ?? null,
          independentSourceCount: ver.independentSourceCount,
          syndicatedExcludedCount: ver.syndicatedCopiesExcluded,
          reliabilityScore: ver.averageReliabilityScore,
          sources: ver.sources
        };
      });
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: verifiedCandidates.length,
        detail: `Classified ${verifiedCandidates.length} event cluster(s) strictly by independent evidence.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, verifiedCandidates };
    }

    // AGENT 8: Anti-Hallucination & Provenance Guard
    if (agentId === 'agent-08-anti-hallucination') {
      const candidates = Array.isArray(ctx.verifiedCandidates) ? ctx.verifiedCandidates : [];
      let downgradedCount = 0;
      const validatedRecords = candidates.map((cand) => {
        const check = validateProvenanceAntiHallucination(cand);
        if (!check.passed) {
          downgradedCount += 1;
          return {
            ...cand,
            status: INTEL_STATUSES.UNVERIFIED,
            verificationRationale: `Anti-Hallucination Guard downgraded to UNVERIFIED: ${check.issues.join('; ')}`
          };
        }
        return cand;
      });
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: validatedRecords.length,
        detail: `Validated ${validatedRecords.length} record(s); ${downgradedCount} downgraded to UNVERIFIED for incomplete provenance.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, validatedRecords, downgradedCount };
    }

    // AGENT 9: Immutable Evidence Vault Archivist
    if (agentId === 'agent-09-evidence-vault') {
      const recordsIn = Array.isArray(ctx.validatedRecords) ? ctx.validatedRecords : [];
      const archived = [];
      for (const rec of recordsIn) {
        archived.push(await upsertVaultIntelligenceRecord(rec, { actor: 'agent-09-evidence-vault' }));
      }
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: archived.length,
        detail: `Archived ${archived.length} evidence-backed record(s) with SHA-256 checksums and audit trails.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, archivedCount: archived.length, records: archived };
    }

    // AGENT 10: Civilian Safety Early Warning Engine
    if (agentId === 'agent-10-early-warning') {
      const records = Array.isArray(ctx.archivedRecords) ? ctx.archivedRecords : await listVaultRecords({ limit: 50 });
      const warnings = [];
      const checkedAt = new Date().toISOString();

      // Pattern 1: Significant Regional Seismic Event (Magnitude >= 4.0)
      const strongQuakes = records.filter((r) => r.category === 'seismic_hazard' && /M([4-9]\.\d|\d\d)/.test(r.title));
      for (const q of strongQuakes.slice(0, 3)) {
        warnings.push({
          id: `WARN-SEIS-${q.id}`,
          severity: /M[5-9]/.test(q.title) ? 'HIGH' : 'MODERATE',
          category: 'seismic_hazard',
          status: q.status,
          whatWasDetected: `Regional seismic activity recorded: ${q.title}.`,
          supportingSources: (q.sources || []).map((s) => ({ name: s.sourceName, url: s.url, publishedAt: s.publishedAt })),
          whyItMatters: 'Earthquakes of magnitude 4.0+ near populated areas can cause structural stress, utility disruptions, or aftershocks affecting civilian safety.',
          whatRemainsUncertain: 'Local ground damage assessments and potential aftershock sequences are not confirmed by seismic magnitude data alone.',
          lastCheckedAt: checkedAt
        });
      }

      // Pattern 2: Active Exploited Critical Infrastructure Vulnerability (CISA KEV)
      const cyberAdvisories = records.filter((r) => r.category === 'cyber_infrastructure' && r.status === INTEL_STATUSES.OFFICIALLY_CONFIRMED);
      if (cyberAdvisories.length > 0) {
        warnings.push({
          id: `WARN-CYBER-${crypto.createHash('sha1').update(cyberAdvisories.map((c) => c.id).join(',')).digest('hex').slice(0, 8).toUpperCase()}`,
          severity: 'MODERATE',
          category: 'cyber_infrastructure',
          status: INTEL_STATUSES.OFFICIALLY_CONFIRMED,
          whatWasDetected: `${cyberAdvisories.length} newly cataloged actively exploited vulnerability advisories (${cyberAdvisories.slice(0, 3).map((c) => c.title).join(' ; ')}).`,
          supportingSources: cyberAdvisories.slice(0, 3).map((c) => ({ name: c.sourceMetadata?.sourceName || 'CISA KEV', url: c.originalUrl, publishedAt: c.publishedAt })),
          whyItMatters: 'Actively exploited vulnerabilities in enterprise and network equipment can disrupt civilian hospitals, telecoms, power, and public services if unpatched.',
          whatRemainsUncertain: 'Whether specific local Iraqi public institutions run the affected software versions cannot be determined from public advisories alone.',
          lastCheckedAt: checkedAt
        });
      }

      // Pattern 3: Multi-Source Verified or Officially Confirmed Humanitarian/Emergency Advisory
      const humanitarian = records.filter(
        (r) =>
          (r.category === 'humanitarian_advisory' || r.category === 'public_news') &&
          (r.status === INTEL_STATUSES.OFFICIALLY_CONFIRMED || r.status === INTEL_STATUSES.MULTI_SOURCE_VERIFIED)
      );
      if (humanitarian.length >= 2) {
        warnings.push({
          id: `WARN-HUM-${checkedAt.slice(0, 10)}`,
          severity: 'MODERATE',
          category: 'humanitarian_advisory',
          status: humanitarian[0].status,
          whatWasDetected: `Cluster of ${humanitarian.length} verified public humanitarian/safety reports concerning Iraq (${humanitarian.slice(0, 2).map((h) => h.title).join(' | ')}).`,
          supportingSources: humanitarian.slice(0, 4).map((h) => ({ name: h.sourceMetadata?.sourceName || 'Official Source', url: h.originalUrl, publishedAt: h.publishedAt })),
          whyItMatters: 'Elevated frequency of verified humanitarian or safety advisories can indicate emerging regional weather, infrastructure, or public service risks.',
          whatRemainsUncertain: 'Exact neighborhood-level impact and duration require direct confirmation from local civil defense authorities.',
          lastCheckedAt: checkedAt
        });
      }

      // Pattern 4: Multi-Source Early Signal (Satellite Thermal Anomaly + Regional Event / Aviation Bulletin)
      // STRICT RULE: NEVER present an early signal as a confirmed event!
      const thermalItems = records.filter((r) => r.category === 'satellite_thermal');
      const regionalItems = records.filter((r) =>
        ['global_event_news', 'documented_conflict', 'humanitarian_advisory', 'aviation_safety'].includes(r.category)
      );
      if (thermalItems.length > 0 && regionalItems.length > 0) {
        warnings.push({
          id: `SIGNAL-MULTI-${checkedAt.slice(0, 10)}`,
          severity: 'MODERATE',
          category: 'multi_source_early_signal',
          status: INTEL_STATUSES.DEVELOPING,
          isEarlySignal: true,
          confirmedEvent: false,
          whatWasDetected: `Early Signal (Unconfirmed): Concurrent satellite thermal anomalies (${thermalItems.length} NASA FIRMS detection(s)) alongside ${regionalItems.length} independent regional safety/event report(s).`,
          supportingSources: [
            ...thermalItems.slice(0, 2).map((t) => ({ name: t.sourceMetadata?.sourceName || 'NASA FIRMS', url: t.originalUrl, publishedAt: t.publishedAt })),
            ...regionalItems.slice(0, 2).map((r) => ({ name: r.sourceMetadata?.sourceName || 'Regional Source', url: r.originalUrl, publishedAt: r.publishedAt }))
          ],
          whyItMatters: 'Co-occurring satellite heat signatures and independent regional reports can be an early public indicator of wildfires, industrial fires, or civilian infrastructure disruptions.',
          whatRemainsUncertain: 'This is strictly an EARLY SIGNAL, NOT a confirmed event. Satellite thermal anomalies frequently originate from routine industrial flaring or agricultural burning; ground verification is required.',
          lastCheckedAt: checkedAt
        });
      }

      // Pattern 5: Official EASA Aviation Safety / Airspace Bulletin
      const aviationItems = records.filter((r) => r.category === 'aviation_safety');
      if (aviationItems.length > 0) {
        warnings.push({
          id: `WARN-AVIA-${checkedAt.slice(0, 10)}`,
          severity: 'MODERATE',
          category: 'aviation_safety',
          status: aviationItems[0].status,
          isEarlySignal: false,
          confirmedEvent: aviationItems[0].status === INTEL_STATUSES.OFFICIALLY_CONFIRMED,
          whatWasDetected: `EASA Aviation Safety publication(s) detected: ${aviationItems.slice(0, 2).map((a) => a.title).join(' ; ')}.`,
          supportingSources: aviationItems.slice(0, 3).map((a) => ({ name: 'EASA Aviation Safety', url: a.originalUrl, publishedAt: a.publishedAt })),
          whyItMatters: 'Official aviation safety bulletins and airspace advisories directly affect civil flight routing and passenger safety.',
          whatRemainsUncertain: 'Operational airline route adjustments vary by carrier and require checking live NOTAMs and airline notices.',
          lastCheckedAt: checkedAt
        });
      }

      activeWarnings = warnings;
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: records.length,
        detail: `Analyzed ${records.length} vaulted record(s); generated ${warnings.length} evidence-backed early warning(s).`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, warnings };
    }

    // AGENT 11: Grounded Intelligence Synthesis Agent (Zero Hallucination)
    if (agentId === 'agent-11-synthesis-briefing') {
      const records = Array.isArray(ctx.archivedRecords) ? ctx.archivedRecords : await listVaultRecords({ limit: 50 });
      const warnings = Array.isArray(ctx.warnings) ? ctx.warnings : activeWarnings;
      const officialCount = records.filter((r) => r.status === INTEL_STATUSES.OFFICIALLY_CONFIRMED).length;
      const multiCount = records.filter((r) => r.status === INTEL_STATUSES.MULTI_SOURCE_VERIFIED).length;
      const unverifiedCount = records.filter((r) => r.status === INTEL_STATUSES.UNVERIFIED).length;
      const ids = records.slice(0, 10).map((r) => r.id);

      const briefingEn =
        records.length === 0
          ? 'No verified external intelligence records have been archived yet. All active collectors will retry on the next scheduled cycle.'
          : `Archived ${records.length} evidence-backed record(s): ${officialCount} OFFICIALLY CONFIRMED, ${multiCount} MULTI-SOURCE VERIFIED, ${unverifiedCount} UNVERIFIED. Active civilian safety warnings: ${warnings.length}. Referenced Vault IDs: ${ids.join(', ')}.`;

      const briefingAr =
        records.length === 0
          ? 'لم تُؤرشف أي سجلات استخباراتية موثقة بعد. ستعاود الوكلاء المحاولة في الدورة المجدولة القادمة.'
          : `تمت أرشفة ${records.length} سجلاً موثقاً بالأدلة: ${officialCount} مؤكدة رسمياً، ${multiCount} موثقة من عدة مصادر مستقلة، و${unverifiedCount} غير مؤكدة. عدد تنبيهات الإنذار المبكر النشطة: ${warnings.length}. معرفات الخزنة المرجعية: ${ids.join('، ')}.`;

      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: records.length,
        detail: `Synthesized strictly evidence-grounded briefing referencing ${ids.length} vault record(s).`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, briefingAr, briefingEn, referencedEvidenceIds: ids };
    }

    // AGENT 12: Operational Watchdog & Scheduler Monitor
    if (agentId === 'agent-12-health-watchdog') {
      const states = [...agentRuntime.values()].filter((a) => a.id !== agentId);
      const summaryCounts = {
        active: states.filter((a) => a.status === AGENT_STATES.ACTIVE).length + 1,
        idle: states.filter((a) => a.status === AGENT_STATES.IDLE).length,
        error: states.filter((a) => a.status === AGENT_STATES.ERROR).length,
        waitingForApi: states.filter((a) => a.status === AGENT_STATES.WAITING_FOR_API).length,
        sourceUnavailable: states.filter((a) => a.status === AGENT_STATES.SOURCE_UNAVAILABLE).length
      };
      setAgentStatus(agentId, {
        status: AGENT_STATES.ACTIVE,
        durationMs: Date.now() - t0,
        itemsProcessed: AGENT_DEFINITIONS.length,
        detail: `Audited 12 agents: ${summaryCounts.active} ACTIVE, ${summaryCounts.waitingForApi} WAITING FOR API, ${summaryCounts.sourceUnavailable} SOURCE UNAVAILABLE, ${summaryCounts.error} ERROR.`
      });
      return { ok: true, status: AGENT_STATES.ACTIVE, summaryCounts, nextScheduledRunAt };
    }

    const err = new Error(`Unknown agent ID: ${agentId}`);
    err.statusCode = 404;
    throw err;
  } catch (err) {
    setAgentStatus(agentId, {
      status: AGENT_STATES.ERROR,
      durationMs: Date.now() - t0,
      itemsProcessed: 0,
      detail: `Execution error: ${err.message}`,
      error: err.message
    });
    return { ok: false, status: AGENT_STATES.ERROR, error: err.message };
  }
}

// =========================================================================
// CENTRAL 12-AGENT ORCHESTRATION CYCLE
// =========================================================================
export async function runFullOrchestrationCycle({ fetchImpl = fetch, bypassCache = false, actor = 'scheduler', ipAddress = 'system', injectedItems = [] } = {}) {
  const runId = `ORCH-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const startedAt = new Date().toISOString();

  // Phase 1: Parallel External Collectors (Agents 1-4 + 6 Global Swarm X Data Sources)
  const [a1, a2, a3, a4, sixSources] = await Promise.all([
    executeAgentById('agent-01-official-feeds', { fetchImpl, bypassCache }),
    executeAgentById('agent-02-seismic-weather', { fetchImpl, bypassCache }),
    executeAgentById('agent-03-cyber-advisories', { fetchImpl, bypassCache }),
    executeAgentById('agent-04-news-wire', { fetchImpl, bypassCache }),
    syncAllSixGlobalDataSources({ fetchImpl, bypassCache })
  ]);

  const rawItems = [
    ...(a1.items || []),
    ...(a2.items || []),
    ...(a3.items || []),
    ...(a4.items || []),
    ...(sixSources.items || []),
    ...(Array.isArray(injectedItems) ? injectedItems : [])
  ];

  // Phase 2: Deduplication & Syndication Origin Detection (Agent 5)
  const a5 = await executeAgentById('agent-05-dedup-syndication', { rawItems });
  const clusters = a5.clusters || [];

  // Phase 3: 5-Factor Source Reliability Evaluation (Agent 6)
  await executeAgentById('agent-06-source-reliability', { clusters });

  // Phase 4: Cross-Source Verification & Classification (Agent 7)
  const a7 = await executeAgentById('agent-07-fact-verification', { clusters });

  // Phase 5: Anti-Hallucination & Provenance Guard (Agent 8)
  const a8 = await executeAgentById('agent-08-anti-hallucination', { verifiedCandidates: a7.verifiedCandidates || [] });

  // Phase 6: Immutable Evidence Vault Archiving (Agent 9)
  const a9 = await executeAgentById('agent-09-evidence-vault', { validatedRecords: a8.validatedRecords || [] });

  // Phase 7: Civilian Safety Early Warning Engine (Agent 10)
  const a10 = await executeAgentById('agent-10-early-warning', { archivedRecords: a9.records || [] });

  // Phase 8: Grounded Synthesis Briefing (Agent 11)
  const a11 = await executeAgentById('agent-11-synthesis-briefing', {
    archivedRecords: a9.records || [],
    warnings: a10.warnings || []
  });

  // Phase 9: Operational Health Watchdog (Agent 12)
  const a12 = await executeAgentById('agent-12-health-watchdog', {});

  const completedAt = new Date().toISOString();
  lastCycleSummary = {
    runId,
    startedAt,
    completedAt,
    rawCollected: rawItems.length,
    clustersFormed: clusters.length,
    syndicatedExcluded: a5.syndicatedExcluded || 0,
    downgradedUnverified: a8.downgradedCount || 0,
    archivedCount: a9.archivedCount || 0,
    warningsCount: (a10.warnings || []).length,
    briefing: {
      ar: a11.briefingAr || '',
      en: a11.briefingEn || '',
      referencedEvidenceIds: a11.referencedEvidenceIds || []
    }
  };

  await logCivicAudit({
    actor,
    action: 'orchestration_cycle_completed',
    targetId: runId,
    ipAddress,
    details: `Collected=${rawItems.length}, Archived=${a9.archivedCount || 0}, Warnings=${(a10.warnings || []).length}`
  });

  return {
    ...lastCycleSummary,
    agents: getAllAgentsStatus(),
    warnings: a10.warnings || [],
    watchdog: a12.summaryCounts
  };
}

export function getAllAgentsStatus() {
  return AGENT_DEFINITIONS.map((def) => ({ ...agentRuntime.get(def.id) }));
}

export function getActiveEarlyWarnings() {
  return [...activeWarnings];
}

export function getOrchestrationOverviewMeta() {
  const agents = getAllAgentsStatus();
  return {
    lastCycle: lastCycleSummary,
    nextScheduledRunAt,
    schedulerActive: Boolean(schedulerTimer),
    agentCounts: {
      total: agents.length,
      active: agents.filter((a) => a.status === AGENT_STATES.ACTIVE).length,
      idle: agents.filter((a) => a.status === AGENT_STATES.IDLE).length,
      error: agents.filter((a) => a.status === AGENT_STATES.ERROR).length,
      waitingForApi: agents.filter((a) => a.status === AGENT_STATES.WAITING_FOR_API).length,
      sourceUnavailable: agents.filter((a) => a.status === AGENT_STATES.SOURCE_UNAVAILABLE).length
    },
    apiCredentialsStatus: [
      { envVar: 'NASA_FIRMS_MAP_KEY', required: true, configured: Boolean(process.env.NASA_FIRMS_MAP_KEY), purpose: 'NASA FIRMS Satellite Thermal Anomalies (SATELLITE OPEN INTELLIGENCE)' },
      { envVar: 'ACLED_EMAIL', required: true, configured: Boolean(process.env.ACLED_EMAIL), purpose: 'Registered myACLED account email (OAuth 2.0)' },
      { envVar: 'ACLED_PASSWORD', required: true, configured: Boolean(process.env.ACLED_PASSWORD || process.env.ACLED_API_KEY), purpose: 'Registered myACLED account password (OAuth 2.0)' },
      { envVar: 'GNEWS_API_KEY', required: true, configured: Boolean(process.env.GNEWS_API_KEY), purpose: 'Independent public news wire (Agent 04)' },
      { envVar: 'RELIEFWEB_APPNAME', required: false, configured: Boolean(process.env.RELIEFWEB_APPNAME), purpose: 'UN OCHA ReliefWeb custom app identifier (optional)' }
    ],
    globalSources: getGlobalSourcesHealth()
  };
}

export function startCivicIntelScheduler(intervalMinutes = 15) {
  if (schedulerTimer) return;
  const ms = Math.max(5, Number(intervalMinutes) || 15) * 60 * 1000;
  nextScheduledRunAt = new Date(Date.now() + ms).toISOString();

  // Trigger an initial real background collection cycle shortly after server boot
  // so agents & keyless public sources populate live data instead of waiting 15 minutes in IDLE!
  const bootTimer = setTimeout(() => {
    runFullOrchestrationCycle({ actor: 'startup-worker', ipAddress: 'internal' }).catch(() => {});
  }, 4000);
  bootTimer.unref?.();

  schedulerTimer = setInterval(() => {
    nextScheduledRunAt = new Date(Date.now() + ms).toISOString();
    runFullOrchestrationCycle({ actor: 'scheduled-worker', ipAddress: 'internal' }).catch(() => {});
  }, ms);
  schedulerTimer.unref?.();
}

export function resetOrchestratorForTests() {
  fetchCache.clear();
  activeWarnings = [];
  resetGlobalSourcesForTests();
  for (const def of AGENT_DEFINITIONS) {
    agentRuntime.set(def.id, {
      ...def,
      status: AGENT_STATES.IDLE,
      lastRunAt: null,
      lastSuccessAt: null,
      lastDurationMs: null,
      itemsProcessed: 0,
      detail: 'Idle — awaiting scheduled or manual execution.',
      lastError: null
    });
  }
  lastCycleSummary = {
    runId: null,
    startedAt: null,
    completedAt: null,
    rawCollected: 0,
    clustersFormed: 0,
    syndicatedExcluded: 0,
    downgradedUnverified: 0,
    archivedCount: 0,
    warningsCount: 0,
    briefing: null
  };
}
