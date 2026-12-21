import crypto from 'node:crypto';
import net from 'node:net';
import { resolvePublicGeoInfo, checkIpReputation } from './securityTools.js';
import {
  dbUpsertOmegaRoom,
  dbGetOmegaRoomById,
  dbSaveOmegaReport,
  dbGetOmegaReportByCode
} from './db.js';

const GENESIS_PREV_HASH = '0'.repeat(64);
const DEFAULT_ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

let cachedSigningSecret = null;
let omegaBroadcaster = null;
const memoryRoomCache = new Map();
const memoryReportCache = new Map();

function getSigningSecret() {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.trim()) {
    return process.env.AUTH_SECRET.trim();
  }
  if (!cachedSigningSecret) {
    cachedSigningSecret = crypto.randomBytes(32).toString('hex');
  }
  return cachedSigningSecret;
}

export function setOmegaBroadcaster(fn) {
  omegaBroadcaster = fn;
}

function broadcast(roomId, target, type, payload) {
  if (typeof omegaBroadcaster === 'function') {
    omegaBroadcaster({
      roomId,
      target, // 'host' | 'nodes' | 'all'
      event: { type, roomId, payload, timestamp: new Date().toISOString() }
    });
  }
}

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

export function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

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

export function computeBlockHash({ index, timestamp, eventType, actor, payload, prevHash }) {
  const body = canonicalStringify({ index, timestamp, eventType, actor, payload, prevHash });
  return sha256Hex(body);
}

export function appendLedgerBlock(chain, { eventType, actor = 'system', payload = {}, timestamp = null }) {
  const list = Array.isArray(chain) ? [...chain] : [];
  const prevHash = list.length > 0 ? list[list.length - 1].hash : GENESIS_PREV_HASH;
  const block = {
    index: list.length,
    timestamp: timestamp || new Date().toISOString(),
    eventType: String(eventType || 'EVENT'),
    actor: String(actor || 'system'),
    payload,
    prevHash
  };
  block.hash = computeBlockHash(block);
  list.push(block);
  return list;
}

export function verifyLedgerChain(chain) {
  const list = Array.isArray(chain) ? chain : [];
  let corruptedIndex = null;
  let broken = false;

  const evaluated = list.map((block, idx) => {
    const expectedPrev = idx === 0 ? GENESIS_PREV_HASH : list[idx - 1].hash;
    const prevHashValid = block.prevHash === expectedPrev;
    const expectedHash = computeBlockHash({
      index: block.index,
      timestamp: block.timestamp,
      eventType: block.eventType,
      actor: block.actor,
      payload: block.payload,
      prevHash: block.prevHash
    });
    const hashValid = block.hash === expectedHash;
    const blockValid = prevHashValid && hashValid && !broken;
    if (!blockValid && corruptedIndex === null) {
      corruptedIndex = idx;
      broken = true;
    }
    return {
      index: block.index,
      eventType: block.eventType,
      prevHashValid,
      hashValid,
      valid: blockValid,
      actualHash: block.hash,
      expectedHash
    };
  });

  return {
    valid: list.length > 0 && corruptedIndex === null,
    totalBlocks: list.length,
    corruptedIndex,
    rootHash: list.length > 0 ? list[list.length - 1].hash : GENESIS_PREV_HASH,
    blocks: evaluated
  };
}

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

export function buildKeystrokeProfile(samples, phrase) {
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

  // Compare overall tempo ratio as well so naturally faster/slower impostors stand out sharply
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
    baselineAvgFlightMs: profile.avgFlightMs
  };
}

// Minimal safe CBOR parser to read attestationObject.authData bytes for real WebAuthn verification
function readCborItem(buf, offset) {
  if (offset >= buf.length) throw new Error('Truncated CBOR buffer');
  const initial = buf[offset];
  const major = initial >> 5;
  const additional = initial & 0x1f;
  let pos = offset + 1;
  let length = additional;

  if (additional === 24) {
    length = buf[pos];
    pos += 1;
  } else if (additional === 25) {
    length = buf.readUInt16BE(pos);
    pos += 2;
  } else if (additional === 26) {
    length = buf.readUInt32BE(pos);
    pos += 4;
  } else if (additional === 27) {
    const big = buf.readBigUInt64BE(pos);
    length = Number(big);
    pos += 8;
  } else if (additional >= 28) {
    throw new Error('Unsupported CBOR length encoding');
  }

  if (major === 0) return { value: length, next: pos };
  if (major === 1) return { value: -1 - length, next: pos };
  if (major === 2) {
    if (pos + length > buf.length) throw new Error('Truncated CBOR byte string');
    return { value: buf.subarray(pos, pos + length), next: pos + length };
  }
  if (major === 3) {
    if (pos + length > buf.length) throw new Error('Truncated CBOR text string');
    return { value: buf.subarray(pos, pos + length).toString('utf8'), next: pos + length };
  }
  if (major === 4) {
    const arr = [];
    let cursor = pos;
    for (let i = 0; i < length; i += 1) {
      const item = readCborItem(buf, cursor);
      arr.push(item.value);
      cursor = item.next;
    }
    return { value: arr, next: cursor };
  }
  if (major === 5) {
    const obj = {};
    let cursor = pos;
    for (let i = 0; i < length; i += 1) {
      const k = readCborItem(buf, cursor);
      const v = readCborItem(buf, k.next);
      obj[String(k.value)] = v.value;
      cursor = v.next;
    }
    return { value: obj, next: cursor };
  }
  if (major === 7) {
    return { value: additional === 21 ? true : additional === 20 ? false : null, next: pos };
  }
  return { value: null, next: pos };
}

