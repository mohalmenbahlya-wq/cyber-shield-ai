import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import sovereignRouter from '../src/routes/sovereignRoutes.js';
import {
  authenticateAdminAccessCode,
  resetLoginAttemptsForTests,
  resetSessionRevocationForTests
} from '../src/services/auth.js';
import { resetSovereignVaultForTests } from '../src/services/sovereignVault.js';
import {
  generateTotpCode,
  isIpBanned,
  recordApiTelemetry,
  resetControlPlaneForTests
} from '../src/services/sovereignControlPlane.js';

function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/sovereign', sovereignRouter);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, base: `http://127.0.0.1:${server.address().port}/api/sovereign` });
    });
  });
}

test('Owner-Only RBAC blocks non-owner Admins (403) and forbids creating another Owner', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevOwner = process.env.OWNER_ACCESS_CODE;
  const prevAdmin = process.env.ADMIN_ACCESS_CODE;
  delete process.env.DATABASE_URL;
  process.env.OWNER_ACCESS_CODE = 'OwnerMaster#2027';
  process.env.ADMIN_ACCESS_CODE = 'StandardAdmin#2027';
  resetSovereignVaultForTests();
  resetControlPlaneForTests();
  resetLoginAttemptsForTests();
  resetSessionRevocationForTests();

  const { server, base } = await startTestServer();
  try {
    // Standard non-owner admin token MUST receive 403 Forbidden on Sovereign Super Admin routes
    const stdAdmin = authenticateAdminAccessCode({ accessCode: 'StandardAdmin#2027', clientIp: '10.0.0.2' });
    assert.equal(stdAdmin.ok, true);
    assert.equal(stdAdmin.user.role, 'admin');

    const forbidden = await fetch(`${base}/overview`, {
      headers: { Authorization: `Bearer ${stdAdmin.token}` }
    });
    assert.equal(forbidden.status, 403);

    const forbiddenCp = await fetch(`${base}/control-plane`, {
      headers: { Authorization: `Bearer ${stdAdmin.token}` }
    });
    assert.equal(forbiddenCp.status, 403);

    // Real Owner login succeeds with role === 'owner'
    const ownerRes = await fetch(`${base}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessCode: 'OwnerMaster#2027' })
    });
    assert.equal(ownerRes.status, 200);
    const ownerJson = await ownerRes.json();
    assert.equal(ownerJson.ok, true);
    assert.equal(ownerJson.user.role, 'owner');

    // Attempt to create another 'owner' user is rejected (400)
    const badRole = await fetch(`${base}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerJson.token}` },
      body: JSON.stringify({ username: 'second', displayName: 'Second', role: 'owner', password: 'StrongPassword123' })
    });
    assert.equal(badRole.status, 400);
  } finally {
    server.close();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevOwner !== undefined) process.env.OWNER_ACCESS_CODE = prevOwner; else delete process.env.OWNER_ACCESS_CODE;
    if (prevAdmin !== undefined) process.env.ADMIN_ACCESS_CODE = prevAdmin; else delete process.env.ADMIN_ACCESS_CODE;
  }
});

test('Real RFC 6238 TOTP MFA enrollment, enforcement on login, and disable lifecycle', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevOwner = process.env.OWNER_ACCESS_CODE;
  delete process.env.DATABASE_URL;
  process.env.OWNER_ACCESS_CODE = 'OwnerMfaSecret!99';
  resetSovereignVaultForTests();
  resetControlPlaneForTests();
  resetLoginAttemptsForTests();
  resetSessionRevocationForTests();

  const { server, base } = await startTestServer();
  try {
    const login1 = await (await fetch(`${base}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessCode: 'OwnerMfaSecret!99' })
    })).json();
    assert.equal(login1.ok, true);

    // 1. Begin MFA setup
    const setup = await (await fetch(`${base}/mfa/setup`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${login1.token}` }
    })).json();
    assert.equal(setup.ok, true);
    assert.ok(setup.secret.length >= 16);
    assert.ok(setup.otpauthUri.startsWith('otpauth://totp/'));

    // 2. Confirm with wrong code fails (400)
    const badConfirm = await fetch(`${base}/mfa/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login1.token}` },
      body: JSON.stringify({ totpCode: '000000' })
    });
    assert.equal(badConfirm.status, 400);

    // 3. Confirm with real computed RFC 6238 TOTP code succeeds
    const validTotp = generateTotpCode(setup.secret);
    const okConfirm = await (await fetch(`${base}/mfa/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login1.token}` },
      body: JSON.stringify({ totpCode: validTotp })
    })).json();
    assert.equal(okConfirm.ok, true);
    assert.equal(okConfirm.enabled, true);

    // 4. Subsequent Owner login WITHOUT totpCode MUST challenge mfaRequired & NOT issue token
    const challenge = await (await fetch(`${base}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessCode: 'OwnerMfaSecret!99' })
    })).json();
    assert.equal(challenge.ok, false);
    assert.equal(challenge.mfaRequired, true);
    assert.equal(challenge.token, undefined);

    // 5. Login WITH valid TOTP code issues Owner token
    const loginMfa = await (await fetch(`${base}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessCode: 'OwnerMfaSecret!99', totpCode: generateTotpCode(setup.secret) })
    })).json();
    assert.equal(loginMfa.ok, true);
    assert.equal(loginMfa.mfaVerified, true);
    assert.ok(loginMfa.token);

    // 6. Disable MFA with valid TOTP code
    const dis = await (await fetch(`${base}/mfa/disable`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginMfa.token}` },
      body: JSON.stringify({ totpCode: generateTotpCode(setup.secret) })
    })).json();
    assert.equal(dis.ok, true);
    assert.equal(dis.enabled, false);
  } finally {
    server.close();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevOwner !== undefined) process.env.OWNER_ACCESS_CODE = prevOwner; else delete process.env.OWNER_ACCESS_CODE;
  }
});

