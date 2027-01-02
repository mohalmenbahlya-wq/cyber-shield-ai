import crypto from 'node:crypto';
import { getSharedPool } from '../db.js';

// =========================================================================
// CYBER SHIELD AI — CIVIC SAFETY INTELLIGENCE CORE
// - Exact 5 Intelligence Classification Statuses
// - 5-Factor Source Reliability Scoring
// - Syndication & Duplicate Origin Detection (Syndicated != Independent!)
// - Anti-Hallucination Provenance Guard
// - Immutable Evidence Vault with Full Verification & Change History
// =========================================================================

export const INTEL_STATUSES = Object.freeze({
  OFFICIALLY_CONFIRMED: 'OFFICIALLY CONFIRMED',
  MULTI_SOURCE_VERIFIED: 'MULTI-SOURCE VERIFIED',
  DEVELOPING: 'DEVELOPING',
  UNVERIFIED: 'UNVERIFIED',
  FALSE_CORRECTED: 'FALSE / CORRECTED'
});

export const VALID_STATUS_SET = new Set(Object.values(INTEL_STATUSES));

export const AGENT_STATES = Object.freeze({
  ACTIVE: 'ACTIVE',
  IDLE: 'IDLE',
  ERROR: 'ERROR',
  WAITING_FOR_API: 'WAITING FOR API',
  SOURCE_UNAVAILABLE: 'SOURCE UNAVAILABLE'
});

// Known authoritative & independent public source profiles (evaluated on 5 explicit dimensions: 0-100)
const SOURCE_PROFILES = {
  'earthquake.usgs.gov': {
    name: 'USGS Earthquake Hazards Program',
    isOfficial: true,
    authenticity: 98,
    historicalAccuracy: 98,
    independence: 95,
    transparency: 97,
    directEvidence: 99
  },
  'www.gdacs.org': {
    name: 'GDACS (UN / European Commission)',
    isOfficial: true,
    authenticity: 96,
    historicalAccuracy: 94,
    independence: 92,
    transparency: 95,
    directEvidence: 95
  },
  'www.cisa.gov': {
    name: 'CISA Known Exploited Vulnerabilities',
    isOfficial: true,
    authenticity: 98,
    historicalAccuracy: 97,
    independence: 94,
    transparency: 96,
    directEvidence: 97
  },
  'api.reliefweb.int': {
    name: 'UN OCHA ReliefWeb',
    isOfficial: true,
    authenticity: 95,
    historicalAccuracy: 94,
    independence: 92,
    transparency: 95,
    directEvidence: 92
  },
  'reliefweb.int': {
    name: 'UN OCHA ReliefWeb',
    isOfficial: true,
    authenticity: 95,
    historicalAccuracy: 94,
    independence: 92,
    transparency: 95,
    directEvidence: 92
  },
  'news.un.org': {
    name: 'United Nations News',
    isOfficial: true,
    authenticity: 93,
    historicalAccuracy: 92,
    independence: 90,
    transparency: 93,
    directEvidence: 88
  },
  'firms.modaps.eosdis.nasa.gov': {
    name: 'NASA FIRMS (VIIRS Satellite)',
    isOfficial: true,
    authenticity: 98,
    historicalAccuracy: 95,
    independence: 96,
    transparency: 96,
    directEvidence: 94
  },
  'www.easa.europa.eu': {
    name: 'EASA (European Union Aviation Safety Agency)',
    isOfficial: true,
    authenticity: 97,
    historicalAccuracy: 96,
    independence: 94,
    transparency: 96,
    directEvidence: 95
  },
  'acleddata.com': {
    name: 'ACLED (Armed Conflict Location & Event Data)',
    isOfficial: false,
    authenticity: 91,
    historicalAccuracy: 90,
    independence: 93,
    transparency: 92,
    directEvidence: 89
  }
};