export function verifyWebAuthnRegistrationPayload({
  clientDataJSONB64,
  attestationObjectB64,
  expectedChallengeB64Url,
  expectedRpId,
  allowedOrigins = []
}) {
  if (!clientDataJSONB64 || !attestationObjectB64 || !expectedChallengeB64Url || !expectedRpId) {
    throw Object.assign(new Error('Incomplete WebAuthn assertion payload.'), { statusCode: 400 });
  }

  const clientDataBuf = Buffer.from(clientDataJSONB64, 'base64url');
  const clientData = JSON.parse(clientDataBuf.toString('utf8'));

  if (clientData.type !== 'webauthn.create') {
    throw Object.assign(new Error('Invalid WebAuthn ceremony type.'), { statusCode: 400 });
  }
  if (!timingSafeEqualStr(clientData.challenge, expectedChallengeB64Url)) {
    throw Object.assign(new Error('WebAuthn challenge mismatch.'), { statusCode: 400 });
  }

  let originHostname = '';
  try {
    originHostname = new URL(clientData.origin).hostname.toLowerCase();
  } catch {
    throw Object.assign(new Error('Invalid WebAuthn origin.'), { statusCode: 400 });
  }

  const rpIdLower = String(expectedRpId).toLowerCase();
  const originMatchesRp = originHostname === rpIdLower || originHostname.endsWith(`.${rpIdLower}`);
  const originExplicitlyAllowed = allowedOrigins.some((o) => o === clientData.origin);
  if (!originMatchesRp && !originExplicitlyAllowed) {
    throw Object.assign(new Error('WebAuthn origin does not match RP ID.'), { statusCode: 400 });
  }

  const attBuf = Buffer.from(attestationObjectB64, 'base64url');
  const decoded = readCborItem(attBuf, 0).value;
  if (!decoded || !Buffer.isBuffer(decoded.authData) || decoded.authData.length < 37) {
    throw Object.assign(new Error('Invalid WebAuthn authenticator data.'), { statusCode: 400 });
  }

  const authData = decoded.authData;
  const rpIdHash = authData.subarray(0, 32);
  const expectedRpHash = crypto.createHash('sha256').update(rpIdLower, 'utf8').digest();
  if (!crypto.timingSafeEqual(rpIdHash, expectedRpHash)) {
    throw Object.assign(new Error('WebAuthn rpIdHash verification failed.'), { statusCode: 400 });
  }

  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  const userVerified = (flags & 0x04) !== 0;
  const hasAttestedCredential = (flags & 0x40) !== 0;
  if (!userPresent) {
    throw Object.assign(new Error('User presence flag was not set by authenticator.'), { statusCode: 400 });
  }

  const signCount = authData.readUInt32BE(33);
  let credentialFingerprint = null;
  if (hasAttestedCredential && authData.length >= 55) {
    const credIdLen = authData.readUInt16BE(53);
    if (55 + credIdLen <= authData.length) {
      const credId = authData.subarray(55, 55 + credIdLen);
      credentialFingerprint = crypto.createHash('sha256').update(credId).digest('hex').slice(0, 24).toUpperCase();
    }
  }

  return {
    verified: true,
    userPresent,
    userVerified,
    rpIdVerified: true,
    rpId: rpIdLower,
    origin: clientData.origin,
    signCount,
    fmt: String(decoded.fmt || 'none'),
    credentialFingerprint: credentialFingerprint || sha256Hex(authData).slice(0, 24).toUpperCase(),
    challengeHash: sha256Hex(expectedChallengeB64Url).slice(0, 20).toUpperCase(),
    verifiedAt: new Date().toISOString()
  };
}

function normalizeClientIp(rawIp) {
  let ip = String(rawIp || '').split(',')[0].trim();
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (ip === '::1') ip = '127.0.0.1';
  return ip || 'Unknown';
}

function isPrivateOrLocalIp(ip) {
  if (!net.isIP(ip)) return true;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  const lower = ip.toLowerCase();
  return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd');
}

