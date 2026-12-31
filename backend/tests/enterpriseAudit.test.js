import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enrichFindingWithStandards,
  buildOwaspTop10Matrix,
  runSastCodeAudit,
  recordAndDiffAuditHistory,
  fetchPassiveSubdomainsCt,
  resetEnterpriseAuditForTests
} from '../src/services/enterpriseAuditEngine.js';
import { analyzeCspHeader, isSharedPaasHostname } from '../src/services/websiteScanner.js';

test('SAST Code Auditor detects SQL Injection (CWE-89 / CVSS 9.8), Hardcoded Secret & XSS with exact line numbers', () => {
  const vulnerableExpress = `
const express = require('express');
const dbPassword = "SuperSecretDbPassword123";
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  const query = \`SELECT * FROM users WHERE username = '\${username}' AND password = '\${password}'\`;
  res.send(\`<div>Hello \${username}</div>\`);
});
`;
  const report = runSastCodeAudit({ code: vulnerableExpress, fileName: 'login.js', language: 'javascript' });
  assert.ok(report.findings.length >= 3);
  const sqli = report.findings.find((f) => f.cweId === 'CWE-89');
  assert.ok(sqli);
  assert.equal(sqli.severity, 'CRITICAL');
  assert.equal(sqli.cvssScore, 9.8);
  assert.equal(sqli.owaspId, 'A03:2021');
  assert.equal(sqli.lineNumber, 6);
  assert.match(report.markdownReport, /CWE-89/);

  const secret = report.findings.find((f) => f.cweId === 'CWE-798');
  assert.ok(secret);
  assert.equal(secret.lineNumber, 3);

  const xss = report.findings.find((f) => f.cweId === 'CWE-79');
  assert.ok(xss);
  assert.equal(report.owaspMatrix.length, 10);
});

test('Finding Enrichment maps CVSS/CWE/OWASP and Audit History computes FIXED / NEW / PERSISTENT regression diff', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  resetEnterpriseAuditForTests();
  try {
    const f1 = enrichFindingWithStandards(
      { id: 'missing-hsts', severity: 'Medium', title: { en: 'Missing HSTS', ar: 'غياب HSTS' }, evidence: 'No HSTS header' },
      'example.org',
      '2026-12-31T00:00:00Z'
    );
    const f2 = enrichFindingWithStandards(
      { id: 'missing-csp', severity: 'Medium', title: { en: 'Missing CSP', ar: 'غياب CSP' }, evidence: 'No CSP header' },
      'example.org',
      '2026-12-31T00:00:00Z'
    );
    assert.equal(f1.cweId, 'CWE-319');
    assert.equal(f2.cweId, 'CWE-693');
    assert.equal(buildOwaspTop10Matrix([f1, f2]).length, 10);

    // Scan 1: both missing-hsts and missing-csp
    const diff1 = await recordAndDiffAuditHistory({
      hostname: 'example.org',
      url: 'https://example.org',
      grade: 'C',
      score: 70,
      enrichedFindings: [f1, f2]
    });
    assert.equal(diff1.hasPrevious, false);

    // Scan 2: missing-hsts fixed, missing-csp persists, cors-wildcard new!
    const f3 = enrichFindingWithStandards(
      { id: 'cors-wildcard', severity: 'High', title: { en: 'Permissive CORS', ar: 'إعداد CORS مفتوح' }, evidence: 'ACAO: *' },
      'example.org',
      '2026-12-31T01:00:00Z'
    );
    const diff2 = await recordAndDiffAuditHistory({
      hostname: 'example.org',
      url: 'https://example.org',
      grade: 'B',
      score: 78,
      enrichedFindings: [f2, f3]
    });
    assert.equal(diff2.hasPrevious, true);
    assert.equal(diff2.scoreDelta, 8);
    assert.equal(diff2.fixed.length, 1);
    assert.equal(diff2.fixed[0].id, 'missing-hsts');
    assert.equal(diff2.newFindings.length, 1);
    assert.equal(diff2.newFindings[0].id, 'cors-wildcard');
    assert.equal(diff2.persistent.length, 1);
    assert.equal(diff2.persistent[0].id, 'missing-csp');
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('CSP analyzer distinguishes strict script-src with style-src unsafe-inline from real script-level unsafe CSP', () => {
  const safeSpaCsp = analyzeCspHeader("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'");
  assert.equal(safeSpaCsp.present, true);
  assert.equal(safeSpaCsp.unsafeScript, false);
  assert.equal(safeSpaCsp.wildcardScript, false);
  assert.equal(safeSpaCsp.unsafeStyleOnly, true);

  const unsafeScriptInline = analyzeCspHeader("default-src 'self'; script-src 'self' 'unsafe-inline'");
  assert.equal(unsafeScriptInline.unsafeScript, true);

  const unsafeDefaultFallback = analyzeCspHeader("default-src 'self' 'unsafe-eval'");
  assert.equal(unsafeDefaultFallback.unsafeScript, true);

  const wildcardScript = analyzeCspHeader("default-src 'self'; script-src *");
  assert.equal(wildcardScript.wildcardScript, true);
});

test('Shared PaaS detector skips wildcard CT timeout on *.onrender.com while keeping custom domains strict', async () => {
  assert.equal(isSharedPaasHostname('cyber-shield-ai-hdd0.onrender.com'), 'onrender.com');
  assert.equal(isSharedPaasHostname('demo.vercel.app'), 'vercel.app');
  assert.equal(isSharedPaasHostname('onrender.com'), null);
  assert.equal(isSharedPaasHostname('uomus.edu.iq'), null);

  const ct = await fetchPassiveSubdomainsCt('cyber-shield-ai-hdd0.onrender.com');
  assert.equal(ct.queried, false);
  assert.equal(ct.sharedPaas, 'onrender.com');
  assert.deepEqual(ct.subdomains, []);
});
