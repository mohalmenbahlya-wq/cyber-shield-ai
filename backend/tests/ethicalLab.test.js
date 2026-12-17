import test from 'node:test';
import assert from 'node:assert/strict';
import {
  listLabChallenges,
  simulateLabSandbox,
  evaluateLabAnswer,
  resetLabProgress
} from '../src/services/ethicalLab.js';

test('lists challenges and initial progress', () => {
  resetLabProgress();
  const data = listLabChallenges();
  assert.equal(data.challenges.length, 4);
  assert.equal(data.progress.totalXp, 0);
  assert.equal(data.progress.solvedCount, 0);
});

test('simulates vulnerable vs patched SQLi handling safely', () => {
  const vuln = simulateLabSandbox({ challengeId: 'lab-sqli', input: "' OR '1'='1", mode: 'vulnerable' });
  assert.equal(vuln.mode, 'vulnerable');
  assert.match(vuln.trace, /Concatenated SQL/);

  const patched = simulateLabSandbox({ challengeId: 'lab-sqli', input: "' OR '1'='1", mode: 'patched' });
  assert.equal(patched.mode, 'patched');
  assert.equal(patched.blocked, true);
  assert.match(patched.trace, /Prepared Statement/);
});

test('evaluates answers, awards XP, and resets progress cleanly', () => {
  resetLabProgress();
  const wrong = evaluateLabAnswer({ challengeId: 'lab-sqli', optionId: 'opt-b' });
  assert.equal(wrong.correct, false);
  assert.equal(wrong.pointsEarned, 0);

  const right = evaluateLabAnswer({ challengeId: 'lab-sqli', optionId: 'opt-a' });
  assert.equal(right.correct, true);
  assert.equal(right.pointsEarned, 100);
  assert.equal(right.progress.solvedCount, 1);
  assert.equal(right.progress.totalXp, 100);
  assert.ok(right.patchedSnippet);

  const reset = resetLabProgress();
  assert.equal(reset.progress.totalXp, 0);
});
