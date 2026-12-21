import test from 'node:test';
import assert from 'node:assert/strict';
import {
  performWebsiteScan,
  assertValidPublicHttpsTarget,
  checkWebsiteScannerRateLimit,
  resetWebsiteScannerRateLimitForTests
} from '../src/services/websiteScanner.js';
import { generatePassiveScanPdf } from '../src/services/pdfReport.js';

test('rejects scan without explicit authorization confirmation', async () => {
  await assert.rejects(
    () => performWebsiteScan({ url: 'https://uomus.edu.iq/', authorized: false }),
    (err) => err.statusCode === 400 && /authorization/i.test(err.message)
  );
});

test('rejects non-HTTPS or empty URL', async () => {
  await assert.rejects(
    () => performWebsiteScan({ url: '', authorized: true }),
    (err) => err.statusCode === 400
  );
  await assert.rejects(
    () => performWebsiteScan({ url: 'http://uomus.edu.iq/', authorized: true }),
    (err) => err.statusCode === 400 && /HTTPS/i.test(err.message)
  );
});

test('accepts any valid public HTTPS target and normalizes root URL safely', () => {
  const res1 = assertValidPublicHttpsTarget('https://cyber-shield-ai-hdd0.onrender.com/some/path?x=1');
  assert.equal(res1.hostname, 'cyber-shield-ai-hdd0.onrender.com');
  assert.equal(res1.targetUrl, 'https://cyber-shield-ai-hdd0.onrender.com/');

  const res2 = assertValidPublicHttpsTarget('uomus.edu.iq');
  assert.equal(res2.hostname, 'uomus.edu.iq');
  assert.equal(res2.targetUrl, 'https://uomus.edu.iq/');
});

test('blocks localhost, private IPs, cloud metadata, and custom ports for strict SSRF protection', async () => {
  for (const blocked of [
    'https://localhost/',
    'https://127.0.0.1/',
    'https://192.168.1.1/',
    'https://10.0.0.5/',
    'https://169.254.169.254/',
    'https://admin.internal/',
    'https://example.com:8443/'
  ]) {
    await assert.rejects(
      () => performWebsiteScan({ url: blocked, authorized: true }),
      (err) => err.statusCode === 400 || err.statusCode === 403
    );
  }
});

test('enforces per-IP website scanner rate limiting cleanly', () => {
  resetWebsiteScannerRateLimitForTests();
  const now = Date.now();
  for (let i = 0; i < 25; i++) {
    assert.equal(checkWebsiteScannerRateLimit('203.0.113.99', now).ok, true);
  }
  const blocked = checkWebsiteScannerRateLimit('203.0.113.99', now);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  resetWebsiteScannerRateLimitForTests();
});

test('handles pre-aborted AbortSignal for scan cancellation', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => performWebsiteScan({ url: 'https://uomus.edu.iq/', authorized: true, scanMode: 'deep', signal: controller.signal }),
    (err) => err.isCancelled === true
  );
});

test('generates a valid PDF report buffer with grade, DNS audit, university logos, and findings', async () => {
  const pdfBuf = await generatePassiveScanPdf({
    scanId: 'DEEP-TEST01',
    scanType: 'Deep Defensive Passive Audit',
    finalUrl: 'https://cyber-shield-ai-hdd0.onrender.com/',
    hostname: 'cyber-shield-ai-hdd0.onrender.com',
    httpStatus: 200,
    responseTimeMs: 210,
    resolvedIp: '216.24.57.1',
    timestamp: '2026-12-21T18:00:00.000Z',
    postureGrade: { grade: 'A', score: 90, label: { en: 'Strong Defensive Posture' } },
    dnsEmailAudit: {
      rootDomain: 'onrender.com',
      spf: { present: true, strength: 'softfail', record: 'v=spf1 include:_spf.google.com ~all' },
      dmarc: { present: true, policy: 'reject', record: 'v=DMARC1; p=reject;' },
      caa: { present: true, count: 1, issuers: ['letsencrypt.org'] },
      mxCount: 1,
      nsCount: 4
    },
    summary: { critical: 0, high: 0, medium: 1, low: 1, informational: 1, passedControls: 5 },
    tls: {
      available: true,
      subject: 'cyber-shield-ai-hdd0.onrender.com',
      issuer: 'Google Trust Services',
      protocol: 'TLSv1.3',
      cipher: 'TLS_AES_256_GCM_SHA384',
      trusted: true,
      validFrom: 'Oct 20 2026',
      validTo: 'Jan 18 2027',
      daysRemaining: 32
    },
    findings: [
      {
        id: 'missing-permissions-policy',
        severity: 'Low',
        confidence: 'Confirmed',
        affectedUrl: 'https://cyber-shield-ai-hdd0.onrender.com/',
        title: { en: 'Missing Permissions-Policy Header' },
        evidence: 'Permissions-Policy header not present',
        remediation: { en: 'Configure Permissions-Policy header.' }
      }
    ],
    observations: [
      {
        id: 'server-header',
        severity: 'Informational',
        title: { en: 'Server Banner Observed' },
        evidence: 'Server: cloudflare'
      }
    ],
    passedControls: [],
    zap: { executed: false }
  });

  assert.ok(Buffer.isBuffer(pdfBuf));
  assert.ok(pdfBuf.length > 5000);
  assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
});
