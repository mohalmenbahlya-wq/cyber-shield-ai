// =========================================================================
// CYBER SHIELD AI — MILITARY-GRADE ZERO-KNOWLEDGE CRYPTO ENGINE
// Works natively in Browser WebCrypto AND Node.js (>= 20)
//
// 1. Shamir's Secret Sharing over GF(2^8) (AES polynomial x^8+x^4+x^3+x+1 = 0x11b)
//    - Information-theoretically secure: K-1 shares reveal ZERO bits!
//    - Includes 4-byte SHA-256 integrity tag to detect tampered/wrong shares.
// 2. Zero-Knowledge Burn-After-Reading Message Encryption (AES-256-GCM + optional PBKDF2)
// 3. Local Military File Encryptor (.cshield binary container, AES-256-GCM + PBKDF2-SHA256)
// =========================================================================

const cryptoApi = globalThis.crypto;
const te = new TextEncoder();
const td = new TextDecoder();

// ---------- Base64URL Helpers ----------
export function bytesToBase64Url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 = typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(str) {
  const clean = String(str || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = clean.length % 4 ? '='.repeat(4 - (clean.length % 4)) : '';
  if (typeof atob === 'function') {
    const bin = atob(clean + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(clean + pad, 'base64'));
}

// ---------- GF(2^8) Arithmetic (AES Irreducible Polynomial 0x11B) ----------
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisTables() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    // Multiply by generator 0x03 in GF(2^8) with polynomial 0x11b
    const x2 = (x << 1) ^ (x & 0x80 ? 0x11b : 0);
    x = x2 ^ x;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function gfDiv(a, b) {
  if (b === 0) throw new Error('GF(256) division by zero');
  if (a === 0) return 0;
  return GF_EXP[(GF_LOG[a] - GF_LOG[b] + 255) % 255];
}

function evalPoly(coeffs, x) {
  // Horner's method: coeffs[0] is the secret byte, coeffs[1..k-1] are random
  let acc = 0;
  for (let i = coeffs.length - 1; i >= 0; i--) {
    acc = gfMul(acc, x) ^ coeffs[i];
  }
  return acc;
}

function lagrangeInterpolateAtZero(xs, ys) {
  let secret = 0;
  const k = xs.length;
  for (let i = 0; i < k; i++) {
    let num = 1;
    let den = 1;
    for (let j = 0; j < k; j++) {
      if (i === j) continue;
      num = gfMul(num, xs[j]); // (0 - xs[j]) == xs[j] in GF(2^8)
      den = gfMul(den, xs[i] ^ xs[j]);
    }
    secret ^= gfMul(ys[i], gfDiv(num, den));
  }
  return secret;
}

async function sha256Prefix4(bytes) {
  const hash = new Uint8Array(await cryptoApi.subtle.digest('SHA-256', bytes));
  return hash.subarray(0, 4);
}

// =========================================================================
// 1. SHAMIR'S SECRET SHARING (SPLIT & RECONSTRUCT)
// Share format: CS-SSS-v1-<threshold>-<xIndex>-<base64url(yBytes)>
// =========================================================================
export async function splitSecretShamir(secretText, totalShares = 5, threshold = 3) {
  const n = Math.floor(Number(totalShares));
  const k = Math.floor(Number(threshold));
  if (!secretText || typeof secretText !== 'string') {
    throw new Error('Secret text is required.');
  }
  if (!Number.isInteger(n) || n < 2 || n > 10) {
    throw new Error('Total shares (N) must be between 2 and 10.');
  }
  if (!Number.isInteger(k) || k < 2 || k > n) {
    throw new Error('Threshold (K) must be between 2 and N.');
  }

  const rawBytes = te.encode(secretText);
  if (rawBytes.length > 16384) {
    throw new Error('Secret is too large for Shamir splitting (max 16 KB).');
  }

  // Append 4-byte SHA-256 integrity tag so reconstruction detects wrong/corrupted shares
  const tag = await sha256Prefix4(rawBytes);
  const payload = new Uint8Array(rawBytes.length + 4);
  payload.set(rawBytes, 0);
  payload.set(tag, rawBytes.length);

  const sharesData = Array.from({ length: n }, () => new Uint8Array(payload.length));
  const randBuf = new Uint8Array(k - 1);

  for (let byteIdx = 0; byteIdx < payload.length; byteIdx++) {
    cryptoApi.getRandomValues(randBuf);
    const coeffs = new Uint8Array(k);
    coeffs[0] = payload[byteIdx];
    for (let c = 1; c < k; c++) {
      coeffs[c] = randBuf[c - 1];
    }
    for (let s = 0; s < n; s++) {
      const x = s + 1; // x in 1..N (never 0)
      sharesData[s][byteIdx] = evalPoly(coeffs, x);
    }
  }

  return sharesData.map((buf, idx) => ({
    index: idx + 1,
    total: n,
    threshold: k,
    token: `CS-SSS-v1-${k}-${idx + 1}-${bytesToBase64Url(buf)}`
  }));
}

export async function combineSecretShamir(shareTokens) {
  const cleaned = (Array.isArray(shareTokens) ? shareTokens : [])
    .map((s) => String(s || '').trim())
    .filter(Boolean);

  if (cleaned.length < 2) {
    throw new Error('At least 2 shares are required to reconstruct the secret.');
  }

  const parsed = [];
  const seenX = new Set();
  let expectedThreshold = null;
  let expectedLen = null;

  for (const tok of cleaned) {
    const m = /^CS-SSS-v1-(\d+)-(\d+)-([A-Za-z0-9_-]+)$/.exec(tok);
    if (!m) {
      throw new Error(`Invalid share format: "${tok.slice(0, 28)}..."`);
    }
    const k = Number(m[1]);
    const x = Number(m[2]);
    const bytes = base64UrlToBytes(m[3]);
    if (x < 1 || x > 255 || bytes.length < 5) {
      throw new Error(`Corrupted share index or payload on share #${x}.`);
    }
    if (seenX.has(x)) {
      throw new Error(`Duplicate share #${x} provided. Each custodian share must be unique.`);
    }
    seenX.add(x);
    if (expectedThreshold === null) expectedThreshold = k;
    else if (expectedThreshold !== k) throw new Error('Shares belong to different threshold groups.');
    if (expectedLen === null) expectedLen = bytes.length;
    else if (expectedLen !== bytes.length) throw new Error('Shares have mismatched lengths (not from the same secret).');

    parsed.push({ x, bytes });
  }

  if (parsed.length < expectedThreshold) {
    throw new Error(`Insufficient shares: ${parsed.length} provided, but at least ${expectedThreshold} are required.`);
  }

  const used = parsed.slice(0, expectedThreshold);
  const xs = used.map((u) => u.x);
  const recovered = new Uint8Array(expectedLen);

  for (let byteIdx = 0; byteIdx < expectedLen; byteIdx++) {
    const ys = used.map((u) => u.bytes[byteIdx]);
    recovered[byteIdx] = lagrangeInterpolateAtZero(xs, ys);
  }

  const dataBytes = recovered.subarray(0, recovered.length - 4);
  const tagBytes = recovered.subarray(recovered.length - 4);
  const expectedTag = await sha256Prefix4(dataBytes);
  for (let i = 0; i < 4; i++) {
    if (tagBytes[i] !== expectedTag[i]) {
      throw new Error('Integrity verification failed: one or more shares are corrupted or belong to a different secret.');
    }
  }

  return {
    secret: td.decode(dataBytes),
    thresholdUsed: expectedThreshold,
    sharesProvided: parsed.length
  };
}

// =========================================================================
// 2. ZERO-KNOWLEDGE BURN-AFTER-READING MESSAGE ENCRYPTION (AES-256-GCM)
// =========================================================================
async function deriveCombinedKey(rawKeyBytes, passphrase, saltBytes) {
  if (!passphrase) {
    return cryptoApi.subtle.importKey('raw', rawKeyBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }
  const passBytes = te.encode(passphrase);
  const combined = new Uint8Array(rawKeyBytes.length + passBytes.length);
  combined.set(rawKeyBytes, 0);
  combined.set(passBytes, rawKeyBytes.length);
  const baseKey = await cryptoApi.subtle.importKey('raw', combined, 'PBKDF2', false, ['deriveKey']);
  return cryptoApi.subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptZkMessage(plaintext, passphrase = '') {
  if (!plaintext || typeof plaintext !== 'string') {
    throw new Error('Message plaintext is required.');
  }
  const rawKeyBytes = cryptoApi.getRandomValues(new Uint8Array(32));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const hasPass = Boolean(passphrase && passphrase.trim());
  const salt = hasPass ? cryptoApi.getRandomValues(new Uint8Array(16)) : null;

  const aesKey = await deriveCombinedKey(rawKeyBytes, hasPass ? passphrase.trim() : '', salt);
  const cipherBuf = await cryptoApi.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, te.encode(plaintext));

  return {
    ciphertext: bytesToBase64Url(new Uint8Array(cipherBuf)),
    iv: bytesToBase64Url(iv),
    salt: salt ? bytesToBase64Url(salt) : null,
    hasPassphrase: hasPass,
    fragmentKey: bytesToBase64Url(rawKeyBytes)
  };
}

export async function decryptZkMessage({ ciphertext, iv, salt = null, fragmentKey, passphrase = '' }) {
  if (!ciphertext || !iv || !fragmentKey) {
    throw new Error('Missing decryption key or ciphertext.');
  }
  const rawKeyBytes = base64UrlToBytes(fragmentKey);
  const ivBytes = base64UrlToBytes(iv);
  const ctBytes = base64UrlToBytes(ciphertext);
  const saltBytes = salt ? base64UrlToBytes(salt) : null;

  const aesKey = await deriveCombinedKey(rawKeyBytes, saltBytes ? String(passphrase || '').trim() : '', saltBytes);
  try {
    const plainBuf = await cryptoApi.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, aesKey, ctBytes);
    return td.decode(plainBuf);
  } catch {
    throw new Error('Decryption failed: invalid decryption key, wrong passphrase, or tampered data.');
  }
}

// =========================================================================
// 3. LOCAL MILITARY FILE ENCRYPTOR (.cshield BINARY CONTAINER)
// Format: "CSHV1" (5B) | salt (16B) | iv (12B) | AES-256-GCM(JSON_meta_len + meta + fileBytes)
// =========================================================================
const FILE_MAGIC = new Uint8Array([0x43, 0x53, 0x48, 0x56, 0x31]); // "CSHV1"

async function deriveFileKey(password, salt) {
  const baseKey = await cryptoApi.subtle.importKey('raw', te.encode(password), 'PBKDF2', false, ['deriveKey']);
  return cryptoApi.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 120000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptFileLocal(fileBytes, fileName, password) {
  if (!password || password.length < 6) {
    throw new Error('Passphrase must be at least 6 characters.');
  }
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveFileKey(password, salt);

  const metaBytes = te.encode(JSON.stringify({ name: String(fileName || 'secret.bin'), ts: Date.now() }));
  const inner = new Uint8Array(4 + metaBytes.length + fileBytes.length);
  const view = new DataView(inner.buffer);
  view.setUint32(0, metaBytes.length, false);
  inner.set(metaBytes, 4);
  inner.set(fileBytes, 4 + metaBytes.length);

  const encrypted = new Uint8Array(await cryptoApi.subtle.encrypt({ name: 'AES-GCM', iv }, key, inner));
  const out = new Uint8Array(FILE_MAGIC.length + salt.length + iv.length + encrypted.length);
  out.set(FILE_MAGIC, 0);
  out.set(salt, 5);
  out.set(iv, 21);
  out.set(encrypted, 33);
  return out;
}

export async function decryptFileLocal(containerBytes, password) {
  if (!containerBytes || containerBytes.length < 40) {
    throw new Error('Invalid .cshield encrypted file.');
  }
  for (let i = 0; i < FILE_MAGIC.length; i++) {
    if (containerBytes[i] !== FILE_MAGIC[i]) {
      throw new Error('File is not a valid Cyber Shield Vault (.cshield) container.');
    }
  }
  const salt = containerBytes.subarray(5, 21);
  const iv = containerBytes.subarray(21, 33);
  const cipher = containerBytes.subarray(33);
  const key = await deriveFileKey(password, salt);

  let inner;
  try {
    inner = new Uint8Array(await cryptoApi.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher));
  } catch {
    throw new Error('Decryption failed: wrong passphrase or corrupted file.');
  }
  const view = new DataView(inner.buffer, inner.byteOffset, inner.byteLength);
  const metaLen = view.getUint32(0, false);
  const meta = JSON.parse(td.decode(inner.subarray(4, 4 + metaLen)));
  const fileBytes = inner.subarray(4 + metaLen);
  return { fileName: meta.name || 'decrypted.bin', fileBytes };
}
