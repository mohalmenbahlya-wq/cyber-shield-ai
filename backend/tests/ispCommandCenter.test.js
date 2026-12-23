import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  loginIspUser,
  validateIspCookieToken,
  logoutIspSession,
  changeIspUserPassword,
  verifyIspAgentToken,
  resetIspAuthStateForTests,
  ISP_COOKIE_NAME
} from '../src/services/ispAuth.js';
import {
  ingestAgentTelemetry,
  getIspOverview,
  getIspHistory,
  handleAgentConnected,
  handleAgentDisconnected,
  validateIngestReplayGuard,
  verifyExpectedRouterId,
  recordIngestAuthFailure,
  parseRouterOsUptimeSeconds,
  resetIspEngineForTests
} from '../src/services/ispEngine.js';
import { resetIspMemoryForTests, findIspUserByUsername, listIspAuditLogs } from '../src/services/ispDb.js';

test('ISP Auth hashes password with bcrypt, locks brute force, validates HttpOnly cookies, changes password & revokes sessions', async () => {
  const prevU = process.env.ISP_ADMIN_USERNAME;
  const prevP = process.env.ISP_ADMIN_PASSWORD;
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  process.env.ISP_ADMIN_USERNAME = 'isp_operator';
  process.env.ISP_ADMIN_PASSWORD = 'StrongTestPassword!2026';
  resetIspMemoryForTests();
  resetIspAuthStateForTests();

  try {
    // Brute-force lockout after 5 wrong attempts
    for (let i = 0; i < 4; i += 1) {
      const bad = await loginIspUser({ username: 'isp_operator', password: 'wrong', clientIp: '10.1.1.9' });
      assert.equal(bad.ok, false);
      assert.equal(bad.statusCode, 401);
    }
    const locked = await loginIspUser({ username: 'isp_operator', password: 'wrong', clientIp: '10.1.1.9' });
    assert.equal(locked.statusCode, 429);
    assert.equal(locked.locked, true);

    // Verify stored hash is bcrypt (NOT plaintext!)
    const stored = await findIspUserByUsername('isp_operator');
    assert.ok(stored);
    assert.notEqual(stored.password_hash, 'StrongTestPassword!2026');
    assert.match(stored.password_hash, /^\$2[aby]\$/);

    // Different IP can log in cleanly and gets HttpOnly SameSite=Strict cookie
    const s1 = await loginIspUser({ username: 'isp_operator', password: 'StrongTestPassword!2026', clientIp: '10.1.1.10' });
    assert.equal(s1.ok, true);
    assert.match(s1.cookieHeader, /HttpOnly/i);
    assert.match(s1.cookieHeader, /SameSite=Strict/i);
    assert.equal(s1.user.role, 'viewer');

    const s2 = await loginIspUser({ username: 'isp_operator', password: 'StrongTestPassword!2026', clientIp: '10.1.1.11' });
    assert.equal(s2.ok, true);

    const cookie1 = `${ISP_COOKIE_NAME}=${encodeURIComponent(s1.rawToken)}`;
    const cookie2 = `${ISP_COOKIE_NAME}=${encodeURIComponent(s2.rawToken)}`;
    const validated1 = await validateIspCookieToken(cookie1, { ipAddress: '10.1.1.10' });
    assert.ok(validated1);

    // Change password revokes s2 while keeping s1 active
    const changed = await changeIspUserPassword({
      userId: s1.user.id,
      currentTokenHash: validated1.tokenHash,
      currentPassword: 'StrongTestPassword!2026',
      newPassword: 'BrandNewStrongPassword#2027',
      clientIp: '10.1.1.10'
    });
    assert.equal(changed.ok, true);
    assert.equal(await validateIspCookieToken(cookie2), null);
    assert.ok(await validateIspCookieToken(cookie1));

    // Logout revokes s1
    await logoutIspSession({ cookieHeader: cookie1, clientIp: '10.1.1.10' });
    assert.equal(await validateIspCookieToken(cookie1), null);

    // Audit log recorded all actions
    const logs = await listIspAuditLogs(20);
    assert.ok(logs.some((l) => l.action === 'login_failed_locked'));
    assert.ok(logs.some((l) => l.action === 'password_changed'));
    assert.ok(logs.some((l) => l.action === 'logout'));
  } finally {
    resetIspMemoryForTests();
    resetIspAuthStateForTests();
    if (prevU === undefined) delete process.env.ISP_ADMIN_USERNAME; else process.env.ISP_ADMIN_USERNAME = prevU;
    if (prevP === undefined) delete process.env.ISP_ADMIN_PASSWORD; else process.env.ISP_ADMIN_PASSWORD = prevP;
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('ISP Agent token uses timing-safe check and engine tracks honest disconnected state, Dual WAN outages & smart alerts', async () => {
  const prevTok = process.env.ISP_AGENT_TOKEN;
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  process.env.ISP_AGENT_TOKEN = crypto.randomBytes(16).toString('hex');
  resetIspMemoryForTests();
  resetIspEngineForTests();

  try {
    assert.equal(verifyIspAgentToken('wrong'), false);
    assert.equal(verifyIspAgentToken(process.env.ISP_AGENT_TOKEN), true);

    // Strictly disconnected before any agent connects (ZERO fake live data!)
    const initial = await getIspOverview();
    assert.equal(initial.status, 'disconnected');
    assert.equal(initial.telemetry, null);

    await handleAgentConnected({ info: { model: 'RB2011UiAS', routerOsVersion: 'RouterOS 7.24.6' } });

    // Baseline healthy frame (both WANs UP)
    await ingestAgentTelemetry({
      cpuLoad: 22,
      ramTotalBytes: 128 * 1024 * 1024,
      ramUsedBytes: 42 * 1024 * 1024,
      uptimeText: '12d4h',
      pppoeActive: 84,
      pppoeTotal: 96,
      activeConnections: 1450,
      wan1: { name: 'ether1-ISP1', up: true, rxBps: 20e6, txBps: 4e6, capacityBps: 100e6 },
      wan2: { name: 'ether2-ISP2', up: true, rxBps: 10e6, txBps: 2e6, capacityBps: 100e6 },
      interfaces: [{ name: 'ether1-ISP1', type: 'ether', running: true, disabled: false, rxBps: 20e6, txBps: 4e6 }]
    });

    // WAN 2 drops + CPU spikes + RAM low
    const downEvt = await ingestAgentTelemetry({
      cpuLoad: 92,
      ramTotalBytes: 128 * 1024 * 1024,
      ramUsedBytes: 118 * 1024 * 1024,
      uptimeText: '12d4h',
      pppoeActive: 80,
      pppoeTotal: 96,
      activeConnections: 2100,
      wan1: { name: 'ether1-ISP1', up: true, rxBps: 30e6, txBps: 5e6, capacityBps: 100e6 },
      wan2: { name: 'ether2-ISP2', up: false, rxBps: 0, txBps: 0, capacityBps: 100e6 }
    });
    assert.ok(downEvt.newAlerts.some((a) => a.category === 'wan2_down'));
    assert.ok(downEvt.newAlerts.some((a) => a.category === 'high_cpu'));
    assert.ok(downEvt.newAlerts.some((a) => a.category === 'low_ram'));

    // WAN 2 recovers -> closes outage with duration
    await ingestAgentTelemetry({
      cpuLoad: 30,
      ramTotalBytes: 128 * 1024 * 1024,
      ramUsedBytes: 50 * 1024 * 1024,
      wan1: { name: 'ether1-ISP1', up: true, rxBps: 20e6, txBps: 4e6 },
      wan2: { name: 'ether2-ISP2', up: true, rxBps: 10e6, txBps: 2e6 }
    });

    const ov = await getIspOverview();
    assert.equal(ov.status, 'connected');
    assert.equal(ov.outages.length, 1);
    assert.equal(ov.outages[0].wan_name, 'ether2-ISP2');
    assert.ok(ov.outages[0].duration_seconds >= 1);

    const hist = await getIspHistory('daily');
    assert.equal(hist.points.length, 3);
    assert.ok(hist.summary.peakRx >= 30e6);

    await handleAgentDisconnected({ reason: 'Test shutdown' });
    assert.equal((await getIspOverview()).status, 'disconnected');

    // Direct HTTPS POST replay guard, stale timestamp, routerId check & AUTHENTICATION FAILED state
    assert.equal(parseRouterOsUptimeSeconds('2w3d1h2m10s'), 2 * 604800 + 3 * 86400 + 3600 + 120 + 10);
    assert.equal(validateIngestReplayGuard({ nonce: 'n-123', sentAt: Math.floor(Date.now() / 1000) }).ok, true);
    assert.equal(validateIngestReplayGuard({ nonce: 'n-123' }).ok, false); // duplicate replay blocked!
    assert.equal(validateIngestReplayGuard({ nonce: 'n-old', sentAt: Math.floor(Date.now() / 1000) - 900 }).ok, false); // stale blocked!

    const prevRid = process.env.ISP_ROUTER_ID;
    process.env.ISP_ROUTER_ID = 'RB2011-MAIN';
    try {
      assert.equal(verifyExpectedRouterId('WRONG-ROUTER').ok, false);
      assert.equal(verifyExpectedRouterId('RB2011-MAIN').ok, true);
    } finally {
      if (prevRid === undefined) delete process.env.ISP_ROUTER_ID; else process.env.ISP_ROUTER_ID = prevRid;
    }

    await recordIngestAuthFailure({ ipAddress: '203.0.113.5', reason: 'Invalid ISP_AGENT_TOKEN' });
    const afterFail = await getIspOverview();
    assert.equal(afterFail.status, 'auth_failed');
    assert.ok(afterFail.lastAuthFailureReason);
  } finally {
    resetIspMemoryForTests();
    resetIspEngineForTests();
    if (prevTok === undefined) delete process.env.ISP_AGENT_TOKEN; else process.env.ISP_AGENT_TOKEN = prevTok;
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('POST /api/isp/ingest returns RFC 9110 WWW-Authenticate header on 401 and accepts valid Bearer telemetry', async () => {
  const expressMod = await import('express');
  const httpMod = await import('node:http');
  const { default: ispRouter } = await import('../src/routes/ispRoutes.js');

  const prevTok = process.env.ISP_AGENT_TOKEN;
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  process.env.ISP_AGENT_TOKEN = 'test_router_bearer_secret_2026';
  resetIspMemoryForTests();
  resetIspEngineForTests();

  const app = expressMod.default();
  app.use(expressMod.default.json());
  app.use('/api/isp', ispRouter);
  const srv = httpMod.createServer(app);
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  const base = `http://127.0.0.1:${port}/api/isp/ingest`;

  try {
    // 1) Missing token -> 401 + WWW-Authenticate
    const rMissing = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ routerId: 'RB2011-MAIN' })
    });
    assert.equal(rMissing.status, 401);
    assert.match(rMissing.headers.get('www-authenticate') || '', /^Bearer /);

    // 2) Placeholder token -> 401 + WWW-Authenticate + clear reason
    const rPlace = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer PASTE_YOUR_ISP_AGENT_TOKEN' },
      body: JSON.stringify({ routerId: 'RB2011-MAIN' })
    });
    assert.equal(rPlace.status, 401);
    assert.match(rPlace.headers.get('www-authenticate') || '', /^Bearer realm="cybershield-isp"/);
    assert.match((await rPlace.json()).error, /Placeholder/i);

    // 3) Valid Bearer token -> 200 CONNECTED LIVE
    const rOk = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test_router_bearer_secret_2026' },
      body: JSON.stringify({
        routerId: 'RB2011-MAIN',
        nonce: 'rb2011-unique-nonce-1',
        cpuLoad: 18,
        ramTotalBytes: 134217728,
        ramFreeBytes: 94371840,
        uptimeText: '3d2h10m',
        pppoeActive: 42,
        pppoeTotal: 50,
        activeConnections: 820,
        wan1: { name: 'ether1', up: true, rxBytes: 100000, txBytes: 50000, rxBps: 12000000, txBps: 3000000 },
        wan2: { name: 'ether2', up: true, rxBytes: 80000, txBytes: 20000, rxBps: 8000000, txBps: 1500000 }
      })
    });
    assert.equal(rOk.status, 200);
    const okJson = await rOk.json();
    assert.equal(okJson.ok, true);
    assert.equal(okJson.status, 'CONNECTED LIVE');

    // 4) Replayed nonce -> 409 Conflict
    const rReplay = await fetch(base, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test_router_bearer_secret_2026' },
      body: JSON.stringify({ routerId: 'RB2011-MAIN', nonce: 'rb2011-unique-nonce-1', cpuLoad: 18 })
    });
    assert.equal(rReplay.status, 409);
  } finally {
    srv.close();
    resetIspMemoryForTests();
    resetIspEngineForTests();
    if (prevTok === undefined) delete process.env.ISP_AGENT_TOKEN; else process.env.ISP_AGENT_TOKEN = prevTok;
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});
