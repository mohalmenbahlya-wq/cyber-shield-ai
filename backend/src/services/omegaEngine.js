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
// Supports both full hardware keyboards (Dwell + Flight) and mobile virtual keyboards (Flight/Interval mode)
export function buildKeystrokeProfile(samples, phrase, subjectLabel = 'Subject A', options = {}) {
  const cleanPhrase = sanitizePhrase(phrase);
  if (!cleanPhrase || cleanPhrase.length < 4) {
    throw Object.assign(new Error('Phrase must be at least 4 characters.'), { statusCode: 400 });
  }
  if (!Array.isArray(samples) || samples.length < 2) {
    throw Object.assign(new Error('At least 2 enrollment typing samples are required.'), { statusCode: 400 });
  }

  const timingMode = options?.timingMode === 'touch' ? 'touch' : 'keyboard';
  const minDwell = timingMode === 'touch' ? 0 : 3;
  const minFlight = 3;

  const valid = samples
    .map((s) => ({
      dwellMs: toFiniteNumberArray(s?.dwellMs),
      flightMs: toFiniteNumberArray(s?.flightMs)
    }))
    .filter((s) => s.dwellMs.length >= minDwell && s.flightMs.length >= minFlight);

  if (valid.length < 2) {
    throw Object.assign(new Error('Valid typing timing arrays are required (please type manually).'), { statusCode: 400 });
  }

  const hasDwell = timingMode !== 'touch' && valid.every((s) => s.dwellMs.length >= 3);
  const dwellLen = hasDwell ? Math.min(...valid.map((s) => s.dwellMs.length)) : 0;
  const flightLen = Math.min(...valid.map((s) => s.flightMs.length));

  const dwellMean = [];
  const dwellStd = [];
  for (let i = 0; i < dwellLen; i += 1) {
    const col = valid.map((s) => s.dwellMs[i]);
    const m = mean(col);
    dwellMean.push(Number(m.toFixed(2)));
    dwellStd.push(Number(Math.max(stdDev(col, m), 24).toFixed(2)));
  }

  const flightMean = [];
  const flightStd = [];
  for (let i = 0; i < flightLen; i += 1) {
    const col = valid.map((s) => s.flightMs[i]);
    const m = mean(col);
    flightMean.push(Number(m.toFixed(2)));
    flightStd.push(Number(Math.max(stdDev(col, m), timingMode === 'touch' ? 48 : 36).toFixed(2)));
  }

  return {
    subjectLabel: String(subjectLabel || 'Subject A').trim().slice(0, 40) || 'Subject A',
    phrase: cleanPhrase,
    timingMode: hasDwell ? 'keyboard' : 'touch',
    samplesCount: valid.length,
    dwellMean,
    dwellStd,
    flightMean,
    flightStd,
    avgDwellMs: hasDwell ? Number(mean(dwellMean).toFixed(1)) : 0,
    avgFlightMs: Number(mean(flightMean).toFixed(1)),
    enrolledAt: new Date().toISOString()
  };
}

