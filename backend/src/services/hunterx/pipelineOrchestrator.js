import crypto from 'node:crypto';
import { getSharedPool } from '../db.js';
import {
  DEFAULT_RESOURCE_POLICY,
  ResourceManagedHttpClient,
  validateAuthorizedScope
} from './scopeAndHttp.js';
import { captureSoft404Baseline, classifyResponseStatusGate } from './statusGate.js';
import {
  runStage1Discovery,
  runStage2DnsValidation,
  runStage3TechDetection,
  runStage5SurfaceMapping
} from './discoveryAndSurface.js';
import { runStage6SecurityChecks } from './securityModules.js';
import {
  runStage7Verification,
  runStage8AiCorrelation,
  runStage9Reporting
} from './verificationAndCorrelation.js';

// =========================================================================
// HUNTER X — Stage 8 (Orchestration): 9-Stage Autonomous Pipeline Engine
//
// Ordered Pipeline:
//   1. discovery        -> Smart Discovery & Reconnaissance
//   2. dns_validation   -> Independent DNS & Domain Validation
//   3. tech_detection   -> Technology, Server, WAF & CDN Detection
//   4. status_gate      -> Intelligent Status & WAF Gate + Soft-404 Baseline
//   5. surface_mapping  -> Authorized Robots-Respecting Attack Surface Mapping
//   6. security_checks  -> 12 Modular Non-Destructive Security Check Units
//   7. verification     -> Central Verification, Soft-404 Filter & Evidence Engine
//   8. ai_correlation   -> Deduplication, Risk Chains, Prioritization & AI
//   9. reporting        -> 11-Section Executive & Technical Report
//
// Every stage is independently persisted, trackable, and re-runnable!
// =========================================================================

export const PIPELINE_STAGES = [
  { id: 'discovery', order: 1, nameEn: 'Smart Discovery & Reconnaissance', nameAr: 'الاكتشاف والاستطلاع الذكي' },
  { id: 'dns_validation', order: 2, nameEn: 'Independent DNS Validation', nameAr: 'التحقق المستقل من DNS' },
  { id: 'tech_detection', order: 3, nameEn: 'Technology, WAF & CDN Detection', nameAr: 'اكتشاف التقنيات وWAF وCDN' },
  { id: 'status_gate', order: 4, nameEn: 'Intelligent Status & WAF Gate', nameAr: 'بوابة تحليل الاستجابات وWAF' },
  { id: 'surface_mapping', order: 5, nameEn: 'Authorized Attack Surface Mapping', nameAr: 'رسم سطح الهجوم المصرح به' },
  { id: 'security_checks', order: 6, nameEn: 'Modular Security Testing Engine', nameAr: 'محرك الفحص الأمني المعياري' },
  { id: 'verification', order: 7, nameEn: 'Verification & Evidence Engine', nameAr: 'محرك التحقق والأدلة المركزي' },
  { id: 'ai_correlation', order: 8, nameEn: 'AI Correlation & Risk Chains', nameAr: 'الربط الذكي وسلاسل المخاطر' },
  { id: 'reporting', order: 9, nameEn: 'Automated Executive Reporting', nameAr: 'التقرير الآلي الشامل' }
];

let schemaPromise = null;
const memRuns = new Map(); // runId -> full run record (includes transient runtimeContext for instant stage reruns)

async function ensureHunterXSchema() {
  const db = getSharedPool();
  if (!db) return null;
  if (!schemaPromise) {
    schemaPromise = db
      .query(`
        CREATE TABLE IF NOT EXISTS hunterx_pipeline_runs (
          run_id TEXT PRIMARY KEY,
          target_url TEXT NOT NULL,
          hostname TEXT NOT NULL,
          status TEXT NOT NULL,
          gate_state TEXT,
          grade TEXT,
          score INTEGER,
          progress INTEGER NOT NULL DEFAULT 0,
          stages JSONB NOT NULL DEFAULT '[]'::jsonb,
          report_json JSONB NOT NULL DEFAULT '{}'::jsonb,
          markdown_report TEXT,
          started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          completed_at TIMESTAMPTZ
        );
        CREATE INDEX IF NOT EXISTS idx_hunterx_runs_started ON hunterx_pipeline_runs (started_at DESC);

        CREATE TABLE IF NOT EXISTS hunterx_pipeline_assets (
          id TEXT PRIMARY KEY,
          run_id TEXT NOT NULL REFERENCES hunterx_pipeline_runs(run_id) ON DELETE CASCADE,
          hostname TEXT NOT NULL,
          url TEXT NOT NULL,
          asset_type TEXT NOT NULL,
          role TEXT NOT NULL,
          gate_state TEXT NOT NULL,
          http_status INTEGER DEFAULT 0,
          source TEXT,
          discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_hunterx_assets_run ON hunterx_pipeline_assets (run_id);
      `)
      .then(() => db)
      .catch(() => {
        schemaPromise = null;
        return null;
      });
  }
  return schemaPromise;
}