function computePrivacyExposureScore(mirror = {}) {
  let score = 15;
  if (mirror.webglRenderer && mirror.webglRenderer !== 'Unavailable') score += 20;
  if (mirror.audioHash && mirror.audioHash !== 'Unavailable') score += 16;
  if (mirror.screenWidth && mirror.screenHeight) score += 8;
  if (mirror.cpuCores) score += 8;
  if (mirror.memoryBucket) score += 7;
  if (mirror.timezone) score += 6;
  if (mirror.webrtcLeakDetected) score += 18;
  if (mirror.doNotTrack !== '1') score += 4;
  return Math.max(10, Math.min(98, score));
}

function parseUserAgentShort(uaRaw = '') {
  const ua = String(uaRaw || '');
  let deviceType = 'Desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) deviceType = 'Tablet';
  else if (/mobile|iphone|ipod|android.*mobile/i.test(ua)) deviceType = 'Mobile';

  let os = 'Unknown';
  if (/iPhone OS\s+([\d_]+)|CPU OS\s+([\d_]+)/i.test(ua)) os = `iOS ${(RegExp.$1 || RegExp.$2).replace(/_/g, '.')}`;
  else if (/Android\s+([\d.]+)/i.test(ua)) os = `Android ${RegExp.$1}`;
  else if (/Windows NT 10\.0/i.test(ua)) os = 'Windows 10/11';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';

  return { deviceType, os, browser };
}

async function loadRoom(roomId) {
  const id = String(roomId || '').trim();
  if (!id) return null;
  let room = await dbGetOmegaRoomById(id);
  if (!room) room = memoryRoomCache.get(id) || null;
  if (room) memoryRoomCache.set(id, room);
  return room;
}

async function persistRoom(room) {
  memoryRoomCache.set(room.id, room);
  await dbUpsertOmegaRoom(room);
  return room;
}

function verifyHostAccess(room, hostToken) {
  if (!room) throw Object.assign(new Error('Omega room not found.'), { statusCode: 404 });
  if (!hostToken) throw Object.assign(new Error('Host authorization token is required.'), { statusCode: 401 });
  const candidateHash = sha256Hex(hostToken);
  if (!timingSafeEqualStr(candidateHash, room.hostTokenHash)) {
    throw Object.assign(new Error('Invalid host token for this Omega room.'), { statusCode: 403 });
  }
}

export async function verifyOmegaSocketAuth({ roomId, role, token }) {
  const room = await loadRoom(roomId);
  if (!room) return { ok: false, reason: 'Room not found' };
  if (role === 'host') {
    const candidateHash = sha256Hex(token || '');
    if (!timingSafeEqualStr(candidateHash, room.hostTokenHash)) {
      return { ok: false, reason: 'Invalid host token' };
    }
    return { ok: true, role: 'host', roomId: room.id };
  }
  if (role === 'node') {
    if (!token || !timingSafeEqualStr(token, room.joinCode)) {
      return { ok: false, reason: 'Invalid join code' };
    }
    return { ok: true, role: 'node', roomId: room.id };
  }
  return { ok: false, reason: 'Invalid role' };
}

function sanitizeNodeForPublic(node) {
  return {
    id: node.id,
    displayName: node.displayName,
    deviceType: node.deviceType,
    os: node.os,
    browser: node.browser,
    joinedAt: node.joinedAt,
    ipMasked: node.ipMasked,
    country: node.country,
    isp: node.isp,
    asn: node.asn,
    threatStanding: node.threatStanding,
    exposureScore: node.exposureScore,
    webrtcLeakDetected: Boolean(node.webrtcLeakDetected),
    localIpsFound: node.localIpsFound || [],
    webglRenderer: node.webglRenderer,
    audioHash: node.audioHash,
    timezone: node.timezone,
    cpuCores: node.cpuCores,
    memoryBucket: node.memoryBucket,
    screenLabel: node.screenLabel,
    httpsEnabled: Boolean(node.httpsEnabled),
    sonicVerified: Boolean(node.sonicVerified),
    sonicVerifiedAt: node.sonicVerifiedAt || null,
    webauthn: node.webauthn
      ? {
          verified: node.webauthn.verified,
          userVerified: node.webauthn.userVerified,
          credentialFingerprint: node.webauthn.credentialFingerprint,
          verifiedAt: node.webauthn.verifiedAt
        }
      : null,
    status: node.status || 'online'
  };
}

