import crypto from 'node:crypto';
import net from 'node:net';
import { performWebsiteScan } from './websiteScanner.js';
import { checkIpReputation, analyzeFileHash } from './securityTools.js';
import { runCyberShieldAiChat } from './aiEngine.js';

// PROJECT OMEGA v2 — Clean Sovereign Stage Engine
// Includes: (1) Keystroke DNA, (2) AI 360° Live Inspector, (3) Air-Gapped Sonic 16-FSK Pairing.
// Removed per user request: Judge Radar, SHA-256 Hash-Chain Ledger, Lockdown, WebAuthn rooms.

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

// 2) AI 360° LIVE INSPECTOR — Parallel Real Engines + Relationship Graph + Live AI Brief
export function detectInspectorTargetType(rawTarget = '') {
  const clean = String(rawTarget || '').trim();
  if (!clean) {
    throw Object.assign(new Error('Target URL, IP address, or SHA-256 hash is required.'), { statusCode: 400 });
  }
  if (net.isIP(clean)) return { type: 'ip', normalized: clean };
  if (/^[a-fA-F0-9]{64}$/.test(clean) || /^[a-fA-F0-9]{40}$/.test(clean) || /^[a-fA-F0-9]{32}$/.test(clean)) {
    return { type: 'hash', normalized: clean.toLowerCase() };
  }
  const withScheme = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
  let parsed;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw Object.assign(new Error('Enter a valid public website URL, IP address, or SHA-256 hash.'), { statusCode: 400 });
  }
  if (!parsed.hostname || !parsed.hostname.includes('.')) {
    throw Object.assign(new Error('Enter a valid public domain (e.g. uomus.edu.iq), IP (e.g. 8.8.8.8), or SHA-256 hash.'), {
      statusCode: 400
    });
  }
  return { type: 'website', normalized: `https://${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}` };
}

function buildGraphFromWebsite(scan, ipRep) {
  const nodes = [
    {
      id: 'target',
      label: scan.hostname || 'Website',
      sub: `${scan.grade || 'N/A'} (${scan.securityScore ?? 'N/A'}/100)`,
      kind: 'core',
      tone: scan.securityScore >= 75 ? 'good' : scan.securityScore >= 50 ? 'warn' : 'bad',
      details: `HTTP ${scan.statusCode || 'N/A'} • ${scan.responseTimeMs || 'N/A'}ms • ${scan.scanType || 'Deep Passive Scan'}`
    },
    {
      id: 'tls',
      label: 'TLS / HTTPS',
      sub: scan.tls?.protocol || (scan.isHttps ? 'HTTPS Active' : 'Missing HTTPS'),
      kind: 'security',
      tone: scan.tls?.valid || scan.isHttps ? 'good' : 'bad',
      details: scan.tls?.issuer
        ? `Issuer: ${scan.tls.issuer} • Expires in ${scan.tls.daysRemaining ?? 'N/A'} days`
        : 'Certificate telemetry inspected passively.'
    },
    {
      id: 'headers',
      label: 'OWASP Headers',
      sub: `${(scan.passedControls || []).length} Passed`,
      kind: 'security',
      tone: (scan.findings || []).filter((f) => /high|critical/i.test(f.severity || '')).length > 0 ? 'warn' : 'good',
      details: `${(scan.findings || []).length} finding(s) detected across CSP, HSTS, X-Frame-Options, and cookies.`
    }
  ];

  const dns = scan.dnsAudit || {};
  nodes.push({
    id: 'dns',
    label: 'DNS Email Hygiene',
    sub: dns.spf || dns.dmarc ? 'SPF / DMARC Checked' : 'DNS Audited',
    kind: 'infra',
    tone: dns.dmarc && dns.spf ? 'good' : 'warn',
    details: `SPF: ${dns.spf ? 'Present' : 'Missing'} • DMARC: ${dns.dmarc ? 'Present' : 'Missing'} • CAA: ${Array.isArray(dns.caa) ? dns.caa.length : 0}`
  });

  if (scan.resolvedIp) {
    nodes.push({
      id: 'ip',
      label: scan.resolvedIp,
      sub: ipRep?.geolocation?.asn || ipRep?.geolocation?.country || 'Server IP',
      kind: 'infra',
      tone: 'info',
      details: `ISP: ${ipRep?.geolocation?.isp || 'N/A'} • Country: ${ipRep?.geolocation?.country || 'N/A'}`
    });
  }

  const tiSources = ipRep?.sources || scan.threatIntel?.sources || [];
  const listed = tiSources.some((s) => s.status === 'listed-c2' || Number(s.pulses || 0) >= 5);
  nodes.push({
    id: 'ti',
    label: 'Threat Intel',
    sub: listed ? 'Alert Found' : 'Clean Standing',
    kind: 'intel',
    tone: listed ? 'bad' : 'good',
    details: `Cross-checked ${tiSources.length || 0} live feeds (DShield, Feodo Tracker, AlienVault OTX, OpenPhish).`
  });

  const edges = nodes.filter((n) => n.id !== 'target').map((n) => ({ from: 'target', to: n.id }));
  if (scan.resolvedIp) edges.push({ from: 'ip', to: 'ti' });
  return { nodes, edges };
}

