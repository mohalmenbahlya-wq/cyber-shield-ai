import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildKeystrokeProfile,
  evaluateKeystrokeDuel,
  computeCrc8,
  issueSonicSession,
  getSonicSession,
  verifySonicCode
} from '../src/services/omegaEngine.js';

test('Keystroke DNA matches genuine typist and catches impostor even with exact text', () => {
  const phrase = 'cyber shield iraq 2026';
  const samples = [
    { dwellMs: [82, 91, 78, 86, 94, 88, 79, 85], flightMs: [110, 125, 98, 130, 115, 108, 122] },
    { dwellMs: [85, 89, 80, 84, 92, 90, 81, 86], flightMs: [112, 122, 102, 128, 118, 105, 120] },
    { dwellMs: [80, 93, 77, 88, 95, 86, 78, 84], flightMs: [108, 126, 99, 133, 114, 110, 124] }
  ];
  const profile = buildKeystrokeProfile(samples, phrase, 'Muhaimin');
  assert.equal(profile.samplesCount, 3);

  const genuine = evaluateKeystrokeDuel(profile, {
    challengerLabel: 'Muhaimin',
    typedText: phrase,
    dwellMs: [83, 90, 79, 87, 93, 87, 80, 85],
    flightMs: [111, 123, 100, 129, 116, 107, 121]
  });
  assert.equal(genuine.verdict, 'match');
  assert.ok(genuine.similarityScore >= 75);

  const impostor = evaluateKeystrokeDuel(profile, {
    challengerLabel: 'Judge',
    typedText: phrase,
    dwellMs: [220, 260, 240, 215, 290, 250, 230, 275],
    flightMs: [340, 390, 360, 410, 380, 355, 405]
  });
  assert.equal(impostor.verdict, 'impostor');
  assert.ok(impostor.impostorRisk >= 60);

  const wrongText = evaluateKeystrokeDuel(profile, {
    challengerLabel: 'Typo',
    typedText: 'wrong phrase text',
    dwellMs: [83, 90, 79, 87, 93, 87, 80, 85],
    flightMs: [111, 123, 100, 129, 116, 107, 121]
  });
  assert.equal(wrongText.verdict, 'wrong_phrase');
  assert.equal(wrongText.phraseMatched, false);

  // Touch / mobile fallback (flight intervals only)
  const touchProfile = buildKeystrokeProfile(
    [
      { dwellMs: [], flightMs: [140, 165, 130, 175, 150, 145] },
      { dwellMs: [], flightMs: [142, 160, 135, 170, 152, 148] }
    ],
    'iraq 2026',
    'MobileUser',
    { timingMode: 'touch' }
  );
  assert.equal(touchProfile.timingMode, 'touch');
  const touchMatch = evaluateKeystrokeDuel(touchProfile, {
    challengerLabel: 'MobileUser',
    typedText: 'iraq 2026',
    dwellMs: [],
    flightMs: [141, 162, 132, 172, 151, 146]
  });
  assert.equal(touchMatch.verdict, 'match');
  assert.equal(touchMatch.timingMode, 'touch');
});

test('Air-gap Sonic session lifecycle issues, checks CRC-8, rejects mismatch, and verifies match', () => {
  const session = issueSonicSession();
  assert.match(session.sid, /^SNC-[0-9A-F]{6}$/);
  assert.match(session.code, /^[0-9A-F]{6}$/);
  assert.equal(session.crc8, computeCrc8(session.code));
  assert.equal(session.frameHex, `${session.code}${session.crc8}`);

  const fetched = getSonicSession(session.sid);
  assert.equal(fetched.code, session.code);

  const wrongCode = session.code === '000000' ? 'FFFFFF' : '000000';
  const bad = verifySonicCode({ sid: session.sid, decodedCode: wrongCode, snrDb: 12, receiverLabel: 'Test' });
  assert.equal(bad.verified, false);

  const good = verifySonicCode({ sid: session.sid, decodedCode: session.code, snrDb: 26.4, receiverLabel: 'Lab Receiver' });
  assert.equal(good.verified, true);
  assert.equal(good.verifiedCount, 1);
  assert.equal(good.lastVerified.snrDb, 26.4);
});