export function buildHostRoomView(room) {
  const state = room.state || {};
  const chain = Array.isArray(state.chain) ? state.chain : [];
  const integrity = verifyLedgerChain(chain);
  const nodes = Array.isArray(state.nodes) ? state.nodes : [];
  const duels = Array.isArray(state.duels) ? state.duels : [];
  const sonicChallenge = state.sonicChallenge || null;
  const expired = new Date(room.expiresAt).getTime() <= Date.now();

  return {
    id: room.id,
    joinCode: room.joinCode,
    title: room.title,
    status: expired && room.status === 'active' ? 'expired' : room.status,
    createdAt: room.createdAt,
    expiresAt: room.expiresAt,
    lockdownAt: room.lockdownAt || null,
    nodes: nodes.map(sanitizeNodeForPublic),
    duels,
    keystrokeProfile: state.keystrokeProfile
      ? {
          phrase: state.keystrokeProfile.phrase,
          samplesCount: state.keystrokeProfile.samplesCount,
          avgDwellMs: state.keystrokeProfile.avgDwellMs,
          avgFlightMs: state.keystrokeProfile.avgFlightMs,
          dwellMean: state.keystrokeProfile.dwellMean,
          flightMean: state.keystrokeProfile.flightMean,
          enrolledAt: state.keystrokeProfile.enrolledAt
        }
      : null,
    sonicChallenge: sonicChallenge
      ? {
          code: sonicChallenge.code,
          crc8: sonicChallenge.crc8,
          frameHex: `${sonicChallenge.code}${sonicChallenge.crc8}`,
          issuedAt: sonicChallenge.issuedAt,
          expiresAt: sonicChallenge.expiresAt,
          verifiedCount: sonicChallenge.verifiedCount || 0,
          lastVerifiedBy: sonicChallenge.lastVerifiedBy || null
        }
      : null,
    chain,
    chainIntegrity: integrity,
    hasTamperBackup: Boolean(state.tamperBackupChain),
    metrics: {
      totalNodes: nodes.length,
      hardwareVerifiedNodes: nodes.filter((n) => n.webauthn?.verified).length,
      sonicVerifiedNodes: nodes.filter((n) => n.sonicVerified).length,
      webrtcLeakNodes: nodes.filter((n) => n.webrtcLeakDetected).length,
      duelsCount: duels.length,
      impostorsCaught: duels.filter((d) => d.verdict === 'impostor').length,
      avgExposureScore: nodes.length
        ? Math.round(nodes.reduce((sum, n) => sum + Number(n.exposureScore || 0), 0) / nodes.length)
        : 0
    }
  };
}

export async function createOmegaRoom({ title = '' } = {}) {
  const roomId = `OMG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const joinCode = crypto.randomBytes(3).toString('hex').toUpperCase();
  const hostToken = crypto.randomBytes(24).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + DEFAULT_ROOM_TTL_MS).toISOString();
  const cleanTitle = String(title || '').trim().slice(0, 80) || 'CYBER SHIELD AI — PROJECT OMEGA LIVE';

  const initialChain = appendLedgerBlock([], {
    eventType: 'OMEGA_ROOM_INITIALIZED',
    actor: 'host',
    payload: { roomId, title: cleanTitle, protocol: 'OMEGA-v1', cipher: 'SHA-256 + HMAC-SHA256' },
    timestamp: now.toISOString()
  });

  const room = {
    id: roomId,
    joinCode,
    title: cleanTitle,
    hostTokenHash: sha256Hex(hostToken),
    status: 'active',
    createdAt: now.toISOString(),
    expiresAt,
    lockdownAt: null,
    state: {
      nodes: [],
      duels: [],
      keystrokeProfile: null,
      sonicChallenge: null,
      chain: initialChain,
      tamperBackupChain: null,
      pendingWebAuthn: {}
    }
  };

  await persistRoom(room);
  return {
    hostToken,
    room: buildHostRoomView(room)
  };
}

export async function getOmegaHostRoom(roomId, hostToken) {
  const room = await loadRoom(roomId);
  verifyHostAccess(room, hostToken);
  return buildHostRoomView(room);
}

export async function getOmegaPublicRoomMeta(roomId, joinCode) {
  const room = await loadRoom(roomId);
  if (!room) throw Object.assign(new Error('Omega room not found.'), { statusCode: 404 });
  if (joinCode && !timingSafeEqualStr(String(joinCode).toUpperCase(), room.joinCode)) {
    throw Object.assign(new Error('Invalid or outdated room join code.'), { statusCode: 403 });
  }
  const expired = new Date(room.expiresAt).getTime() <= Date.now();
  return {
    id: room.id,
    title: room.title,
    status: expired && room.status === 'active' ? 'expired' : room.status,
    lockdownAt: room.lockdownAt || null,
    nodesCount: (room.state?.nodes || []).length,
    sonicActive: Boolean(room.state?.sonicChallenge && new Date(room.state.sonicChallenge.expiresAt).getTime() > Date.now()),
    chainRootHash: (room.state?.chain || []).slice(-1)[0]?.hash || GENESIS_PREV_HASH
  };
}

export async function enrollOmegaKeystroke(roomId, hostToken, { phrase, subjectLabel, samples }) {
  const room = await loadRoom(roomId);
  verifyHostAccess(room, hostToken);
  const profile = buildKeystrokeProfile(samples, phrase);
  profile.subjectLabel = String(subjectLabel || 'Subject A').trim().slice(0, 40) || 'Subject A';

  room.state.keystrokeProfile = profile;
  room.state.chain = appendLedgerBlock(room.state.chain, {
    eventType: 'KEYSTROKE_DNA_ENROLLED',
    actor: profile.subjectLabel,
    payload: {
      phraseLength: profile.phrase.length,
      samplesCount: profile.samplesCount,
      avgDwellMs: profile.avgDwellMs,
      avgFlightMs: profile.avgFlightMs
    }
  });
  await persistRoom(room);
  const view = buildHostRoomView(room);
  broadcast(room.id, 'host', 'omega_state', view);
  return { profile, room: view };
}

export async function runOmegaKeystrokeDuel(roomId, hostToken, { challengerLabel, typedText, dwellMs, flightMs }) {
  const room = await loadRoom(roomId);
  verifyHostAccess(room, hostToken);
  const profile = room.state.keystrokeProfile;
  const result = evaluateKeystrokeDuel(profile, { typedText, dwellMs, flightMs });

  const duelEntry = {
    id: `DUEL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    challengerLabel: String(challengerLabel || 'Challenger').trim().slice(0, 40) || 'Challenger',
    baselineLabel: profile.subjectLabel || 'Subject A',
    ...result,
    timestamp: new Date().toISOString()
  };

  room.state.duels = [duelEntry, ...(room.state.duels || [])].slice(0, 20);
  room.state.chain = appendLedgerBlock(room.state.chain, {
    eventType: result.verdict === 'match' ? 'KEYSTROKE_DNA_MATCH' : 'KEYSTROKE_IMPOSTOR_ALERT',
    actor: duelEntry.challengerLabel,
    payload: {
      duelId: duelEntry.id,
      verdict: result.verdict,
      similarityScore: result.similarityScore,
      phraseMatched: result.phraseMatched,
      weightedZ: result.weightedZ
    }
  });
  await persistRoom(room);
  const view = buildHostRoomView(room);
  broadcast(room.id, 'host', 'omega_state', view);
  return { duel: duelEntry, room: view };
}

