import test from 'node:test';
import assert from 'node:assert/strict';
import {
  splitSecretShamir,
  combineSecretShamir,
  encryptZkMessage,
  decryptZkMessage,
  encryptFileLocal,
  decryptFileLocal
} from '../../frontend/src/utils/zkCrypto.js';
import {
  createZkDrop,
  peekZkDropMeta,
  consumeZkDrop,
  resetZkDropsForTests
} from '../src/services/zkDropStore.js';

test('Shamir GF(256): Splits Unicode secret (N=5, K=3), reconstructs from any 3 out-of-order shares, rejects <K and tampered shares', async () => {
  const original = 'CYBER-SHIELD-MASTER-KEY-2027 :: مفتاح الخزينة السرية العليا';
  const shares = await splitSecretShamir(original, 5, 3);
  assert.equal(shares.length, 5);
  assert.ok(shares.every((s) => s.token.startsWith('CS-SSS-v1-3-')));

  // Reconstruct from shares #5, #2, #1 (out of order)
  const rec = await combineSecretShamir([shares[4].token, shares[1].token, shares[0].token]);
  assert.equal(rec.secret, original);
  assert.equal(rec.thresholdUsed, 3);

  // Reject fewer than K shares
  await assert.rejects(() => combineSecretShamir([shares[0].token, shares[1].token]), /Insufficient shares/);

  // Tamper with 1 character of share #3 -> SHA-256 integrity tag must reject!
  const lastChar = shares[2].token.slice(-1);
  const flipped = lastChar === 'A' ? 'B' : 'A';
  const tamperedToken = shares[2].token.slice(0, -1) + flipped;
  await assert.rejects(
    () => combineSecretShamir([shares[0].token, shares[1].token, tamperedToken]),
    /Integrity verification failed/
  );
});

test('Zero-Knowledge Burn-After-Reading Drop: Encrypts client-side, burns atomically on read, and rejects wrong passphrase', async () => {
  resetZkDropsForTests();
  const secretMsg = 'Top Secret Access Code: 9941-APEX-IRAQ';
  const enc = await encryptZkMessage(secretMsg, 'SovereignPass#2027');

  assert.equal(enc.hasPassphrase, true);
  assert.ok(enc.fragmentKey.length >= 40);
  assert.ok(!enc.ciphertext.includes('9941'));

  const created = await createZkDrop({
    ciphertext: enc.ciphertext,
    iv: enc.iv,
    salt: enc.salt,
    hasPassphrase: enc.hasPassphrase,
    hint: 'Year code',
    ttlMinutes: 30,
    maxViews: 1
  });

  // Peek does NOT consume the drop
  const meta = await peekZkDropMeta(created.id);
  assert.ok(meta);
  assert.equal(meta.remainingViews, 1);
  assert.equal(meta.hasPassphrase, true);

  // Burn returns ciphertext once and permanently deletes it
  const burned = await consumeZkDrop(created.id);
  assert.ok(burned);
  assert.equal(burned.burned, true);
  assert.equal(burned.remainingViewsAfter, 0);

  // Second read must return null (permanently destroyed!)
  const secondRead = await consumeZkDrop(created.id);
  assert.equal(secondRead, null);
  const secondMeta = await peekZkDropMeta(created.id);
  assert.equal(secondMeta, null);

  // Wrong passphrase fails decryption
  await assert.rejects(
    () => decryptZkMessage({ ciphertext: burned.ciphertext, iv: burned.iv, salt: burned.salt, fragmentKey: enc.fragmentKey, passphrase: 'wrong' }),
    /Decryption failed/
  );

  // Correct key + passphrase recovers exact original message
  const decrypted = await decryptZkMessage({
    ciphertext: burned.ciphertext,
    iv: burned.iv,
    salt: burned.salt,
    fragmentKey: enc.fragmentKey,
    passphrase: 'SovereignPass#2027'
  });
  assert.equal(decrypted, secretMsg);
  resetZkDropsForTests();
});

test('Local Military File Encryptor (.cshield): Encrypts and decrypts binary file byte-for-byte and rejects wrong password', async () => {
  const sampleBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0xde, 0xad, 0xbe, 0xef]);
  const container = await encryptFileLocal(sampleBytes, 'classified_dossier.pdf', 'UltraVault#99');
  assert.equal(Buffer.from(container.subarray(0, 5)).toString('ascii'), 'CSHV1');

  await assert.rejects(() => decryptFileLocal(container, 'WrongPass#00'), /Decryption failed/);

  const restored = await decryptFileLocal(container, 'UltraVault#99');
  assert.equal(restored.fileName, 'classified_dossier.pdf');
  assert.deepEqual(Array.from(restored.fileBytes), Array.from(sampleBytes));
});