function buildGraphFromIp(ipRep) {
  const geo = ipRep.geolocation || {};
  const sources = ipRep.sources || [];
  const isPrivate = Boolean(ipRep.isPrivate);
  const verdict = String(ipRep.verdict || ipRep.overallStatus || 'Checked');
  const risky = /malicious|high|listed|alert/i.test(verdict);

  const nodes = [
    {
      id: 'target',
      label: ipRep.ip,
      sub: isPrivate ? 'Private / LAN' : verdict,
      kind: 'core',
      tone: isPrivate ? 'info' : risky ? 'bad' : 'good',
      details: `IPv${ipRep.version || 4} • Reverse DNS: ${ipRep.reverseDns || 'None'}`
    },
    {
      id: 'geo',
      label: geo.country || 'Network Geo',
      sub: geo.asn || geo.isp || 'Autonomous System',
      kind: 'infra',
      tone: 'info',
      details: `ISP: ${geo.isp || 'N/A'} • Org: ${geo.org || geo.isp || 'N/A'} • City: ${geo.city || 'N/A'}`
    }
  ];

  sources.slice(0, 4).forEach((s, idx) => {
    const bad = s.status === 'listed-c2' || Number(s.reports || 0) >= 50 || Number(s.pulses || 0) >= 5;
    const warn = !bad && (Number(s.reports || 0) > 0 || Number(s.pulses || 0) > 0);
    nodes.push({
      id: `src-${idx}`,
      label: String(s.name || 'Feed').slice(0, 18),
      sub: s.status || 'checked',
      kind: 'intel',
      tone: bad ? 'bad' : warn ? 'warn' : 'good',
      details: s.summary || `Reports: ${s.reports ?? 0} • Status: ${s.status || 'ok'}`
    });
  });

  const edges = nodes.filter((n) => n.id !== 'target').map((n) => ({ from: 'target', to: n.id }));
  return { nodes, edges };
}

function buildGraphFromHash(hashRes) {
  const sha256 = hashRes.hashes?.sha256 || 'Hash';
  const verdict = String(hashRes.verdict || hashRes.status || 'Checked');
  const risky = /malicious|suspicious|threat/i.test(verdict);
  const sources = hashRes.sources || [];

  const nodes = [
    {
      id: 'target',
      label: `${sha256.slice(0, 10)}...`,
      sub: verdict,
      kind: 'core',
      tone: risky ? 'bad' : 'good',
      details: `Full SHA-256: ${sha256}`
    }
  ];

  sources.slice(0, 4).forEach((s, idx) => {
    nodes.push({
      id: `hs-${idx}`,
      label: String(s.name || 'Intel Source').slice(0, 18),
      sub: s.status || 'checked',
      kind: 'intel',
      tone: /malicious|hit|found-threat/i.test(String(s.status || '')) ? 'bad' : 'good',
      details: s.summary || s.message || 'Checked live threat intelligence source.'
    });
  });

  const edges = nodes.filter((n) => n.id !== 'target').map((n) => ({ from: 'target', to: n.id }));
  return { nodes, edges };
}

