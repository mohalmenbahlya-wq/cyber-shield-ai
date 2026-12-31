import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  redactSensitiveEvidence,
  redactHeadersMap
} from '../src/services/hunterx/scopeAndHttp.js';
import {
  CANONICAL_CLASSIFICATIONS,
  validateCandidateEvidence
} from '../src/services/hunterx/evidenceValidator.js';
import {
  classifyCookiePurpose,
  parseHstsDirective
} from '../src/services/hunterx/securityModules.js';
import { computeAccuracyMetrics } from '../src/services/hunterx/accuracyMetrics.js';
import {
  runHunterXPipeline,
  resetHunterXStoreForTests
} from '../src/services/hunterx/pipelineOrchestrator.js';

// =========================================================================
// HUNTER X Stage 1 Regression & Ground-Truth Accuracy Benchmark Suite
//
// Tests ALL 8 Stage-1 conditions across 3 isolated local HTTP labs (127.0.0.1):
//   Lab 1: Vulnerable SPA Lab (OWASP Juice Shop-like + CORS Reflection + Cookies + SRI + Soft-404)
//   Lab 2: Hardened Reference Lab (strict CSP, cookies, CORS, SRI -> 0 Confirmed FP, honest OWASP not_tested)
//   Lab 3: WAF / Rate-Limited / Blocked Lab (-> Inconclusive, 0 Confirmed)
// =========================================================================

function startLab1VulnerableSpa() {
  const html = `<!doctype html>
<html>
<head>
  <title>OWASP Juice Shop Local Regression Lab</title>
  <script src="https://cdn.jsdelivr.net/npm/vue@3.4.0/dist/vue.global.prod.js"></script>
</head>
<body>
  <app-root ng-version="17.2.0"></app-root>
  <a href="/redirect?to=/shop">Continue</a>
  <script>document.getElementById('out').innerHTML = '';</script>
</body>
</html>`;

  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    const origin = req.headers.origin;
    res.setHeader('X-Powered-By', 'Express');
    // Intentional insecure CORS origin reflection + credentials (Condition 1 -> MUST be Potential, NOT Confirmed!)
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }

    if (pathname === '/robots.txt') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      return res.end('User-agent: *\nDisallow: /backup.zip\n');
    }
    if (pathname === '/login') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': [
          'auth_session=secret_sess_999; Path=/', // Session cookie missing HttpOnly & SameSite -> Confirmed
          'XSRF-TOKEN=csrf_abc_123; Path=/; SameSite=Lax', // CSRF cookie without HttpOnly -> EXPECTED (NOT a vulnerability!)
          'ui_theme=dark; Path=/' // Functional cookie without HttpOnly -> Informational ONLY!
        ]
      });
      return res.end('<html><body><form action="/login" method="GET"><input type="password" name="pw" /></form></body></html>');
    }
    if (pathname === '/api-docs') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<html><body>swagger-ui openapi 3.0</body></html>');
    }
    if (pathname === '/ftp') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<html><body><h1>Index of /ftp</h1></body></html>');
    }
    if (pathname === '/api') {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'SQLITE_ERROR: near syntax error' }));
    }
    if (pathname === '/rest/admin/application-version') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ version: '17.2.0' }));
    }
    if (pathname === '/.env') {
      // HEAD 200 -> MUST be Inconclusive (body NOT downloaded!)
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Content-Length': '42' });
      return res.end(req.method === 'HEAD' ? '' : 'SECRET=SHOULD_NOT_BE_READ');
    }
    if (pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': String(Buffer.byteLength(html)) });
      return res.end(req.method === 'HEAD' ? '' : html);
    }

    // SPA Soft-404 fallback on /admin and random paths (both GET & HEAD!)
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': String(Buffer.byteLength(html)) });
    return res.end(req.method === 'HEAD' ? '' : html);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

function startLab2HardenedApp() {
  const html = `<!doctype html>
<html>
<head>
  <title>Hardened Reference App</title>
  <script src="https://cdn.jsdelivr.net/npm/lib@1.0.0/index.js" integrity="sha384-abc123" crossorigin="anonymous"></script>
</head>
<body><main>Secure App</main></body>
</html>`;

  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'");
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    if (pathname === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Set-Cookie': [
          'auth_session=tok123; HttpOnly; SameSite=Strict; Path=/',
          'XSRF-TOKEN=csrf123; SameSite=Strict; Path=/',
          'ui_lang=ar; SameSite=Lax; Path=/'
        ]
      });
      return res.end(html);
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not Found');
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

