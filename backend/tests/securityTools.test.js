import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePhishingUrl,
  analyzeFileHash,
  analyzeSecurityLogs,
  checkIpReputation,
  runIncidentAssistant
} from '../src/services/securityTools.js';
import { generateIpReputationPdf } from '../src/services/pdfReport.js';

test('Phishing URL Analyzer flags suspicious URL indicators and defangs output', async () => {
  const res = await analyzePhishingUrl('http://login-verify.secure-update.xyz/microsoft-login');
  assert.equal(res.riskLevel, 'high');
  assert.ok(res.indicatorCount >= 3);
  assert.ok(res.defangedUrl.startsWith('hxxp://'));
});

test('File Hash Analyzer computes real SHA-256, SHA-1, MD5 for uploaded buffer', async () => {
  const buf = Buffer.from('cyber-shield-ai-test-file', 'utf8');
  const res = await analyzeFileHash({ fileBuffer: buf, fileName: 'sample.txt', fileSize: buf.length });
  assert.equal(res.hashes.sha256.length, 64);
  assert.equal(res.hashes.sha1.length, 40);
  assert.equal(res.hashes.md5.length, 32);
  assert.equal(res.fileName, 'sample.txt');
});

test('Security Log Analyzer extracts failed auth bursts and suspicious paths', () => {
  const sample = [
    'Dec 17 18:10:02 srv sshd[1]: Failed password for root from 198.51.100.42 port 1000 ssh2',
    'Dec 17 18:10:03 srv sshd[1]: Failed password for root from 198.51.100.42 port 1001 ssh2',
    'Dec 17 18:10:04 srv sshd[1]: Failed password for admin from 198.51.100.42 port 1002 ssh2',
    '203.0.113.77 - - [17/Dec/2026:18:12:01 +0000] "GET /.env HTTP/1.1" 404 162'
  ].join('\n');

  const res = analyzeSecurityLogs({ content: sample, fileName: 'auth.log' });
  assert.equal(res.totalLines, 4);
  assert.equal(res.summary.failedAuthCount, 3);
  assert.equal(res.summary.suspiciousPathCount, 1);
  assert.equal(res.summary.flaggedIpsCount, 2);
});

test('IP Reputation Checker rejects invalid IPs and identifies RFC1918 private IPs', async () => {
  await assert.rejects(() => checkIpReputation('not-an-ip'), (err) => err.statusCode === 400);
  const priv = await checkIpReputation('192.168.1.1');
  assert.equal(priv.scope, 'private-reserved');
});

test('Incident Response Assistant returns plain-language prioritized plan and specialist details cleanly', async () => {
  const res = await runIncidentAssistant({
    incidentType: 'suspicious_link',
    answers: { clicked: 'yes', enteredData: 'yes', downloaded: 'no' },
    question: 'أدخلت كلمة مروري بالخطأ',
    lang: 'ar'
  });
  assert.equal(res.incidentType, 'suspicious_link');
  assert.equal(res.automatedActionsPerformed, false);
  assert.ok(Array.isArray(res.steps) && res.steps.length >= 3);
  assert.equal(res.steps[0].stepNumber, 1);
  assert.equal(res.steps[0].isFirstUrgent, true);
  assert.ok(res.steps[0].whatToDo.ar.length > 10);
  assert.ok(res.steps[0].whyItMatters.ar.length > 10);
  assert.equal(res.phases.length, 3);
  assert.ok(res.aiNarrative.length > 20);

  const leak = await runIncidentAssistant({
    incidentType: 'data_leak',
    answers: { leakType: 'personal', extortion: 'yes' },
    lang: 'ar'
  });
  assert.equal(leak.steps[0].id, 'stop-extortion-evidence');
});

test('IP Security PDF generator outputs valid PDF buffer', async () => {
  const buf = await generateIpReputationPdf({
    ip: '8.8.8.8',
    ipVersion: 'IPv4',
    analyzedAt: '2026-12-17T20:30:00.000Z',
    summaryEn: 'Zero DShield reports and not listed on Feodo Tracker.',
    rows: [
      { labelEn: 'IP Address', valueEn: '8.8.8.8 (IPv4)', descEn: 'Evaluated IP', statusEn: 'Completed' },
      { labelEn: 'Feodo Tracker', valueEn: 'Not Listed', descEn: 'Botnet C2 check', statusEn: 'Not Listed' }
    ]
  });
  assert.ok(Buffer.isBuffer(buf));
  assert.ok(buf.length > 5000);
  assert.equal(buf.subarray(0, 5).toString('ascii'), '%PDF-');
});
