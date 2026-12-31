import {
  insertIspTelemetry,
  queryIspHistory,
  getMonthlyCycleInfo,
  queryCurrentMonthPeaks,
  recordWanOutageStart,
  closeOpenWanOutage,
  listWanOutages,
  insertIspAlert,
  resolveOpenAlertsByCategory,
  acknowledgeIspAlert,
  listIspAlerts,
  appendIspAuditLog
} from './ispDb.js';
import { sendTelegramNocAlert, getTelegramStatus } from './ispTelegram.js';
import { ingestSectorTelemetry, getSectorsOverview } from './ispSectorEngine.js';

// ============================================================
// ISP COMMAND CENTER — Direct MikroTik RB2011 HTTPS POST Engine
// (RouterOS 7.24.6 Script + Scheduler -> Outbound HTTPS POST)
// ZERO Fake Live Data Guarantee:
// - Status states: 'connected' | 'disconnected' | 'auth_failed'
// - Monitors ether1 & ether3 ONLY (ether2 strictly excluded!)
// - Real Ping (ms) & Packet Loss (%) on ether1 / ether3
// - Live PPPoE Subscribers Inspector + Flapping Detection
// - Top 10 Bandwidth Consumers Radar
// - Read-Only Cyber Defense & DDoS Monitor (Connection Flood,
//   Firewall Address Lists, /log Brute-Force / Login Failures)
// - Hardware Health (Voltage, Temp, Storage, CPU, RAM, Queues)
// - Instant Telegram NOC Alerts with Cooldown (env-only secrets)
// ============================================================

const DEFAULT_PUSH_INTERVAL_SEC = 10;
const SPIKE_MULTIPLIER = 2.5;
const SPIKE_MIN_BPS = 25 * 1000 * 1000;
const REPLAY_TTL_MS = 15 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const INGEST_RATE_WINDOW_MS = 60 * 1000;
const INGEST_RATE_MAX = 240;
const FLAP_WINDOW_MS = 30 * 60 * 1000;
const FLAP_THRESHOLD = 3;

const state = {
  agentConnected: false,
  agentConnectedAt: null,
  agentLastSeenAt: null,
  lastAuthFailureAt: null,
  lastAuthFailureReason: null,
  pushIntervalSec: DEFAULT_PUSH_INTERVAL_SEC,
  agentInfo: null,
  latest: null,
  prevWan1Up: null,
  prevWan2Up: null,
  prevIfaceCounters: new Map(),
  seenNonces: new Map(),
  ingestRateMap: new Map(),
  rollingTotalBps: [],
  rollingConnections: [],
  pppoeSessionTracker: new Map(), // username -> { active, lastUptimeSec, ip, callerId, flapEvents: [tsMs] }
  pppoeEvents: [],                 // last 40 live connect/disconnect events
  latestPppoeUsers: [],
  latestTopConsumers: [],
  latestHardware: null,
  latestCyberDefense: null,
  peaksHydratedMonth: null,
  peaks: {
    monthKey: null,
    wan1PeakRxBps: 0,
    wan1PeakTxBps: 0,
    wan1PeakAt: null,
    wan2PeakRxBps: 0,
    wan2PeakTxBps: 0,
    wan2PeakAt: null,
    totalPeakRxBps: 0,
    totalPeakTxBps: 0,
    totalPeakAt: null,
    peakPppoeActive: 0,
    peakCpuLoad: 0
  },
  alertCooldowns: new Map(),
  liveBroadcast: null
};

export function resetIspEngineForTests() {
  state.agentConnected = false;
  state.agentConnectedAt = null;
  state.agentLastSeenAt = null;
  state.lastAuthFailureAt = null;
  state.lastAuthFailureReason = null;
  state.pushIntervalSec = DEFAULT_PUSH_INTERVAL_SEC;
  state.agentInfo = null;
  state.latest = null;
  state.prevWan1Up = null;
  state.prevWan2Up = null;
  state.prevIfaceCounters.clear();
  state.seenNonces.clear();
  state.ingestRateMap.clear();
  state.rollingTotalBps = [];
  state.rollingConnections = [];
  state.pppoeSessionTracker.clear();
  state.pppoeEvents = [];
  state.latestPppoeUsers = [];
  state.latestTopConsumers = [];
  state.latestHardware = null;
  state.latestCyberDefense = null;
  state.peaksHydratedMonth = null;
  state.peaks = {
    monthKey: null,
    wan1PeakRxBps: 0,
    wan1PeakTxBps: 0,
    wan1PeakAt: null,
    wan2PeakRxBps: 0,
    wan2PeakTxBps: 0,
    wan2PeakAt: null,
    totalPeakRxBps: 0,
    totalPeakTxBps: 0,
    totalPeakAt: null,
    peakPppoeActive: 0,
    peakCpuLoad: 0
  };
  state.alertCooldowns.clear();
}

export function checkIspIngestRateLimit(ip, now = Date.now()) {
  const key = String(ip || 'unknown').split(',')[0].trim();
  const entry = state.ingestRateMap.get(key);
  if (!entry || now - entry.start >= INGEST_RATE_WINDOW_MS) {
    state.ingestRateMap.set(key, { start: now, count: 1 });
    return { ok: true, retryAfter: 0 };
  }
  if (entry.count >= INGEST_RATE_MAX) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((entry.start + INGEST_RATE_WINDOW_MS - now) / 1000)) };
  }
  entry.count += 1;
  return { ok: true, retryAfter: 0 };
}

export function parseRouterOsUptimeSeconds(str = '') {
  const s = String(str || '');
  let total = 0;
  const w = /(\d+)w/i.exec(s); if (w) total += Number(w[1]) * 604800;
  const d = /(\d+)d/i.exec(s); if (d) total += Number(d[1]) * 86400;
  const h = /(\d+)h/i.exec(s); if (h) total += Number(h[1]) * 3600;
  const m = /(\d+)m/i.exec(s); if (m) total += Number(m[1]) * 60;
  const sec = /(\d+)s/i.exec(s); if (sec) total += Number(sec[1]);
  return total;
}

export function verifyExpectedRouterId(candidateId) {
  const expected = String(process.env.ISP_ROUTER_ID || '').trim();
  if (!expected) return { ok: true };
  const got = String(candidateId || '').trim();
  if (!got || got.toLowerCase() !== expected.toLowerCase()) {
    return { ok: false, reason: 'Router identity mismatch.' };
  }
  return { ok: true };
}

export function validateIngestReplayGuard(raw = {}, now = Date.now()) {
  const nonce = String(raw.nonce || '').trim();
  if (nonce) {
    if (state.seenNonces.size > 2000) {
      for (const [k, exp] of state.seenNonces.entries()) {
        if (now >= exp) state.seenNonces.delete(k);
      }
    }
    const existingExp = state.seenNonces.get(nonce);
    if (existingExp && now < existingExp) {
      return { ok: false, reason: 'Duplicate nonce detected (possible replay attack).' };
    }
    state.seenNonces.set(nonce, now + REPLAY_TTL_MS);
  }

  if (raw.sentAt !== undefined && raw.sentAt !== null && raw.sentAt !== '') {
    let tsMs = NaN;
    if (typeof raw.sentAt === 'number' || /^\d{9,13}$/.test(String(raw.sentAt).trim())) {
      const n = Number(raw.sentAt);
      tsMs = n < 1e12 ? n * 1000 : n;
    } else {
      tsMs = Date.parse(String(raw.sentAt));
    }
    if (Number.isFinite(tsMs) && Math.abs(now - tsMs) > MAX_CLOCK_SKEW_MS) {
      return { ok: false, reason: 'Stale or out-of-window timestamp (sync RouterOS NTP clock).' };
    }
  }

  return { ok: true };
}

