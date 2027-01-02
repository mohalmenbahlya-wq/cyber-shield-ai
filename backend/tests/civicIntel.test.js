import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import civicIntelRouter from '../src/routes/civicIntelRoutes.js';
import {
  AGENT_STATES,
  INTEL_STATUSES,
  deduplicateAndClusterItems,
  evaluateSourceReliability,
  classifyClusterVerification,
  validateProvenanceAntiHallucination,
  updateVaultRecordStatus,
  resetCivicVaultForTests
} from '../src/services/civicIntel/evidenceAndVerification.js';
import {
  AGENT_DEFINITIONS,
  executeAgentById,
  runFullOrchestrationCycle,
  getAllAgentsStatus,
  resetOrchestratorForTests
} from '../src/services/civicIntel/orchestrator.js';
import { authenticateAdminAccessCode, resetLoginAttemptsForTests } from '../src/services/auth.js';

function createMockFetch({ failReliefWeb = false, failUsgs = false } = {}) {
  return async (urlInput) => {
    const u = String(urlInput);

    if (u.includes('api.reliefweb.int')) {
      if (failReliefWeb) return new Response('Service Unavailable', { status: 503 });
      return new Response(
        JSON.stringify({
          data: [
            {
              id: '410001',
              fields: {
                title: 'Iraq Flood Preparedness Situation Report #1',
                url: 'https://reliefweb.int/report/iraq/flood-preparedness-1',
                date: { created: '2027-01-01T10:00:00Z' }
              }
            },
            {
              id: '410002',
              fields: {
                title: 'Iraq Northern Governorates Heavy Rain Advisory',
                url: 'https://reliefweb.int/report/iraq/northern-rain-advisory',
                date: { created: '2027-01-01T11:00:00Z' }
              }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (u.includes('earthquake.usgs.gov')) {
      if (failUsgs) throw new Error('Network timeout');
      return new Response(
        JSON.stringify({
          features: [
            {
              id: 'us7000test1',
              properties: {
                mag: 4.6,
                place: '32 km E of Halabja, Iraq',
                time: Date.parse('2027-01-02T08:30:00Z'),
                url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000test1/executive',
                status: 'reviewed'
              },
              geometry: { coordinates: [46.1, 35.2, 10.4] }
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (u.includes('cisa.gov')) {
      return new Response(
        JSON.stringify({
          catalogVersion: '2027.01.02',
          vulnerabilities: [
            {
              cveID: 'CVE-2027-0001',
              vendorProject: 'ExampleNet',
              product: 'CoreRouter OS',
              vulnerabilityName: 'Critical Remote Auth Bypass',
              dateAdded: '2027-01-02',
              shortDescription: 'Actively exploited in telecom infrastructure.',
              requiredAction: 'Apply vendor security patch immediately.'
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (u.includes('gnews.io')) {
      return new Response(
        JSON.stringify({
          articles: [
            {
              title: 'Baghdad Power Grid Maintenance Notice',
              url: 'https://independent-news-a.org/baghdad-grid',
              publishedAt: '2027-01-02T09:00:00Z',
              source: { name: 'Independent News A' },
              description: 'Scheduled power substation maintenance reported in eastern Baghdad.'
            }
          ]
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('Not Found', { status: 404 });
  };
}

test('Operational Transparency: All 12 agents start honestly in IDLE (never fake ACTIVE)', () => {
  resetOrchestratorForTests();
  const agents = getAllAgentsStatus();
  assert.equal(agents.length, 12);
  assert.equal(AGENT_DEFINITIONS.length, 12);
  for (const ag of agents) {
    assert.equal(ag.status, AGENT_STATES.IDLE);
    assert.equal(ag.lastRunAt, null);
  }
});

test('Agents 1-4 Independent Tests: ACTIVE on success, SOURCE UNAVAILABLE on failure, WAITING FOR API when key missing', async () => {
  resetOrchestratorForTests();
  const savedGnews = process.env.GNEWS_API_KEY;
  const savedNews = process.env.NEWS_API_KEY;
  delete process.env.GNEWS_API_KEY;
  delete process.env.NEWS_API_KEY;

  try {
    const okFetch = createMockFetch();
    const failFetch = createMockFetch({ failReliefWeb: true, failUsgs: true });

    // Agent 1 failure -> SOURCE UNAVAILABLE
    const a1Fail = await executeAgentById('agent-01-official-feeds', { fetchImpl: failFetch, bypassCache: true });
    assert.equal(a1Fail.status, AGENT_STATES.SOURCE_UNAVAILABLE);

    // Agent 1 success -> ACTIVE
    const a1Ok = await executeAgentById('agent-01-official-feeds', { fetchImpl: okFetch, bypassCache: true });
    assert.equal(a1Ok.status, AGENT_STATES.ACTIVE);
    assert.equal(a1Ok.items.length, 2);

    // Agent 2 failure -> SOURCE UNAVAILABLE; success -> ACTIVE
    const a2Fail = await executeAgentById('agent-02-seismic-weather', { fetchImpl: failFetch, bypassCache: true });
    assert.equal(a2Fail.status, AGENT_STATES.SOURCE_UNAVAILABLE);
    const a2Ok = await executeAgentById('agent-02-seismic-weather', { fetchImpl: okFetch, bypassCache: true });
    assert.equal(a2Ok.status, AGENT_STATES.ACTIVE);
    assert.equal(a2Ok.seismicEventsCount, 1);

    // Agent 3 success -> ACTIVE
    const a3Ok = await executeAgentById('agent-03-cyber-advisories', { fetchImpl: okFetch, bypassCache: true });
    assert.equal(a3Ok.status, AGENT_STATES.ACTIVE);
    assert.equal(a3Ok.items.length, 1);

    // Agent 4 without API key -> WAITING FOR API (never ACTIVE!)
    const a4Wait = await executeAgentById('agent-04-news-wire', { fetchImpl: okFetch, bypassCache: true });
    assert.equal(a4Wait.status, AGENT_STATES.WAITING_FOR_API);

    // Agent 4 with API key -> ACTIVE
    process.env.GNEWS_API_KEY = 'test-gnews-key';
    const a4Ok = await executeAgentById('agent-04-news-wire', { fetchImpl: okFetch, bypassCache: true });
    assert.equal(a4Ok.status, AGENT_STATES.ACTIVE);
    assert.equal(a4Ok.items.length, 1);
  } finally {
    if (savedGnews !== undefined) process.env.GNEWS_API_KEY = savedGnews; else delete process.env.GNEWS_API_KEY;
    if (savedNews !== undefined) process.env.NEWS_API_KEY = savedNews; else delete process.env.NEWS_API_KEY;
  }
});

test('Agents 5-8: Syndicated copies NEVER count as independent confirmation; Anti-Hallucination enforces UNVERIFIED', async () => {
  resetOrchestratorForTests();
  const now = new Date().toISOString();

  // 3 syndicated copies of the EXACT same Reuters report across 3 websites
  const syndicatedItems = [
    {
      title: 'Dust storm disrupts flights at Basra airport (Reuters)',
      originalUrl: 'https://outlet-one.com/basra-dust',
      sourceName: 'Outlet One',
      publishedAt: now,
      retrievedAt: now,
      extractedEvidence: 'Via Reuters: Dust storm disrupts commercial flights at Basra international airport.'
    },
    {
      title: 'Dust storm disrupts flights at Basra airport - Reuters',
      originalUrl: 'https://outlet-two.net/news/basra-dust-storm',
      sourceName: 'Outlet Two',
      publishedAt: now,
      retrievedAt: now,
      extractedEvidence: 'Via Reuters: Dust storm disrupts commercial flights at Basra international airport.'
    },
    {
      title: 'Basra airport flights disrupted by dust storm (Reuters)',
      originalUrl: 'https://outlet-three.org/basra-dust',
      sourceName: 'Outlet Three',
      publishedAt: now,
      retrievedAt: now,
      extractedEvidence: 'Reported by Reuters: Dust storm disrupts commercial flights at Basra international airport.'
    }
  ];

  const clusters = deduplicateAndClusterItems(syndicatedItems);
  assert.equal(clusters.length, 1);
  assert.equal(clusters[0].independentOriginCount, 1, 'Syndicated copies must collapse into 1 origin!');
  assert.equal(clusters[0].syndicatedCopiesCount, 2);

  const verSyn = classifyClusterVerification(clusters[0]);
  assert.notEqual(verSyn.status, INTEL_STATUSES.MULTI_SOURCE_VERIFIED, 'Syndicated copies must NEVER be MULTI-SOURCE VERIFIED!');
  assert.equal(verSyn.status, INTEL_STATUSES.DEVELOPING);

  // 2 genuinely independent non-syndicated reports -> MULTI-SOURCE VERIFIED
  const independentItems = [
    {
      title: 'Water pipeline repair causes pressure drop in Karbala district',
      originalUrl: 'https://local-journal-a.org/karbala-water-repair',
      sourceName: 'Local Journal A',
      publishedAt: now,
      retrievedAt: now,
      extractedEvidence: 'Field reporter confirmed municipal crews repairing main water pipeline in Karbala district.'
    },
    {
      title: 'Karbala district experiences water pressure drop during pipeline repair',
      originalUrl: 'https://regional-monitor-b.net/karbala-water',
      sourceName: 'Regional Monitor B',
      publishedAt: now,
      retrievedAt: now,
      extractedEvidence: 'Independent municipal notice confirms water pipeline repair and temporary pressure drop in Karbala district.'
    }
  ];
  const indClusters = deduplicateAndClusterItems(independentItems);
  assert.equal(indClusters.length, 1);
  assert.equal(indClusters[0].independentOriginCount, 2);
  const verInd = classifyClusterVerification(indClusters[0]);
  assert.equal(verInd.status, INTEL_STATUSES.MULTI_SOURCE_VERIFIED);

  // 5-Factor Source Reliability Check
  const rel = evaluateSourceReliability(independentItems[0]);
  assert.ok(rel.factors.authenticity > 0);
  assert.ok(rel.factors.historicalAccuracy > 0);
  assert.ok(rel.factors.independence > 0);
  assert.ok(rel.factors.transparency > 0);
  assert.ok(rel.factors.directEvidence > 0);

  // Anti-Hallucination Guard rejects fabricated record lacking URL & evidence -> UNVERIFIED
  const badGuard = validateProvenanceAntiHallucination({
    status: INTEL_STATUSES.OFFICIALLY_CONFIRMED,
    originalUrl: 'not-a-valid-url',
    retrievedAt: '',
    extractedEvidence: 'short',
    sourceMetadata: {}
  });
  assert.equal(badGuard.passed, false);
  assert.equal(badGuard.enforcedStatus, INTEL_STATUSES.UNVERIFIED);
});

test('Full 12-Agent Orchestration Workflow, Evidence Vault Change History, Early Warnings & Route Security', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevAdmin = process.env.ADMIN_ACCESS_CODE;
  const prevGnews = process.env.GNEWS_API_KEY;
  delete process.env.DATABASE_URL;
  delete process.env.GNEWS_API_KEY;
  process.env.ADMIN_ACCESS_CODE = 'CivicAdmin!2027';
  resetCivicVaultForTests();
  resetOrchestratorForTests();
  resetLoginAttemptsForTests();

  const okFetch = createMockFetch();
  const cycle = await runFullOrchestrationCycle({ fetchImpl: okFetch, bypassCache: true, actor: 'test-runner' });

  try {
    assert.equal(cycle.agents.length, 12);
    // 11 agents ACTIVE, Agent 4 honestly WAITING FOR API (no GNEWS_API_KEY)
    assert.equal(cycle.watchdog.active, 11);
    assert.equal(cycle.watchdog.waitingForApi, 1);
    assert.ok(cycle.archivedCount >= 4);
    assert.ok(cycle.warnings.length >= 2);

    // Every Early Warning MUST have all 5 required explanation fields
    for (const w of cycle.warnings) {
      assert.ok(w.whatWasDetected && w.whatWasDetected.length > 10);
      assert.ok(Array.isArray(w.supportingSources) && w.supportingSources.length >= 1);
      assert.ok(w.whyItMatters && w.whyItMatters.length > 10);
      assert.ok(w.whatRemainsUncertain && w.whatRemainsUncertain.length > 10);
      assert.ok(w.lastCheckedAt && !Number.isNaN(Date.parse(w.lastCheckedAt)));
    }

    // Verify HTTP API access controls + Evidence Vault revision tracking
    const app = express();
    app.use(express.json());
    app.use('/api/civic-intel', civicIntelRouter);
    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${server.address().port}/api/civic-intel`;

    try {
      // Public overview works read-only
      const ov = await (await fetch(`${base}/overview`)).json();
      assert.equal(ov.ok, true);
      assert.equal(ov.agents.length, 12);
      assert.ok(ov.records.length >= 4);

      // Unauthenticated POST /run MUST be rejected (401)
      const unauth = await fetch(`${base}/run`, { method: 'POST' });
      assert.equal(unauth.status, 401);

      // Admin can mark a record FALSE / CORRECTED and Evidence Vault logs complete change history
      const adminAuth = authenticateAdminAccessCode({ accessCode: 'CivicAdmin!2027', clientIp: '127.0.0.1' });
      const targetId = ov.records[0].id;
      const corrected = await updateVaultRecordStatus(targetId, {
        status: INTEL_STATUSES.FALSE_CORRECTED,
        reason: 'Superseded by updated official bulletin',
        actor: adminAuth.user.username,
        ipAddress: '127.0.0.1'
      });
      assert.equal(corrected.status, INTEL_STATUSES.FALSE_CORRECTED);
      assert.ok(corrected.changeHistory.length >= 2);
      assert.equal(corrected.changeHistory[0].newValue, INTEL_STATUSES.FALSE_CORRECTED);
    } finally {
      server.close();
    }
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevAdmin !== undefined) process.env.ADMIN_ACCESS_CODE = prevAdmin; else delete process.env.ADMIN_ACCESS_CODE;
    if (prevGnews !== undefined) process.env.GNEWS_API_KEY = prevGnews;
  }
});