export async function issueOmegaSonicChallenge(roomId, hostToken) {
  const room = await loadRoom(roomId);
  verifyHostAccess(room, hostToken);
  const code = crypto.randomBytes(3).toString('hex').toUpperCase(); // 6 hex chars = 24 bits
  const crc8 = computeCrc8(code);
  const now = new Date();
  const challenge = {
    code,
    crc8,
    frameHex: `${code}${crc8}`,
    issuedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 5 * 60 * 1000).toISOString(),
    verifiedCount: 0
  };
  room.state.sonicChallenge = challenge;
  room.state.chain = appendLedgerBlock(room.state.chain, {
    eventType: 'SONIC_CHALLENGE_ISSUED',
    actor: 'host',
    payload: { codeHash: sha256Hex(code).slice(0, 16).toUpperCase(), crc8 }
  });
  await persistRoom(room);
  const view = buildHostRoomView(room);
  broadcast(room.id, 'host', 'omega_state', view);
  return { challenge, room: view };
}

export async function verifyOmegaSonicReceipt({ roomId, joinCode, nodeId, decodedCode, snrDb = null }) {
  const room = await loadRoom(roomId);
  if (!room) throw Object.assign(new Error('Omega room not found.'), { statusCode: 404 });
  if (joinCode && !timingSafeEqualStr(String(joinCode).toUpperCase(), room.joinCode)) {
    throw Object.assign(new Error('Invalid room join code.'), { statusCode: 403 });
  }
  const active = room.state.sonicChallenge;
  if (!active || new Date(active.expiresAt).getTime() <= Date.now()) {
    throw Object.assign(new Error('No active sonic key challenge found or it expired.'), { statusCode: 400 });
  }

  const candidate = String(decodedCode || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 6);
  const matched = candidate.length === 6 && timingSafeEqualStr(candidate, active.code);
  if (!matched) {
    return { verified: false, message: 'Decoded code did not match active challenge.' };
  }

  active.verifiedCount = Number(active.verifiedCount || 0) + 1;
  let nodeLabel = 'Judge Phone';
  if (nodeId) {
    const node = (room.state.nodes || []).find((n) => n.id === nodeId);
    if (node) {
      node.sonicVerified = true;
      node.sonicVerifiedAt = new Date().toISOString();
      nodeLabel = node.displayName;
    }
  }
  const cleanSnr = Number.isFinite(Number(snrDb)) ? Number(Number(snrDb).toFixed(1)) : null;
  active.lastVerifiedBy = {
    nodeLabel,
    snrDb: cleanSnr,
    verifiedAt: new Date().toISOString()
  };

  room.state.chain = appendLedgerBlock(room.state.chain, {
    eventType: 'SONIC_HANDSHAKE_VERIFIED',
    actor: nodeLabel,
    payload: {
      codeHash: sha256Hex(active.code).slice(0, 16).toUpperCase(),
      crc8: active.crc8,
      snrDb: cleanSnr
    }
  });
  await persistRoom(room);
  const view = buildHostRoomView(room);
  broadcast(room.id, 'host', 'omega_state', view);
  return { verified: true, matchedCode: active.code, verifiedCount: active.verifiedCount, room: view };
}

