import test from 'node:test';
import assert from 'node:assert/strict';

const {
  buildKeystrokeProfile,
  evaluateKeystrokeDuel,
  detectInspectorTargetType,
  computeCrc8,
  issueSonicSession,
  getSonicSession,
  verifySonicCode,
  runInspector360
} = await import('../src/services/omegaEngine.js');
const { generateOmegaInspectorPdf } = await import('../src/services/pdfReport.js');

test('Keystroke DNA matches genuine typist and catches impostor even with exact text', () => {
  const phrase = 'iraq cyber shield';
  const baseDwell = [85, 72, 90, 68, 110, 78, 84, 70, 95, 76, 88, 92, 69, 82, 74, 80, 91];
  const baseFlight = [120, 145, 110, 210, 130, 115, 140, 125, 220, 118, 135, 128, 142, 112, 130, 119];

  const profile = buildKeystrokeProfile(
    [
      { dwellMs: baseDwell, flightMs: baseFlight },
      { dwellMs: baseDwell.map((n) => n + 5), flightMs: baseFlight.map((n) => n - 6) },
      { dwellMs: baseDwell.map((n) => n - 4), flightMs: baseFlight.map((n) => n + 7) }
    ],
    phrase,
    'Judge Alpha'
  );

  const match = evaluateKeystrokeDuel(profile, {
    challengerLabel: 'Judge Alpha Again',
    typedText: phrase,
    dwellMs: baseDwell.map((n) => n + 3),
    flightMs: baseFlight.map((n) => n - 4)
  });
  assert.equal(match.verdict, 'match');
  assert.ok(match.similarityScore >= 68);

  const impostor = evaluateKeystrokeDuel(profile, {
    challengerLabel: 'Challenger',
    typedText: phrase,
    dwellMs: baseDwell.map((n, i) => (i % 2 === 0 ? n * 2.4 : n * 0.45)),
    flightMs: baseFlight.map((n, i) => (i % 2 === 0 ? n * 2.8 : n * 0.4))
  });
  assert.equal(impostor.phraseMatched, true);
  assert.equal(impostor.verdict, 'impostor');
});

test('detectInspectorTargetType detects website, IP, and SHA-256 hash cleanly', () => {
  assert.equal(detectInspectorTargetType('uomus.edu.iq').type, 'website');
  assert.equal(detectInspectorTargetType('https://example.com').type, 'website');
  assert.equal(detectInspectorTargetType('8.8.8.8').type, 'ip');
  assert.equal(detectInspectorTargetType('a'.repeat(64)).type, 'hash');
  assert.throws(() => detectInspectorTargetType(''));
});

test('Air-gap Sonic session lifecycle issues, checks CRC-8, rejects mismatch, and verifies match', () => {
  const s = issueSonicSession();
  assert.ok(s.sid.startsWith('SNC-'));
  assert.equal(s.code.length, 6);
  assert.equal(s.crc8, computeCrc8(s.code));
  assert.equal(getSonicSession(s.sid).code, s.code);

  const bad = verifySonicCode({ sid: s.sid, decodedCode: '000000' });
  assert.equal(bad.verified, false);

  const good = verifySonicCode({ sid: s.sid, decodedCode: s.code, snrDb: 17.5, receiverLabel: 'Dr. Ali' });
  assert.equal(good.verified, true);
  assert.equal(good.verifiedCount, 1);
  assert.equal(good.lastVerified.receiverLabel, 'Dr. Ali');
});

test('runInspector360 inspects private IP cleanly and generates a valid PDF buffer', async () => {
  const report = await runInspector360({ target: '192.168.1.1', lang: 'ar', style: 'iraqi' });
  assert.equal(report.targetType, 'ip');
  assert.ok(report.graph.nodes.length >= 2);
  assert.ok(report.aiBrief.length > 5);

  const pdfBuffer = await generateOmegaInspectorPdf(report);
  assert.ok(pdfBuffer.length > 4000);
  assert.equal(pdfBuffer.subarray(0, 4).toString('ascii'), '%PDF');
});
