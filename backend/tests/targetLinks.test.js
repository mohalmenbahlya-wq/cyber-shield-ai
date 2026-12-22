import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  authenticateAdminAccessCode,
  resetLoginAttemptsForTests,
  verifyAdminToken,
  revokeAdminToken
} from '../src/services/auth.js';
import {
  createTargetLinkSession,
  getPublicSessionMetadata,
  submitConsentedTelemetry,
  revokeTargetLinkSession,
  deleteTargetLinkSession,
  listTargetLinkSessions
} from '../src/services/targetLinks.js';
import { generateTargetLinkPdf } from '../src/services/pdfReport.js';
import { normalizeDatabaseUrl } from '../src/services/db.js';

test('Admin passcode authentication verifies dynamic env code, blocks brute-force, and recovers after lockout', async () => {
  const testCode = crypto.randomBytes(12).toString('hex');
  const prevCode = process.env.ADMIN_ACCESS_CODE;
  const prevMax = process.env.AUTH_MAX_ATTEMPTS;
  const prevLock = process.env.AUTH_LOCKOUT_MS;

  process.env.ADMIN_ACCESS_CODE = testCode;
  process.env.AUTH_MAX_ATTEMPTS = '3';
  process.env.AUTH_LOCKOUT_MS = '60';
  resetLoginAttemptsForTests();

  try {
    const r1 = authenticateAdminAccessCode({ accessCode: 'wrong-1', clientIp: '10.0.0.5' });
    assert.equal(r1.ok, false);
    assert.equal(r1.statusCode, 401);
    assert.equal(r1.attemptsRemaining, 2);

    const r2 = authenticateAdminAccessCode({ accessCode: 'wrong-2', clientIp: '10.0.0.5' });
    assert.equal(r2.ok, false);
    assert.equal(r2.statusCode, 401);
    assert.equal(r2.attemptsRemaining, 1);

    // 3rd failure locks client IP temporarily (HTTP 429)
    const r3 = authenticateAdminAccessCode({ accessCode: 'wrong-3', clientIp: '10.0.0.5' });
    assert.equal(r3.ok, false);
    assert.equal(r3.statusCode, 429);
    assert.equal(r3.locked, true);

    // Even the real code must be rejected during lockout
    const duringLock = authenticateAdminAccessCode({ accessCode: testCode, clientIp: '10.0.0.5' });
    assert.equal(duringLock.ok, false);
    assert.equal(duringLock.statusCode, 429);

    // Wait for lockout window to expire (60ms)
    await new Promise((resolve) => setTimeout(resolve, 90));

    const ok = authenticateAdminAccessCode({ accessCode: testCode, clientIp: '10.0.0.5' });
    assert.equal(ok.ok, true);
    assert.ok(ok.token);
    const verified = verifyAdminToken(ok.token);
    assert.equal(verified.role, 'admin');
    assert.ok(verified.jti);

    // Server-side logout revokes token immediately!
    assert.equal(revokeAdminToken(ok.token), true);
    assert.equal(verifyAdminToken(ok.token), null);
  } finally {
    resetLoginAttemptsForTests();
    if (prevCode === undefined) delete process.env.ADMIN_ACCESS_CODE;
    else process.env.ADMIN_ACCESS_CODE = prevCode;
    if (prevMax === undefined) delete process.env.AUTH_MAX_ATTEMPTS;
    else process.env.AUTH_MAX_ATTEMPTS = prevMax;
    if (prevLock === undefined) delete process.env.AUTH_LOCKOUT_MS;
    else process.env.AUTH_LOCKOUT_MS = prevLock;
  }
});