export async function recordIngestAuthFailure({ ipAddress = 'unknown', reason = 'Invalid token' } = {}) {
  const at = new Date().toISOString();
  state.lastAuthFailureAt = at;
  state.lastAuthFailureReason = String(reason || 'Invalid token').slice(0, 140);
  await appendIspAuditLog({
    username: 'mikrotik-ingest',
    action: 'ingest_auth_failed',
    ipAddress,
    detail: state.lastAuthFailureReason
  });
  broadcast({
    type: 'isp_status',
    connected: false,
    status: 'auth_failed',
    authFailureReason: state.lastAuthFailureReason,
    lastAuthFailureAt: at,
    lastSeen: state.agentLastSeenAt,
    agentInfo: state.agentInfo,
    at
  });
}

export function setIspLiveBroadcaster(fn) {
  state.liveBroadcast = typeof fn === 'function' ? fn : null;
}

function broadcast(event) {
  if (state.liveBroadcast) {
    try {
      state.liveBroadcast(event);
    } catch {
      // ignore broadcast errors
    }
  }
}

function clampNum(val, min, max, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function optionalNum(val, min, max) {
  if (val === undefined || val === null || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

function computeHealthScore({ connected, cpuLoad, ramFreePct, wan1Up, wan2Up, wan1LossPct, wan2LossPct }) {
  if (!connected) return 0;
  let score = 100;
  if (!wan1Up && !wan2Up) score -= 55;
  else if (!wan1Up || !wan2Up) score -= 25;
  if (Number(wan1LossPct) >= 10) score -= 12;
  else if (Number(wan1LossPct) >= 5) score -= 6;
  if (Number(wan2LossPct) >= 10) score -= 12;
  else if (Number(wan2LossPct) >= 5) score -= 6;
  if (cpuLoad >= 90) score -= 25;
  else if (cpuLoad >= 75) score -= 12;
  else if (cpuLoad >= 60) score -= 5;
  if (ramFreePct < 10) score -= 20;
  else if (ramFreePct < 20) score -= 10;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function canEmitCooldownAlert(key, cooldownMs = 5 * 60 * 1000) {
  const now = Date.now();
  const prev = state.alertCooldowns.get(key) || 0;
  if (now - prev < cooldownMs) return false;
  state.alertCooldowns.set(key, now);
  return true;
}

function computeDeltaRate(key, rxBytes, txBytes, nowMs) {
  const prev = state.prevIfaceCounters.get(key);
  state.prevIfaceCounters.set(key, { rxBytes, txBytes, tsMs: nowMs });
  if (!prev || nowMs <= prev.tsMs) return { rxBps: 0, txBps: 0 };
  const dtSec = (nowMs - prev.tsMs) / 1000;
  return {
    rxBps: rxBytes >= prev.rxBytes ? Math.round(((rxBytes - prev.rxBytes) * 8) / dtSec) : 0,
    txBps: txBytes >= prev.txBytes ? Math.round(((txBytes - prev.txBytes) * 8) / dtSec) : 0
  };
}

function isExcludedInterface(name = '') {
  return /^ether2$/i.test(String(name || '').trim());
}

/**
 * Track PPPoE sessions & detect Flapping subscribers (>= 3 drops or uptime resets within 30 min)
 */
function processPppoeSubscribers(rawList, nowMs) {
  if (!Array.isArray(rawList)) return state.latestPppoeUsers;
  const activeNames = new Set();

  const normalized = rawList.slice(0, 500).map((u) => {
    const name = String(u.name || u.user || '').trim().slice(0, 64);
    const uptime = String(u.uptime || '—').slice(0, 40);
    const uptimeSeconds = Math.round(clampNum(u.uptimeSeconds, 0, 1e9, 0)) || parseRouterOsUptimeSeconds(uptime);
    return {
      name: name || 'unknown',
      ip: String(u.ip || u.address || '—').slice(0, 45),
      callerId: String(u.callerId || u['caller-id'] || u.mac || '—').slice(0, 48),
      service: String(u.service || 'pppoe').slice(0, 24),
      uptime,
      uptimeSeconds,
      rxBps: Math.round(clampNum(u.rxBps, 0, 1e11, 0)),
      txBps: Math.round(clampNum(u.txBps, 0, 1e11, 0)),
      explicitFlaps: u.flaps !== undefined ? Math.round(clampNum(u.flaps, 0, 500, 0)) : null
    };
  });

  const cutoff = nowMs - FLAP_WINDOW_MS;
  const hadBaseline = state.pppoeSessionTracker.size > 0;
  const eventIso = new Date(nowMs).toISOString();

  for (const user of normalized) {
    activeNames.add(user.name);
    let rec = state.pppoeSessionTracker.get(user.name);
    if (!rec) {
      rec = { active: true, lastUptimeSec: user.uptimeSeconds, ip: user.ip, callerId: user.callerId, flapEvents: [] };
      state.pppoeSessionTracker.set(user.name, rec);
      if (hadBaseline) {
        state.pppoeEvents.unshift({ type: 'connected', name: user.name, ip: user.ip, callerId: user.callerId, at: eventIso });
      }
    } else {
      rec.flapEvents = rec.flapEvents.filter((t) => t >= cutoff);
      // Reconnected after being absent OR uptime reset downwards noticeably
      if (!rec.active) {
        rec.flapEvents.push(nowMs);
        state.pppoeEvents.unshift({ type: 'connected', name: user.name, ip: user.ip, callerId: user.callerId, at: eventIso });
      } else if (rec.lastUptimeSec > 60 && user.uptimeSeconds + 30 < rec.lastUptimeSec) {
        rec.flapEvents.push(nowMs);
        state.pppoeEvents.unshift({ type: 'reconnected', name: user.name, ip: user.ip, callerId: user.callerId, at: eventIso });
      }
      rec.active = true;
      rec.lastUptimeSec = user.uptimeSeconds;
      rec.ip = user.ip;
      rec.callerId = user.callerId;
    }
    const flapCount = user.explicitFlaps !== null ? Math.max(user.explicitFlaps, rec.flapEvents.length) : rec.flapEvents.length;
    user.flaps = flapCount;
    user.flapping = flapCount >= FLAP_THRESHOLD;
    delete user.explicitFlaps;
  }

  // Mark previously active users who vanished as offline (counts as a disconnect flap & emits live leave event)
  for (const [uname, rec] of state.pppoeSessionTracker.entries()) {
    rec.flapEvents = rec.flapEvents.filter((t) => t >= cutoff);
    if (rec.active && !activeNames.has(uname)) {
      rec.active = false;
      rec.flapEvents.push(nowMs);
      state.pppoeEvents.unshift({ type: 'disconnected', name: uname, ip: rec.ip || '—', callerId: rec.callerId || '—', at: eventIso });
    }
    if (!rec.active && rec.flapEvents.length === 0) {
      state.pppoeSessionTracker.delete(uname);
    }
  }
  if (state.pppoeEvents.length > 40) state.pppoeEvents.length = 40;

  state.latestPppoeUsers = normalized;
  return normalized;
}

function cleanConsumerName(raw = '') {
  return String(raw || '')
    .trim()
    .replace(/^<pppoe-(.+)>$/i, '$1')
    .slice(0, 64);
}

function processTopConsumers(rawConsumers, nowMs = Date.now()) {
  if (!Array.isArray(rawConsumers)) return state.latestTopConsumers;
  const cleaned = rawConsumers
    .filter((c) => c && !isExcludedInterface(c.name))
    .slice(0, 80)
    .map((c) => {
      const displayName = cleanConsumerName(c.name || c.target || 'subscriber') || 'subscriber';
      const rxBytes = Math.round(clampNum(c.rxBytes, 0, 1e16, 0));
      const txBytes = Math.round(clampNum(c.txBytes, 0, 1e16, 0));
      const delta = rxBytes > 0 || txBytes > 0
        ? computeDeltaRate(`top:${displayName}`, rxBytes, txBytes, nowMs)
        : { rxBps: 0, txBps: 0 };
      const rxBps = Math.round(clampNum(c.rxBps ?? c.rx, 0, 1e11, 0)) || delta.rxBps;
      const txBps = Math.round(clampNum(c.txBps ?? c.tx, 0, 1e11, 0)) || delta.txBps;
      const totalBps = rxBps + txBps;
      const maxLimitBps = Math.round(clampNum(c.maxLimitBps ?? c.limitBps, 0, 1e11, 0));
      return {
        name: displayName,
        target: String(c.target || c.ip || '').slice(0, 64),
        rxBps,
        txBps,
        totalBps,
        rxBytes,
        txBytes,
        maxLimitBps
      };
    })
    .sort((a, b) => b.totalBps - a.totalBps || (b.rxBytes + b.txBytes) - (a.rxBytes + a.txBytes))
    .slice(0, 10);

  const topPeak = Math.max(1, cleaned[0]?.totalBps || 1);
  const withPct = cleaned.map((c) => ({
    ...c,
    pct: c.maxLimitBps > 0
      ? Math.min(100, Math.round((c.totalBps / c.maxLimitBps) * 100))
      : c.totalBps > 0
        ? Math.max(4, Math.min(100, Math.round((c.totalBps / topPeak) * 100)))
        : 0
  }));
  state.latestTopConsumers = withPct;
  return withPct;
}

function processHardwareHealth(raw = {}) {
  const hw = raw.hardware && typeof raw.hardware === 'object' ? raw.hardware : {};
  const voltage = optionalNum(hw.voltage ?? raw.voltage, 0, 120);
  const temperature = optionalNum(hw.temperature ?? raw.temperature, -30, 140);
  const storageTotalBytes = Math.round(clampNum(hw.storageTotalBytes ?? raw.hddTotalBytes ?? raw.storageTotalBytes, 0, 1e13, 0));
  const storageFreeBytes = Math.round(clampNum(hw.storageFreeBytes ?? raw.hddFreeBytes ?? raw.storageFreeBytes, 0, storageTotalBytes || 1e13, 0));
  const storageUsedBytes = hw.storageUsedBytes !== undefined
    ? Math.round(clampNum(hw.storageUsedBytes, 0, storageTotalBytes || 1e13, 0))
    : Math.max(0, storageTotalBytes - storageFreeBytes);
  const storagePct = storageTotalBytes > 0 ? Math.min(100, Math.round((storageUsedBytes / storageTotalBytes) * 100)) : null;
  const queuesCount = optionalNum(hw.queuesCount ?? raw.queuesCount, 0, 100000);

  const result = {
    voltage: voltage !== null ? Number(voltage.toFixed(1)) : null,
    temperature: temperature !== null ? Math.round(temperature) : null,
    storageUsedBytes,
    storageTotalBytes,
    storagePct,
    queuesCount: queuesCount !== null ? Math.round(queuesCount) : null
  };
  state.latestHardware = result;
  return result;
}

function processCyberDefense(raw = {}, activeConnections = 0) {
  const cd = raw.cyberDefense && typeof raw.cyberDefense === 'object' ? raw.cyberDefense : {};
  const rawBlocked = Array.isArray(cd.blockedIps)
    ? cd.blockedIps
    : Array.isArray(raw.blockedIps)
      ? raw.blockedIps
      : null;
  const rawFailed = Array.isArray(cd.failedLogins)
    ? cd.failedLogins
    : Array.isArray(raw.failedLogins)
      ? raw.failedLogins
      : null;

  const blockedIps = rawBlocked !== null
    ? rawBlocked.slice(0, 120).map((b) => ({
        ip: String(b.ip || b.address || '').slice(0, 64),
        list: String(b.list || 'blacklist').slice(0, 48),
        timeout: String(b.timeout || 'permanent').slice(0, 32),
        comment: String(b.comment || '').slice(0, 120),
        createdAt: String(b.createdAt || b.creationTime || '').slice(0, 48)
      })).filter((b) => b.ip)
    : state.latestCyberDefense?.blockedIps || [];

  const failedLogins = rawFailed !== null
    ? rawFailed.slice(0, 100).map((f) => ({
        time: String(f.time || new Date().toISOString()).slice(0, 48),
        service: String(f.service || f.topics || 'winbox/ssh').slice(0, 40),
        srcIp: String(f.srcIp || f.ip || 'unknown').slice(0, 64),
        username: String(f.username || f.user || '').slice(0, 48),
        message: String(f.message || 'Login failure').slice(0, 180)
      }))
    : state.latestCyberDefense?.failedLogins || [];

  const baseline = state.rollingConnections.length >= 5
    ? Math.round(state.rollingConnections.reduce((s, v) => s + v, 0) / state.rollingConnections.length)
    : activeConnections;
  const ratio = baseline > 0 ? Number((activeConnections / baseline).toFixed(2)) : 1;
  const ddosSuspected = activeConnections >= 12000 || (baseline >= 200 && activeConnections >= 3000 && ratio >= 2.5);

  state.rollingConnections.push(activeConnections);
  if (state.rollingConnections.length > 30) state.rollingConnections.shift();

  const result = {
    readOnly: true,
    ddosSuspected,
    ddosRatio: ratio,
    connectionBaseline: baseline,
    activeConnections,
    blockedIps,
    failedLogins
  };
  state.latestCyberDefense = result;
  return result;
}

export function sanitizeAgentTelemetry(raw = {}) {
  const nowMs = Date.now();
  const recordedAt = new Date(nowMs).toISOString();
  const cpuLoad = Math.round(clampNum(raw.cpuLoad, 0, 100, 0));
  const ramTotalBytes = Math.round(clampNum(raw.ramTotalBytes, 0, 1e13, 0));
  const ramUsedBytes = raw.ramUsedBytes !== undefined
    ? Math.round(clampNum(raw.ramUsedBytes, 0, ramTotalBytes || 1e13, 0))
    : Math.max(0, ramTotalBytes - Math.round(clampNum(raw.ramFreeBytes, 0, ramTotalBytes || 1e13, 0)));
  const ramFreePct = ramTotalBytes > 0 ? Math.max(0, Math.round(((ramTotalBytes - ramUsedBytes) / ramTotalBytes) * 100)) : 0;

  const wan1 = raw.wan1 || {};
  const rawWan2 = raw.wan2 || {};
  const rawIfacesList = Array.isArray(raw.interfaces) ? raw.interfaces : [];
  // If an older RouterOS script still sent wan2="ether2", automatically map wan2 to the real "ether3" interface!
  const ether3Iface = rawIfacesList.find((i) => i && /^ether3$/i.test(String(i.name || '').trim())) || null;
  const wan2 = isExcludedInterface(rawWan2.name) && ether3Iface
    ? {
        name: 'ether3',
        up: ether3Iface.running === true || String(ether3Iface.running).toLowerCase() === 'true',
        rxBytes: ether3Iface.rxBytes,
        txBytes: ether3Iface.txBytes,
        rxBps: ether3Iface.rxBps,
        txBps: ether3Iface.txBps,
        capacityBps: rawWan2.capacityBps,
        pingMs: rawWan2.pingMs,
        lossPct: rawWan2.lossPct
      }
    : rawWan2;
  const wan1Name = isExcludedInterface(wan1.name) ? 'ether1' : String(wan1.name || 'ether1').slice(0, 32);
  const wan2Name = isExcludedInterface(wan2.name) ? 'ether3' : String(wan2.name || 'ether3').slice(0, 32);
  const wan1Up = wan1.up === true || String(wan1.up).toLowerCase() === 'true';
  const wan2Up = wan2.up === true || String(wan2.up).toLowerCase() === 'true';
  const wan1RxBytes = Math.round(clampNum(wan1.rxBytes, 0, 1e16, 0));
  const wan1TxBytes = Math.round(clampNum(wan1.txBytes, 0, 1e16, 0));
  const wan2RxBytes = Math.round(clampNum(wan2.rxBytes, 0, 1e16, 0));
  const wan2TxBytes = Math.round(clampNum(wan2.txBytes, 0, 1e16, 0));

  const wan1PingMs = optionalNum(wan1.pingMs ?? wan1.ping, 0, 5000);
  const wan1LossPct = optionalNum(wan1.lossPct ?? wan1.packetLossPct ?? wan1.loss, 0, 100);
  const wan2PingMs = optionalNum(wan2.pingMs ?? wan2.ping, 0, 5000);
  const wan2LossPct = optionalNum(wan2.lossPct ?? wan2.packetLossPct ?? wan2.loss, 0, 100);

  const w1Delta = computeDeltaRate(`wan1:${wan1Name}`, wan1RxBytes, wan1TxBytes, nowMs);
  const w2Delta = computeDeltaRate(`wan2:${wan2Name}`, wan2RxBytes, wan2TxBytes, nowMs);

  const wan1RxBps = Math.round(clampNum(wan1.rxBps, 0, 1e11, 0)) || w1Delta.rxBps;
  const wan1TxBps = Math.round(clampNum(wan1.txBps, 0, 1e11, 0)) || w1Delta.txBps;
  const wan2RxBps = Math.round(clampNum(wan2.rxBps, 0, 1e11, 0)) || w2Delta.rxBps;
  const wan2TxBps = Math.round(clampNum(wan2.txBps, 0, 1e11, 0)) || w2Delta.txBps;
  const wan1CapBps = Math.round(clampNum(wan1.capacityBps, 1e6, 1e11, 100e6));
  const wan2CapBps = Math.round(clampNum(wan2.capacityBps, 1e6, 1e11, 100e6));

  const totalRxBps = wan1RxBps + wan2RxBps;
  const totalTxBps = wan1TxBps + wan2TxBps;

  // Read ALL physical router interfaces (ether1..ether10, sfp1, bridge, vlan, etc.)
  const interfaces = Array.isArray(raw.interfaces)
    ? raw.interfaces
        .filter((i) => Boolean(i))
        .slice(0, 32)
        .map((i) => {
          const iName = String(i.name || 'ether').slice(0, 40);
          const rxBytes = Math.round(clampNum(i.rxBytes, 0, 1e16, 0));
          const txBytes = Math.round(clampNum(i.txBytes, 0, 1e16, 0));
          const iDelta = computeDeltaRate(`iface:${iName}`, rxBytes, txBytes, nowMs);
          return {
            name: iName,
            type: String(i.type || 'ether').slice(0, 24),
            running: i.running === true || String(i.running).toLowerCase() === 'true',
            disabled: i.disabled === true || String(i.disabled).toLowerCase() === 'true',
            rxBps: Math.round(clampNum(i.rxBps, 0, 1e11, 0)) || iDelta.rxBps,
            txBps: Math.round(clampNum(i.txBps, 0, 1e11, 0)) || iDelta.txBps,
            rxBytes,
            txBytes
          };
        })
    : [];

  const pppoeActive = Math.round(clampNum(raw.pppoeActive, 0, 50000, 0));
  const pppoeTotal = Math.round(clampNum(raw.pppoeTotal, pppoeActive, 50000, pppoeActive));
  const activeConnections = Math.round(clampNum(raw.activeConnections, 0, 5000000, 0));
  const uptimeText = String(raw.uptimeText || '—').slice(0, 64);
  const uptimeSeconds = Math.round(clampNum(raw.uptimeSeconds, 0, 1e10, 0)) || parseRouterOsUptimeSeconds(uptimeText);

  const healthScore = computeHealthScore({
    connected: true,
    cpuLoad,
    ramFreePct,
    wan1Up,
    wan2Up,
    wan1LossPct,
    wan2LossPct
  });

  return {
    recordedAt,
    cpuLoad,
    ramUsedBytes,
    ramTotalBytes,
    ramFreePct,
    uptimeText,
    uptimeSeconds,
    activeConnections,
    pppoeActive,
    pppoeTotal,
    pppoeOffline: Math.max(0, pppoeTotal - pppoeActive),
    wan1Name,
    wan1Up,
    wan1RxBps,
    wan1TxBps,
    wan1PingMs: wan1PingMs !== null ? Number(wan1PingMs.toFixed(1)) : null,
    wan1LossPct: wan1LossPct !== null ? Number(wan1LossPct.toFixed(1)) : null,
    wan1UtilizationPct: Math.min(100, Math.round((Math.max(wan1RxBps, wan1TxBps) / wan1CapBps) * 100)),
    wan2Name,
    wan2Up,
    wan2RxBps,
    wan2TxBps,
    wan2PingMs: wan2PingMs !== null ? Number(wan2PingMs.toFixed(1)) : null,
    wan2LossPct: wan2LossPct !== null ? Number(wan2LossPct.toFixed(1)) : null,
    wan2UtilizationPct: Math.min(100, Math.round((Math.max(wan2RxBps, wan2TxBps) / wan2CapBps) * 100)),
    totalRxBps,
    totalTxBps,
    healthScore,
    interfaces
  };
}

async function emitAlertWithTelegram(newAlerts, alertSpec) {
  const alert = await insertIspAlert(alertSpec);
  newAlerts.push(alert);
  sendTelegramNocAlert(alertSpec).catch(() => {});
  return alert;
}

export async function handleAgentConnected({ info = {}, ipAddress = 'lan-agent' } = {}) {
  state.agentConnected = true;
  state.agentConnectedAt = new Date().toISOString();
  state.agentLastSeenAt = state.agentConnectedAt;
  state.agentInfo = {
    model: String(info.model || 'MikroTik RB2011').slice(0, 64),
    routerOsVersion: String(info.routerOsVersion || 'RouterOS 7.24.6').slice(0, 48),
    identity: String(info.identity || 'RB2011-ISP').slice(0, 64),
    boardName: String(info.boardName || 'RB2011UiAS').slice(0, 64)
  };
  await resolveOpenAlertsByCategory('router_offline');
  await appendIspAuditLog({
    username: 'mikrotik-agent',
    action: 'agent_connected',
    ipAddress,
    detail: `${state.agentInfo.model} (${state.agentInfo.routerOsVersion}) connected.`
  });
  broadcast({ type: 'isp_status', connected: true, agentInfo: state.agentInfo, at: state.agentConnectedAt });
}

export async function handleAgentDisconnected({ ipAddress = 'lan-agent', reason = 'Connection closed' } = {}) {
  const wasConnected = state.agentConnected;
  state.agentConnected = false;
  if (wasConnected) {
    const spec = {
      severity: 'critical',
      category: 'router_offline',
      titleEn: 'MikroTik Router Disconnected',
      titleAr: 'انقطع اتصال راوتر MikroTik بالخادم',
      detail: reason,
      metricValue: 'OFFLINE'
    };
    const alert = await insertIspAlert(spec);
    sendTelegramNocAlert(spec).catch(() => {});
    await appendIspAuditLog({
      username: 'mikrotik-agent',
      action: 'agent_disconnected',
      ipAddress,
      detail: reason
    });
    broadcast({ type: 'isp_alert', alert });
  }
  broadcast({ type: 'isp_status', connected: false, agentInfo: state.agentInfo, at: new Date().toISOString() });
}

function updatePeaksFromSample(sample, nowMs = Date.now()) {
  const cycle = getMonthlyCycleInfo(nowMs);
  // Automatic monthly reset on the 1st of every calendar month!
  if (state.peaks.monthKey && state.peaks.monthKey !== cycle.monthKey) {
    state.peaks = {
      monthKey: cycle.monthKey,
      wan1PeakRxBps: 0,
      wan1PeakTxBps: 0,
      wan1PeakAt: null,
      wan2PeakRxBps: 0,
      wan2PeakTxBps: 0,
      wan2PeakAt: null,
      totalPeakRxBps: 0,
      totalPeakTxBps: 0,
      totalPeakAt: null,
      peakPppoeActive: 0,
      peakCpuLoad: 0
    };
  }
  const p = state.peaks;
  p.monthKey = cycle.monthKey;

  const w1Max = Math.max(sample.wan1RxBps || 0, sample.wan1TxBps || 0);
  if (w1Max >= Math.max(p.wan1PeakRxBps, p.wan1PeakTxBps) && w1Max > 0) {
    p.wan1PeakAt = sample.recordedAt;
  }
  if ((sample.wan1RxBps || 0) > p.wan1PeakRxBps) p.wan1PeakRxBps = sample.wan1RxBps;
  if ((sample.wan1TxBps || 0) > p.wan1PeakTxBps) p.wan1PeakTxBps = sample.wan1TxBps;

  const w2Max = Math.max(sample.wan2RxBps || 0, sample.wan2TxBps || 0);
  if (w2Max >= Math.max(p.wan2PeakRxBps, p.wan2PeakTxBps) && w2Max > 0) {
    p.wan2PeakAt = sample.recordedAt;
  }
  if ((sample.wan2RxBps || 0) > p.wan2PeakRxBps) p.wan2PeakRxBps = sample.wan2RxBps;
  if ((sample.wan2TxBps || 0) > p.wan2PeakTxBps) p.wan2PeakTxBps = sample.wan2TxBps;

  if ((sample.totalRxBps || 0) >= p.totalPeakRxBps && (sample.totalRxBps || 0) > 0) {
    p.totalPeakRxBps = sample.totalRxBps;
    p.totalPeakAt = sample.recordedAt;
  }
  if ((sample.totalTxBps || 0) > p.totalPeakTxBps) p.totalPeakTxBps = sample.totalTxBps;
  if (sample.pppoeActive > p.peakPppoeActive) p.peakPppoeActive = sample.pppoeActive;
  if (sample.cpuLoad > p.peakCpuLoad) p.peakCpuLoad = sample.cpuLoad;
  return { peaks: { ...p }, monthCycle: cycle };
}

async function ensureMonthlyPeaksHydrated(nowMs = Date.now()) {
  const cycle = getMonthlyCycleInfo(nowMs);
  if (state.peaksHydratedMonth === cycle.monthKey && state.peaks.monthKey === cycle.monthKey) {
    return cycle;
  }
  const dbPeaks = await queryCurrentMonthPeaks(nowMs);
  const sameMonth = state.peaks.monthKey === cycle.monthKey;
  state.peaks = {
    monthKey: cycle.monthKey,
    wan1PeakRxBps: Math.max(dbPeaks.wan1PeakRxBps, sameMonth ? state.peaks.wan1PeakRxBps : 0),
    wan1PeakTxBps: Math.max(dbPeaks.wan1PeakTxBps, sameMonth ? state.peaks.wan1PeakTxBps : 0),
    wan1PeakAt: dbPeaks.wan1PeakAt || (sameMonth ? state.peaks.wan1PeakAt : null),
    wan2PeakRxBps: Math.max(dbPeaks.wan2PeakRxBps, sameMonth ? state.peaks.wan2PeakRxBps : 0),
    wan2PeakTxBps: Math.max(dbPeaks.wan2PeakTxBps, sameMonth ? state.peaks.wan2PeakTxBps : 0),
    wan2PeakAt: dbPeaks.wan2PeakAt || (sameMonth ? state.peaks.wan2PeakAt : null),
    totalPeakRxBps: Math.max(dbPeaks.totalPeakRxBps, sameMonth ? state.peaks.totalPeakRxBps : 0),
    totalPeakTxBps: Math.max(dbPeaks.totalPeakTxBps, sameMonth ? state.peaks.totalPeakTxBps : 0),
    totalPeakAt: dbPeaks.totalPeakAt || (sameMonth ? state.peaks.totalPeakAt : null),
    peakPppoeActive: Math.max(dbPeaks.peakPppoeActive, sameMonth ? state.peaks.peakPppoeActive : 0),
    peakCpuLoad: Math.max(dbPeaks.peakCpuLoad, sameMonth ? state.peaks.peakCpuLoad : 0)
  };
  state.peaksHydratedMonth = cycle.monthKey;
  return cycle;
}

export async function ingestAgentTelemetry(rawPayload = {}, meta = {}) {
  const nowMs = Date.now();
  await ensureMonthlyPeaksHydrated(nowMs);
  const sample = sanitizeAgentTelemetry(rawPayload);
  const wasOnline = isAgentActuallyOnline();
  state.agentConnected = true;
  state.agentLastSeenAt = sample.recordedAt;
  state.latest = sample;
  const { peaks, monthCycle } = updatePeaksFromSample(sample, nowMs);

  const pppoeUsers = processPppoeSubscribers(rawPayload.pppoeUsers, nowMs);
  const topConsumers = processTopConsumers(rawPayload.topConsumers, nowMs);
  // Enrich active PPPoE list with live per-subscriber rxBps / txBps when matched
  if (topConsumers.length > 0 && pppoeUsers.length > 0) {
    const rateByName = new Map(topConsumers.map((c) => [c.name.toLowerCase(), c]));
    for (const u of pppoeUsers) {
      const m = rateByName.get(String(u.name || '').toLowerCase());
      if (m) {
        u.rxBps = m.rxBps;
        u.txBps = m.txBps;
      }
    }
  }
  const hardware = processHardwareHealth(rawPayload);
  const cyberDefense = processCyberDefense(rawPayload, sample.activeConnections);

  // Optional embedded sector telemetry pushed alongside router telemetry
  if (Array.isArray(rawPayload.sectors) && rawPayload.sectors.length > 0) {
    await ingestSectorTelemetry(rawPayload);
  }

  if (!state.agentConnectedAt || !wasOnline) {
    state.agentConnectedAt = sample.recordedAt;
    await resolveOpenAlertsByCategory('router_offline');
    if (meta.ipAddress) {
      await appendIspAuditLog({
        username: String(rawPayload.routerId || rawPayload.routerInfo?.identity || 'mikrotik-rb2011').slice(0, 64),
        action: 'router_connected_https',
        ipAddress: meta.ipAddress,
        detail: `Direct HTTPS POST telemetry active (${rawPayload.routerInfo?.routerOsVersion || 'RouterOS 7.24.6'}).`
      });
    }
  }
  const intervalHint = Number(rawPayload.intervalSeconds);
  if (Number.isFinite(intervalHint) && intervalHint >= 1 && intervalHint <= 300) {
    state.pushIntervalSec = Math.floor(intervalHint);
  }
  if (rawPayload.routerInfo && typeof rawPayload.routerInfo === 'object') {
    state.agentInfo = {
      model: String(rawPayload.routerInfo.model || state.agentInfo?.model || 'MikroTik RB2011').slice(0, 64),
      routerOsVersion: String(rawPayload.routerInfo.routerOsVersion || state.agentInfo?.routerOsVersion || 'RouterOS 7.24.6').slice(0, 48),
      identity: String(rawPayload.routerInfo.identity || rawPayload.routerId || state.agentInfo?.identity || 'RB2011-ISP').slice(0, 64),
      boardName: String(rawPayload.routerInfo.boardName || state.agentInfo?.boardName || 'RB2011UiAS').slice(0, 64),
      routerId: String(rawPayload.routerId || state.agentInfo?.routerId || '').slice(0, 64)
    };
  } else if (rawPayload.routerId) {
    state.agentInfo = {
      model: state.agentInfo?.model || 'MikroTik RB2011',
      routerOsVersion: state.agentInfo?.routerOsVersion || 'RouterOS 7.24.6',
      identity: String(rawPayload.routerId).slice(0, 64),
      boardName: state.agentInfo?.boardName || 'RB2011UiAS',
      routerId: String(rawPayload.routerId).slice(0, 64)
    };
  }

  await insertIspTelemetry(sample);
  const newAlerts = [];

  // 1) Dual WAN (ether1 / ether3) outage transition detection
  if (state.prevWan1Up !== null && state.prevWan1Up !== sample.wan1Up) {
    if (!sample.wan1Up) {
      await recordWanOutageStart({ wanName: sample.wan1Name, reason: `${sample.wan1Name} link down` });
      await emitAlertWithTelegram(newAlerts, {
        severity: 'critical',
        category: 'wan1_down',
        titleEn: `${sample.wan1Name} Link Down`,
        titleAr: `انقطاع الخط الأول (${sample.wan1Name})`,
        detail: 'Interface stopped reporting active carrier link.',
        metricValue: 'DOWN'
      });
    } else {
      await closeOpenWanOutage({ wanName: sample.wan1Name });
      await resolveOpenAlertsByCategory('wan1_down');
    }
  }
  state.prevWan1Up = sample.wan1Up;

  if (state.prevWan2Up !== null && state.prevWan2Up !== sample.wan2Up) {
    if (!sample.wan2Up) {
      await recordWanOutageStart({ wanName: sample.wan2Name, reason: `${sample.wan2Name} link down` });
      await emitAlertWithTelegram(newAlerts, {
        severity: 'critical',
        category: 'wan2_down',
        titleEn: `${sample.wan2Name} Link Down`,
        titleAr: `انقطاع الخط الثاني (${sample.wan2Name})`,
        detail: 'Interface stopped reporting active carrier link.',
        metricValue: 'DOWN'
      });
    } else {
      await closeOpenWanOutage({ wanName: sample.wan2Name });
      await resolveOpenAlertsByCategory('wan2_down');
    }
  }
  state.prevWan2Up = sample.wan2Up;

  // 2) Real Ping & Packet Loss Alerts for ether1 & ether3
  if (sample.wan1LossPct !== null && sample.wan1LossPct >= 5 && canEmitCooldownAlert('wan1_loss', 4 * 60 * 1000)) {
    await emitAlertWithTelegram(newAlerts, {
      severity: sample.wan1LossPct >= 15 ? 'critical' : 'warning',
      category: 'wan1_loss',
      titleEn: `Packet Loss on ${sample.wan1Name} (${sample.wan1LossPct}%)`,
      titleAr: `ارتفاع فقدان الحزم على ${sample.wan1Name} (${sample.wan1LossPct}%)`,
      detail: `Measured ping ${sample.wan1PingMs ?? '—'} ms with ${sample.wan1LossPct}% loss.`,
      metricValue: `${sample.wan1LossPct}% Loss`
    });
  } else if (sample.wan1LossPct !== null && sample.wan1LossPct < 2) {
    await resolveOpenAlertsByCategory('wan1_loss');
  }

  if (sample.wan2LossPct !== null && sample.wan2LossPct >= 5 && canEmitCooldownAlert('wan2_loss', 4 * 60 * 1000)) {
    await emitAlertWithTelegram(newAlerts, {
      severity: sample.wan2LossPct >= 15 ? 'critical' : 'warning',
      category: 'wan2_loss',
      titleEn: `Packet Loss on ${sample.wan2Name} (${sample.wan2LossPct}%)`,
      titleAr: `ارتفاع فقدان الحزم على ${sample.wan2Name} (${sample.wan2LossPct}%)`,
      detail: `Measured ping ${sample.wan2PingMs ?? '—'} ms with ${sample.wan2LossPct}% loss.`,
      metricValue: `${sample.wan2LossPct}% Loss`
    });
  } else if (sample.wan2LossPct !== null && sample.wan2LossPct < 2) {
    await resolveOpenAlertsByCategory('wan2_loss');
  }

  // 3) High CPU alert
  if (sample.cpuLoad >= 80 && canEmitCooldownAlert('high_cpu')) {
    await emitAlertWithTelegram(newAlerts, {
      severity: sample.cpuLoad >= 90 ? 'critical' : 'warning',
      category: 'high_cpu',
      titleEn: `High Router CPU (${sample.cpuLoad}%)`,
      titleAr: `ارتفاع استهلاك المعالج CPU (${sample.cpuLoad}%)`,
      detail: 'Sustained high CPU can increase PPPoE latency.',
      metricValue: `${sample.cpuLoad}%`
    });
  } else if (sample.cpuLoad < 65) {
    await resolveOpenAlertsByCategory('high_cpu');
  }

  // 4) Low Free RAM alert
  if (sample.ramTotalBytes > 0 && sample.ramFreePct < 20 && canEmitCooldownAlert('low_ram')) {
    await emitAlertWithTelegram(newAlerts, {
      severity: sample.ramFreePct < 10 ? 'critical' : 'warning',
      category: 'low_ram',
      titleEn: `Low Free Memory (${sample.ramFreePct}%)`,
      titleAr: `انخفاض الذاكرة المتاحة RAM (${sample.ramFreePct}%)`,
      detail: 'Available router memory fell below safe threshold.',
      metricValue: `${sample.ramFreePct}% free`
    });
  } else if (sample.ramFreePct >= 28) {
    await resolveOpenAlertsByCategory('low_ram');
  }

  // 5) Hardware Health proactive alerts (Voltage, Temperature, Storage)
  if (hardware.voltage !== null && (hardware.voltage < 11 || hardware.voltage > 30) && canEmitCooldownAlert('hw_voltage')) {
    await emitAlertWithTelegram(newAlerts, {
      severity: 'critical',
      category: 'hw_voltage',
      titleEn: `Abnormal Router Voltage (${hardware.voltage}V)`,
      titleAr: `انحراف فولتية الطاقة للراوتر (${hardware.voltage}V)`,
      detail: 'Inspect UPS/PoE power supply before router brownout.',
      metricValue: `${hardware.voltage}V`
    });
  }
  if (hardware.temperature !== null && hardware.temperature >= 65 && canEmitCooldownAlert('hw_temp')) {
    await emitAlertWithTelegram(newAlerts, {
      severity: hardware.temperature >= 75 ? 'critical' : 'warning',
      category: 'hw_temp',
      titleEn: `High Router Temperature (${hardware.temperature}°C)`,
      titleAr: `ارتفاع حرارة راوتر MikroTik (${hardware.temperature}°C)`,
      detail: 'Check rack cooling and fan airflow.',
      metricValue: `${hardware.temperature}°C`
    });
  }
  if (hardware.storagePct !== null && hardware.storagePct >= 88 && canEmitCooldownAlert('hw_storage')) {
    await emitAlertWithTelegram(newAlerts, {
      severity: 'warning',
      category: 'hw_storage',
      titleEn: `Router Flash Storage Near Full (${hardware.storagePct}%)`,
      titleAr: `مساحة تخزين الراوتر شبه ممتلئة (${hardware.storagePct}%)`,
      detail: 'Clean old backup files to avoid RouterOS write failures.',
      metricValue: `${hardware.storagePct}%`
    });
  }

  // 6) Cyber Defense Alerts (Read-Only): DDoS / Connection Flood + Brute-Force Logins
  if (cyberDefense.ddosSuspected && canEmitCooldownAlert('ddos_flood', 3 * 60 * 1000)) {
    await emitAlertWithTelegram(newAlerts, {
      severity: 'critical',
      category: 'ddos_flood',
      titleEn: `Connection Flood / DDoS Spike (${sample.activeConnections.toLocaleString()})`,
      titleAr: `رصد قفزة اتصالات / هجوم DDoS (${sample.activeConnections.toLocaleString()} اتصال)`,
      detail: `Connections jumped ${cyberDefense.ddosRatio}x above baseline (${cyberDefense.connectionBaseline}).`,
      metricValue: `${sample.activeConnections} conns`
    });
  } else if (!cyberDefense.ddosSuspected) {
    await resolveOpenAlertsByCategory('ddos_flood');
  }

  if (cyberDefense.failedLogins.length >= 3 && canEmitCooldownAlert('brute_force_logins', 4 * 60 * 1000)) {
    const topSrc = cyberDefense.failedLogins[0]?.srcIp || 'unknown';
    await emitAlertWithTelegram(newAlerts, {
      severity: 'warning',
      category: 'brute_force_logins',
      titleEn: `Brute-Force / Suspicious Login Attempts (${cyberDefense.failedLogins.length})`,
      titleAr: `رصد محاولات دخول مشبوهة في سجل الراوتر (${cyberDefense.failedLogins.length})`,
      detail: `Latest source: ${topSrc} (${cyberDefense.failedLogins[0]?.service || 'winbox/ssh'}).`,
      metricValue: `${cyberDefense.failedLogins.length} attempts`
    });
  }

  // 7) Abnormal Bandwidth Spike Detection (> 2.5x rolling baseline)
  const combinedBps = sample.totalRxBps + sample.totalTxBps;
  if (state.rollingTotalBps.length >= 10) {
    const avg = state.rollingTotalBps.reduce((s, v) => s + v, 0) / state.rollingTotalBps.length;
    if (avg > 0 && combinedBps >= SPIKE_MIN_BPS && combinedBps >= avg * SPIKE_MULTIPLIER && canEmitCooldownAlert('bw_spike', 4 * 60 * 1000)) {
      const mbps = (combinedBps / 1e6).toFixed(1);
      await emitAlertWithTelegram(newAlerts, {
        severity: 'warning',
        category: 'bw_spike',
        titleEn: `Abnormal Bandwidth Spike (${mbps} Mbps)`,
        titleAr: `ارتفاع غير طبيعي في استهلاك الإنترنت (${mbps} Mbps)`,
        detail: `Traffic exceeded ${SPIKE_MULTIPLIER}x recent baseline (${(avg / 1e6).toFixed(1)} Mbps).`,
        metricValue: `${mbps} Mbps`
      });
    }
  }
  state.rollingTotalBps.push(combinedBps);
  if (state.rollingTotalBps.length > 30) state.rollingTotalBps.shift();

  broadcast({
    type: 'isp_telemetry',
    sample,
    pppoeUsers,
    pppoeEvents: state.pppoeEvents.slice(0, 25),
    topConsumers,
    hardware,
    cyberDefense,
    peaks,
    monthCycle,
    agentInfo: state.agentInfo,
    connected: true
  });
  for (const a of newAlerts) broadcast({ type: 'isp_alert', alert: a });

  return { sample, newAlerts, pppoeUsers, pppoeEvents: state.pppoeEvents, topConsumers, hardware, cyberDefense, peaks, monthCycle };
}

export function isAgentActuallyOnline() {
  if (!state.agentConnected || !state.agentLastSeenAt) return false;
  const timeoutMs = Math.max(45 * 1000, state.pushIntervalSec * 3 * 1000);
  return Date.now() - Date.parse(state.agentLastSeenAt) <= timeoutMs;
}

export function getRouterConnectionStatus() {
  const connected = isAgentActuallyOnline();
  if (connected) return 'connected';
  if (
    state.lastAuthFailureAt &&
    (!state.agentLastSeenAt || Date.parse(state.lastAuthFailureAt) > Date.parse(state.agentLastSeenAt))
  ) {
    return 'auth_failed';
  }
  return 'disconnected';
}

export async function getIspOverview() {
  const connected = isAgentActuallyOnline();
  const status = getRouterConnectionStatus();
  const monthCycle = getMonthlyCycleInfo();
  const [alerts, outages, historyDaily, monthDbPeaks, sectorsOverview] = await Promise.all([
    listIspAlerts(40),
    listWanOutages(30),
    queryIspHistory('daily'),
    queryCurrentMonthPeaks(),
    getSectorsOverview()
  ]);

  const activeAlerts = alerts.filter((a) => !a.resolved_at);
  const avgBps = state.rollingTotalBps.length
    ? Math.round(state.rollingTotalBps.reduce((s, v) => s + v, 0) / state.rollingTotalBps.length)
    : 0;
  const pppoeUsers = connected ? state.latestPppoeUsers : [];

  // Merge current-month DB peaks with live in-memory peaks & sync RAM so WS never drops below DB peak!
  const memMatchesMonth = state.peaks.monthKey === monthCycle.monthKey;
  const mergedPeaks = {
    monthKey: monthCycle.monthKey,
    wan1PeakRxBps: Math.max(monthDbPeaks.wan1PeakRxBps, memMatchesMonth ? state.peaks.wan1PeakRxBps : 0),
    wan1PeakTxBps: Math.max(monthDbPeaks.wan1PeakTxBps, memMatchesMonth ? state.peaks.wan1PeakTxBps : 0),
    wan1PeakAt: (memMatchesMonth && Math.max(state.peaks.wan1PeakRxBps, state.peaks.wan1PeakTxBps) > Math.max(monthDbPeaks.wan1PeakRxBps, monthDbPeaks.wan1PeakTxBps))
      ? state.peaks.wan1PeakAt
      : (monthDbPeaks.wan1PeakAt || (memMatchesMonth ? state.peaks.wan1PeakAt : null)),
    wan2PeakRxBps: Math.max(monthDbPeaks.wan2PeakRxBps, memMatchesMonth ? state.peaks.wan2PeakRxBps : 0),
    wan2PeakTxBps: Math.max(monthDbPeaks.wan2PeakTxBps, memMatchesMonth ? state.peaks.wan2PeakTxBps : 0),
    wan2PeakAt: (memMatchesMonth && Math.max(state.peaks.wan2PeakRxBps, state.peaks.wan2PeakTxBps) > Math.max(monthDbPeaks.wan2PeakRxBps, monthDbPeaks.wan2PeakTxBps))
      ? state.peaks.wan2PeakAt
      : (monthDbPeaks.wan2PeakAt || (memMatchesMonth ? state.peaks.wan2PeakAt : null)),
    totalPeakRxBps: Math.max(monthDbPeaks.totalPeakRxBps, memMatchesMonth ? state.peaks.totalPeakRxBps : 0),
    totalPeakTxBps: Math.max(monthDbPeaks.totalPeakTxBps, memMatchesMonth ? state.peaks.totalPeakTxBps : 0),
    totalPeakAt: (memMatchesMonth && state.peaks.totalPeakRxBps > monthDbPeaks.totalPeakRxBps)
      ? state.peaks.totalPeakAt
      : (monthDbPeaks.totalPeakAt || (memMatchesMonth ? state.peaks.totalPeakAt : null)),
    peakPppoeActive: Math.max(monthDbPeaks.peakPppoeActive, memMatchesMonth ? state.peaks.peakPppoeActive : 0),
    peakCpuLoad: Math.max(monthDbPeaks.peakCpuLoad, memMatchesMonth ? state.peaks.peakCpuLoad : 0)
  };
  state.peaks = { ...mergedPeaks };
  state.peaksHydratedMonth = monthCycle.monthKey;

  return {
    connected,
    status,
    mode: 'direct_https_post',
    pushIntervalSec: state.pushIntervalSec,
    agentConfigured: Boolean(String(process.env.ISP_AGENT_TOKEN || '').trim()),
    routerIdRestricted: Boolean(String(process.env.ISP_ROUTER_ID || '').trim()),
    agentConnectedAt: state.agentConnectedAt,
    agentLastSeenAt: state.agentLastSeenAt,
    lastSeen: state.agentLastSeenAt,
    lastAuthFailureAt: state.lastAuthFailureAt,
    lastAuthFailureReason: status === 'auth_failed' ? state.lastAuthFailureReason : null,
    agentInfo: state.agentInfo || {
      model: 'MikroTik RB2011',
      routerOsVersion: 'RouterOS 7.24.6',
      identity: 'Not Connected',
      boardName: 'RB2011UiAS'
    },
    telemetry: connected ? state.latest : null,
    peaks: mergedPeaks,
    monthCycle,
    pppoeUsers,
    pppoeEvents: state.pppoeEvents.slice(0, 25),
    flappingUsers: pppoeUsers.filter((u) => u.flapping),
    topConsumers: connected ? state.latestTopConsumers : [],
    hardware: connected ? state.latestHardware : null,
    cyberDefense: connected && state.latestCyberDefense
      ? state.latestCyberDefense
      : {
          readOnly: true,
          ddosSuspected: false,
          ddosRatio: 1,
          connectionBaseline: 0,
          activeConnections: 0,
          blockedIps: [],
          failedLogins: []
        },
    telegramStatus: getTelegramStatus(),
    sectorsSummary: sectorsOverview.summary,
    lastKnownTelemetryAt: state.latest?.recordedAt || null,
    baselineAvgBps: avgBps,
    activeAlertsCount: activeAlerts.length,
    alerts,
    outages,
    recentSeries: historyDaily
  };
}

export async function getIspHistory(range = 'daily') {
  const clean = ['daily', 'weekly', 'monthly'].includes(range) ? range : 'daily';
  const points = await queryIspHistory(clean);
  const peakRx = points.reduce((m, p) => Math.max(m, p.totalRxBps), 0);
  const peakTx = points.reduce((m, p) => Math.max(m, p.totalTxBps), 0);
  const avgCpu = points.length ? Math.round(points.reduce((s, p) => s + p.cpuLoad, 0) / points.length) : 0;
  const peakPppoe = points.reduce((m, p) => Math.max(m, p.pppoeActive), 0);
  return { range: clean, points, summary: { peakRx, peakTx, avgCpu, peakPppoe } };
}

export async function ackAlert(id) {
  return acknowledgeIspAlert(id);
}
