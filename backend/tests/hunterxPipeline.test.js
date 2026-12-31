import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  validateAuthorizedScope,
  isUrlInAuthorizedScope,
  parseRobotsTxt,
  isPathAllowedByRobots,
  ResourceManagedHttpClient,
  redactSensitiveEvidence
} from '../src/services/hunterx/scopeAndHttp.js';
import {
  ASSET_STATES,
  classifyResponseStatusGate,
  hashBodyNormalized
} from '../src/services/hunterx/statusGate.js';
import { runStage3TechDetection } from '../src/services/hunterx/discoveryAndSurface.js';
import { CLASSIFICATIONS, runStage7Verification, runStage8AiCorrelation } from '../src/services/hunterx/verificationAndCorrelation.js';
import {
  PIPELINE_STAGES,
  runHunterXPipeline,
  rerunHunterXStage,
  getHunterXRun,
  listHunterXRuns,
  resetHunterXStoreForTests
} from '../src/services/hunterx/pipelineOrchestrator.js';

function createLocalJuiceShopLabServer() {
  const spaShellHtml = `<!doctype html>
<html lang="en">
<head><title>OWASP Juice Shop</title></head>
<body>
  <app-root ng-version="17.1.0"></app-root>
  <a href="/redirect?to=/shop">Redirect Link</a>
  <form action="/login" method="POST"><input name="email" /><input type="password" name="password" /></form>
  <script>document.getElementById('x').innerHTML = '';</script>
</body>
</html>`;

  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    // Intentional Juice Shop style insecure defaults on root & API
    res.setHeader('X-Powered-By', 'Express');
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (pathname === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('User-agent: *\nDisallow: /private-secret\nDisallow: /backup.zip\n');
    }
    if (pathname === '/.well-known/security.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('Contact: mailto:security@owasp-juice.shop\n');
    }
    if (pathname === '/api-docs') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<html><title>Swagger UI</title><body>swagger-ui openapi 3.0</body></html>');
    }
    if (pathname === '/swagger.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ openapi: '3.0.0', info: { title: 'OWASP Juice Shop API' }, paths: { '/rest/user/login': {} } }));
    }
    if (pathname === '/rest/admin/application-version') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ version: '17.1.1' }));
    }
    if (pathname === '/ftp') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<html><body><h1>Index of /ftp</h1><ul><li>acquisitions.md</li></ul></body></html>');
    }
    if (pathname === '/api') {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'SQLITE_ERROR: near syntax error in query' }));
    }
    if (pathname === '/rest/user/login' && req.method === 'OPTIONS') {
      res.writeHead(204, { Allow: 'POST, OPTIONS' });
      return res.end();
    }
    if (pathname === '/.env') {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      return res.end('Forbidden');
    }
    if (pathname === '/backup.zip') {
      // Should NEVER be requested because robots.txt disallows /backup.zip!
      res.writeHead(200, { 'Content-Type': 'application/zip' });
      return res.end('SHOULD_BE_SKIPPED_BY_ROBOTS');
    }
    if (pathname === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': 'sessionId=demo123; Path=/'
      });
      return res.end(spaShellHtml);
    }

    // Angular SPA fallback (returns HTTP 200 index.html for /admin and any unknown route -> Soft-404!)
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(spaShellHtml);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function createWafCaptchaServer() {
  const server = http.createServer((_req, res) => {
    res.writeHead(403, { 'Content-Type': 'text/html', Server: 'cloudflare', 'CF-Ray': 'abc123-BGW' });
    res.end('<html><title>Just a moment...</title><body>cf-turnstile verify you are human</body></html>');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

test('Stage 0 & 9: Scope guard enforces written authorization, SSRF block, PaaS isolation, and robots.txt RFC 9309 rules', () => {
  assert.throws(() => validateAuthorizedScope({ url: 'https://example.org', authorized: false }), /authorization/i);
  assert.throws(() => validateAuthorizedScope({ url: 'http://127.0.0.1:3000', authorized: true, allowLocalLabForTests: false }), /HTTPS/i);

  const paasScope = validateAuthorizedScope({ url: 'https://my-app.onrender.com', authorized: true });
  assert.equal(isUrlInAuthorizedScope('https://my-app.onrender.com/api', paasScope), true);
  assert.equal(isUrlInAuthorizedScope('https://other-tenant.onrender.com/', paasScope), false);
  assert.equal(isUrlInAuthorizedScope('https://evil.example/', paasScope), false);

  const robots = parseRobotsTxt('User-agent: *\nDisallow: /admin\nAllow: /admin/public\nDisallow: /backup.zip\n');
  assert.equal(isPathAllowedByRobots('/admin/panel', robots), false);
  assert.equal(isPathAllowedByRobots('/admin/public/info', robots), true);
  assert.equal(isPathAllowedByRobots('/backup.zip', robots), false);
  assert.equal(isPathAllowedByRobots('/api-docs', robots), true);
});

test('Stage 4: Intelligent Status & WAF Gate classifies 200, 301, 401, 403, 404, 429, 5xx, CAPTCHA, and SPA Soft-404 accurately', () => {
  const g200 = classifyResponseStatusGate({ ok: true, status: 200, headers: {}, body: 'hello', contentType: 'text/plain' });
  assert.equal(g200.state, ASSET_STATES.ACCESSIBLE);

  const g301 = classifyResponseStatusGate({ ok: true, status: 301, headers: { location: 'https://example.org/' }, body: '', contentType: '' });
  assert.equal(g301.state, ASSET_STATES.ACCESSIBLE);
  assert.equal(g301.redirectLocation, 'https://example.org/');

  const g401 = classifyResponseStatusGate({ ok: true, status: 401, headers: {}, body: 'Unauthorized', contentType: 'text/plain' });
  assert.equal(g401.state, ASSET_STATES.RESTRICTED);
  assert.equal(g401.allowConfirmedFindings, false);

  const g403Plain = classifyResponseStatusGate({ ok: true, status: 403, headers: {}, body: 'Forbidden', contentType: 'text/plain' });
  assert.equal(g403Plain.state, ASSET_STATES.RESTRICTED);
  assert.equal(g403Plain.allowConfirmedFindings, false);

  const g429 = classifyResponseStatusGate({ ok: true, status: 429, headers: { 'retry-after': '60' }, body: 'Too many requests', contentType: 'text/plain' });
  assert.equal(g429.state, ASSET_STATES.RATE_LIMITED);
  assert.equal(g429.shouldHaltProbing, true);
  assert.equal(g429.allowConfirmedFindings, false);

  const g500 = classifyResponseStatusGate({ ok: true, status: 502, headers: {}, body: 'Bad Gateway', contentType: 'text/html' });
  assert.equal(g500.state, ASSET_STATES.REQUIRES_MANUAL_REVIEW);
  assert.equal(g500.allowConfirmedFindings, false);

  const gCaptcha = classifyResponseStatusGate({
    ok: true,
    status: 403,
    headers: { 'cf-ray': '123', server: 'cloudflare' },
    body: '<html>Just a moment... cf-turnstile</html>',
    contentType: 'text/html'
  });
  assert.equal(gCaptcha.state, ASSET_STATES.PROTECTED);
  assert.equal(gCaptcha.shouldHaltProbing, true);
  assert.equal(gCaptcha.allowConfirmedFindings, false);

  const spaHtml = '<html><body><app-root></app-root></body></html>';
  const baseline = { captured: true, status: 200, contentType: 'text/html', bodyLength: spaHtml.length, bodyHash: hashBodyNormalized(spaHtml), isSpaFallback: true };
  const gSoft404 = classifyResponseStatusGate({ ok: true, status: 200, headers: {}, body: spaHtml, contentType: 'text/html' }, baseline);
  assert.equal(gSoft404.soft404, true);
  assert.equal(gSoft404.state, ASSET_STATES.REQUIRES_MANUAL_REVIEW);
  assert.equal(gSoft404.allowConfirmedFindings, false);
});

test('Stage 3, 7 & 8: Tech detection, Verification Soft-404 filtering, and AI Correlation deduplication & risk chains work independently', async () => {
  const scope = validateAuthorizedScope({ url: 'https://demo.example.org', authorized: true });
  const tech = runStage3TechDetection(scope, {
    headers: { server: 'nginx', 'x-powered-by': 'Express', 'cf-ray': 'abc' },
    body: '<html><title>OWASP Juice Shop</title><app-root ng-version="17.0.0"></app-root></html>'
  });
  assert.ok(tech.technologies.some((t) => t.name === 'Express'));
  assert.ok(tech.technologies.some((t) => t.name === 'Angular'));
  assert.equal(tech.wafDetected, true);

  const verified = runStage7Verification(
    {
      rawCandidates: [
        {
          id: 'hx-missing-csp',
          moduleId: 'csp_analysis',
          title: { en: 'Missing CSP', ar: 'غياب CSP' },
          severity: 'Medium',
          suggestedClassification: CLASSIFICATIONS.CONFIRMED,
          url: 'https://demo.example.org/',
          evidence: 'Content-Security-Policy header absent',
          evidenceSource: 'HTTP Headers',
          detectionReason: 'Primary response lacks Content-Security-Policy header.',
          requestEvidence: { method: 'GET', url: 'https://demo.example.org/', headers: {} },
          responseEvidence: { status: 200, headers: {} },
          safeVerification: 'curl -sI https://demo.example.org/ | grep -i content-security-policy',
          collectedAt: '2026-12-31T00:00:00Z',
          cweId: 'CWE-693',
          owaspId: 'A05:2021',
          cvssScore: 5.4
        },
        {
          id: 'hx-cookie-sensitive-flags-incomplete',
          moduleId: 'cookie_security',
          title: { en: 'Insecure Cookies', ar: 'كوكيز غير محصنة' },
          severity: 'Medium',
          suggestedClassification: CLASSIFICATIONS.CONFIRMED,
          url: 'https://demo.example.org/',
          evidence: 'Set-Cookie missing HttpOnly',
          evidenceSource: 'HTTP Headers',
          detectionReason: 'Session cookie lacks HttpOnly attribute.',
          requestEvidence: { method: 'GET', url: 'https://demo.example.org/', headers: {} },
          responseEvidence: { status: 200, headers: {} },
          safeVerification: 'curl -sI https://demo.example.org/ | grep -i set-cookie',
          collectedAt: '2026-12-31T00:00:00Z',
          cweId: 'CWE-614',
          owaspId: 'A07:2021',
          cvssScore: 5.4
        },
        {
          id: 'hx-authz-soft404-admin',
          moduleId: 'authz_checks',
          title: { en: 'SPA Soft-404 on /admin', ar: 'Soft-404 على /admin' },
          severity: 'Medium',
          suggestedClassification: 'False Positive',
          soft404Candidate: true,
          url: 'https://demo.example.org/admin',
          evidence: 'Matched SPA Soft-404 baseline',
          evidenceSource: 'Status Gate',
          collectedAt: '2026-12-31T00:00:00Z',
          cweId: 'N/A',
          owaspId: 'A01:2021',
          cvssScore: 0
        }
      ]
    },
    { primaryGate: { state: ASSET_STATES.ACCESSIBLE, shouldHaltProbing: false, allowConfirmedFindings: true } }
  );

  assert.equal(verified.counts.confirmed, 2);
  assert.equal(verified.counts.falsePositive, 1);
  assert.equal(verified.falsePositives[0].classification, CLASSIFICATIONS.FALSE_POSITIVE);

  const corr = await runStage8AiCorrelation(verified, tech, { enableAiNarrative: false });
  assert.ok(corr.riskChains.some((c) => c.id === 'chain-client-session-defense'));
});

test('Full 9-Stage HUNTER X Pipeline end-to-end against Local OWASP Juice Shop Lab Server + Independent Stage Re-Run', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  resetHunterXStoreForTests();

  const { server, url } = await createLocalJuiceShopLabServer();
  try {
    const run = await runHunterXPipeline({
      url,
      authorized: true,
      policy: { minDelayMs: 5, respectRobotsTxt: true, maxRequests: 30 },
      enableAiNarrative: false,
      allowLocalLabForTests: true
    });

    assert.equal(run.status, 'completed');
    assert.equal(run.progress, 100);
    assert.equal(run.stages.length, PIPELINE_STAGES.length);
    assert.ok(run.stages.every((s) => s.status === 'completed'));

    // Tech stack detected OWASP Juice Shop + Angular + Express
    assert.ok(run.tech.technologies.some((t) => t.name === 'OWASP Juice Shop'));
    assert.ok(run.tech.technologies.some((t) => t.name === 'Angular'));
    assert.ok(run.tech.technologies.some((t) => t.name === 'Express'));

    // Soft-404 baseline detected Angular SPA fallback
    assert.equal(run.statusGate.soft404Baseline.isSpaFallback, true);

    // robots.txt respected: /backup.zip MUST be skipped!
    assert.ok(run.httpStats.skippedByRobots.includes('/backup.zip'));
    assert.ok(run.surface.blockedAssets.some((b) => b.url.endsWith('/backup.zip')));

    // Verification accurately separated 5-tier classifications:
    assert.ok(run.verification.confirmed.some((f) => f.id === 'hx-missing-csp'));
    assert.ok(run.verification.confirmed.some((f) => f.id === 'hx-cookie-sensitive-flags-incomplete'));
    assert.ok(run.verification.confirmed.some((f) => f.id === 'hx-public-directory-listing-ftp'));
    assert.ok(run.verification.confirmed.some((f) => f.id.includes('hx-public-openapi')));
    assert.ok(run.verification.potential.some((f) => f.id.includes('hx-db-error-disclosure')));
    assert.ok(run.verification.potential.some((f) => f.id.includes('hx-authz-unauth-admin-json')));
    assert.ok(run.verification.potential.some((f) => f.id === 'hx-xss-passive-indicators'));
    // Soft-404 HEAD /admin MUST now be caught and filtered as False Positive!
    assert.ok(run.verification.falsePositives.some((f) => f.id.includes('hx-authz-soft404')));

    // Every single verified/potential/manual item MUST carry evidence + source + UTC timestamp + audit trail recorded
    assert.ok(Array.isArray(run.auditTrail) && run.auditTrail.length >= 5);
    assert.equal(run.httpStats.readOnlyEnforced, true);
    assert.equal(run.httpStats.strictHostOnly, true);
    for (const item of run.verification.allItems) {
      assert.ok(item.evidence && item.evidence.length > 5);
      assert.ok(item.evidenceSource);
      assert.ok(item.collectedAt);
    }

    // AI Correlation produced real risk chains
    assert.ok(run.correlation.riskChains.length >= 2);

    // 11-Section Automated Report + Audit Trail generated
    assert.match(run.report.markdownReport, /Executive Summary/);
    assert.match(run.report.markdownReport, /Asset Inventory/);
    assert.match(run.report.markdownReport, /Limitations, Safety Guardrails & Blocked Assets/);
    assert.match(run.report.markdownReport, /Per-Request Audit Trail/);

    // Persistence & Stage Re-Run work cleanly!
    const loaded = await getHunterXRun(run.runId);
    assert.equal(loaded.runId, run.runId);
    const list = await listHunterXRuns(10);
    assert.ok(list.some((r) => r.runId === run.runId));

    const rerun = await rerunHunterXStage(run.runId, 'verification', { cascadeDownstream: true });
    assert.equal(rerun.status, 'completed');
    assert.equal(rerun.stages.find((s) => s.id === 'reporting').status, 'completed');
  } finally {
    server.close();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('WAF / CAPTCHA Gate halts probing cleanly and NEVER issues Confirmed findings when blocked', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  resetHunterXStoreForTests();

  const { server, url } = await createWafCaptchaServer();
  try {
    const run = await runHunterXPipeline({
      url,
      authorized: true,
      policy: { minDelayMs: 5, haltOnRateLimitOrWaf: true },
      allowLocalLabForTests: true
    });

    assert.equal(run.gateState, ASSET_STATES.PROTECTED);
    assert.equal(run.status, 'halted_by_gate');
    assert.equal(run.stages.find((s) => s.id === 'status_gate').status, 'blocked');
    assert.equal(run.verification.counts.confirmed, 0);
    assert.equal(run.grade, 'N/A');
    assert.ok(run.surface.blockedAssets.length >= 1);
  } finally {
    server.close();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('6 Safety Guardrails: Read-only blocks POST/DELETE, exact-host scope lock blocks sibling subdomains, PII redactor masks secrets, Circuit Breaker trips on 5xx, and non-reproducible Confirmed is downgraded', async () => {
  // 1. Strict Exact-Host Scope Lock (e.g., cybersec.esys.uomus.edu.iq ONLY — never expands to uomus.edu.iq or siblings!)
  const exactScope = validateAuthorizedScope({
    url: 'https://cybersec.esys.uomus.edu.iq/',
    authorized: true,
    strictHostOnly: true
  });
  assert.equal(isUrlInAuthorizedScope('https://cybersec.esys.uomus.edu.iq/login', exactScope), true);
  assert.equal(isUrlInAuthorizedScope('https://esys.uomus.edu.iq/', exactScope), false);
  assert.equal(isUrlInAuthorizedScope('https://uomus.edu.iq/', exactScope), false);
  assert.equal(isUrlInAuthorizedScope('https://portal.uomus.edu.iq/', exactScope), false);

  // 2. Read-only guard blocks POST/PUT/DELETE & logs to immutable audit trail
  const labServer = http.createServer((_req, res) => {
    res.writeHead(503, { 'Content-Type': 'text/plain' });
    res.end('Service Unavailable');
  });
  await new Promise((r) => labServer.listen(0, '127.0.0.1', r));
  try {
    const port = labServer.address().port;
    const labScope = validateAuthorizedScope({
      url: `http://127.0.0.1:${port}/`,
      authorized: true,
      allowLocalLabForTests: true
    });
    const client = new ResourceManagedHttpClient(labScope, { minDelayMs: 0, maxConsecutive5xx: 2 });

    const blockedPost = await client.request('/api/users', { method: 'POST' });
    assert.equal(blockedPost.skipped, true);
    assert.equal(blockedPost.reason, 'write_method_blocked');
    const blockedDel = await client.request('/api/users/1', { method: 'DELETE' });
    assert.equal(blockedDel.reason, 'write_method_blocked');
    assert.equal(client.getStats().blockedWriteAttempts, 2);

    // 3. Service-Impact Circuit Breaker trips after 2 consecutive 503 responses
    await client.request('/a', { method: 'GET' });
    assert.equal(client.circuitTripped, false);
    await client.request('/b', { method: 'GET' });
    assert.equal(client.circuitTripped, true);
    assert.equal(client.halted, true);

    const afterTrip = await client.request('/c', { method: 'GET' });
    assert.equal(afterTrip.skipped, true);
    assert.equal(afterTrip.reason, 'halted');
    assert.equal(client.getAuditLog().length, 5);
  } finally {
    labServer.close();
  }

  // 4. Secret / PII Redactor masks JWTs, Bearer tokens, passwords & cookie values
  const redacted = redactSensitiveEvidence(
    'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc12345 | password=MySecret123 | Set-Cookie: session=tok999; HttpOnly'
  );
  assert.doesNotMatch(redacted, /MySecret123/);
  assert.doesNotMatch(redacted, /tok999/);
  assert.match(redacted, /\[REDACTED/);

  // 5. Reproducible-Evidence Gate downgrades Confirmed without safeVerification -> Potential Vulnerability
  const v = runStage7Verification(
    {
      rawCandidates: [
        {
          id: 'hx-unreproducible-claim',
          moduleId: 'http_headers',
          title: { en: 'Unverified Claim', ar: 'ادعاء بدون خطوة تحقق' },
          severity: 'High',
          suggestedClassification: CLASSIFICATIONS.CONFIRMED,
          url: 'https://cybersec.esys.uomus.edu.iq/',
          evidence: 'Some observation without reproduction steps',
          evidenceSource: 'Test',
          detectionReason: 'Observation without reproduction step.',
          requestEvidence: { method: 'GET', url: 'https://cybersec.esys.uomus.edu.iq/', headers: {} },
          responseEvidence: { status: 200, headers: {} },
          safeVerification: '',
          collectedAt: '2026-12-31T00:00:00Z',
          cweId: 'CWE-693',
          owaspId: 'A05:2021',
          cvssScore: 7.5
        }
      ]
    },
    { primaryGate: { state: ASSET_STATES.ACCESSIBLE, shouldHaltProbing: false, allowConfirmedFindings: true } }
  );
  assert.equal(v.counts.confirmed, 0);
  assert.equal(v.counts.potential, 1);
});
