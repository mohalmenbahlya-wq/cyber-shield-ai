import crypto from 'node:crypto';

// Cyber Shield Lab — Independent Backend Engines
// 1) Keystroke DNA Behavioral Biometrics (millisecond Dwell & Flight timing)
// 2) Air-Gap Sonic 16-FSK + CRC-8 Pairing Registry
// Strictly isolated from Website Scanner, IP Reputation, and File Hash Analyzer (zero merged engines).

const SONIC_TTL_MS = 10 * 60 * 1000;
const sonicSessions = new Map();

function sanitizePhrase(raw = '') {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .slice(0, 64);
}

function toFiniteNumberArray(arr, maxLen = 128) {
  if (!Array.isArray(arr)) return [];
  return arr
    .slice(0, maxLen)
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 10000);
}

function mean(nums) {
  if (!nums.length) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function stdDev(nums, avg) {
  if (nums.length < 2) return 0;
  const variance = nums.reduce((acc, n) => acc + (n - avg) ** 2, 0) / nums.length;
  return Math.sqrt(variance);
}

function cosineSimilarity(a, b) {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(magA) * Math.sqrt(magB))));
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// 1) KEYSTROKE DNA — Real Millisecond Dwell & Flight Behavioral Biometrics
export function buildKeystrokeProfile(samples, phrase, subjectLabel = 'Subject A') {
  const cleanPhrase = sanitizePhrase(phrase);
  if (!cleanPhrase || cleanPhrase.length < 5) {
    throw Object.assign(new Error('Phrase must be at least 5 characters.'), { statusCode: 400 });
  }
  if (!Array.isArray(samples) || samples.length < 2) {
    throw Object.assign(new Error('At least 2 enrollment typing samples are required.'), { statusCode: 400 });
  }

  const valid = samples
    .map((s) => ({
      dwellMs: toFiniteNumberArray(s?.dwellMs),
      flightMs: toFiniteNumberArray(s?.flightMs)
    }))
    .filter((s) => s.dwellMs.length >= 4 && s.flightMs.length >= 3);

  if (valid.length < 2) {
    throw Object.assign(new Error('Valid dwell/flight timing arrays are required.'), { statusCode: 400 });
  }

  const dwellLen = Math.min(...valid.map((s) => s.dwellMs.length));
  const flightLen = Math.min(...valid.map((s) => s.flightMs.length));

  const dwellMean = [];
  const dwellStd = [];
  for (let i = 0; i < dwellLen; i += 1) {
    const col = valid.map((s) => s.dwellMs[i]);
    const m = mean(col);
    dwellMean.push(Number(m.toFixed(2)));
    dwellStd.push(Number(Math.max(stdDev(col, m), 22).toFixed(2)));
  }

  const flightMean = [];
  const flightStd = [];
  for (let i = 0; i < flightLen; i += 1) {
    const col = valid.map((s) => s.flightMs[i]);
    const m = mean(col);
    flightMean.push(Number(m.toFixed(2)));
    flightStd.push(Number(Math.max(stdDev(col, m), 34).toFixed(2)));
  }

  return {
    subjectLabel: String(subjectLabel || 'Subject A').trim().slice(0, 40) || 'Subject A',
    phrase: cleanPhrase,
    samplesCount: valid.length,
    dwellMean,
    dwellStd,
    flightMean,
    flightStd,
    avgDwellMs: Number(mean(dwellMean).toFixed(1)),
    avgFlightMs: Number(mean(flightMean).toFixed(1)),
    enrolledAt: new Date().toISOString()
  };
}