export function evaluateKeystrokeDuel(profile, attempt) {
  if (!profile || !Array.isArray(profile.flightMean) || !profile.flightMean.length) {
    throw Object.assign(new Error('Subject A has not enrolled yet.'), { statusCode: 400 });
  }
  const typedPhrase = sanitizePhrase(attempt?.typedText || '');
  const phraseMatched = typedPhrase === profile.phrase;
  const dwellMs = toFiniteNumberArray(attempt?.dwellMs);
  const flightMs = toFiniteNumberArray(attempt?.flightMs);

  const isTouchProfile = profile.timingMode === 'touch' || !Array.isArray(profile.dwellMean) || profile.dwellMean.length === 0;
  const hasAttemptDwell = !isTouchProfile && dwellMs.length >= 3;

  if (flightMs.length < 3) {
    throw Object.assign(new Error('Timing sample is too short to analyze. Please type the full phrase manually.'), { statusCode: 400 });
  }

  const dLen = hasAttemptDwell ? Math.min(profile.dwellMean.length, dwellMs.length) : 0;
  const fLen = Math.min(profile.flightMean.length, flightMs.length);

  let dwellZSum = 0;
  const dwellDeltas = [];
  for (let i = 0; i < dLen; i += 1) {
    const z = Math.abs(dwellMs[i] - profile.dwellMean[i]) / Math.max(profile.dwellStd[i] || 24, 24);
    dwellZSum += Math.min(z, 6);
    dwellDeltas.push({
      idx: i,
      baseline: Number(profile.dwellMean[i].toFixed(1)),
      attempt: Number(dwellMs[i].toFixed(1)),
      z: Number(Math.min(z, 6).toFixed(2))
    });
  }

  let flightZSum = 0;
  const flightDeltas = [];
  for (let i = 0; i < fLen; i += 1) {
    const z = Math.abs(flightMs[i] - profile.flightMean[i]) / Math.max(profile.flightStd[i] || 36, 36);
    flightZSum += Math.min(z, 6);
    flightDeltas.push({
      idx: i,
      baseline: Number(profile.flightMean[i].toFixed(1)),
      attempt: Number(flightMs[i].toFixed(1)),
      z: Number(Math.min(z, 6).toFixed(2))
    });
  }

  const dwellZ = dLen ? dwellZSum / dLen : 0;
  const flightZ = flightZSum / Math.max(fLen, 1);

  const attemptDwellAvg = dLen ? mean(dwellMs.slice(0, dLen)) : 0;
  const attemptFlightAvg = mean(flightMs.slice(0, fLen));
  const dwellTempoDiff = dLen ? Math.abs(attemptDwellAvg - profile.avgDwellMs) / Math.max(profile.avgDwellMs, 35) : 0;
  const flightTempoDiff = Math.abs(attemptFlightAvg - profile.avgFlightMs) / Math.max(profile.avgFlightMs, 50);

  const weightedZ = dLen
    ? dwellZ * 0.46 + flightZ * 0.39 + Math.min(dwellTempoDiff + flightTempoDiff, 3) * 0.55
    : flightZ * 0.72 + Math.min(flightTempoDiff, 2.5) * 0.65;

  const rhythmCosine = cosineSimilarity(
    dLen ? [...profile.dwellMean.slice(0, dLen), ...profile.flightMean.slice(0, fLen)] : profile.flightMean.slice(0, fLen),
    dLen ? [...dwellMs.slice(0, dLen), ...flightMs.slice(0, fLen)] : flightMs.slice(0, fLen)
  );

  const rawSimilarity = Math.exp(-0.46 * Math.max(0, weightedZ - 0.35)) * 78 + rhythmCosine * 22;
  const similarityScore = Math.max(1, Math.min(99, Math.round(phraseMatched ? rawSimilarity : rawSimilarity * 0.35)));
  const impostorRisk = 100 - similarityScore;
  const dwellSimilarity = dLen ? Math.max(1, Math.min(99, Math.round(Math.exp(-0.45 * Math.max(0, dwellZ - 0.25)) * 100))) : null;
  const flightSimilarity = Math.max(1, Math.min(99, Math.round(Math.exp(-0.42 * Math.max(0, flightZ - 0.25)) * 100)));

  let verdict = 'impostor';
  if (!phraseMatched) verdict = 'wrong_phrase';
  else if (similarityScore >= 68) verdict = 'match';
  else if (similarityScore >= 52) verdict = 'borderline';

  return {
    id: `DUEL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    challengerLabel: String(attempt?.challengerLabel || 'Challenger').trim().slice(0, 40) || 'Challenger',
    baselineLabel: profile.subjectLabel || 'Subject A',
    timingMode: dLen ? 'keyboard' : 'touch',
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
    dwellDeltas,
    flightDeltas,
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