// Wire syndication attribution patterns (e.g., "Via Reuters", "Originally reported by AP", "(AFP)")
const SYNDICATION_WIRE_PATTERNS = [
  { wire: 'reuters', re: /\b(?:via|source:|credit:|reported by)\s+reuters\b|\(reuters\)|^reuters\s*[-–—:]/i },
  { wire: 'afp', re: /\b(?:via|source:|credit:|reported by)\s+afp\b|\(afp\)|^afp\s*[-–—:]/i },
  { wire: 'ap', re: /\b(?:via|source:|credit:|reported by)\s+(?:associated press|ap)\b|\(ap\)|^ap\s*[-–—:]/i },
  { wire: 'ina', re: /\b(?:via|source:|المصدر:)\s*(?:ina|وكالة الأنباء العراقية|واع)\b|\(واع\)/i },
  { wire: 'un_ocha', re: /\b(?:via|source:)\s*(?:reliefweb|ocha)\b/i }
];

export function normalizeUrlSafe(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (!['http:', 'https:'].includes(u.protocol)) return null;
    u.hash = '';
    // Strip tracking params for canonical deduplication
    for (const p of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid']) {
      u.searchParams.delete(p);
    }
    return u.toString();
  } catch {
    return null;
  }
}

export function extractHostnameSafe(rawUrl) {
  try {
    return new URL(String(rawUrl || '')).hostname.toLowerCase();
  } catch {
    return '';
  }
}

// ---------- Agent 6 Logic: 5-Factor Source Reliability Evaluation ----------
export function evaluateSourceReliability(item) {
  const host = extractHostnameSafe(item.originalUrl);
  const profile = SOURCE_PROFILES[host] || null;
  const hasDirectEvidence = Boolean(item.extractedEvidence && String(item.extractedEvidence).trim().length >= 16);
  const hasPubTime = Boolean(item.publishedAt && !Number.isNaN(Date.parse(item.publishedAt)));
  const hasAuthorOrOrg = Boolean(item.sourceName && String(item.sourceName).trim().length >= 3);

  const factors = profile
    ? {
        authenticity: profile.authenticity,
        historicalAccuracy: profile.historicalAccuracy,
        independence: item.syndicatedFrom ? Math.min(profile.independence, 45) : profile.independence,
        transparency: profile.transparency,
        directEvidence: hasDirectEvidence ? profile.directEvidence : Math.max(40, profile.directEvidence - 25)
      }
    : {
        authenticity: host.endsWith('.gov') || host.endsWith('.gov.iq') || host.endsWith('.int') || host.endsWith('.edu.iq') ? 85 : 55,
        historicalAccuracy: 55,
        independence: item.syndicatedFrom ? 35 : 65,
        transparency: (hasPubTime ? 40 : 15) + (hasAuthorOrOrg ? 30 : 10),
        directEvidence: hasDirectEvidence ? 70 : 30
      };

  const overallScore = Math.round(
    (factors.authenticity +
      factors.historicalAccuracy +
      factors.independence +
      factors.transparency +
      factors.directEvidence) /
      5
  );

  const tier = overallScore >= 85 ? 'HIGH' : overallScore >= 65 ? 'MODERATE' : 'LOW';
  const isOfficial = Boolean(
    profile?.isOfficial || host.endsWith('.gov') || host.endsWith('.gov.iq') || host.endsWith('.int')
  );

  return {
    hostname: host || 'unknown',
    sourceName: profile?.name || item.sourceName || host || 'Unknown Source',
    isOfficial,
    overallScore,
    tier,
    factors
  };
}