function maskPublicIp(ip) {
  if (!ip || ip === 'Unknown') return 'Hidden';
  if (net.isIPv4(ip)) {
    const parts = ip.split('.');
    return `${parts[0]}.${parts[1]}.*.*`;
  }
  return `${ip.split(':').slice(0, 3).join(':')}:*`;
}

export async function joinOmegaJudgeNode({ roomId, joinCode, consentConfirmed, displayName, mirror, reqIp, userAgent }) {
  if (consentConfirmed !== true) {
    throw Object.assign(new Error('Explicit user consent is required before joining.'), { statusCode: 400 });
  }
  const room = await loadRoom(roomId);
  if (!room) throw Object.assign(new Error('Omega room not found.'), { statusCode: 404 });
  if (room.status === 'lockdown') {
    throw Object.assign(new Error('Room is currently under OMEGA Lockdown.'), { statusCode: 423 });
  }
  if (new Date(room.expiresAt).getTime() <= Date.now()) {
    throw Object.assign(new Error('Omega room has expired.'), { statusCode: 410 });
  }
  if (!timingSafeEqualStr(String(joinCode || '').toUpperCase(), room.joinCode)) {
    throw Object.assign(new Error('Invalid room join code.'), { statusCode: 403 });
  }

  const ip = normalizeClientIp(reqIp);
  const ua = parseUserAgentShort(userAgent);
  const cleanMirror = mirror && typeof mirror === 'object' ? mirror : {};

  let country = 'Local Network';
  let isp = 'Local Lab';
  let asn = null;
  let threatStanding = 'private-local';

  if (!isPrivateOrLocalIp(ip)) {
    try {
      const geo = await resolvePublicGeoInfo(ip);
      if (geo.ok) {
        country = geo.country || 'Unknown';
        isp = geo.isp || 'Unknown ISP';
        asn = geo.asn || null;
      }
    } catch {
      country = 'Unavailable';
    }
    try {
      const rep = await checkIpReputation(ip);
      const sources = rep.sources || [];
      const feodoListed = sources.some((s) => s.name.includes('Feodo') && s.status === 'listed-c2');
      const dshieldReports = Number(sources.find((s) => s.name.includes('DShield'))?.reports || 0);
      const otxPulses = Number(sources.find((s) => s.name.includes('AlienVault OTX'))?.pulses || 0);
      if (feodoListed || dshieldReports >= 50 || otxPulses >= 5) threatStanding = 'alert';
      else if (dshieldReports > 0 || otxPulses > 0) threatStanding = 'watch';
      else threatStanding = 'clean';
    } catch {
      threatStanding = 'unavailable';
    }
  }

  const exposureScore = computePrivacyExposureScore(cleanMirror);
  const node = {
    id: `NODE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    displayName: String(displayName || '').trim().slice(0, 32) || `Judge Node #${(room.state.nodes || []).length + 1}`,
    deviceType: ua.deviceType,
    os: ua.os,
    browser: ua.browser,
    joinedAt: new Date().toISOString(),
    ipMasked: maskPublicIp(ip),
    country,
    isp,
    asn,
    threatStanding,
    exposureScore,
    webrtcLeakDetected: Boolean(cleanMirror.webrtcLeakDetected),
    localIpsFound: Array.isArray(cleanMirror.localIpsFound)
      ? cleanMirror.localIpsFound.slice(0, 4).map((x) => String(x).slice(0, 45))
      : [],
    webglRenderer: String(cleanMirror.webglRenderer || 'Unavailable').slice(0, 64),
    audioHash: String(cleanMirror.audioHash || 'Unavailable').slice(0, 24),
    timezone: String(cleanMirror.timezone || 'Unknown').slice(0, 40),
    cpuCores: Number.isFinite(Number(cleanMirror.cpuCores)) ? Number(cleanMirror.cpuCores) : null,
    memoryBucket: cleanMirror.memoryBucket ? `${cleanMirror.memoryBucket} GB` : null,
    screenLabel:
      cleanMirror.screenWidth && cleanMirror.screenHeight
        ? `${Number(cleanMirror.screenWidth)}×${Number(cleanMirror.screenHeight)}`
        : 'Unknown',
    httpsEnabled: Boolean(cleanMirror.httpsEnabled),
    sonicVerified: false,
    webauthn: null,
    status: 'online'
  };

  room.state.nodes = [...(room.state.nodes || []), node].slice(-40);
  room.state.chain = appendLedgerBlock(room.state.chain, {
    eventType: 'JUDGE_NODE_CONNECTED',
    actor: node.displayName,
    payload: {
      nodeId: node.id,
      deviceType: node.deviceType,
      os: node.os,
      exposureScore: node.exposureScore,
      threatStanding: node.threatStanding,
      webrtcLeakDetected: node.webrtcLeakDetected
    }
  });

  await persistRoom(room);
  const view = buildHostRoomView(room);
  broadcast(room.id, 'host', 'omega_state', view);
  return {
    node: sanitizeNodeForPublic(node),
    chainReceiptHash: room.state.chain[room.state.chain.length - 1].hash
  };
}

