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
import { analyzeCspHeader, isSharedPaasHostname, evaluateDnsEmailPosture } from '../src/services/websiteScanner.js';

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

test('DNS email posture separates subdomain vs root, respects RFC 7489 DMARC p=reject (OWASP Juice Shop case), avoids CWE-290 & Confirmed false positives', () => {
  // Exact real DNS profile of demo.owasp-juice.shop vs owasp-juice.shop
  const juiceShopAudit = {
    checkedAt: '2026-12-31T15:35:54.981Z',
    dataSource: { resolver: 'Node.js DNS Resolver (node:dns/promises)', servers: ['192.168.100.1'] },
    hostname: 'demo.owasp-juice.shop',
    rootDomain: 'owasp-juice.shop',
    isSubdomain: true,
    sharedPaasSuffix: null,
    domains: {
      target: {
        domain: 'demo.owasp-juice.shop',
        txt: { status: 'ENODATA', records: [] },
        spf: { present: false, record: null, strength: 'missing' },
        dmarc: { status: 'ENOTFOUND', present: false, record: null, policy: 'missing', subdomainPolicy: null },
        dkim: { checkedSelectors: ['default', 'google'], observed: [] },
        mx: { status: 'OK', present: true, count: 1, records: [{ priority: 5, exchange: 'smtpin.rzone.de' }] }
      },
      root: {
        domain: 'owasp-juice.shop',
        txt: { status: 'OK', records: ['keybase-site-verification=jvXPtfuHPkgsuHIZh9tLROyKLFxiyuRjNyIzLts6dIY'] },
        spf: { present: false, record: null, strength: 'missing' },
        dmarc: { status: 'OK', present: true, record: 'v=DMARC1;p=reject;', policy: 'reject', subdomainPolicy: null },
        dkim: { checkedSelectors: ['default', 'google'], observed: [] },
        mx: { status: 'OK', present: true, count: 1, records: [{ priority: 5, exchange: 'smtpin.rzone.de' }] }
      }
    },
    effectiveDmarc: {
      present: true,
      sourceDomain: 'owasp-juice.shop',
      inherited: true,
      policy: 'reject',
      orgPolicy: 'reject',
      record: 'v=DMARC1;p=reject;'
    },
    mxCount: 1
  };

  const res = evaluateDnsEmailPosture(juiceShopAudit, 'demo.owasp-juice.shop');
  // Must NOT produce a confirmed spoofing finding when DMARC p=reject is enforced!
  assert.equal(res.findings.length, 0);
  const obs = res.observations.find((o) => o.id === 'dns-spf-missing-dmarc-enforced');
  assert.ok(obs);
  assert.equal(obs.severity, 'Informational');
  assert.equal(obs.confidence, 'Informational');
  assert.equal(obs.cvssScore, 0);
  assert.notEqual(obs.cweId, 'CWE-290');
  assert.match(obs.evidence, /demo\.owasp-juice\.shop/);
  assert.match(obs.evidence, /owasp-juice\.shop/);
  assert.match(obs.evidence, /Checked At \(UTC\)/);
  assert.match(obs.evidence, /Data Source:/);
  assert.match(obs.remediation.en, /Do NOT add or modify DNS records/i);
  assert.ok(res.passedControls.some((p) => p.id === 'dns-dmarc-enforced'));

  // Case 2: Domain with MX + no SPF + no DMARC -> Potential (NOT Confirmed!), CWE-345, CVSS 3.1
  const noDmarcAudit = {
    checkedAt: '2026-12-31T15:40:00.000Z',
    dataSource: { resolver: 'Node.js DNS Resolver', servers: ['1.1.1.1'] },
    hostname: 'mail.example.org',
    rootDomain: 'example.org',
    isSubdomain: true,
    sharedPaasSuffix: null,
    domains: {
      target: {
        domain: 'mail.example.org',
        txt: { status: 'ENODATA', records: [] },
        spf: { present: false, record: null, strength: 'missing' },
        dmarc: { status: 'ENOTFOUND', present: false, record: null, policy: 'missing', subdomainPolicy: null },
        dkim: { checkedSelectors: ['default'], observed: [] },
        mx: { status: 'OK', present: true, count: 1, records: [{ priority: 10, exchange: 'mx.example.org' }] }
      },
      root: {
        domain: 'example.org',
        txt: { status: 'ENODATA', records: [] },
        spf: { present: false, record: null, strength: 'missing' },
        dmarc: { status: 'ENOTFOUND', present: false, record: null, policy: 'missing', subdomainPolicy: null },
        dkim: { checkedSelectors: ['default'], observed: [] },
        mx: { status: 'ENODATA', present: false, count: 0, records: [] }
      }
    },
    effectiveDmarc: { present: false, sourceDomain: null, inherited: false, policy: 'missing', record: null },
    mxCount: 1
  };
  const res2 = evaluateDnsEmailPosture(noDmarcAudit, 'mail.example.org');
  const spfFinding = res2.findings.find((f) => f.id === 'dns-missing-spf');
  assert.ok(spfFinding);
  const enriched = enrichFindingWithStandards(spfFinding, 'mail.example.org', '2026-12-31T15:40:00.000Z');
  assert.equal(enriched.status, 'Potential');
  assert.equal(enriched.cweId, 'CWE-345');
  assert.equal(enriched.cvssScore, 3.1);
  assert.equal(enriched.owaspId, 'A05:2021');

  // Case 3: Domain with NO MX -> Informational only (never assumes email service exists!)
  const noMxAudit = {
    ...noDmarcAudit,
    domains: {
      ...noDmarcAudit.domains,
      target: { ...noDmarcAudit.domains.target, mx: { status: 'ENODATA', present: false, count: 0, records: [] } }
    },
    mxCount: 0
  };
  const res3 = evaluateDnsEmailPosture(noMxAudit, 'mail.example.org');
  assert.equal(res3.findings.length, 0);
  assert.ok(res3.observations.some((o) => o.id === 'dns-spf-missing-no-mx'));
});