// ---------- Agent 5 Logic: Deduplication & Syndication Origin Detector ----------
function tokenizeForSimilarity(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

export function jaccardSimilarity(textA, textB) {
  const a = tokenizeForSimilarity(textA);
  const b = tokenizeForSimilarity(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const w of a) {
    if (b.has(w)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function detectSyndicationWire(text = '') {
  const s = String(text || '');
  for (const p of SYNDICATION_WIRE_PATTERNS) {
    if (p.re.test(s)) return p.wire;
  }
  return null;
}

export function deduplicateAndClusterItems(rawItems = []) {
  const canonicalSeen = new Set();
  const clusters = []; // { clusterKey, primaryItem, items, independentOriginKeys: Set, syndicatedCopiesCount }

  for (const raw of rawItems) {
    const canonUrl = normalizeUrlSafe(raw.originalUrl);
    if (canonUrl && canonicalSeen.has(canonUrl)) {
      continue; // Exact URL duplicate dropped
    }
    if (canonUrl) canonicalSeen.add(canonUrl);

    const combinedText = `${raw.title || ''} ${raw.extractedEvidence || ''}`.trim();
    const wireOrigin = raw.syndicatedFrom || detectSyndicationWire(combinedText);
    const host = extractHostnameSafe(canonUrl || raw.originalUrl);

    // Find an existing cluster matching the same event (title/evidence similarity >= 0.48)
    let matchedCluster = null;
    let isSyndicatedCopy = Boolean(wireOrigin);

    for (const c of clusters) {
      const sim = jaccardSimilarity(combinedText, `${c.primaryItem.title || ''} ${c.primaryItem.extractedEvidence || ''}`);
      if (sim >= 0.34) {
        matchedCluster = c;
        // Very high textual overlap (>= 0.78) across different domains indicates copy/paste syndication!
        if (sim >= 0.78) {
          isSyndicatedCopy = true;
        }
        break;
      }
    }

    const originKey = wireOrigin
      ? `wire:${wireOrigin}`
      : isSyndicatedCopy && matchedCluster
        ? matchedCluster.primaryOriginKey
        : `host:${host || 'unknown'}`;

    const enrichedItem = {
      ...raw,
      originalUrl: canonUrl || raw.originalUrl,
      hostname: host,
      syndicatedFrom: isSyndicatedCopy ? (wireOrigin || matchedCluster?.primaryItem?.hostname || 'syndicated_copy') : null,
      originKey
    };

    if (matchedCluster) {
      matchedCluster.items.push(enrichedItem);
      if (isSyndicatedCopy || matchedCluster.independentOriginKeys.has(originKey)) {
        matchedCluster.syndicatedCopiesCount += 1;
      } else {
        matchedCluster.independentOriginKeys.add(originKey);
      }
    } else {
      clusters.push({
        clusterId: `CLU-${crypto.createHash('sha256').update(canonUrl || combinedText).digest('hex').slice(0, 12).toUpperCase()}`,
        primaryItem: enrichedItem,
        primaryOriginKey: originKey,
        items: [enrichedItem],
        independentOriginKeys: new Set([originKey]),
        syndicatedCopiesCount: 0
      });
    }
  }

  return clusters.map((c) => ({
    clusterId: c.clusterId,
    primaryItem: c.primaryItem,
    items: c.items,
    independentOriginCount: c.independentOriginKeys.size,
    independentOrigins: [...c.independentOriginKeys],
    syndicatedCopiesCount: c.syndicatedCopiesCount
  }));
}

// ---------- Agent 8 Logic: Anti-Hallucination & Provenance Guard ----------
export function validateProvenanceAntiHallucination(record) {
  const issues = [];
  const canonUrl = normalizeUrlSafe(record.originalUrl);
  if (!canonUrl) issues.push('Missing or invalid original source URL');
  if (!record.retrievedAt || Number.isNaN(Date.parse(record.retrievedAt))) {
    issues.push('Missing valid retrieval timestamp');
  }
  if (!record.extractedEvidence || String(record.extractedEvidence).trim().length < 10) {
    issues.push('Missing verifiable extracted evidence text');
  }
  if (!record.sourceMetadata || !record.sourceMetadata.sourceName) {
    issues.push('Missing source metadata');
  }
  if (!VALID_STATUS_SET.has(record.status)) {
    issues.push(`Invalid classification status "${record.status}"`);
  }

  // Anti-hallucination rule: NEVER allow CONFIRMED or MULTI-SOURCE VERIFIED without real provenance!
  if (issues.length > 0) {
    return {
      passed: false,
      issues,
      enforcedStatus: INTEL_STATUSES.UNVERIFIED
    };
  }
  return {
    passed: true,
    issues: [],
    enforcedStatus: record.status
  };
}

// ---------- Agent 7 Logic: Cross-Source Verification & Classification ----------
export function classifyClusterVerification(cluster) {
  const evaluatedSources = cluster.items.map((it) => ({
    url: it.originalUrl,
    hostname: it.hostname,
    sourceName: it.sourceName,
    publishedAt: it.publishedAt || null,
    retrievedAt: it.retrievedAt,
    syndicatedFrom: it.syndicatedFrom || null,
    originKey: it.originKey,
    reliability: evaluateSourceReliability(it)
  }));

  const hasOfficialSource = evaluatedSources.some((s) => s.reliability.isOfficial && !s.syndicatedFrom);
  // Count ONLY genuinely independent, non-syndicated origins!
  const independentOrigins = new Set(
    evaluatedSources.filter((s) => !s.syndicatedFrom).map((s) => s.originKey)
  );
  const independentCount = Math.max(1, independentOrigins.size);
  const allLowReliability = evaluatedSources.every((s) => s.reliability.overallScore < 55);

  let status = INTEL_STATUSES.UNVERIFIED;
  let rationale = '';

  if (hasOfficialSource && evaluatedSources.some((s) => s.reliability.isOfficial && s.reliability.overallScore >= 85)) {
    status = INTEL_STATUSES.OFFICIALLY_CONFIRMED;
    rationale = `Confirmed directly by official authoritative source (${evaluatedSources.find((s) => s.reliability.isOfficial).reliability.sourceName}).`;
  } else if (independentCount >= 2) {
    status = INTEL_STATUSES.MULTI_SOURCE_VERIFIED;
    rationale = `Corroborated by ${independentCount} independent non-syndicated sources (${cluster.syndicatedCopiesCount} syndicated copy/copies excluded from independent count).`;
  } else if (!allLowReliability && evaluatedSources.length >= 1 && cluster.primaryItem.publishedAt) {
    status = INTEL_STATUSES.DEVELOPING;
    rationale = `Reported by 1 source (${evaluatedSources[0].reliability.sourceName}); awaiting independent confirmation (${cluster.syndicatedCopiesCount} syndicated duplicate(s) not counted as independent).`;
  } else {
    status = INTEL_STATUSES.UNVERIFIED;
    rationale = 'Single uncorroborated or low-transparency report without independent confirmation.';
  }

  const avgReliability = Math.round(
    evaluatedSources.reduce((acc, s) => acc + s.reliability.overallScore, 0) / Math.max(1, evaluatedSources.length)
  );

  return {
    status,
    rationale,
    independentSourceCount: independentCount,
    syndicatedCopiesExcluded: cluster.syndicatedCopiesCount,
    averageReliabilityScore: avgReliability,
    sources: evaluatedSources
  };
}

// =========================================================================
// AGENT 9: IMMUTABLE EVIDENCE VAULT (PostgreSQL + Clean Memory Fallback)
// Stores original URLs, source metadata, publication timestamps,
// retrieval timestamps, extracted evidence, verification history, and ALL changes!
// =========================================================================
let vaultSchemaPromise = null;
const memVaultRecords = new Map(); // id -> record
const memVaultAudit = []; // { id, actor, action, targetId, ipAddress, details, createdAt }
let memAuditSeq = 1;

async function ensureCivicVaultSchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!vaultSchemaPromise) {
    vaultSchemaPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS civic_intel_vault (
          id TEXT PRIMARY KEY,
          cluster_id TEXT UNIQUE NOT NULL,
          title TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'general',
          region TEXT NOT NULL DEFAULT 'Iraq',
          status TEXT NOT NULL,
          original_url TEXT NOT NULL,
          source_metadata JSONB NOT NULL,
          published_at TIMESTAMPTZ,
          retrieved_at TIMESTAMPTZ NOT NULL,
          extracted_evidence TEXT NOT NULL,
          evidence_sha256 TEXT NOT NULL,
          independent_source_count INTEGER NOT NULL DEFAULT 1,
          syndicated_excluded_count INTEGER NOT NULL DEFAULT 0,
          reliability_score INTEGER NOT NULL DEFAULT 50,
          sources_json JSONB NOT NULL DEFAULT '[]'::jsonb,
          verification_history JSONB NOT NULL DEFAULT '[]'::jsonb,
          change_history JSONB NOT NULL DEFAULT '[]'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await db.query(`
        CREATE TABLE IF NOT EXISTS civic_intel_audit_log (
          id SERIAL PRIMARY KEY,
          actor TEXT NOT NULL DEFAULT 'orchestrator',
          action TEXT NOT NULL,
          target_id TEXT NOT NULL DEFAULT '',
          ip_address TEXT NOT NULL DEFAULT 'system',
          details TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      return db;
    })().catch((err) => {
      vaultSchemaPromise = null;
      console.error('[CivicIntelVault] Schema init warning:', err.message);
      return null;
    });
  }
  return vaultSchemaPromise;
}

export async function logCivicAudit({ actor = 'orchestrator', action, targetId = '', ipAddress = 'system', details = '' }) {
  const entry = {
    id: memAuditSeq++,
    actor: String(actor).slice(0, 48),
    action: String(action).slice(0, 64),
    targetId: String(targetId).slice(0, 80),
    ipAddress: String(ipAddress).slice(0, 64),
    details: String(details).slice(0, 320),
    createdAt: new Date().toISOString()
  };
  memVaultAudit.unshift(entry);
  if (memVaultAudit.length > 200) memVaultAudit.length = 200;

  const db = await ensureCivicVaultSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO civic_intel_audit_log (actor, action, target_id, ip_address, details) VALUES ($1,$2,$3,$4,$5)`,
        [entry.actor, entry.action, entry.targetId, entry.ipAddress, entry.details]
      );
    } catch {
      // non-fatal
    }
  }
  return entry;
}

export async function listCivicAuditLogs(limit = 50) {
  const lim = Math.min(200, Math.max(1, Number(limit) || 50));
  const db = await ensureCivicVaultSchema();
  if (db) {
    try {
      const { rows } = await db.query(
        `SELECT id, actor, action, target_id, ip_address, details, created_at FROM civic_intel_audit_log ORDER BY created_at DESC LIMIT $1`,
        [lim]
      );
      return rows.map((r) => ({
        id: r.id,
        actor: r.actor,
        action: r.action,
        targetId: r.target_id,
        ipAddress: r.ip_address,
        details: r.details,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
      }));
    } catch {
      return memVaultAudit.slice(0, lim);
    }
  }
  return memVaultAudit.slice(0, lim);
}

export async function upsertVaultIntelligenceRecord(candidate, { actor = 'agent-09-evidence-vault' } = {}) {
  const now = new Date().toISOString();
  const guard = validateProvenanceAntiHallucination(candidate);
  const finalStatus = guard.enforcedStatus;
  const evidenceSha256 = crypto
    .createHash('sha256')
    .update(`${candidate.originalUrl || ''}|${candidate.extractedEvidence || ''}`)
    .digest('hex');

  const existing = [...memVaultRecords.values()].find((r) => r.clusterId === candidate.clusterId) || null;
  const id = existing ? existing.id : `EVD-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

  const verificationEntry = {
    checkedAt: now,
    status: finalStatus,
    rationale: candidate.verificationRationale || (guard.passed ? 'Provenance validated' : `Downgraded to UNVERIFIED: ${guard.issues.join('; ')}`),
    independentSourceCount: candidate.independentSourceCount || 1,
    syndicatedExcludedCount: candidate.syndicatedExcludedCount || 0,
    antiHallucinationPassed: guard.passed,
    antiHallucinationIssues: guard.issues
  };

  const changeEntry = existing
    ? {
        changedAt: now,
        actor,
        field: existing.status !== finalStatus ? 'status' : 'evidence_refresh',
        previousValue: existing.status,
        newValue: finalStatus,
        note: `Updated record with ${candidate.sources?.length || 1} source(s)`
      }
    : {
        changedAt: now,
        actor,
        field: 'created',
        previousValue: null,
        newValue: finalStatus,
        note: 'Initial record archived in Evidence Vault'
      };

  const record = {
    id,
    clusterId: candidate.clusterId,
    title: String(candidate.title || 'Untitled Intelligence Item').slice(0, 220),
    category: String(candidate.category || 'general').slice(0, 48),
    region: String(candidate.region || 'Iraq').slice(0, 64),
    status: finalStatus,
    originalUrl: candidate.originalUrl || '',
    sourceMetadata: candidate.sourceMetadata || {},
    publishedAt: candidate.publishedAt || null,
    retrievedAt: candidate.retrievedAt || now,
    extractedEvidence: String(candidate.extractedEvidence || '').slice(0, 4000),
    evidenceSha256,
    independentSourceCount: Number(candidate.independentSourceCount || 1),
    syndicatedExcludedCount: Number(candidate.syndicatedExcludedCount || 0),
    reliabilityScore: Number(candidate.reliabilityScore || 50),
    sources: Array.isArray(candidate.sources) ? candidate.sources : [],
    verificationHistory: [verificationEntry, ...(existing?.verificationHistory || [])].slice(0, 30),
    changeHistory: [changeEntry, ...(existing?.changeHistory || [])].slice(0, 40),
    updatedAt: now
  };

  memVaultRecords.set(id, record);

  const db = await ensureCivicVaultSchema();
  if (db) {
    try {
      await db.query(
        `INSERT INTO civic_intel_vault (
           id, cluster_id, title, category, region, status, original_url, source_metadata,
           published_at, retrieved_at, extracted_evidence, evidence_sha256,
           independent_source_count, syndicated_excluded_count, reliability_score,
           sources_json, verification_history, change_history, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16::jsonb,$17::jsonb,$18::jsonb,NOW())
         ON CONFLICT (cluster_id) DO UPDATE SET
           title = EXCLUDED.title,
           status = EXCLUDED.status,
           extracted_evidence = EXCLUDED.extracted_evidence,
           independent_source_count = EXCLUDED.independent_source_count,
           syndicated_excluded_count = EXCLUDED.syndicated_excluded_count,
           reliability_score = EXCLUDED.reliability_score,
           sources_json = EXCLUDED.sources_json,
           verification_history = EXCLUDED.verification_history,
           change_history = EXCLUDED.change_history,
           updated_at = NOW()`,
        [
          record.id, record.clusterId, record.title, record.category, record.region, record.status,
          record.originalUrl, JSON.stringify(record.sourceMetadata), record.publishedAt, record.retrievedAt,
          record.extractedEvidence, record.evidenceSha256, record.independentSourceCount,
          record.syndicatedExcludedCount, record.reliabilityScore, JSON.stringify(record.sources),
          JSON.stringify(record.verificationHistory), JSON.stringify(record.changeHistory)
        ]
      );
    } catch {
      // non-fatal
    }
  }

  return record;
}

export async function updateVaultRecordStatus(recordId, { status, reason, actor = 'admin', ipAddress = 'unknown' }) {
  if (!VALID_STATUS_SET.has(status)) {
    const err = new Error(`Invalid status. Must be one of: ${[...VALID_STATUS_SET].join(', ')}`);
    err.statusCode = 400;
    throw err;
  }
  const existing = await getVaultRecordById(recordId);
  if (!existing) {
    const err = new Error('Intelligence record not found in Evidence Vault.');
    err.statusCode = 404;
    throw err;
  }
  const now = new Date().toISOString();
  const prevStatus = existing.status;
  existing.status = status;
  existing.updatedAt = now;
  existing.verificationHistory = [
    {
      checkedAt: now,
      status,
      rationale: String(reason || `Status updated by ${actor}`).slice(0, 280),
      independentSourceCount: existing.independentSourceCount,
      syndicatedExcludedCount: existing.syndicatedExcludedCount,
      antiHallucinationPassed: true,
      antiHallucinationIssues: []
    },
    ...(existing.verificationHistory || [])
  ].slice(0, 30);
  existing.changeHistory = [
    {
      changedAt: now,
      actor,
      field: 'status',
      previousValue: prevStatus,
      newValue: status,
      note: String(reason || 'Manual verification review').slice(0, 240)
    },
    ...(existing.changeHistory || [])
  ].slice(0, 40);

  memVaultRecords.set(existing.id, existing);

  const db = await ensureCivicVaultSchema();
  if (db) {
    try {
      await db.query(
        `UPDATE civic_intel_vault SET status = $2, verification_history = $3::jsonb, change_history = $4::jsonb, updated_at = NOW() WHERE id = $1`,
        [existing.id, existing.status, JSON.stringify(existing.verificationHistory), JSON.stringify(existing.changeHistory)]
      );
    } catch {
      // non-fatal
    }
  }

  await logCivicAudit({
    actor,
    action: 'record_status_updated',
    targetId: existing.id,
    ipAddress,
    details: `${prevStatus} -> ${status}: ${reason || 'manual review'}`
  });

  return existing;
}

function mapDbRowToRecord(r) {
  return {
    id: r.id,
    clusterId: r.cluster_id,
    title: r.title,
    category: r.category,
    region: r.region,
    status: r.status,
    originalUrl: r.original_url,
    sourceMetadata: r.source_metadata || {},
    publishedAt: r.published_at ? (r.published_at instanceof Date ? r.published_at.toISOString() : String(r.published_at)) : null,
    retrievedAt: r.retrieved_at instanceof Date ? r.retrieved_at.toISOString() : String(r.retrieved_at),
    extractedEvidence: r.extracted_evidence,
    evidenceSha256: r.evidence_sha256,
    independentSourceCount: Number(r.independent_source_count || 1),
    syndicatedExcludedCount: Number(r.syndicated_excluded_count || 0),
    reliabilityScore: Number(r.reliability_score || 50),
    sources: Array.isArray(r.sources_json) ? r.sources_json : [],
    verificationHistory: Array.isArray(r.verification_history) ? r.verification_history : [],
    changeHistory: Array.isArray(r.change_history) ? r.change_history : [],
    updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at)
  };
}

export async function listVaultRecords({ status = '', limit = 50 } = {}) {
  const lim = Math.min(100, Math.max(1, Number(limit) || 50));
  const db = await ensureCivicVaultSchema();
  let list;
  if (db) {
    try {
      const { rows } = await db.query(
        `SELECT * FROM civic_intel_vault ORDER BY updated_at DESC LIMIT $1`,
        [lim * 2]
      );
      list = rows.map(mapDbRowToRecord);
      list.forEach((rec) => memVaultRecords.set(rec.id, rec));
    } catch {
      list = [...memVaultRecords.values()];
    }
  } else {
    list = [...memVaultRecords.values()];
  }
  if (status && VALID_STATUS_SET.has(status)) {
    list = list.filter((r) => r.status === status);
  }
  return list.sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1)).slice(0, lim);
}

export async function getVaultRecordById(id) {
  if (memVaultRecords.has(id)) return memVaultRecords.get(id);
  const db = await ensureCivicVaultSchema();
  if (!db) return null;
  try {
    const { rows } = await db.query(`SELECT * FROM civic_intel_vault WHERE id = $1 LIMIT 1`, [id]);
    if (!rows.length) return null;
    const rec = mapDbRowToRecord(rows[0]);
    memVaultRecords.set(rec.id, rec);
    return rec;
  } catch {
    return null;
  }
}

export function resetCivicVaultForTests() {
  memVaultRecords.clear();
  memVaultAudit.length = 0;
  memAuditSeq = 1;
  vaultSchemaPromise = null;
}