function sanitizeRunForPublic(run) {
  return {
    runId: run.runId,
    targetUrl: run.targetUrl,
    hostname: run.hostname,
    status: run.status,
    progress: run.progress,
    gateState: run.gateState,
    grade: run.grade,
    score: run.score,
    policy: run.policy,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
    stages: run.stages,
    httpStats: run.httpStats,
    auditTrail: run.auditTrail || [],
    discovery: run.outputs.discovery
      ? {
          rootDomain: run.outputs.discovery.rootDomain,
          sharedPaasSuffix: run.outputs.discovery.sharedPaasSuffix,
          ctSummary: run.outputs.discovery.ctSummary,
          assets: run.outputs.discovery.assets
        }
      : null,
    dns: run.outputs.dns_validation || null,
    tech: run.outputs.tech_detection || null,
    statusGate: run.outputs.status_gate || null,
    surface: run.outputs.surface_mapping
      ? {
          robotsTxt: run.outputs.surface_mapping.robotsTxt,
          forms: run.outputs.surface_mapping.forms,
          redirectParams: run.outputs.surface_mapping.redirectParams,
          endpoints: run.outputs.surface_mapping.endpoints,
          categorySummary: run.outputs.surface_mapping.categorySummary,
          blockedAssets: run.outputs.surface_mapping.blockedAssets
        }
      : null,
    security: run.outputs.security_checks
      ? {
          modulesExecuted: run.outputs.security_checks.modulesExecuted,
          moduleResults: run.outputs.security_checks.moduleResults,
          tlsInfo: run.outputs.security_checks.tlsInfo
        }
      : null,
    verification: run.outputs.verification || null,
    correlation: run.outputs.ai_correlation || null,
    report: run.outputs.reporting || null
  };
}

