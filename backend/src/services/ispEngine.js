import {
  insertIspTelemetry,
  queryIspHistory,
  recordWanOutageStart,
  closeOpenWanOutage,
  listWanOutages,
  insertIspAlert,
  resolveOpenAlertsByCategory,
  acknowledgeIspAlert,
  listIspAlerts,
  appendIspAuditLog
} from './ispDb.js';

// ============================================================
// ISP COMMAND CENTER — Direct MikroTik RB2011 HTTPS POST Engine
// (RouterOS 7.24.6 Script + Scheduler -> Outbound HTTPS POST)
// ZERO Fake Live Data Guarantee:
// - Status states: 'connected' | 'disconnected' | 'auth_failed'
// - Tracks exact LAST SEEN timestamp + replay nonce guard +
//   stale timestamp check + optional ISP_ROUTER_ID verification.
// - Strictly Read-Only telemetry ingestion (never mutates router).
// ============================================================

const DEFAULT_PUSH_INTERVAL_SEC = 30;
const SPIKE_MULTIPLIER = 2.5;
const SPIKE_MIN_BPS = 25 * 1000 * 1000; // ignore tiny traffic noise (< 25 Mbps)
const REPLAY_TTL_MS = 15 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;
const INGEST_RATE_WINDOW_MS = 60 * 1000;
const INGEST_RATE_MAX = 120;