test('Target Link Intelligence enforces consent-first telemetry, PDF export, and deletion', async () => {
  const session = await createTargetLinkSession({ label: 'Unit Test Session', expiresInHours: 1 });
  assert.ok(session.id.startsWith('TL-'));
  assert.ok(session.token.length >= 20);

  const pub = await getPublicSessionMetadata(session.token);
  assert.equal(pub.label, 'Unit Test Session');
  assert.equal(pub.status, 'pending');

  // Must reject without explicit consent
  await assert.rejects(
    () =>
      submitConsentedTelemetry({
        token: session.token,
        consentConfirmed: false,
        reqIp: '127.0.0.1',
        userAgent: 'Mozilla/5.0'
      }),
    (err) => err.statusCode === 400
  );

  // Accepts with explicit consent, omits GPS/Battery unless opted-in
  const res = await submitConsentedTelemetry({
    token: session.token,
    consentConfirmed: true,
    clientData: {
      screenResolution: '1920 × 1080',
      connectionInfo: '4g (~10 Mbps)',
      gpsConsented: false,
      batteryConsented: false
    },
    reqIp: '127.0.0.1',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36'
  });

  assert.equal(res.accepted, true);
  assert.equal(res.submission.deviceType, 'Desktop');
  assert.equal(res.submission.os, 'Windows 10/11');
  assert.equal(res.submission.gps, null);
  assert.equal(res.submission.battery, null);

  // PDF generation
  const { sessions } = await listTargetLinkSessions();
  const updated = sessions.find((s) => s.id === session.id);
  const pdfBuf = await generateTargetLinkPdf(updated);
  assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');

  // Clean delete
  const del = await deleteTargetLinkSession(session.id);
  assert.equal(del.deleted, true);
});

test('Target Link Intelligence enforces single-use policy, browser security audit, and instant revocation', async () => {
  const singleSession = await createTargetLinkSession({
    label: 'Single-Use Competition Demo',
    expiresInHours: 2,
    options: {
      singleUse: true,
      includeBrowserAudit: true,
      includeLatencyTest: true,
      includeThreatIntel: true,
      offerGpsOptIn: false,
      offerBatteryOptIn: false
    }
  });

  try {
    const meta = await getPublicSessionMetadata(singleSession.token);
    assert.equal(meta.options.singleUse, true);
    assert.equal(meta.options.offerGpsOptIn, false);

    const sub = await submitConsentedTelemetry({
      token: singleSession.token,
      consentConfirmed: true,
      clientData: {
        screenResolution: '1440 × 900',
        connectionInfo: '4g',
        latencyMs: 42,
        browserSecurity: {
          secureContext: true,
          webCryptoSupported: true,
          cookiesEnabled: true,
          timezone: 'Asia/Baghdad',
          language: 'ar-IQ',
          hardwareConcurrency: 8,
          pixelRatio: 2
        }
      },
      reqIp: '127.0.0.1',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Version/18.1 Safari/605.1.15'
    });
    assert.equal(sub.accepted, true);
    assert.equal(sub.singleUseClosed, true);
    assert.equal(sub.submission.latencyMs, 42);
    assert.equal(sub.submission.browserSecurity.timezone, 'Asia/Baghdad');
    assert.equal(sub.submission.threatIntel.standing, 'private-local');

    // Second open or submission on single-use link must be rejected (HTTP 410)
    await assert.rejects(() => getPublicSessionMetadata(singleSession.token), (err) => err.statusCode === 410);
  } finally {
    await deleteTargetLinkSession(singleSession.id);
  }

  // Test instant admin revocation
  const revSession = await createTargetLinkSession({ label: 'Revoke Test', expiresInHours: 1 });
  try {
    const rev = await revokeTargetLinkSession(revSession.id);
    assert.equal(rev.revoked, true);
    assert.equal(rev.session.status, 'revoked');
    await assert.rejects(() => getPublicSessionMetadata(revSession.token), (err) => err.statusCode === 410);
  } finally {
    await deleteTargetLinkSession(revSession.id);
  }
});

test('normalizeDatabaseUrl repairs truncated Supabase /postgre path safely', () => {
  assert.equal(
    normalizeDatabaseUrl('postgresql://postgres.abc:pass@aws-0-eu-central-1.pooler.supabase.com:5432/postgre'),
    'postgresql://postgres.abc:pass@aws-0-eu-central-1.pooler.supabase.com:5432/postgres'
  );
  assert.equal(
    normalizeDatabaseUrl('postgresql://user:pass@localhost:5432/customdb'),
    'postgresql://user:pass@localhost:5432/customdb'
  );
});