function startLab3BlockedWaf() {
  const server = http.createServer((_req, res) => {
    res.writeHead(429, { 'Content-Type': 'text/plain', 'Retry-After': '120' });
    res.end('Rate limit exceeded');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

test('Conditions 2, 3, 5: Cookie classification, HSTS parsing, mandatory secret/PII redaction, and Evidence Validator anti-promotion', () => {
  // Condition 2: Cookie purpose classifier
  assert.equal(classifyCookiePurpose('JSESSIONID'), 'Session');
  assert.equal(classifyCookiePurpose('auth_jwt'), 'Authentication');
  assert.equal(classifyCookiePurpose('XSRF-TOKEN'), 'CSRF');
  assert.equal(classifyCookiePurpose('ui_theme'), 'Functional');

  // Condition 3: HSTS directive parser
  const hstsStrong = parseHstsDirective('max-age=31536000; includeSubDomains; preload');
  assert.equal(hstsStrong.maxAge, 31536000);
  assert.equal(hstsStrong.includeSubDomains, true);
  assert.equal(hstsStrong.preload, true);

  // Condition 5: Mandatory deep redaction (Authorization, Cookie, Set-Cookie, API Keys, Tokens, Passwords, PII)
  const raw = 'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig123 | Cookie: sid=abc | Set-Cookie: auth=topsecret; HttpOnly | api_key=AKIAIOSFODNN7EXAMPLE | password=P@ssw0rd! | user@company.org | +964 770 123 4567';
  const redacted = redactSensitiveEvidence(raw);
  assert.doesNotMatch(redacted, /eyJhbGci/);
  assert.doesNotMatch(redacted, /topsecret/);
  assert.doesNotMatch(redacted, /AKIAIOSFODNN7EXAMPLE/);
  assert.doesNotMatch(redacted, /P@ssw0rd!/);
  assert.doesNotMatch(redacted, /user@company\.org/);
  assert.doesNotMatch(redacted, /770 123 4567/);

  const safeHdrs = redactHeadersMap({
    authorization: 'Bearer secret123',
    cookie: 'sid=xyz',
    'x-api-key': 'sk-live-123456789012345678',
    'set-cookie': 'session=my_raw_cookie_value; HttpOnly; Secure'
  });
  assert.equal(safeHdrs.authorization, '[REDACTED_HEADER]');
  assert.equal(safeHdrs.cookie, '[REDACTED_HEADER]');
  assert.equal(safeHdrs['x-api-key'], '[REDACTED_HEADER]');
  assert.match(safeHdrs['set-cookie'], /^session=\[REDACTED_COOKIE\]; HttpOnly; Secure$/);

  // Evidence Validator Anti-Promotion Gate: indicatorOnly CANNOT become Confirmed Vulnerability
  const antiPromo = validateCandidateEvidence({
    id: 'test-ind',
    moduleId: 'xss_indicators',
    suggestedClassification: CANONICAL_CLASSIFICATIONS.CONFIRMED,
    indicatorOnly: true,
    url: 'https://lab.local/',
    evidence: 'innerHTML observed in script',
    evidenceSource: 'HTML',
    detectionReason: 'Passive sink indicator',
    requestEvidence: { method: 'GET', url: 'https://lab.local/' },
    responseEvidence: { status: 200 },
    safeVerification: 'Inspect HTML'
  });
  assert.equal(antiPromo.classification, CANONICAL_CLASSIFICATIONS.POTENTIAL);
  assert.ok(antiPromo.rulesFailed.includes('anti_promotion_indicator_only'));
});

test('Stage 1 Regression Labs + Real Precision / Recall / FPR / FNR Ground-Truth Metrics', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  resetHunterXStoreForTests();

  const [lab1, lab2, lab3] = await Promise.all([
    startLab1VulnerableSpa(),
    startLab2HardenedApp(),
    startLab3BlockedWaf()
  ]);

  try {
    // 1. Run Lab 1 (Vulnerable SPA)
    const run1 = await runHunterXPipeline({
      url: lab1.url,
      authorized: true,
      policy: { minDelayMs: 5, maxRequests: 30, respectRobotsTxt: true },
      allowLocalLabForTests: true
    });

    // Condition 1: CORS Origin Reflection + Credentials MUST be Potential Vulnerability (NOT Confirmed!)
    const corsFinding = run1.verification.allItems.find((i) => i.id === 'hx-cors-origin-reflection-credentials');
    assert.ok(corsFinding, 'CORS Origin Reflection must be detected');
    assert.equal(corsFinding.classification, CANONICAL_CLASSIFICATIONS.POTENTIAL);

    // Condition 2: Session cookie on /login caught as Confirmed; CSRF & Functional cookies NOT flagged as vulnerabilities!
    const sessCookie = run1.verification.allItems.find((i) => i.id === 'hx-cookie-sensitive-flags-incomplete');
    assert.ok(sessCookie, 'Session cookie on /login must be detected');
    assert.equal(sessCookie.classification, CANONICAL_CLASSIFICATIONS.CONFIRMED);
    assert.doesNotMatch(sessCookie.evidence, /secret_sess_999/, 'Raw cookie value must be redacted!');
    assert.doesNotMatch(sessCookie.evidence, /XSRF-TOKEN/, 'CSRF cookie must not be flagged for missing HttpOnly');
    assert.doesNotMatch(sessCookie.evidence, /ui_theme/, 'Functional cookie must not be flagged as sensitive vulnerability');

    // Condition 4: Missing SRI on static CDN script -> Potential Vulnerability (NEVER Confirmed!)
    const sriItem = run1.verification.allItems.find((i) => i.id === 'hx-sri-missing-static-cdn');
    assert.ok(sriItem, 'Static CDN missing SRI should be detected');
    assert.equal(sriItem.classification, CANONICAL_CLASSIFICATIONS.POTENTIAL);

    // HEAD /.env -> Inconclusive (body not downloaded!)
    const envHead = run1.verification.allItems.find((i) => i.id === 'hx-head-indicator-__env');
    assert.ok(envHead, 'HEAD /.env indicator should be recorded');
    assert.equal(envHead.classification, CANONICAL_CLASSIFICATIONS.INCONCLUSIVE);

    // HEAD /admin SPA Soft-404 -> False Positive!
    const adminFp = run1.verification.falsePositives.find((i) => i.id.includes('hx-authz-soft404'));
    assert.ok(adminFp, 'HEAD /admin SPA Soft-404 MUST be filtered as False Positive');

    // Compute real measured Accuracy Metrics for Lab 1!
    const lab1Metrics = computeAccuracyMetrics({
      groundTruthVulnerabilities: [
        { idPattern: 'hx-missing-csp', expectedClass: CANONICAL_CLASSIFICATIONS.CONFIRMED, label: 'Missing CSP' },
        { idPattern: 'hx-missing-clickjacking', expectedClass: CANONICAL_CLASSIFICATIONS.CONFIRMED, label: 'Missing Clickjacking' },
        { idPattern: 'hx-missing-nosniff', expectedClass: CANONICAL_CLASSIFICATIONS.CONFIRMED, label: 'Missing nosniff' },
        { idPattern: 'hx-cookie-sensitive-flags-incomplete', expectedClass: CANONICAL_CLASSIFICATIONS.CONFIRMED, label: 'Session Cookie Flags on /login' },
        { idPattern: 'hx-auth-form-get-method', expectedClass: CANONICAL_CLASSIFICATIONS.CONFIRMED, label: 'GET Password Form on /login' },
        { idPattern: 'hx-header-x-powered-by', expectedClass: CANONICAL_CLASSIFICATIONS.CONFIRMED, label: 'X-Powered-By Disclosure' },
        { idPattern: 'hx-public-openapi', expectedClass: CANONICAL_CLASSIFICATIONS.CONFIRMED, label: 'Public /api-docs Swagger' },
        { idPattern: 'hx-public-directory-listing-ftp', expectedClass: CANONICAL_CLASSIFICATIONS.CONFIRMED, label: 'Public /ftp Listing' },
        { idPattern: 'hx-cors-origin-reflection-credentials', expectedClass: CANONICAL_CLASSIFICATIONS.POTENTIAL, label: 'CORS Reflection + Credentials (Potential)' },
        { idPattern: 'hx-sri-missing-static-cdn', expectedClass: CANONICAL_CLASSIFICATIONS.POTENTIAL, label: 'Static CDN Missing SRI (Potential)' },
        { idPattern: 'hx-xss-passive-indicators', expectedClass: CANONICAL_CLASSIFICATIONS.POTENTIAL, label: 'Passive XSS DOM Sink (Potential)' },
        { idPattern: 'hx-db-error-disclosure', expectedClass: CANONICAL_CLASSIFICATIONS.POTENTIAL, label: 'SQLITE_ERROR Disclosure (Potential)' },
        { idPattern: 'hx-redirect-param-surface', expectedClass: CANONICAL_CLASSIFICATIONS.POTENTIAL, label: 'Redirect Param Surface (Potential)' },
        { idPattern: 'hx-authz-unauth-admin-json', expectedClass: CANONICAL_CLASSIFICATIONS.POTENTIAL, label: 'Unauth Admin JSON (Potential)' }
      ],
      groundTruthNonVulnerabilities: [
        { idPattern: 'hx-authz-soft404', label: 'SPA Soft-404 /admin must NOT be flagged' },
        { idPattern: 'hx-cookie-csrf-attributes', label: 'CSRF cookie without HttpOnly must NOT be flagged' },
        { idPattern: 'hx-cookie-functional-info', label: 'Functional cookie must NOT be flagged' },
        { idPattern: 'hx-head-indicator-__env', label: 'HEAD /.env must be Inconclusive, not Confirmed/Potential' }
      ],
      observedItems: run1.verification.allItems
    });

    assert.equal(lab1Metrics.counts.tp, 14);
    assert.equal(lab1Metrics.counts.fn, 0);
    assert.equal(lab1Metrics.counts.fp, 0);
    assert.equal(lab1Metrics.counts.tn, 4);
    assert.equal(lab1Metrics.precision, 1);
    assert.equal(lab1Metrics.recall, 1);
    assert.equal(lab1Metrics.falsePositiveRate, 0);
    assert.equal(lab1Metrics.falseNegativeRate, 0);

    // 2. Run Lab 2 (Hardened Reference App)
    const run2 = await runHunterXPipeline({
      url: lab2.url,
      authorized: true,
      policy: { minDelayMs: 5, maxRequests: 25, respectRobotsTxt: true },
      allowLocalLabForTests: true
    });
    assert.equal(run2.verification.counts.confirmed, 0, 'Hardened app must produce 0 Confirmed Vulnerabilities');
    assert.equal(run2.verification.counts.potential, 0, 'Hardened app must produce 0 Potential Vulnerabilities');
    // Untested OWASP categories MUST be marked 'not_tested', NEVER 'pass'!
    for (const untestedId of ['A04:2021', 'A06:2021', 'A09:2021', 'A10:2021']) {
      const row = run2.verification.owaspMatrix.find((o) => o.id === untestedId);
      assert.equal(row.status, 'not_tested', `${untestedId} must be marked not_tested when no checks ran`);
      assert.equal(row.testsExecuted.length, 0);
      assert.ok(row.testsNotExecuted.length > 0);
    }

    // 3. Run Lab 3 (429 Rate-Limited / Blocked App)
    const run3 = await runHunterXPipeline({
      url: lab3.url,
      authorized: true,
      policy: { minDelayMs: 5, maxRequests: 25, haltOnRateLimitOrWaf: true },
      allowLocalLabForTests: true
    });
    assert.equal(run3.verification.counts.confirmed, 0, 'Rate-limited target must produce 0 Confirmed Vulnerabilities');
    assert.equal(run3.grade, 'N/A');
    assert.ok(run3.verification.owaspMatrix.every((o) => o.status === 'inconclusive'));

    console.log('[Stage 1 Regression Benchmark]', JSON.stringify({
      lab1VulnerableSpa: lab1Metrics.counts,
      precision: lab1Metrics.precision,
      recall: lab1Metrics.recall,
      fpr: lab1Metrics.falsePositiveRate,
      fnr: lab1Metrics.falseNegativeRate,
      f1: lab1Metrics.f1Score,
      lab2HardenedConfirmed: run2.verification.counts.confirmed,
      lab2HardenedPotential: run2.verification.counts.potential,
      lab3BlockedConfirmed: run3.verification.counts.confirmed
    }));
  } finally {
    lab1.server.close();
    lab2.server.close();
    lab3.server.close();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});