export async function createOmegaWebAuthnChallenge({ roomId, joinCode, nodeId, rpId }) {
  const room = await loadRoom(roomId);
  if (!room) throw Object.assign(new Error('Omega room not found.'), { statusCode: 404 });
  if (room.status === 'lockdown') throw Object.assign(new Error('Room is locked down.'), { statusCode: 423 });
  if (!timingSafeEqualStr(String(joinCode || '').toUpperCase(), room.joinCode)) {
    throw Object.assign(new Error('Invalid room join code.'), { statusCode: 403 });
  }
  const node = (room.state.nodes || []).find((n) => n.id === nodeId);
  if (!node) throw Object.assign(new Error('Node not registered in this room.'), { statusCode: 404 });

  const challengeB64Url = crypto.randomBytes(32).toString('base64url');
  const userIdB64Url = Buffer.from(node.id, 'utf8').toString('base64url');

  room.state.pendingWebAuthn = room.state.pendingWebAuthn || {};
  room.state.pendingWebAuthn[nodeId] = {
    challenge: challengeB64Url,
    rpId: String(rpId || 'localhost').toLowerCase(),
    expiresAt: Date.now() + 2 * 60 * 1000
  };
  await persistRoom(room);

  return {
    publicKey: {
      challenge: challengeB64Url,
      rp: { name: 'CYBER SHIELD AI — PROJECT OMEGA', id: String(rpId || 'localhost').toLowerCase() },
      user: {
        id: userIdB64Url,
        name: `${node.id}@omega.cybershield`,
        displayName: node.displayName
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' }
      ],
      timeout: 60000,
      attestation: 'none',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'preferred',
        residentKey: 'discouraged'
      }
    }
  };
}

export async function verifyOmegaWebAuthn({ roomId, joinCode, nodeId, credential, requestOrigin }) {
  const room = await loadRoom(roomId);
  if (!room) throw Object.assign(new Error('Omega room not found.'), { statusCode: 404 });
  if (!timingSafeEqualStr(String(joinCode || '').toUpperCase(), room.joinCode)) {
    throw Object.assign(new Error('Invalid room join code.'), { statusCode: 403 });
  }
  const node = (room.state.nodes || []).find((n) => n.id === nodeId);
  if (!node) throw Object.assign(new Error('Node not found.'), { statusCode: 404 });
  const pending = room.state.pendingWebAuthn?.[nodeId];
  if (!pending || Date.now() > pending.expiresAt) {
    throw Object.assign(new Error('WebAuthn challenge expired. Please try again.'), { statusCode: 400 });
  }

  const verification = verifyWebAuthnRegistrationPayload({
    clientDataJSONB64: credential?.clientDataJSON,
    attestationObjectB64: credential?.attestationObject,
    expectedChallengeB64Url: pending.challenge,
    expectedRpId: pending.rpId,
    allowedOrigins: requestOrigin ? [requestOrigin] : []
  });

  delete room.state.pendingWebAuthn[nodeId];
  node.webauthn = verification;
  node.status = 'hardware-verified';

  room.state.chain = appendLedgerBlock(room.state.chain, {
    eventType: 'WEBAUTHN_HARDWARE_VERIFIED',
    actor: node.displayName,
    payload: {
      nodeId: node.id,
      userVerified: verification.userVerified,
      credentialFingerprint: verification.credentialFingerprint,
      rpId: verification.rpId
    }
  });
  await persistRoom(room);
  const view = buildHostRoomView(room);
  broadcast(room.id, 'host', 'omega_state', view);
  return { verification, node: sanitizeNodeForPublic(node), chainReceiptHash: room.state.chain[room.state.chain.length - 1].hash };
}

export async function simulateOmegaLedgerTamper(roomId, hostToken, { blockIndex = null, alteredText = 'ALTERED_BY_INTRUDER' } = {}) {
  const room = await loadRoom(roomId);
  verifyHostAccess(room, hostToken);
  if (!Array.isArray(room.state.chain) || room.state.chain.length === 0) {
    throw Object.assign(new Error('Ledger chain is empty.'), { statusCode: 400 });
  }

  if (!room.state.tamperBackupChain) {
    room.state.tamperBackupChain = JSON.parse(JSON.stringify(room.state.chain));
  }

  const targetIdx =
    blockIndex !== null && Number.isInteger(Number(blockIndex))
      ? Math.max(0, Math.min(room.state.chain.length - 1, Number(blockIndex)))
      : Math.max(0, Math.floor(room.state.chain.length / 2));

  room.state.chain[targetIdx] = {
    ...room.state.chain[targetIdx],
    payload: {
      ...(room.state.chain[targetIdx].payload || {}),
      tamperedField: String(alteredText || 'ALTERED_BY_INTRUDER').slice(0, 48)
    }
  };

  await persistRoom(room);
  const view = buildHostRoomView(room);
  broadcast(room.id, 'host', 'omega_state', view);
  return { tamperedBlockIndex: targetIdx, room: view };
}

