import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.OMEGA_DISABLE_DISK = '1';

const {
  computeCrc8,
  appendLedgerBlock,
  verifyLedgerChain,
  buildKeystrokeProfile,
  evaluateKeystrokeDuel,
  createOmegaRoom,
  getOmegaHostRoom,
  enrollOmegaKeystroke,
  runOmegaKeystrokeDuel,
  issueOmegaSonicChallenge,
  verifyOmegaSonicReceipt,
  joinOmegaJudgeNode,
  simulateOmegaLedgerTamper,
  restoreOmegaLedger,
  triggerOmegaLockdown,
  issueOmegaSignedDossier,
  verifyOmegaReportByCode,
  verifyWebAuthnRegistrationPayload
} = await import('../src/services/omegaEngine.js');
const { generateOmegaDossierPdf } = await import('../src/services/pdfReport.js');

function encodeMinimalCborAttestation(authDataBuf) {
  // CBOR map(2): { "fmt": "none", "authData": <bytes> }
  const fmtKey = Buffer.concat([Buffer.from([0x63]), Buffer.from('fmt')]);
  const fmtVal = Buffer.concat([Buffer.from([0x64]), Buffer.from('none')]);
  const adKey = Buffer.concat([Buffer.from([0x68]), Buffer.from('authData')]);
  let adHeader;
  if (authDataBuf.length < 24) adHeader = Buffer.from([0x40 + authDataBuf.length]);
  else if (authDataBuf.length < 256) adHeader = Buffer.from([0x58, authDataBuf.length]);
  else {
    adHeader = Buffer.alloc(3);
    adHeader[0] = 0x59;
    adHeader.writeUInt16BE(authDataBuf.length, 1);
  }
  return Buffer.concat([Buffer.from([0xa2]), fmtKey, fmtVal, adKey, adHeader, authDataBuf]);
}

test('computeCrc8 produces deterministic 2-hex checksum', () => {
  const c1 = computeCrc8('A1B2C3');
  const c2 = computeCrc8('a1b2c3');
  const c3 = computeCrc8('A1B2C4');
  assert.match(c1, /^[0-9A-F]{2}$/);
  assert.equal(c1, c2);
  assert.notEqual(c1, c3);
});

test('SHA-256 hash-chain detects 1-character tamper immediately', () => {
  let chain = [];
  chain = appendLedgerBlock(chain, { eventType: 'GENESIS', actor: 'host', payload: { ok: true } });
  chain = appendLedgerBlock(chain, { eventType: 'JOIN', actor: 'judge-1', payload: { score: 82 } });
  chain = appendLedgerBlock(chain, { eventType: 'VERIFY', actor: 'judge-1', payload: { hardware: true } });

  const cleanCheck = verifyLedgerChain(chain);
  assert.equal(cleanCheck.valid, true);
  assert.equal(cleanCheck.corruptedIndex, null);

  const tampered = JSON.parse(JSON.stringify(chain));
  tampered[1].payload.score = 83;
  const brokenCheck = verifyLedgerChain(tampered);
  assert.equal(brokenCheck.valid, false);
  assert.equal(brokenCheck.corruptedIndex, 1);
  assert.equal(brokenCheck.blocks[0].valid, true);
  assert.equal(brokenCheck.blocks[1].valid, false);
  assert.equal(brokenCheck.blocks[2].valid, false);
});

test('Keystroke DNA matches same rhythm and flags impostor even with exact phrase', () => {
  const phrase = 'iraq cyber shield';
  const baseDwell = [85, 72, 90, 68, 110, 78, 84, 70, 95, 76, 88, 92, 69, 82, 74, 80, 91];
  const baseFlight = [120, 145, 110, 210, 130, 115, 140, 125, 220, 118, 135, 128, 142, 112, 130, 119];

  const profile = buildKeystrokeProfile(
    [
      { dwellMs: baseDwell, flightMs: baseFlight },
      { dwellMs: baseDwell.map((n) => n + 5), flightMs: baseFlight.map((n) => n - 6) },
      { dwellMs: baseDwell.map((n) => n - 4), flightMs: baseFlight.map((n) => n + 7) }
    ],
    phrase
  );

  const genuine = evaluateKeystrokeDuel(profile, {
    typedText: phrase,
    dwellMs: baseDwell.map((n) => n + 3),
    flightMs: baseFlight.map((n) => n - 4)
  });
  assert.equal(genuine.verdict, 'match');
  assert.ok(genuine.similarityScore >= 68, `Expected match score >= 68, got ${genuine.similarityScore}`);

  const impostor = evaluateKeystrokeDuel(profile, {
    typedText: phrase,
    dwellMs: baseDwell.map((n, i) => (i % 2 === 0 ? n * 2.4 : n * 0.45)),
    flightMs: baseFlight.map((n, i) => (i % 2 === 0 ? n * 2.8 : n * 0.4))
  });
  assert.equal(impostor.phraseMatched, true);
  assert.equal(impostor.verdict, 'impostor');
  assert.ok(impostor.similarityScore < 52, `Expected impostor score < 52, got ${impostor.similarityScore}`);
});

