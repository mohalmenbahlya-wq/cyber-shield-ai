import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  encryptVaultPayload,
  decryptVaultPayload,
  createVaultEntry,
  listVaultEntries,
  deleteVaultEntry,
  updateSovereignConfig,
  getSovereignConfig,
  toPublicSovereignConfig,
  verifyPrivateGateCode,
  listSovereignIntruderLog,
  resetSovereignVaultForTests
} from '../src/services/sovereignVault.js';
import {
  authenticateAdminAccessCode,
  verifyAdminToken,
  revokeAllAdminSessionsExcept,
  resetLoginAttemptsForTests,
  resetSessionRevocationForTests
} from '../src/services/auth.js';
import sovereignRouter from '../src/routes/sovereignRoutes.js';

test('AES-256-GCM Sovereign Vault encrypts & decrypts intel records with unique IVs and tamper detection', async () => {
  const prevDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  resetSovereignVaultForTests();
  try {
    const a = encryptVaultPayload('Top secret tower IP 10.115.176.72');
    const b = encryptVaultPayload('Top secret tower IP 10.115.176.72');
    assert.notEqual(a.iv, b.iv);
    assert.notEqual(a.encryptedBlob, b.encryptedBlob);
    assert.equal(decryptVaultPayload(a), 'Top secret tower IP 10.115.176.72');

    // Tampered authTag must NOT decrypt cleanly
    const tampered = decryptVaultPayload({ ...a, authTag: Buffer.alloc(16, 1).toString('base64') });
    assert.notEqual(tampered, 'Top secret tower IP 10.115.176.72');

    const created = await createVaultEntry({
      title: 'Tower Audit',
      content: 'Check frequency 5320 MHz interference',
      category: 'network',
      severity: 'high'
    });
    assert.equal(created.encryption, 'AES-256-GCM');
    const list = await listVaultEntries('5320');
    assert.equal(list.length, 1);
    assert.equal(list[0].title, 'Tower Audit');

    await deleteVaultEntry(created.id);
    assert.equal((await listVaultEntries('')).length, 0);
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
  }
});

test('Sovereign Config strips secret hashes from public-config, enforces Private Mode unlock & logs intruders', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevAdmin = process.env.ADMIN_ACCESS_CODE;
  delete process.env.DATABASE_URL;
  process.env.ADMIN_ACCESS_CODE = 'MasterSecret999';
  resetSovereignVaultForTests();
  try {
    await updateSovereignConfig({
      scene: 'radar',
      alertLevel: 'elevated',
      privateMode: true,
      privateAccessCode: 'VIP-2026',
      hiddenModules: ['osint-engine', 'invalid-module-xyz']
    });

    const full = await getSovereignConfig();
    assert.ok(full.privateAccessCodeHash.length === 64);

    const pub = toPublicSovereignConfig(full);
    assert.equal(pub.scene, 'radar');
    assert.equal(pub.alertLevel, 'elevated');
    assert.equal(pub.privateMode, true);
    assert.equal(pub.hasPrivateCode, true);
    assert.deepEqual(pub.hiddenModules, ['osint-engine']);
    assert.equal('privateAccessCodeHash' in pub, false);

    // Wrong code logs intruder & fails
    const bad = await verifyPrivateGateCode({ code: 'wrong-code', clientIp: '198.51.100.7' });
    assert.equal(bad.ok, false);
    const logs = await listSovereignIntruderLog(10);
    assert.ok(logs.some((l) => l.eventType === 'private_gate_failed' && l.ipAddress === '198.51.100.7'));

    // Correct code unlocks cleanly
    const good = await verifyPrivateGateCode({ code: 'VIP-2026', clientIp: '198.51.100.7' });
    assert.equal(good.ok, true);
    assert.ok(good.passToken);
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevAdmin !== undefined) process.env.ADMIN_ACCESS_CODE = prevAdmin;
    else delete process.env.ADMIN_ACCESS_CODE;
  }
});

test('Sovereign Routes protect admin endpoints and Kill-Switch revokes all other admin sessions', async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevAdmin = process.env.ADMIN_ACCESS_CODE;
  delete process.env.DATABASE_URL;
  process.env.ADMIN_ACCESS_CODE = 'SovereignAdmin!42';
  resetSovereignVaultForTests();
  resetLoginAttemptsForTests();
  resetSessionRevocationForTests();

  const app = express();
  app.use(express.json());
  app.use('/api/sovereign', sovereignRouter);
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/api/sovereign`;

  try {
    // Unauthenticated overview must return 401
    const unauth = await fetch(`${base}/overview`);
    assert.equal(unauth.status, 401);

    // Issue Session A (older)
    const loginA = authenticateAdminAccessCode({ accessCode: 'SovereignAdmin!42', clientIp: '10.0.0.1' });
    assert.equal(loginA.ok, true);
    await new Promise((r) => setTimeout(r, 15));

    // Issue Session B (current via /auth endpoint)
    const resB = await fetch(`${base}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accessCode: 'SovereignAdmin!42' })
    });
    assert.equal(resB.status, 200);
    const bodyB = await resB.json();
    assert.ok(bodyB.token);

    // Kill-Switch using Session B revokes Session A while keeping Session B alive!
    const killRes = await fetch(`${base}/kill-sessions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bodyB.token}` }
    });
    assert.equal(killRes.status, 200);

    assert.equal(verifyAdminToken(loginA.token), null);
    assert.ok(verifyAdminToken(bodyB.token));

    // Overview works with Session B
    const ov = await fetch(`${base}/overview`, {
      headers: { Authorization: `Bearer ${bodyB.token}` }
    });
    assert.equal(ov.status, 200);
    const ovJson = await ov.json();
    assert.equal(ovJson.ok, true);
    assert.ok(ovJson.server.rssMb > 0);
  } finally {
    server.close();
    resetSessionRevocationForTests();
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevAdmin !== undefined) process.env.ADMIN_ACCESS_CODE = prevAdmin;
    else delete process.env.ADMIN_ACCESS_CODE;
  }
});
