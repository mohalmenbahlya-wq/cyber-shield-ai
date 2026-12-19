import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  evaluatePasswordSecurity,
  detectArabicPatterns,
  queryHibpRange,
  generateSecurePassword,
  checkHibpRateLimit,
  resetHibpRateLimitForTests
} from '../src/services/passwordLab.js';
import { generatePasswordSecurityPdf } from '../src/services/pdfReport.js';

test('zxcvbn evaluates very weak, Arabic-patterned, and cryptographically strong passwords accurately', () => {
  const weak = evaluatePasswordSecurity('123456');
  assert.equal(weak.engine, 'zxcvbn');
  assert.equal(weak.simulated, false);
  assert.equal(weak.passwordStored, false);
  assert.equal(weak.rating.level, 0);
  assert.equal(weak.rating.labelAr, 'ضعيفة جداً');
  assert.equal(weak.weakPatterns.find((p) => p.id === 'sequence').detected, true);
  assert.ok(weak.issues.length >= 2);
  // Never echo the password back
  assert.ok(!JSON.stringify(weak).includes('123456'));

  const strongPwd = generateSecurePassword({ length: 22, uppercase: true, lowercase: true, numbers: true, symbols: true });
  assert.equal(strongPwd.length, 22);
  const strong = evaluatePasswordSecurity(strongPwd);
  assert.equal(strong.rating.level, 4);
  assert.equal(strong.rating.labelAr, 'قوية جداً');
  assert.equal(strong.crackSimulation.length, 4);
});

test('weak pattern detector catches repeat, sequence, dictionary, date, and keyboard spatial walks', () => {
  assert.equal(evaluatePasswordSecurity('aaaa1111').weakPatterns.find((p) => p.id === 'repeat').detected, true);
  assert.equal(evaluatePasswordSecurity('abcd1234').weakPatterns.find((p) => p.id === 'sequence').detected, true);
  assert.equal(evaluatePasswordSecurity('password').weakPatterns.find((p) => p.id === 'dictionary').detected, true);
  assert.equal(evaluatePasswordSecurity('ali199805').weakPatterns.find((p) => p.id === 'date').detected, true);
  assert.equal(evaluatePasswordSecurity('qwertyuiop').weakPatterns.find((p) => p.id === 'spatial').detected, true);
});

test('Arabic pattern analyzer detects Arabic words, Arabizi, Arabic keyboard walks, and Iraqi phone patterns', () => {
  const arWord = detectArabicPatterns('بغداد1999');
  assert.equal(arWord.detected, true);
  assert.ok(arWord.findings.some((f) => f.type === 'arabic_word'));

  const arabizi = detectArabicPatterns('habibiBaghdad2025');
  assert.equal(arabizi.detected, true);
  assert.ok(arabizi.findings.some((f) => f.type === 'arabizi_word'));

  const arKeyboard = detectArabicPatterns('ضصثقفغ');
  assert.equal(arKeyboard.detected, true);
  assert.ok(arKeyboard.findings.some((f) => f.type === 'arabic_keyboard'));

  const phone = detectArabicPatterns('07812345678');
  assert.equal(phone.detected, true);
  assert.ok(phone.findings.some((f) => f.type === 'iraqi_phone'));
});

test('breachCount > 0 caps password rating honestly and flags critical HIBP breach issue', () => {
  const strongCandidate = generateSecurePassword({ length: 20 });
  const breached = evaluatePasswordSecurity(strongCandidate, { breachCount: 540 });
  assert.equal(breached.rating.level, 0);
  assert.equal(breached.rating.labelAr, 'ضعيفة جداً');
  assert.ok(breached.issues.some((i) => i.id === 'hibp_breach' && i.severity === 'critical'));
});

test('queryHibpRange enforces strict 5-char k-Anonymity prefix and verifies live HIBP lookup for known leaked password', async () => {
  // Reject full hash or raw password!
  await assert.rejects(() => queryHibpRange('password123'), (err) => err.statusCode === 400);
  await assert.rejects(
    () => queryHibpRange('5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8'),
    (err) => err.statusCode === 400
  );

  // Known test password "password" -> SHA-1 5BAA6 1E4C9B93F3F0682250B6CF8331B7EE68FD8
  const fullSha1 = crypto.createHash('sha1').update('password', 'utf8').digest('hex').toUpperCase();
  const prefix = fullSha1.slice(0, 5);
  const suffix = fullSha1.slice(5);

  const rangeRes = await queryHibpRange(prefix);
  assert.equal(rangeRes.available, true);
  assert.equal(rangeRes.prefix, prefix);
  assert.equal(rangeRes.padded, true);
  assert.ok(rangeRes.count > 100);
  const matchedLine = rangeRes.rangeText.split('\n').find((line) => line.startsWith(`${suffix}:`));
  assert.ok(matchedLine, 'Expected HIBP k-Anonymity range to contain suffix for known leaked password');
  const breachCount = Number(matchedLine.split(':')[1]);
  assert.ok(breachCount > 1000000);
});

test('HIBP rate limiter enforces per-IP limits cleanly', () => {
  resetHibpRateLimitForTests();
  const now = Date.now();
  for (let i = 0; i < 60; i += 1) {
    assert.equal(checkHibpRateLimit('198.51.100.7', now).ok, true);
  }
  const blocked = checkHibpRateLimit('198.51.100.7', now);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  resetHibpRateLimitForTests();
});

test('generatePasswordSecurityPdf generates a valid Arabic PDF buffer without leaking password', async () => {
  const analysis = evaluatePasswordSecurity('Baghdad1999', { breachCount: 42 });
  const pdfBuf = await generatePasswordSecurityPdf({
    ...analysis,
    breach: { status: 'pwned', count: 42 }
  });
  assert.ok(Buffer.isBuffer(pdfBuf));
  assert.equal(pdfBuf.subarray(0, 5).toString('utf8'), '%PDF-');
  assert.ok(pdfBuf.length > 15000); // Includes embedded Tajawal Arabic TTF font
  assert.ok(!pdfBuf.toString('latin1').includes('Baghdad1999'));
});