export async function runInspector360({ target, lang = 'ar', style = 'iraqi' }) {
  const detected = detectInspectorTargetType(target);
  let grade = null;
  let score = null;
  let verdict = 'Checked';
  let graph = { nodes: [], edges: [] };
  let factsSummary = '';
  let findingsCount = 0;
  let passedCount = 0;
  let rawFacts = {};

  if (detected.type === 'website') {
    const scan = await performWebsiteScan({
      url: detected.normalized,
      authorized: true,
      scanMode: 'deep'
    });
    let ipRep = null;
    if (scan.resolvedIp) {
      try {
        ipRep = await checkIpReputation(scan.resolvedIp);
      } catch {
        ipRep = null;
      }
    }
    grade = scan.grade || 'N/A';
    score = Number.isFinite(Number(scan.securityScore)) ? Number(scan.securityScore) : null;
    verdict = score >= 80 ? 'Strong Posture' : score >= 60 ? 'Moderate Posture' : 'Needs Hardening';
    findingsCount = (scan.findings || []).length;
    passedCount = (scan.passedControls || []).length;
    graph = buildGraphFromWebsite(scan, ipRep);
    rawFacts = {
      targetType: 'website',
      hostname: scan.hostname,
      resolvedIp: scan.resolvedIp,
      statusCode: scan.statusCode,
      responseTimeMs: scan.responseTimeMs,
      grade,
      score,
      passedControls: passedCount,
      findingsCount,
      topFindings: (scan.findings || []).slice(0, 6).map((f) => ({
        title: f.title,
        severity: f.severity,
        recommendation: f.recommendation
      })),
      dns: scan.dnsAudit || null,
      tlsProtocol: scan.tls?.protocol || null
    };
    factsSummary = `Website: ${scan.hostname}, IP: ${scan.resolvedIp || 'N/A'}, HTTP: ${scan.statusCode}, Grade: ${grade} (${score}/100), Passed Controls: ${passedCount}, Findings: ${findingsCount}. Top findings: ${(scan.findings || []).slice(0, 4).map((f) => `${f.title} (${f.severity})`).join(', ') || 'None'}.`;
  } else if (detected.type === 'ip') {
    const ipRep = await checkIpReputation(detected.normalized);
    verdict = ipRep.verdict || ipRep.overallStatus || (ipRep.isPrivate ? 'Private Network' : 'Clean');
    const sourceAlerts = (ipRep.sources || []).filter((s) => s.status === 'listed-c2' || Number(s.reports || 0) > 0 || Number(s.pulses || 0) > 0).length;
    score = ipRep.isPrivate ? 100 : Math.max(15, 100 - sourceAlerts * 25);
    grade = score >= 85 ? 'A' : score >= 65 ? 'B' : score >= 45 ? 'C' : 'D';
    graph = buildGraphFromIp(ipRep);
    findingsCount = sourceAlerts;
    passedCount = Math.max(0, (ipRep.sources || []).length - sourceAlerts);
    rawFacts = {
      targetType: 'ip',
      ip: ipRep.ip,
      country: ipRep.geolocation?.country || null,
      isp: ipRep.geolocation?.isp || null,
      asn: ipRep.geolocation?.asn || null,
      sources: (ipRep.sources || []).map((s) => ({ name: s.name, status: s.status, reports: s.reports ?? null }))
    };
    factsSummary = `IP: ${ipRep.ip}, Country: ${ipRep.geolocation?.country || 'N/A'}, ISP: ${ipRep.geolocation?.isp || 'N/A'}, ASN: ${ipRep.geolocation?.asn || 'N/A'}, Verdict: ${verdict}, Sources checked: ${(ipRep.sources || []).map((s) => `${s.name}:${s.status}`).join(', ')}.`;
  } else {
    const hashRes = await analyzeFileHash({ sha256Input: detected.normalized });
    verdict = hashRes.verdict || hashRes.overallStatus || 'Checked';
    const hits = (hashRes.sources || []).filter((s) => /malicious|threat/i.test(String(s.status || ''))).length;
    score = hits > 0 ? 20 : 90;
    grade = hits > 0 ? 'F' : 'A';
    graph = buildGraphFromHash(hashRes);
    findingsCount = hits;
    passedCount = Math.max(0, (hashRes.sources || []).length - hits);
    rawFacts = {
      targetType: 'hash',
      sha256: hashRes.hashes?.sha256 || detected.normalized,
      verdict,
      sources: (hashRes.sources || []).map((s) => ({ name: s.name, status: s.status }))
    };
    factsSummary = `File Hash: ${detected.normalized}, Verdict: ${verdict}, Sources: ${(hashRes.sources || []).map((s) => `${s.name}:${s.status}`).join(', ')}.`;
  }

  // Ask Live AI (Groq GPT-OSS-120B / Gemini if billed) for an honest concise executive briefing grounded strictly in real facts!
  let aiBrief = '';
  let aiModel = 'local-summary';
  try {
    const aiPrompt =
      lang === 'ar'
        ? `لخّص نتيجة الفحص الحقيقي التالية بوضوح في 3 جمل قصيرة ومفيدة بدون اختراع أي معلومة غير مذكورة:\n${factsSummary}`
        : `Summarize this real security scan in 3 short clear sentences without inventing any extra facts:\n${factsSummary}`;
    const aiRes = await runCyberShieldAiChat({
      message: aiPrompt,
      lang,
      style,
      voiceMode: false,
      provider: 'auto',
      powerMode: 'fast',
      history: []
    });
    aiBrief = aiRes.reply;
    aiModel = aiRes.model || 'ai';
  } catch {
    aiBrief =
      lang === 'ar'
        ? `اكتمل الفحص الحقيقي للهدف ${detected.normalized} بتقييم ${grade || 'N/A'} (${score ?? 'N/A'}/100).`
        : `Live inspection completed for ${detected.normalized} with grade ${grade || 'N/A'} (${score ?? 'N/A'}/100).`;
  }

  return {
    reportId: `OMG360-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    target: detected.normalized,
    targetType: detected.type,
    grade,
    score,
    verdict,
    passedCount,
    findingsCount,
    graph,
    aiBrief,
    aiModel,
    rawFacts,
    scannedAt: new Date().toISOString()
  };
}

// 3) AIR-GAPPED SONIC KEY (16-FSK + CRC-8) — Simple lightweight pairing registry (NO Radar/Lockdown/WS)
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

export function verifySonicCode({ sid, decodedCode, snrDb = null, receiverLabel = 'Doctor Phone' }) {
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
    receiverLabel: String(receiverLabel || 'Doctor Phone').trim().slice(0, 32) || 'Doctor Phone',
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
