import test from 'node:test';
import assert from 'node:assert/strict';
import { performWebsiteScan } from '../src/services/websiteScanner.js';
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

test('blocks subdomains and external hosts to enforce uomus.edu.iq-only scope', async () => {
  await assert.rejects(
    () => performWebsiteScan({ url: 'https://portal.uomus.edu.iq/', authorized: true }),
    (err) => err.statusCode === 403 && /restricted/i.test(err.message)
  );
  await assert.rejects(
    () => performWebsiteScan({ url: 'https://example.com/', authorized: true }),
    (err) => err.statusCode === 403 && /restricted/i.test(err.message)
  );
});

test('blocks subpaths to prevent crawling or fuzzing', async () => {
  await assert.rejects(
    () => performWebsiteScan({ url: 'https://uomus.edu.iq/admin', authorized: true }),
    (err) => err.statusCode === 403 && /crawling/i.test(err.message)
  );
});

test('blocks Advanced Scan when administrator authorization or scope confirmation is missing', async () => {
  await assert.rejects(
    () =>
      performWebsiteScan({
        url: 'https://uomus.edu.iq/',
        authorized: true,
        advancedScan: { enabled: true, adminAuthorized: false, approvedScope: 'https://uomus.edu.iq/' }
      }),
    (err) => err.statusCode === 403 && /Administrator/i.test(err.message)
  );
});

test('handles pre-aborted AbortSignal for scan cancellation', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => performWebsiteScan({ url: 'https://uomus.edu.iq/', authorized: true, signal: controller.signal }),
    (err) => err.isCancelled === true
  );
});

test('generates a valid PDF report buffer with university logos and findings', async () => {
  const pdfBuf = await generatePassiveScanPdf({
    scanId: 'PASSIVE-TEST01',
    scanType: 'Passive Scan',
    finalUrl: 'https://uomus.edu.iq/',
    hostname: 'uomus.edu.iq',
    httpStatus: 200,
    responseTimeMs: 250,
    resolvedIp: '172.67.201.173',
    timestamp: '2026-12-17T12:00:00.000Z',
    summary: { critical: 0, high: 0, medium: 1, low: 1, informational: 1, passedControls: 2 },
    tls: {
      available: true,
      subject: 'uomus.edu.iq',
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
        id: 'missing-hsts',
        severity: 'Medium',
        confidence: 'Confirmed',
        affectedUrl: 'https://uomus.edu.iq/',
        title: { en: 'Missing HSTS Header' },
        evidence: 'Strict-Transport-Security header not present',
        remediation: { en: 'Enable Strict-Transport-Security header.' }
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
