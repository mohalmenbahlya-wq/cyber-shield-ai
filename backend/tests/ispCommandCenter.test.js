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
import {
  resetSectorEngineForTests,
  computeChannelEdgeGapMhz,
  diagnoseWirelessClient,
  ingestSectorTelemetry,
  getSectorsOverview,
  recordSpectrumScan,
  applySectorSafeChange,
  evaluateRollbackMonitor,
  rollbackSectorChangeById,
  pollPendingSectorCommands,
  upsertIspSector,
  isNonStandard5GhzFreq,
  requestSpectrumScan
} from '../src/services/ispSectorEngine.js';
import {
  resetTelegramStateForTests,
  getTelegramStatus,
  sendTelegramNocAlert
} from '../src/services/ispTelegram.js';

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

test('ISP NOC engine monitors ether1 & ether3 only (excludes ether2), detects PPPoE Flapping, Top 10 consumers, Hardware & Cyber Defense DDoS/Brute-Force', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  resetIspMemoryForTests();
  resetIspEngineForTests();
  resetSectorEngineForTests();

  try {
    // 1) Ingest frame containing ether1, ether2 (must be excluded!), ether3 + PPPoE users + Top Consumers + Hardware + Cyber Defense
    const res1 = await ingestAgentTelemetry({
      cpuLoad: 24,
      ramTotalBytes: 256 * 1024 * 1024,
      ramFreeBytes: 180 * 1024 * 1024,
      uptimeText: '7w3d',
      pppoeActive: 196,
      pppoeTotal: 206,
      activeConnections: 14500, // DDoS flood threshold (>= 12000)
      wan1: { name: 'ether1', up: true, rxBps: 180e6, txBps: 12e6, pingMs: 14.2, lossPct: 8.5 },
      wan2: { name: 'ether3', up: true, rxBps: 210e6, txBps: 9e6, pingMs: 19.6, lossPct: 0 },
      interfaces: [
        { name: 'ether1', type: 'ether', running: true, rxBps: 180e6, txBps: 12e6 },
        { name: 'ether2', type: 'ether', running: true, rxBps: 99e6, txBps: 9e6 },
        { name: 'ether3', type: 'ether', running: true, rxBps: 210e6, txBps: 9e6 }
      ],
      hardware: {
        voltage: 10.2, // abnormal low voltage alert
        temperature: 68, // high temp alert
        storageTotalBytes: 100 * 1024 * 1024,
        storageFreeBytes: 8 * 1024 * 1024, // 92% used -> alert
        queuesCount: 215
      },
      pppoeUsers: [
        { name: 'ali_net', ip: '10.10.1.10', callerId: 'AA:BB:CC:11:22:33', uptime: '5h20m' },
        { name: 'flappy_user', ip: '10.10.1.11', callerId: 'AA:BB:CC:44:55:66', uptime: '10m' }
      ],
      topConsumers: Array.from({ length: 12 }).map((_, i) => ({
        name: `sub-${i + 1}`,
        rxBps: (i + 1) * 2e6,
        txBps: 5e5,
        maxLimitBps: 30e6
      })),
      cyberDefense: {
        blockedIps: [{ ip: '185.220.101.4', list: 'ddos-blacklist', timeout: '1d' }],
        failedLogins: [
          { time: '10:00:01', service: 'winbox', srcIp: '45.155.205.12', message: 'login failure for user admin' },
          { time: '10:00:04', service: 'ssh', srcIp: '45.155.205.12', message: 'login failure for user root' },
          { time: '10:00:07', service: 'api', srcIp: '45.155.205.12', message: 'login failure for user admin' }
        ]
      }
    });

    // Dual WAN strictly tracks ether1 & ether3 while ALL router Ethernet ports appear in interfaces
    assert.equal(res1.sample.interfaces.length, 3);
    assert.equal(res1.sample.wan1Name, 'ether1');
    assert.equal(res1.sample.wan2Name, 'ether3');
    assert.equal(res1.sample.wan1PingMs, 14.2);
    assert.equal(res1.sample.wan1LossPct, 8.5);
    assert.equal(res1.peaks.wan1PeakRxBps, 180e6);
    assert.equal(res1.peaks.wan2PeakRxBps, 210e6);
    assert.ok(res1.peaks.wan1PeakAt);
    assert.ok(res1.monthCycle.dayOfMonth >= 1 && res1.monthCycle.dayOfMonth <= 31);
    assert.ok(res1.monthCycle.daysInMonth >= 28 && res1.monthCycle.daysInMonth <= 31);

    // Alerts fired for packet loss, hardware, DDoS flood & brute-force logins
    const cats = new Set(res1.newAlerts.map((a) => a.category));
    assert.ok(cats.has('wan1_loss'));
    assert.ok(cats.has('hw_voltage'));
    assert.ok(cats.has('hw_temp'));
    assert.ok(cats.has('hw_storage'));
    assert.ok(cats.has('ddos_flood'));
    assert.ok(cats.has('brute_force_logins'));

    // Top 10 consumers strictly capped at 10 & sorted descending
    assert.equal(res1.topConsumers.length, 10);
    assert.equal(res1.topConsumers[0].name, 'sub-12');

    // Simulate flappy_user dropping & reconnecting 3 times (uptime resets)
    await ingestAgentTelemetry({
      cpuLoad: 20,
      wan1: { name: 'ether1', up: true },
      wan2: { name: 'ether3', up: true },
      pppoeUsers: [{ name: 'ali_net', ip: '10.10.1.10', uptime: '5h22m' }] // flappy_user dropped (flap #1)
    });
    await ingestAgentTelemetry({
      cpuLoad: 20,
      wan1: { name: 'ether1', up: true },
      wan2: { name: 'ether3', up: true },
      pppoeUsers: [
        { name: 'ali_net', ip: '10.10.1.10', uptime: '5h23m' },
        { name: 'flappy_user', ip: '10.10.1.11', uptime: '2m' } // reconnected (flap #2)
      ]
    });
    await ingestAgentTelemetry({
      cpuLoad: 20,
      wan1: { name: 'ether1', up: true },
      wan2: { name: 'ether3', up: true },
      pppoeUsers: [
        { name: 'ali_net', ip: '10.10.1.10', uptime: '5h24m' },
        { name: 'flappy_user', ip: '10.10.1.11', uptime: '10s' } // uptime reset downwards (flap #3 -> FLAPPING!)
      ]
    });

    const ov = await getIspOverview();
    assert.equal(ov.flappingUsers.length, 1);
    assert.equal(ov.flappingUsers[0].name, 'flappy_user');
    assert.equal(ov.cyberDefense.readOnly, true);
    assert.equal(ov.cyberDefense.blockedIps[0].ip, '185.220.101.4');

    // Simulate a server RAM reset mid-month + a LOWER traffic push (35 Mbps) -> monthly peak MUST stay 180 Mbps (never drop to 35!)
    resetIspEngineForTests();
    const resLower = await ingestAgentTelemetry({
      cpuLoad: 15,
      wan1: { name: 'ether1', up: true, rxBps: 35e6, txBps: 2e6 },
      wan2: { name: 'ether3', up: true, rxBps: 40e6, txBps: 1e6 }
    });
    assert.equal(resLower.peaks.wan1PeakRxBps, 180e6);
    assert.equal(resLower.peaks.wan2PeakRxBps, 210e6);
  } finally {
    resetIspMemoryForTests();
    resetIspEngineForTests();
    resetSectorEngineForTests();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('Sector Diagnostics & Self-Healing Engine detects tower <10MHz interference, diagnoses clients, recommends cleanest freq & auto-rolls back + blacklists on <50% return', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  resetIspMemoryForTests();
  resetSectorEngineForTests();

  try {
    // 0) Manual UI creation without explicit id auto-generates an id cleanly
    const manualCreated = await upsertIspSector({
      name: 'سكتر تجريبي',
      towerName: 'برج المعملجي',
      vendor: 'mikrotik',
      ipAddress: '10.88.2.10',
      frequencyMhz: 5180,
      channelWidthMhz: 20
    });
    assert.ok(manualCreated.id && manualCreated.id.startsWith('sec-'));
    assert.equal(manualCreated.tower_name, 'برج المعملجي');

    // 1) Channel edge gap math (< 10 MHz overlap)
    assert.equal(computeChannelEdgeGapMhz(5240, 20, 5240, 20), -20); // exact co-channel
    assert.equal(computeChannelEdgeGapMhz(5240, 20, 5260, 20), 0);   // adjacent edges (< 10 MHz!)
    assert.equal(computeChannelEdgeGapMhz(5240, 20, 5320, 20), 60);  // clean separation

    // 2) Rule-based wireless client diagnosis
    const weakDiag = diagnoseWirelessClient({
      signalStrength: -80,
      txSignalStrength: -79,
      txCcq: 62,
      rxCcq: 58,
      snr: 14,
      ch0: -79,
      ch1: -70
    });
    assert.ok(weakDiag.some((n) => n.severity === 'critical' && /إشارة ضعيفة/.test(n.ar)));
    assert.ok(weakDiag.some((n) => /تداخل عند البرج/.test(n.ar)));
    assert.ok(weakDiag.some((n) => /ch0\/ch1/.test(n.ar)));

    const clientInterf = diagnoseWirelessClient({
      signalStrength: -56,
      txSignalStrength: -55,
      txCcq: 58,
      rxCcq: 94,
      snr: 37,
      ch0: -56,
      ch1: -55
    });
    assert.ok(clientInterf.some((n) => /تداخل في منطقة المشترك/.test(n.ar)));

    // 3) Ingest two colliding sectors on same tower (MikroTik + UBNT)
    await ingestSectorTelemetry({
      sectors: [
        {
          id: 'sec-912-north',
          name: 'سكتر 912 شمال',
          towerName: 'برج الحسينية',
          vendor: 'mikrotik',
          ipAddress: '10.88.1.11',
          interfaceName: 'wlan1',
          frequencyMhz: 5240,
          channelWidthMhz: 20,
          aniMode: 'none',
          ccq: 68,
          noiseFloor: -92,
          clients: [
            { name: 'كرار علي', ip: '10.150.243.48', signalStrength: -79, txSignalStrength: -79, txCcq: 68, rxCcq: 57, snr: 14 },
            { name: 'سجاد كميل', ip: '10.150.243.44', signalStrength: -55, txSignalStrength: -55, txCcq: 62, rxCcq: 58, snr: 37 },
            { name: 'حسين فلاح', ip: '10.150.243.45', signalStrength: -62, txSignalStrength: -61, txCcq: 88, rxCcq: 90, snr: 31 },
            { name: 'مصطفى حسن', ip: '10.150.243.46', signalStrength: -64, txSignalStrength: -63, txCcq: 92, rxCcq: 91, snr: 30 }
          ]
        },
        {
          id: 'sec-ubnt-south',
          name: 'LiteAP جنوب',
          towerName: 'برج الحسينية',
          vendor: 'ubnt',
          ipAddress: '10.88.1.12',
          interfaceName: 'ath0',
          frequencyMhz: 5240, // Same frequency on same tower!
          channelWidthMhz: 20,
          ccq: 76,
          noiseFloor: -96,
          clients: [{ name: 'أحمد سعد', signalStrength: -64, txSignalStrength: -63, txCcq: 89, rxCcq: 90, snr: 28 }]
        }
      ]
    });

    // Record spectrum scan (5320 is cleanest, 5240 is noisy/conflicting)
    await recordSpectrumScan('sec-912-north', [
      { freqMhz: 5240, noiseDbm: -58, busyPct: 36.5 },
      { freqMhz: 5260, noiseDbm: -64, busyPct: 24.0 },
      { freqMhz: 5300, noiseDbm: -94, busyPct: 3.1 },
      { freqMhz: 5320, noiseDbm: -106, busyPct: 1.2 }
    ]);

    const ov1 = await getSectorsOverview();
    const north = ov1.sectors.find((s) => s.id === 'sec-912-north');
    assert.ok(north);
    assert.equal(north.towerConflicts.length, 1);
    assert.equal(north.spectrum.recommended.frequencyMhz, 5320);
    assert.ok(north.healthScore < 75);

    // 4) Safe Apply frequency 5320 with daily auto-backup + 3-minute Auto-Rollback
    const applied = await applySectorSafeChange({
      sectorId: 'sec-912-north',
      actionType: 'frequency_change',
      newValue: 5320,
      autoRollback: true,
      operator: 'isp_admin'
    });
    assert.equal(applied.backupTaken, true);
    assert.match(applied.commandText, /frequency=5320/);

    const queued = pollPendingSectorCommands('sec-912-north');
    assert.ok(queued.some((c) => /system backup/.test(c.command)));
    assert.ok(queued.some((c) => /frequency=5320/.test(c.command)));

    // 5) Simulate 3 minutes elapsed with only 1 of 4 clients returned (25% < 50%) -> Auto-Rollback & Blacklist 5320!
    const rbResult = await evaluateRollbackMonitor('sec-912-north', 1, Date.now() + 4 * 60 * 1000);
    assert.equal(rbResult.outcome, 'rolled_back');

    const ovAfter = await getSectorsOverview();
    const northAfter = ovAfter.sectors.find((s) => s.id === 'sec-912-north');
    assert.equal(northAfter.frequencyMhz, 5240); // restored!
    assert.ok(northAfter.blacklist.some((b) => b.frequency_mhz === 5320)); // blacklisted!
    // Next recommendation must NEVER suggest blacklisted 5320 again — picks 5300!
    assert.equal(northAfter.spectrum.recommended.frequencyMhz, 5300);

    // 6) Safe Apply ANI fix & 1-click manual rollback + Fix All + Off-Grid Freq + Spectrum Scan Request + Before Snapshot
    assert.equal(isNonStandard5GhzFreq(5505), true);
    assert.equal(isNonStandard5GhzFreq(5240), false);
    const scanReq = await requestSpectrumScan('sec-912-north', 'isp_admin');
    assert.equal(scanReq.queued, true);
    assert.match(scanReq.command, /frequency-monitor/);

    const aniFix = await applySectorSafeChange({
      sectorId: 'sec-912-north',
      actionType: 'fix_ani',
      newValue: 'ap-and-client-mode',
      autoRollback: false,
      operator: 'isp_admin'
    });
    assert.equal(aniFix.backupTaken, false); // already backed up today!
    const manualRb = await rollbackSectorChangeById(aniFix.change.id, 'isp_admin');
    assert.equal(manualRb.change.status, 'rolled_back');
    assert.match(manualRb.commandText, /adaptive-noise-immunity=none/);

    const fixAll = await applySectorSafeChange({
      sectorId: 'sec-912-north',
      actionType: 'fix_all_settings',
      newValue: 'all',
      autoRollback: false,
      operator: 'isp_admin'
    });
    assert.match(fixAll.commandText, /adaptive-noise-immunity=ap-and-client-mode/);
    const ovFinal = await getSectorsOverview();
    const northFinal = ovFinal.sectors.find((s) => s.id === 'sec-912-north');
    assert.ok(northFinal.beforeSnapshot);
    assert.ok(northFinal.beforeSnapshot.steps.length >= 1);
  } finally {
    resetIspMemoryForTests();
    resetSectorEngineForTests();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('Telegram NOC alerts keep secrets strictly in server env and enforce per-category cooldown', async () => {
  const prevBot = process.env.TELEGRAM_BOT_TOKEN;
  const prevChat = process.env.TELEGRAM_CHAT_ID;
  const origFetch = globalThis.fetch;
  resetTelegramStateForTests();

  try {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    const unconf = getTelegramStatus();
    assert.equal(unconf.configured, false);
    const skipUnconf = await sendTelegramNocAlert({ category: 'wan1_down', titleAr: 'test' });
    assert.equal(skipUnconf.reason, 'not_configured');

    // Configure fake secrets and mock fetch
    process.env.TELEGRAM_BOT_TOKEN = '999999:SUPER_SECRET_BOT_TOKEN';
    process.env.TELEGRAM_CHAT_ID = '-1001234567890';
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return { ok: true, status: 200 };
    };

    const st = getTelegramStatus();
    assert.equal(st.configured, true);
    // Security check: serialized status MUST NEVER leak token or chat ID!
    const serialized = JSON.stringify(st);
    assert.equal(serialized.includes('SUPER_SECRET_BOT_TOKEN'), false);
    assert.equal(serialized.includes('-1001234567890'), false);

    // First send succeeds, immediate duplicate blocked by cooldown
    const first = await sendTelegramNocAlert({ category: 'ddos_flood', severity: 'critical', titleAr: 'هجوم DDoS' });
    assert.equal(first.sent, true);
    assert.equal(calls, 1);

    const second = await sendTelegramNocAlert({ category: 'ddos_flood', severity: 'critical', titleAr: 'هجوم DDoS' });
    assert.equal(second.sent, false);
    assert.equal(second.reason, 'cooldown_active');
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = origFetch;
    resetTelegramStateForTests();
    if (prevBot === undefined) delete process.env.TELEGRAM_BOT_TOKEN; else process.env.TELEGRAM_BOT_TOKEN = prevBot;
    if (prevChat === undefined) delete process.env.TELEGRAM_CHAT_ID; else process.env.TELEGRAM_CHAT_ID = prevChat;
  }
});