export function evaluateKeystrokeDuel(profile, attempt) {
  if (!profile || !Array.isArray(profile.dwellMean) || !profile.dwellMean.length) {
    throw Object.assign(new Error('Subject A has not enrolled yet.'), { statusCode: 400 });
  }
  const typedPhrase = sanitizePhrase(attempt?.typedText || '');
  const phraseMatched = typedPhrase === profile.phrase;
  const dwellMs = toFiniteNumberArray(attempt?.dwellMs);
  const flightMs = toFiniteNumberArray(attempt?.flightMs);

  if (dwellMs.length < 4 || flightMs.length < 3) {
    throw Object.assign(new Error('Timing sample is too short to analyze.'), { statusCode: 400 });
  }

  const dLen = Math.min(profile.dwellMean.length, dwellMs.length);
  const fLen = Math.min(profile.flightMean.length, flightMs.length);

  let dwellZSum = 0;
  for (let i = 0; i < dLen; i += 1) {
    const z = Math.abs(dwellMs[i] - profile.dwellMean[i]) / Math.max(profile.dwellStd[i] || 22, 22);
    dwellZSum += Math.min(z, 6);
  }
  let flightZSum = 0;
  for (let i = 0; i < fLen; i += 1) {
    const z = Math.abs(flightMs[i] - profile.flightMean[i]) / Math.max(profile.flightStd[i] || 34, 34);
    flightZSum += Math.min(z, 6);
  }

  const dwellZ = dwellZSum / Math.max(dLen, 1);
  const flightZ = flightZSum / Math.max(fLen, 1);

  const attemptDwellAvg = mean(dwellMs.slice(0, dLen));
  const attemptFlightAvg = mean(flightMs.slice(0, fLen));
  const dwellTempoDiff = Math.abs(attemptDwellAvg - profile.avgDwellMs) / Math.max(profile.avgDwellMs, 35);
  const flightTempoDiff = Math.abs(attemptFlightAvg - profile.avgFlightMs) / Math.max(profile.avgFlightMs, 50);

  const weightedZ = dwellZ * 0.48 + flightZ * 0.37 + Math.min(dwellTempoDiff + flightTempoDiff, 3) * 0.55;
  const rhythmCosine = cosineSimilarity(
    [...profile.dwellMean.slice(0, dLen), ...profile.flightMean.slice(0, fLen)],
    [...dwellMs.slice(0, dLen), ...flightMs.slice(0, fLen)]
  );

  const rawSimilarity = Math.exp(-0.46 * Math.max(0, weightedZ - 0.35)) * 78 + rhythmCosine * 22;
  const similarityScore = Math.max(1, Math.min(99, Math.round(phraseMatched ? rawSimilarity : rawSimilarity * 0.35)));
  const impostorRisk = 100 - similarityScore;
  const dwellSimilarity = Math.max(1, Math.min(99, Math.round(Math.exp(-0.45 * Math.max(0, dwellZ - 0.25)) * 100)));
  const flightSimilarity = Math.max(1, Math.min(99, Math.round(Math.exp(-0.42 * Math.max(0, flightZ - 0.25)) * 100)));

  let verdict = 'impostor';
  if (!phraseMatched) verdict = 'wrong_phrase';
  else if (similarityScore >= 68) verdict = 'match';
  else if (similarityScore >= 52) verdict = 'borderline';

  return {
    id: `DUEL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    challengerLabel: String(attempt?.challengerLabel || 'Challenger').trim().slice(0, 40) || 'Challenger',
    baselineLabel: profile.subjectLabel || 'Subject A',
    verdict,
    phraseMatched,
    similarityScore,
    impostorRisk,
    dwellSimilarity,
    flightSimilarity,
    weightedZ: Number(weightedZ.toFixed(2)),
    rhythmCosine: Number(rhythmCosine.toFixed(3)),
    attemptAvgDwellMs: Number(attemptDwellAvg.toFixed(1)),
    attemptAvgFlightMs: Number(attemptFlightAvg.toFixed(1)),
    baselineAvgDwellMs: profile.avgDwellMs,
    baselineAvgFlightMs: profile.avgFlightMs,
    timestamp: new Date().toISOString()
  };
}

// 2) AIR-GAPPED SONIC KEY (16-FSK + CRC-8) — Lightweight Pairing Registry
export function computeCrc8(hexStr) {
  const clean = String(hexStr || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  let crc = 0x00;
  for (let i = 0; i < clean.length; i += 2) {
    const byte = parseInt(clean.slice(i, i + 2).padEnd(2, '0'), 16);
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x80) !== 0 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(2, '0');
}

function pruneExpiredSonic() {
  const now = Date.now();
  for (const [k, v] of sonicSessions.entries()) {
    if (v.expiresAtMs <= now) sonicSessions.delete(k);
  }
}

export function issueSonicSession() {
  pruneExpiredSonic();
  const sid = `SNC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const code = crypto.randomBytes(3).toString('hex').toUpperCase();
  const crc8 = computeCrc8(code);
  const now = Date.now();
  const entry = {
    sid,
    code,
    crc8,
    frameHex: `${code}${crc8}`,
    issuedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SONIC_TTL_MS).toISOString(),
    expiresAtMs: now + SONIC_TTL_MS,
    verifiedCount: 0,
    lastVerified: null
  };
  sonicSessions.set(sid, entry);
  return {
    sid: entry.sid,
    code: entry.code,
    crc8: entry.crc8,
    frameHex: entry.frameHex,
    issuedAt: entry.issuedAt,
    expiresAt: entry.expiresAt,
    verifiedCount: entry.verifiedCount,
    lastVerified: entry.lastVerified
  };
}

export function getSonicSession(sid) {
  pruneExpiredSonic();
  const entry = sonicSessions.get(String(sid || '').trim().toUpperCase());
  if (!entry) return null;
  return {
    sid: entry.sid,
    code: entry.code,
    crc8: entry.crc8,
    frameHex: entry.frameHex,
    issuedAt: entry.issuedAt,
    expiresAt: entry.expiresAt,
    verifiedCount: entry.verifiedCount,
    lastVerified: entry.lastVerified
  };
}

export function verifySonicCode({ sid, decodedCode, snrDb = null, receiverLabel = 'Receiver' }) {
  pruneExpiredSonic();
  const entry = sonicSessions.get(String(sid || '').trim().toUpperCase());
  if (!entry) {
    throw Object.assign(new Error('Sonic key session not found or expired.'), { statusCode: 404 });
  }
  const candidate = String(decodedCode || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6);
  const matched = candidate.length === 6 && timingSafeEqualStr(candidate, entry.code);
  if (!matched) {
    return { verified: false, message: 'Decoded code did not match active sonic key.' };
  }
  entry.verifiedCount += 1;
  entry.lastVerified = {
    receiverLabel: String(receiverLabel || 'Receiver').trim().slice(0, 32) || 'Receiver',
    snrDb: Number.isFinite(Number(snrDb)) ? Number(Number(snrDb).toFixed(1)) : null,
    verifiedAt: new Date().toISOString()
  };
  return {
    verified: true,
    matchedCode: entry.code,
    verifiedCount: entry.verifiedCount,
    lastVerified: entry.lastVerified
  };
}