test('Full Control Plane: Pages/Tools, Custom Pages, Plugins, Design/i18n, Rollback, Masked API Keys, Users, IP Ban & Audit Log', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevOwner = process.env.OWNER_ACCESS_CODE;
  const prevSerp = process.env.SERPAPI_API_KEY;
  delete process.env.DATABASE_URL;
  delete process.env.SERPAPI_API_KEY;
  process.env.OWNER_ACCESS_CODE = 'OwnerFullSuite!2027';
  resetSovereignVaultForTests();
  resetControlPlaneForTests();
  resetLoginAttemptsForTests();
  resetSessionRevocationForTests();

  const { server, base } = await startTestServer();
  try {
    const auth = await (await fetch(`${base}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessCode: 'OwnerFullSuite!2027' })
    })).json();
    const hdrs = { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` };

    // 1. Create initial baseline snapshot
    const snap1 = await (await fetch(`${base}/snapshots`, {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ label: 'Initial Clean Baseline' })
    })).json();
    assert.equal(snap1.ok, true);

    // 2. Publish live changes: custom page, plugin, design colors, i18n overrides, IP ban
    const cpPut = await (await fetch(`${base}/control-plane`, {
      method: 'PUT',
      headers: hdrs,
      body: JSON.stringify({
        createAutoSnapshot: true,
        snapshotLabel: 'Before Custom Launch',
        customPages: [{ slug: 'threat-brief', titleAr: 'ملخص التهديدات', titleEn: 'Threat Brief', bodyAr: 'محتوى مباشر', bodyEn: 'Live content', visible: true, enabled: true }],
        plugins: [{ id: 'plg_1', nameAr: 'رادار سريع', nameEn: 'Quick Radar', placement: 'dashboard', targetUrl: '/app/p/threat-brief', badge: 'VIP', enabled: true }],
        design: { preset: 'obsidian-gold', primaryAccent: '#f59e0b', animationsMode: 'reduced' },
        i18nOverrides: { ar: { 'dashboard.title': 'غرفة القيادة السيادية' }, en: { 'dashboard.title': 'Sovereign HQ' } },
        bannedIps: [{ ip: '203.0.113.99', reason: 'Scanner abuse' }]
      })
    })).json();
    assert.equal(cpPut.ok, true);
    assert.equal(isIpBanned('203.0.113.99'), true);

    // 3. Public config reflects live changes AND strips bannedIps & MFA secrets!
    const pub = await (await fetch(`${base}/public-config`)).json();
    assert.equal(pub.ok, true);
    assert.equal(pub.controlPlane.customPages.length, 1);
    assert.equal(pub.controlPlane.plugins.length, 1);
    assert.equal(pub.controlPlane.design.preset, 'obsidian-gold');
    assert.equal(pub.controlPlane.i18nOverrides.ar['dashboard.title'], 'غرفة القيادة السيادية');
    assert.equal('bannedIps' in pub.controlPlane, false);
    assert.equal('mfa' in pub.controlPlane, false);

    // 4. Rollback to baseline snapshot restores clean state cleanly!
    const restored = await (await fetch(`${base}/snapshots/${snap1.snapshot.id}/restore`, {
      method: 'POST',
      headers: hdrs
    })).json();
    assert.equal(restored.ok, true);
    assert.equal(restored.controlPlane.customPages.length, 0);
    assert.equal(restored.controlPlane.plugins.length, 0);

    // 5. Save encrypted API key override -> NEVER exposed in plaintext!
    const secretVal = 'ULTRA-SECRET-SERP-KEY-987654';
    const saveKey = await (await fetch(`${base}/integrations/secret`, {
      method: 'PUT',
      headers: hdrs,
      body: JSON.stringify({ envVar: 'SERPAPI_API_KEY', secretValue: secretVal })
    })).json();
    assert.equal(saveKey.ok, true);
    const intRaw = JSON.stringify(saveKey);
    assert.equal(intRaw.includes(secretVal), false, 'Plaintext API key MUST NEVER appear in HTTP response!');
    const serpEntry = saveKey.integrations.find((x) => x.id === 'serpapi');
    assert.equal(serpEntry.configured, true);

    // 6. Create, Ban & Delete Managed User
    const uCreate = await (await fetch(`${base}/users`, {
      method: 'POST',
      headers: hdrs,
      body: JSON.stringify({ username: 'soc_analyst', displayName: 'SOC Analyst', role: 'analyst', password: 'AnalystPassword!99' })
    })).json();
    assert.equal(uCreate.ok, true);
    const uBan = await (await fetch(`${base}/users/${uCreate.user.id}`, {
      method: 'PUT',
      headers: hdrs,
      body: JSON.stringify({ status: 'banned' })
    })).json();
    assert.equal(uBan.user.status, 'banned');
    const uDel = await (await fetch(`${base}/users/${uCreate.user.id}`, {
      method: 'DELETE',
      headers: hdrs
    })).json();
    assert.equal(uDel.deleted, true);

    // 7. Telemetry & Immutable Audit Log
    recordApiTelemetry({ method: 'GET', path: '/api/health', statusCode: 200, latencyMs: 12, ip: '127.0.0.1' });
    recordApiTelemetry({ method: 'POST', path: '/api/fail', statusCode: 500, latencyMs: 45, ip: '127.0.0.1', errorMessage: 'Sample error' });
    const mon = await (await fetch(`${base}/monitor`, { headers: hdrs })).json();
    assert.equal(mon.ok, true);
    assert.ok(mon.api.totalRequests >= 2);
    assert.ok(mon.api.recentErrors.length >= 1);

    const audit = await (await fetch(`${base}/audit-log?limit=30`, { headers: hdrs })).json();
    assert.equal(audit.ok, true);
    assert.ok(audit.entries.some((e) => e.action === 'snapshot_restored'));
    assert.ok(audit.entries.some((e) => e.action === 'integration_key_updated'));
    assert.ok(audit.entries.some((e) => e.action === 'user_created'));
  } finally {
    server.close();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevOwner !== undefined) process.env.OWNER_ACCESS_CODE = prevOwner; else delete process.env.OWNER_ACCESS_CODE;
    if (prevSerp !== undefined) process.env.SERPAPI_API_KEY = prevSerp; else delete process.env.SERPAPI_API_KEY;
  }
});