async function persistRun(run) {
  memRuns.set(run.runId, run);
  if (memRuns.size > 40) {
    const oldestKey = memRuns.keys().next().value;
    if (oldestKey) memRuns.delete(oldestKey);
  }

  const db = await ensureHunterXSchema();
  if (!db) return;
  const pub = sanitizeRunForPublic(run);
  try {
    await db.query(
      `INSERT INTO hunterx_pipeline_runs (
         run_id, target_url, hostname, status, gate_state, grade, score, progress, stages, report_json, markdown_report, started_at, completed_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13)
       ON CONFLICT (run_id) DO UPDATE SET
         status = EXCLUDED.status,
         gate_state = EXCLUDED.gate_state,
         grade = EXCLUDED.grade,
         score = EXCLUDED.score,
         progress = EXCLUDED.progress,
         stages = EXCLUDED.stages,
         report_json = EXCLUDED.report_json,
         markdown_report = EXCLUDED.markdown_report,
         completed_at = EXCLUDED.completed_at`,
      [
        pub.runId,
        pub.targetUrl,
        pub.hostname,
        pub.status,
        pub.gateState || null,
        pub.grade || null,
        pub.score !== null && pub.score !== undefined ? Math.round(pub.score) : null,
        pub.progress,
        JSON.stringify(pub.stages),
        JSON.stringify({ ...pub, report: pub.report ? { ...pub.report, markdownReport: undefined } : null }),
        pub.report?.markdownReport || null,
        pub.startedAt,
        pub.completedAt || null
      ]
    );

    const assets = run.outputs.discovery?.assets || [];
    if (assets.length > 0) {
      await db.query(`DELETE FROM hunterx_pipeline_assets WHERE run_id = $1`, [pub.runId]);
      for (const a of assets) {
        await db.query(
          `INSERT INTO hunterx_pipeline_assets (id, run_id, hostname, url, asset_type, role, gate_state, http_status, source, discovered_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            `ast_${crypto.randomBytes(6).toString('hex')}`,
            pub.runId,
            a.hostname,
            a.url,
            a.assetType || 'Web Application',
            a.role || 'primary',
            a.status || 'Unknown',
            Number(a.httpStatus || 0),
            a.source || '',
            a.discoveredAt || pub.startedAt
          ]
        );
      }
    }
  } catch (err) {
    console.error('[HUNTER X Persist Error]', err.message);
  }
}

async function executeStageById(stageId, run, httpClient, options = {}) {
  const stageRec = run.stages.find((s) => s.id === stageId);
  if (!stageRec) throw new Error(`Unknown HUNTER X stage: ${stageId}`);

  stageRec.status = 'running';
  stageRec.startedAt = new Date().toISOString();
  stageRec.error = null;
  const t0 = Date.now();

  try {
    switch (stageId) {
      case 'discovery': {
        const out = await runStage1Discovery(run.scope, httpClient);
        run.outputs.discovery = out;
        run.primaryResponse = out.primaryResponse;
        stageRec.summary = `${out.assets.length} asset(s) discovered`;
        break;
      }
      case 'dns_validation': {
        const out = await runStage2DnsValidation(run.scope, run.outputs.discovery);
        run.outputs.dns_validation = out;
        stageRec.summary = `Resolved ${out.resolvedIps.join(', ')}`;
        break;
      }
      case 'tech_detection': {
        const out = runStage3TechDetection(run.scope, run.primaryResponse);
        run.outputs.tech_detection = out;
        stageRec.summary = `${out.technologies.length} tech/WAF signature(s)`;
        break;
      }
      case 'status_gate': {
        const primaryGate = classifyResponseStatusGate(run.primaryResponse);
        let soft404Baseline = { captured: false, reason: 'Skipped because primary gate halted probing.' };
        if (!primaryGate.shouldHaltProbing) {
          soft404Baseline = await captureSoft404Baseline(httpClient);
        } else if (httpClient.policy.haltOnRateLimitOrWaf) {
          httpClient.halt(primaryGate.rationale);
        }
        run.outputs.status_gate = {
          checkedAt: new Date().toISOString(),
          primaryGate,
          soft404Baseline
        };
        run.gateState = primaryGate.state;
        stageRec.summary = `${primaryGate.state} (HTTP ${primaryGate.httpStatus})${soft404Baseline.isSpaFallback ? ' • SPA Soft-404 baseline active' : ''}`;
        if (primaryGate.shouldHaltProbing) {
          stageRec.status = 'blocked';
          stageRec.durationMs = Date.now() - t0;
          stageRec.completedAt = new Date().toISOString();
          return;
        }
        break;
      }
      case 'surface_mapping': {
        const out = await runStage5SurfaceMapping(run.scope, httpClient, run.primaryResponse, run.outputs.status_gate);
        run.outputs.surface_mapping = out;
        stageRec.summary = `${out.endpoints.length} endpoint(s) mapped • ${out.blockedAssets.length} blocked/skipped`;
        break;
      }
      case 'security_checks': {
        const out = await runStage6SecurityChecks({
          scope: run.scope,
          httpClient,
          primaryResponse: run.primaryResponse,
          dnsOutput: run.outputs.dns_validation,
          techOutput: run.outputs.tech_detection,
          statusGateOutput: run.outputs.status_gate,
          surfaceOutput: run.outputs.surface_mapping
        });
        run.outputs.security_checks = out;
        stageRec.summary = `${out.modulesExecuted} modules • ${out.rawCandidates.length} candidate(s)`;
        break;
      }
      case 'verification': {
        const out = runStage7Verification(run.outputs.security_checks, run.outputs.status_gate);
        run.outputs.verification = out;
        run.grade = out.grade;
        run.score = out.score;
        stageRec.summary = `Confirmed: ${out.counts.confirmed} • Potential: ${out.counts.potential} • Info: ${out.counts.informational} • Inconclusive: ${out.counts.inconclusive} • FP: ${out.counts.falsePositive}`;
        break;
      }
      case 'ai_correlation': {
        const out = await runStage8AiCorrelation(run.outputs.verification, run.outputs.tech_detection, {
          enableAiNarrative: Boolean(options.enableAiNarrative)
        });
        run.outputs.ai_correlation = out;
        stageRec.summary = `${out.riskChains.length} risk chain(s) • ${out.duplicatesRemoved} deduped`;
        break;
      }
      case 'reporting': {
        const out = runStage9Reporting({
          scope: run.scope,
          httpStats: httpClient.getStats(),
          auditTrail: httpClient.getAuditLog(),
          discovery: run.outputs.discovery,
          dns: run.outputs.dns_validation,
          tech: run.outputs.tech_detection,
          statusGate: run.outputs.status_gate,
          surface: run.outputs.surface_mapping,
          security: run.outputs.security_checks,
          verification: run.outputs.verification,
          correlation: run.outputs.ai_correlation
        });
        run.outputs.reporting = out;
        stageRec.summary = `Report ready • ${httpClient.getAuditLog().length} audited event(s)`;
        break;
      }
      default:
        throw new Error(`Unhandled stage: ${stageId}`);
    }

    stageRec.status = 'completed';
    stageRec.durationMs = Date.now() - t0;
    stageRec.completedAt = new Date().toISOString();
  } catch (err) {
    stageRec.status = 'failed';
    stageRec.error = err.message || 'Stage execution failed';
    stageRec.durationMs = Date.now() - t0;
    stageRec.completedAt = new Date().toISOString();
    throw err;
  }
}

export async function runHunterXPipeline({
  url,
  authorized = false,
  policy = {},
  enableAiNarrative = false,
  allowLocalLabForTests = false
} = {}) {
  const strictHostOnly = policy.strictHostOnly !== false;
  const scope = validateAuthorizedScope({
    url,
    authorized,
    strictHostOnly,
    allowedSubdomains: policy.allowedSubdomains || [],
    allowLocalLabForTests
  });
  const mergedPolicy = {
    ...DEFAULT_RESOURCE_POLICY,
    maxRequests: Math.min(40, Math.max(6, Number(policy.maxRequests) || DEFAULT_RESOURCE_POLICY.maxRequests)),
    maxConcurrency: Math.min(4, Math.max(1, Number(policy.maxConcurrency) || DEFAULT_RESOURCE_POLICY.maxConcurrency)),
    minDelayMs: Math.min(1000, Math.max(0, policy.minDelayMs !== undefined ? Number(policy.minDelayMs) : DEFAULT_RESOURCE_POLICY.minDelayMs)),
    maxConsecutive5xx: Math.min(5, Math.max(1, Number(policy.maxConsecutive5xx) || DEFAULT_RESOURCE_POLICY.maxConsecutive5xx)),
    maxLatencyMs: Math.min(15000, Math.max(1000, Number(policy.maxLatencyMs) || DEFAULT_RESOURCE_POLICY.maxLatencyMs)),
    respectRobotsTxt: policy.respectRobotsTxt !== false,
    haltOnRateLimitOrWaf: policy.haltOnRateLimitOrWaf !== false,
    strictHostOnly,
    readOnlyEnforced: true
  };

  const httpClient = new ResourceManagedHttpClient(scope, mergedPolicy);
  const runId = `HX-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const run = {
    runId,
    targetUrl: scope.targetUrl,
    hostname: scope.hostname,
    scope,
    policy: mergedPolicy,
    enableAiNarrative: Boolean(enableAiNarrative),
    status: 'running',
    progress: 0,
    gateState: null,
    grade: null,
    score: null,
    startedAt: new Date().toISOString(),
    completedAt: null,
    primaryResponse: null,
    httpStats: httpClient.getStats(),
    auditTrail: [],
    stages: PIPELINE_STAGES.map((s) => ({
      ...s,
      status: 'pending',
      summary: '',
      error: null,
      startedAt: null,
      completedAt: null,
      durationMs: 0
    })),
    outputs: {}
  };

  try {
    for (let i = 0; i < PIPELINE_STAGES.length; i++) {
      const stage = PIPELINE_STAGES[i];
      await executeStageById(stage.id, run, httpClient, { enableAiNarrative });
      run.httpStats = httpClient.getStats();
      run.auditTrail = httpClient.getAuditLog();
      run.progress = Math.round(((i + 1) / PIPELINE_STAGES.length) * 100);
    }
    run.status = httpClient.circuitTripped
      ? 'halted_service_impact'
      : httpClient.halted && run.outputs.status_gate?.primaryGate?.shouldHaltProbing
        ? 'halted_by_gate'
        : 'completed';
    run.completedAt = new Date().toISOString();
  } catch (err) {
    run.status = 'failed';
    run.error = err.message;
    run.auditTrail = httpClient.getAuditLog();
    run.completedAt = new Date().toISOString();
    await persistRun(run);
    throw err;
  }

  await persistRun(run);
  return sanitizeRunForPublic(run);
}

export async function rerunHunterXStage(runId, stageId, { cascadeDownstream = true } = {}) {
  const existing = memRuns.get(runId);
  if (!existing) {
    const err = new Error(`HUNTER X run '${runId}' is not active in memory for stage re-execution. Start a fresh run or check runId.`);
    err.statusCode = 404;
    throw err;
  }
  const startIndex = PIPELINE_STAGES.findIndex((s) => s.id === stageId);
  if (startIndex === -1) {
    const err = new Error(`Unknown stage '${stageId}'. Valid stages: ${PIPELINE_STAGES.map((s) => s.id).join(', ')}`);
    err.statusCode = 400;
    throw err;
  }

  const httpClient = new ResourceManagedHttpClient(existing.scope, existing.policy);
  if (existing.outputs.surface_mapping?.robotsTxt?.found) {
    httpClient.setRobotsPolicy(existing.outputs.surface_mapping.robotsTxt);
  }

  const stagesToRun = cascadeDownstream ? PIPELINE_STAGES.slice(startIndex) : [PIPELINE_STAGES[startIndex]];
  existing.status = 'running';

  for (const s of stagesToRun) {
    await executeStageById(s.id, existing, httpClient, { enableAiNarrative: existing.enableAiNarrative });
    existing.httpStats = httpClient.getStats();
  }

  existing.status = 'completed';
  existing.progress = 100;
  existing.completedAt = new Date().toISOString();
  await persistRun(existing);
  return sanitizeRunForPublic(existing);
}

export async function getHunterXRun(runId) {
  if (memRuns.has(runId)) {
    return sanitizeRunForPublic(memRuns.get(runId));
  }
  const db = await ensureHunterXSchema();
  if (!db) return null;
  try {
    const { rows } = await db.query(
      `SELECT report_json, markdown_report FROM hunterx_pipeline_runs WHERE run_id = $1`,
      [runId]
    );
    if (!rows.length) return null;
    const data = rows[0].report_json || {};
    if (data.report && rows[0].markdown_report) {
      data.report.markdownReport = rows[0].markdown_report;
    }
    return data;
  } catch {
    return null;
  }
}

export async function listHunterXRuns(limit = 15) {
  const lim = Math.min(40, Math.max(1, Number(limit) || 15));
  const db = await ensureHunterXSchema();
  if (db) {
    try {
      const { rows } = await db.query(
        `SELECT run_id, target_url, hostname, status, gate_state, grade, score, progress, started_at, completed_at
         FROM hunterx_pipeline_runs
         ORDER BY started_at DESC
         LIMIT $1`,
        [lim]
      );
      return rows.map((r) => ({
        runId: r.run_id,
        targetUrl: r.target_url,
        hostname: r.hostname,
        status: r.status,
        gateState: r.gate_state,
        grade: r.grade,
        score: r.score,
        progress: Number(r.progress || 0),
        startedAt: r.started_at instanceof Date ? r.started_at.toISOString() : String(r.started_at),
        completedAt: r.completed_at instanceof Date ? r.completed_at.toISOString() : r.completed_at
      }));
    } catch {
      // fall through to memory
    }
  }
  return [...memRuns.values()]
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
    .slice(0, lim)
    .map((r) => ({
      runId: r.runId,
      targetUrl: r.targetUrl,
      hostname: r.hostname,
      status: r.status,
      gateState: r.gateState,
      grade: r.grade,
      score: r.score,
      progress: r.progress,
      startedAt: r.startedAt,
      completedAt: r.completedAt
    }));
}

export function resetHunterXStoreForTests() {
  memRuns.clear();
}