test('WebAuthn registration verifier validates challenge, origin, rpIdHash, and UP/UV flags', () => {
  const challenge = crypto.randomBytes(32).toString('base64url');
  const rpId = 'cyber-shield-ai-hdd0.onrender.com';
  const origin = `https://${rpId}`;
  const rpHash = crypto.createHash('sha256').update(rpId, 'utf8').digest();
  const flags = Buffer.from([0x45]); // UP (0x01) + UV (0x04) + AT (0x40)
  const signCount = Buffer.alloc(4);
  signCount.writeUInt32BE(7, 0);
  const aaguid = Buffer.alloc(16, 0x11);
  const credId = crypto.randomBytes(16);
  const credLen = Buffer.alloc(2);
  credLen.writeUInt16BE(credId.length, 0);
  const authData = Buffer.concat([rpHash, flags, signCount, aaguid, credLen, credId]);

  const clientDataJSONB64 = Buffer.from(
    JSON.stringify({ type: 'webauthn.create', challenge, origin }),
    'utf8'
  ).toString('base64url');
  const attestationObjectB64 = encodeMinimalCborAttestation(authData).toString('base64url');

  const verified = verifyWebAuthnRegistrationPayload({
    clientDataJSONB64,
    attestationObjectB64,
    expectedChallengeB64Url: challenge,
    expectedRpId: rpId,
    allowedOrigins: [origin]
  });
  assert.equal(verified.verified, true);
  assert.equal(verified.userPresent, true);
  assert.equal(verified.userVerified, true);
  assert.equal(verified.rpIdVerified, true);
  assert.equal(verified.signCount, 7);
  assert.equal(verified.credentialFingerprint.length, 24);

  assert.throws(() =>
    verifyWebAuthnRegistrationPayload({
      clientDataJSONB64,
      attestationObjectB64,
      expectedChallengeB64Url: 'wrong_challenge',
      expectedRpId: rpId
    })
  );
});

test('Full Omega room lifecycle: sonic key, judge node, tamper/restore, lockdown, HMAC dossier & PDF', async () => {
  const { hostToken, room } = await createOmegaRoom({ title: 'Iraq Finals Stage' });
  assert.ok(room.id.startsWith('OMG-'));
  assert.equal(room.chainIntegrity.valid, true);

  // Reject wrong host token
  await assert.rejects(() => getOmegaHostRoom(room.id, 'bad-token'));

  // Enroll & duel keystroke DNA
  const phrase = 'cyber shield';
  const d = [80, 75, 90, 68, 100, 72, 85, 79, 92, 70, 88, 76];
  const f = [120, 110, 130, 140, 200, 115, 125, 135, 118, 122, 128];
  await enrollOmegaKeystroke(room.id, hostToken, {
    phrase,
    subjectLabel: 'Judge Alpha',
    samples: [{ dwellMs: d, flightMs: f }, { dwellMs: d.map((x) => x + 4), flightMs: f.map((x) => x - 5) }]
  });
  const duelRes = await runOmegaKeystrokeDuel(room.id, hostToken, {
    challengerLabel: 'Judge Beta',
    typedText: phrase,
    dwellMs: d.map((x) => x * 2.2),
    flightMs: f.map((x) => x * 2.4)
  });
  assert.equal(duelRes.duel.verdict, 'impostor');

  // Issue and verify sonic key
  const { challenge } = await issueOmegaSonicChallenge(room.id, hostToken);
  assert.equal(challenge.code.length, 6);
  const badSonic = await verifyOmegaSonicReceipt({
    roomId: room.id,
    joinCode: room.joinCode,
    decodedCode: '000000'
  });
  assert.equal(badSonic.verified, false);
  const goodSonic = await verifyOmegaSonicReceipt({
    roomId: room.id,
    joinCode: room.joinCode,
    decodedCode: challenge.code,
    snrDb: 18.4
  });
  assert.equal(goodSonic.verified, true);

  // Join consenting judge node (private local IP skips external network calls cleanly)
  const joined = await joinOmegaJudgeNode({
    roomId: room.id,
    joinCode: room.joinCode,
    consentConfirmed: true,
    displayName: 'Dr. Test',
    mirror: { screenWidth: 390, screenHeight: 844, cpuCores: 6, timezone: 'Asia/Baghdad', webrtcLeakDetected: false },
    reqIp: '127.0.0.1',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1'
  });
  assert.equal(joined.node.deviceType, 'Mobile');

  // Tamper breaks hash-chain, restore fixes it
  const tampered = await simulateOmegaLedgerTamper(room.id, hostToken, { blockIndex: 1, alteredText: 'EVIL_EDIT' });
  assert.equal(tampered.room.chainIntegrity.valid, false);
  assert.equal(tampered.room.chainIntegrity.corruptedIndex, 1);

  const restored = await restoreOmegaLedger(room.id, hostToken);
  assert.equal(restored.room.chainIntegrity.valid, true);

  // Lockdown quarantines all nodes
  const locked = await triggerOmegaLockdown(room.id, hostToken);
  assert.equal(locked.room.status, 'lockdown');
  assert.equal(locked.room.nodes[0].status, 'quarantined');

  // Signed dossier + public verify + real PDF bytes with QR code
  const issued = await issueOmegaSignedDossier(room.id, hostToken, { baseUrl: 'https://cyber-shield-ai-hdd0.onrender.com' });
  const verified = await verifyOmegaReportByCode(issued.verifyCode);
  assert.equal(verified.authentic, true);
  assert.equal(verified.report.chainValid, true);

  const pdfBuffer = await generateOmegaDossierPdf(issued);
  assert.ok(pdfBuffer.length > 5000);
  assert.equal(pdfBuffer.subarray(0, 4).toString('ascii'), '%PDF');
});