export async function restoreOmegaLedger(roomId, hostToken) {
  const room = await loadRoom(roomId);
  verifyHostAccess(room, hostToken);
  if (room.state.tamperBackupChain) {
    room.state.chain = room.state.tamperBackupChain;
    room.state.tamperBackupChain = null;
    await persistRoom(room);
  }
  const view = buildHostRoomView(room);
  broadcast(room.id, 'host', 'omega_state', view);
  return { restored: true, room: view };
}

export async function triggerOmegaLockdown(roomId, hostToken) {
  const room = await loadRoom(roomId);
  verifyHostAccess(room, hostToken);
  const nowIso = new Date().toISOString();
  room.status = 'lockdown';
  room.lockdownAt = nowIso;
  room.state.pendingWebAuthn = {};
  room.state.sonicChallenge = null;
  room.state.nodes = (room.state.nodes || []).map((n) => ({ ...n, status: 'quarantined' }));
  room.state.chain = appendLedgerBlock(room.state.chain, {
    eventType: 'OMEGA_LOCKDOWN_EXECUTED',
    actor: 'host',
    payload: {
      quarantinedNodes: room.state.nodes.length,
      executedAt: nowIso
    },
    timestamp: nowIso
  });

  await persistRoom(room);
  const view = buildHostRoomView(room);
  broadcast(room.id, 'all', 'omega_lockdown', {
    roomId: room.id,
    lockdownAt: nowIso,
    quarantinedNodes: room.state.nodes.length,
    rootHash: view.chainIntegrity.rootHash
  });
  broadcast(room.id, 'host', 'omega_state', view);
  return { room: view };
}

export function computeDossierHmac(payload) {
  return crypto.createHmac('sha256', getSigningSecret()).update(canonicalStringify(payload), 'utf8').digest('hex');
}

export async function issueOmegaSignedDossier(roomId, hostToken, { baseUrl = '' } = {}) {
  const room = await loadRoom(roomId);
  verifyHostAccess(room, hostToken);
  const view = buildHostRoomView(room);
  const verifyCode = `OMG-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const issuedAt = new Date().toISOString();

  const reportPayload = {
    verifyCode,
    roomId: room.id,
    roomTitle: room.title,
    status: view.status,
    issuedAt,
    rootHash: view.chainIntegrity.rootHash,
    chainValid: view.chainIntegrity.valid,
    totalBlocks: view.chainIntegrity.totalBlocks,
    corruptedIndex: view.chainIntegrity.corruptedIndex,
    metrics: view.metrics,
    eventsSummary: (view.chain || []).slice(-12).map((b) => ({
      index: b.index,
      eventType: b.eventType,
      actor: b.actor,
      timestamp: b.timestamp,
      hashPrefix: String(b.hash || '').slice(0, 16)
    }))
  };

  const hmacSignature = computeDossierHmac(reportPayload);
  const record = {
    verifyCode,
    roomId: room.id,
    hmacSignature,
    rootHash: reportPayload.rootHash,
    reportPayload,
    createdAt: issuedAt
  };

  memoryReportCache.set(verifyCode, record);
  await dbSaveOmegaReport(record);

  const cleanBase = String(baseUrl || '').replace(/\/+$/, '');
  const verifyUrl = cleanBase ? `${cleanBase}/verify/${verifyCode}` : `/verify/${verifyCode}`;

  return {
    verifyCode,
    verifyUrl,
    hmacSignature,
    reportPayload,
    room: view
  };
}

export async function verifyOmegaReportByCode(verifyCode) {
  const cleanCode = String(verifyCode || '').trim().toUpperCase();
  if (!/^OMG-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/.test(cleanCode)) {
    throw Object.assign(new Error('Invalid verification code format.'), { statusCode: 400 });
  }
  let record = await dbGetOmegaReportByCode(cleanCode);
  if (!record) record = memoryReportCache.get(cleanCode) || null;
  if (!record) {
    throw Object.assign(new Error('Signed dossier verification record not found.'), { statusCode: 404 });
  }
  const expectedSig = computeDossierHmac(record.reportPayload);
  const signatureValid = timingSafeEqualStr(expectedSig, record.hmacSignature);
  return {
    authentic: signatureValid,
    signatureValid,
    verifyCode: record.verifyCode,
    hmacPrefix: String(record.hmacSignature || '').slice(0, 24).toUpperCase(),
    createdAt: record.createdAt,
    report: record.reportPayload
  };
}
