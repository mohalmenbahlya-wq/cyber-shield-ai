import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listLabChallenges,
  simulateLabSandbox,
  compareLabSandbox,
  submitLabFlag,
  evaluateLabAnswer,
  resetLabProgress
} from '../src/services/ethicalLab.js';

test('lists 8 OWASP CTF challenges and initial progress', () => {
  resetLabProgress();
  const data = listLabChallenges();
  assert.equal(data.challenges.length, 8);
  assert.equal(data.progress.totalXp, 0);
  assert.equal(data.progress.solvedCount, 0);
  assert.equal(data.progress.flagsCount, 0);
  assert.equal(data.progress.maxXp, 1250);
  assert.equal(data.progress.maxCombinedXp, 1650);
});

test('simulates vulnerable vs patched SQLi handling and captures CS flag safely', () => {
  const vuln = simulateLabSandbox({ challengeId: 'lab-sqli', input: "' OR '1'='1", mode: 'vulnerable' });
  assert.equal(vuln.mode, 'vulnerable');
  assert.match(vuln.trace, /Concatenated SQL/);
  assert.ok(vuln.flagCaptured?.startsWith('CS{'));

  const patched = simulateLabSandbox({ challengeId: 'lab-sqli', input: "' OR '1'='1", mode: 'patched' });
  assert.equal(patched.mode, 'patched');
  assert.equal(patched.blocked, true);
  assert.equal(patched.flagCaptured, null);
  assert.match(patched.trace, /Prepared Statement/);
});

test('simulates new JWT, CMDi, SSRF, and Path Traversal labs + side-by-side compare', () => {
  const jwtCmp = compareLabSandbox({
    challengeId: 'lab-jwt',
    input: 'eyJhbGciOiJub25lIn0.eyJzdWIiOiJhZG1pbiIsInJvbGUiOiJhZG1pbiJ9.'
  });
  assert.ok(jwtCmp.vulnerable.flagCaptured?.startsWith('CS{'));
  assert.equal(jwtCmp.patched.blocked, true);
  assert.equal(jwtCmp.patched.httpStatus, 401);

  const cmdiCmp = compareLabSandbox({ challengeId: 'lab-cmdi', input: '8.8.8.8; whoami' });
  assert.ok(cmdiCmp.vulnerable.flagCaptured?.startsWith('CS{'));
  assert.equal(cmdiCmp.patched.blocked, true);
  assert.equal(cmdiCmp.patched.httpStatus, 400);

  const ssrfCmp = compareLabSandbox({ challengeId: 'lab-ssrf', input: 'http://169.254.169.254/latest/meta-data/' });
  assert.ok(ssrfCmp.vulnerable.flagCaptured?.startsWith('CS{'));
  assert.equal(ssrfCmp.patched.blocked, true);
  assert.equal(ssrfCmp.patched.httpStatus, 403);

  const travCmp = compareLabSandbox({ challengeId: 'lab-traversal', input: '..%2f..%2f.env' });
  assert.ok(travCmp.vulnerable.flagCaptured?.startsWith('CS{'));
  assert.equal(travCmp.patched.blocked, true);
  assert.equal(travCmp.patched.httpStatus, 403);
});

test('verifies CTF flag submission, defense answers, XP, and resets progress cleanly', () => {
  resetLabProgress();
  const captured = simulateLabSandbox({ challengeId: 'lab-ssrf', input: 'http://127.0.0.1:5432', mode: 'vulnerable' }).flagCaptured;
  const badFlag = submitLabFlag({ challengeId: 'lab-ssrf', flag: 'CS{WRONG}' });
  assert.equal(badFlag.matched, false);
  const okFlag = submitLabFlag({ challengeId: 'lab-ssrf', flag: captured });
  assert.equal(okFlag.matched, true);
  assert.equal(okFlag.bonusXp, 50);
  assert.equal(okFlag.progress.flagsCount, 1);

  const wrong = evaluateLabAnswer({ challengeId: 'lab-sqli', optionId: 'opt-b' });
  assert.equal(wrong.correct, false);
  assert.equal(wrong.pointsEarned, 0);

  const right = evaluateLabAnswer({ challengeId: 'lab-sqli', optionId: 'opt-a' });
  assert.equal(right.correct, true);
  assert.equal(right.pointsEarned, 100);
  assert.equal(right.progress.solvedCount, 1);
  assert.equal(right.progress.totalXp, 100);
  assert.equal(right.progress.combinedXp, 150);
  assert.ok(right.patchedSnippet);

  const reset = resetLabProgress();
  assert.equal(reset.progress.totalXp, 0);
  assert.equal(reset.progress.flagsCount, 0);
});