const state = {
  agentConnected: false,
  agentConnectedAt: null,
  agentLastSeenAt: null,
  lastAuthFailureAt: null,
  lastAuthFailureReason: null,
  pushIntervalSec: DEFAULT_PUSH_INTERVAL_SEC,
  agentInfo: null, // { model, routerOsVersion, boardName, identity, routerId }
  latest: null,    // last sanitized telemetry sample
  prevWan1Up: null,
  prevWan2Up: null,
  prevIfaceCounters: new Map(), // name -> { rxBytes, txBytes, tsMs }
  seenNonces: new Map(),        // nonce -> expiresAtMs
  ingestRateMap: new Map(),     // ip -> { start, count }
  rollingTotalBps: [],          // last 30 samples for spike baseline
  alertCooldowns: new Map(),    // category -> lastTsMs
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
  // 1) Nonce replay prevention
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

  // 2) Stale timestamp check (only when router provides ISO or Unix timestamp)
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

function computeHealthScore({ connected, cpuLoad, ramFreePct, wan1Up, wan2Up }) {
  if (!connected) return 0;
  let score = 100;
  if (!wan1Up && !wan2Up) score -= 55;
  else if (!wan1Up || !wan2Up) score -= 25;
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
  const wan2 = raw.wan2 || {};
  const wan1Up = wan1.up === true || String(wan1.up).toLowerCase() === 'true';
  const wan2Up = wan2.up === true || String(wan2.up).toLowerCase() === 'true';
  const wan1RxBytes = Math.round(clampNum(wan1.rxBytes, 0, 1e16, 0));
  const wan1TxBytes = Math.round(clampNum(wan1.txBytes, 0, 1e16, 0));
  const wan2RxBytes = Math.round(clampNum(wan2.rxBytes, 0, 1e16, 0));
  const wan2TxBytes = Math.round(clampNum(wan2.txBytes, 0, 1e16, 0));

  const w1Delta = computeDeltaRate(`wan1:${wan1.name || 'WAN1'}`, wan1RxBytes, wan1TxBytes, nowMs);
  const w2Delta = computeDeltaRate(`wan2:${wan2.name || 'WAN2'}`, wan2RxBytes, wan2TxBytes, nowMs);

  const wan1RxBps = Math.round(clampNum(wan1.rxBps, 0, 1e11, 0)) || w1Delta.rxBps;
  const wan1TxBps = Math.round(clampNum(wan1.txBps, 0, 1e11, 0)) || w1Delta.txBps;
  const wan2RxBps = Math.round(clampNum(wan2.rxBps, 0, 1e11, 0)) || w2Delta.rxBps;
  const wan2TxBps = Math.round(clampNum(wan2.txBps, 0, 1e11, 0)) || w2Delta.txBps;
  const wan1CapBps = Math.round(clampNum(wan1.capacityBps, 1e6, 1e11, 100e6));
  const wan2CapBps = Math.round(clampNum(wan2.capacityBps, 1e6, 1e11, 100e6));

  const totalRxBps = wan1RxBps + wan2RxBps;
  const totalTxBps = wan1TxBps + wan2TxBps;

  const interfaces = Array.isArray(raw.interfaces)
    ? raw.interfaces.slice(0, 24).map((i) => {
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
    wan2Up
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
    wan1Name: String(wan1.name || 'WAN 1').slice(0, 32),
    wan1Up,
    wan1RxBps,
    wan1TxBps,
    wan1UtilizationPct: Math.min(100, Math.round((Math.max(wan1RxBps, wan1TxBps) / wan1CapBps) * 100)),
    wan2Name: String(wan2.name || 'WAN 2').slice(0, 32),
    wan2Up,
    wan2RxBps,
    wan2TxBps,
    wan2UtilizationPct: Math.min(100, Math.round((Math.max(wan2RxBps, wan2TxBps) / wan2CapBps) * 100)),
    totalRxBps,
    totalTxBps,
    healthScore,
    interfaces
  };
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
    const alert = await insertIspAlert({
      severity: 'critical',
      category: 'router_offline',
      titleEn: 'MikroTik Agent Disconnected',
      titleAr: 'انقطع اتصال وكيل MikroTik بالخادم',
      detail: reason,
      metricValue: 'OFFLINE'
    });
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

export async function ingestAgentTelemetry(rawPayload = {}, meta = {}) {
  const sample = sanitizeAgentTelemetry(rawPayload);
  const wasOnline = isAgentActuallyOnline();
  state.agentConnected = true;
  state.agentLastSeenAt = sample.recordedAt;
  state.latest = sample;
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
  if (Number.isFinite(intervalHint) && intervalHint >= 5 && intervalHint <= 300) {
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

  // 1) Dual WAN outage transition detection
  if (state.prevWan1Up !== null && state.prevWan1Up !== sample.wan1Up) {
    if (!sample.wan1Up) {
      await recordWanOutageStart({ wanName: sample.wan1Name, reason: 'WAN 1 link down' });
      const a = await insertIspAlert({
        severity: 'critical',
        category: 'wan1_down',
        titleEn: `${sample.wan1Name} Link Down`,
        titleAr: `انقطاع الخط الأول (${sample.wan1Name})`,
        detail: 'Interface stopped reporting active carrier link.',
        metricValue: 'DOWN'
      });
      newAlerts.push(a);
    } else {
      await closeOpenWanOutage({ wanName: sample.wan1Name });
      await resolveOpenAlertsByCategory('wan1_down');
    }
  }
  state.prevWan1Up = sample.wan1Up;

  if (state.prevWan2Up !== null && state.prevWan2Up !== sample.wan2Up) {
    if (!sample.wan2Up) {
      await recordWanOutageStart({ wanName: sample.wan2Name, reason: 'WAN 2 link down' });
      const a = await insertIspAlert({
        severity: 'critical',
        category: 'wan2_down',
        titleEn: `${sample.wan2Name} Link Down`,
        titleAr: `انقطاع الخط الثاني (${sample.wan2Name})`,
        detail: 'Interface stopped reporting active carrier link.',
        metricValue: 'DOWN'
      });
      newAlerts.push(a);
    } else {
      await closeOpenWanOutage({ wanName: sample.wan2Name });
      await resolveOpenAlertsByCategory('wan2_down');
    }
  }
  state.prevWan2Up = sample.wan2Up;

  // 2) High CPU alert
  if (sample.cpuLoad >= 80 && canEmitCooldownAlert('high_cpu')) {
    newAlerts.push(await insertIspAlert({
      severity: sample.cpuLoad >= 90 ? 'critical' : 'warning',
      category: 'high_cpu',
      titleEn: `High Router CPU (${sample.cpuLoad}%)`,
      titleAr: `ارتفاع استهلاك المعالج CPU (${sample.cpuLoad}%)`,
      detail: 'Sustained high CPU can increase PPPoE latency.',
      metricValue: `${sample.cpuLoad}%`
    }));
  } else if (sample.cpuLoad < 65) {
    await resolveOpenAlertsByCategory('high_cpu');
  }

  // 3) Low Free RAM alert
  if (sample.ramTotalBytes > 0 && sample.ramFreePct < 20 && canEmitCooldownAlert('low_ram')) {
    newAlerts.push(await insertIspAlert({
      severity: sample.ramFreePct < 10 ? 'critical' : 'warning',
      category: 'low_ram',
      titleEn: `Low Free Memory (${sample.ramFreePct}%)`,
      titleAr: `انخفاض الذاكرة المتاحة RAM (${sample.ramFreePct}%)`,
      detail: 'Available router memory fell below safe threshold.',
      metricValue: `${sample.ramFreePct}% free`
    }));
  } else if (sample.ramFreePct >= 28) {
    await resolveOpenAlertsByCategory('low_ram');
  }

  // 4) Abnormal Bandwidth Spike Detection (> 2.5x rolling baseline)
  const combinedBps = sample.totalRxBps + sample.totalTxBps;
  if (state.rollingTotalBps.length >= 10) {
    const avg = state.rollingTotalBps.reduce((s, v) => s + v, 0) / state.rollingTotalBps.length;
    if (avg > 0 && combinedBps >= SPIKE_MIN_BPS && combinedBps >= avg * SPIKE_MULTIPLIER && canEmitCooldownAlert('bw_spike', 4 * 60 * 1000)) {
      const mbps = (combinedBps / 1e6).toFixed(1);
      newAlerts.push(await insertIspAlert({
        severity: 'warning',
        category: 'bw_spike',
        titleEn: `Abnormal Bandwidth Spike (${mbps} Mbps)`,
        titleAr: `ارتفاع غير طبيعي في استهلاك الإنترنت (${mbps} Mbps)`,
        detail: `Traffic exceeded ${SPIKE_MULTIPLIER}x recent baseline (${(avg / 1e6).toFixed(1)} Mbps).`,
        metricValue: `${mbps} Mbps`
      }));
    }
  }
  state.rollingTotalBps.push(combinedBps);
  if (state.rollingTotalBps.length > 30) state.rollingTotalBps.shift();

  broadcast({ type: 'isp_telemetry', sample, agentInfo: state.agentInfo, connected: true });
  for (const a of newAlerts) broadcast({ type: 'isp_alert', alert: a });

  return { sample, newAlerts };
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
  const [alerts, outages, historyDaily] = await Promise.all([
    listIspAlerts(40),
    listWanOutages(30),
    queryIspHistory('daily')
  ]);

  const activeAlerts = alerts.filter((a) => !a.resolved_at);
  const avgBps = state.rollingTotalBps.length
    ? Math.round(state.rollingTotalBps.reduce((s, v) => s + v, 0) / state.rollingTotalBps.length)
    : 0;

  return {
    connected,
    status, // 'connected' | 'disconnected' | 'auth_failed'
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
