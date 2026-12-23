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
// ISP COMMAND CENTER — Real-Time MikroTik RB2011 Engine
// ZERO Fake Live Data Guarantee:
// - When no authenticated LAN agent is connected, routerStatus is
//   strictly 'disconnected' with null live metrics.
// - Evaluates Dual WAN outages, CPU/RAM thresholds, bandwidth spikes
//   (> 2.5x rolling baseline), and computes transparent health score.
// ============================================================

const HEARTBEAT_TIMEOUT_MS = 30 * 1000;
const SPIKE_MULTIPLIER = 2.5;
const SPIKE_MIN_BPS = 25 * 1000 * 1000; // ignore tiny traffic noise (< 25 Mbps)

const state = {
  agentConnected: false,
  agentConnectedAt: null,
  agentLastSeenAt: null,
  agentInfo: null, // { model, routerOsVersion, boardName, identity }
  latest: null,    // last sanitized telemetry sample
  prevWan1Up: null,
  prevWan2Up: null,
  rollingTotalBps: [], // last 30 samples for spike baseline
  alertCooldowns: new Map(), // category -> lastTsMs
  liveBroadcast: null
};

export function resetIspEngineForTests() {
  state.agentConnected = false;
  state.agentConnectedAt = null;
  state.agentLastSeenAt = null;
  state.agentInfo = null;
  state.latest = null;
  state.prevWan1Up = null;
  state.prevWan2Up = null;
  state.rollingTotalBps = [];
  state.alertCooldowns.clear();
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

export function sanitizeAgentTelemetry(raw = {}) {
  const recordedAt = new Date().toISOString();
  const cpuLoad = Math.round(clampNum(raw.cpuLoad, 0, 100, 0));
  const ramTotalBytes = Math.round(clampNum(raw.ramTotalBytes, 0, 1e13, 0));
  const ramUsedBytes = Math.round(clampNum(raw.ramUsedBytes, 0, ramTotalBytes || 1e13, 0));
  const ramFreePct = ramTotalBytes > 0 ? Math.max(0, Math.round(((ramTotalBytes - ramUsedBytes) / ramTotalBytes) * 100)) : 0;

  const wan1 = raw.wan1 || {};
  const wan2 = raw.wan2 || {};
  const wan1Up = Boolean(wan1.up);
  const wan2Up = Boolean(wan2.up);
  const wan1RxBps = Math.round(clampNum(wan1.rxBps, 0, 1e11, 0));
  const wan1TxBps = Math.round(clampNum(wan1.txBps, 0, 1e11, 0));
  const wan2RxBps = Math.round(clampNum(wan2.rxBps, 0, 1e11, 0));
  const wan2TxBps = Math.round(clampNum(wan2.txBps, 0, 1e11, 0));
  const wan1CapBps = Math.round(clampNum(wan1.capacityBps, 1e6, 1e11, 100e6));
  const wan2CapBps = Math.round(clampNum(wan2.capacityBps, 1e6, 1e11, 100e6));

  const totalRxBps = wan1RxBps + wan2RxBps;
  const totalTxBps = wan1TxBps + wan2TxBps;

  const interfaces = Array.isArray(raw.interfaces)
    ? raw.interfaces.slice(0, 24).map((i) => ({
        name: String(i.name || 'ether').slice(0, 40),
        type: String(i.type || 'ether').slice(0, 24),
        running: Boolean(i.running),
        disabled: Boolean(i.disabled),
        rxBps: Math.round(clampNum(i.rxBps, 0, 1e11, 0)),
        txBps: Math.round(clampNum(i.txBps, 0, 1e11, 0)),
        rxBytes: Math.round(clampNum(i.rxBytes, 0, 1e16, 0)),
        txBytes: Math.round(clampNum(i.txBytes, 0, 1e16, 0))
      }))
    : [];

  const pppoeActive = Math.round(clampNum(raw.pppoeActive, 0, 50000, 0));
  const pppoeTotal = Math.round(clampNum(raw.pppoeTotal, pppoeActive, 50000, pppoeActive));
  const activeConnections = Math.round(clampNum(raw.activeConnections, 0, 5000000, 0));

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
    uptimeText: String(raw.uptimeText || '—').slice(0, 64),
    uptimeSeconds: Math.round(clampNum(raw.uptimeSeconds, 0, 1e10, 0)),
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

export async function ingestAgentTelemetry(rawPayload = {}) {
  const sample = sanitizeAgentTelemetry(rawPayload);
  state.agentConnected = true;
  state.agentLastSeenAt = sample.recordedAt;
  state.latest = sample;
  if (rawPayload.routerInfo && typeof rawPayload.routerInfo === 'object') {
    state.agentInfo = {
      model: String(rawPayload.routerInfo.model || state.agentInfo?.model || 'MikroTik RB2011').slice(0, 64),
      routerOsVersion: String(rawPayload.routerInfo.routerOsVersion || state.agentInfo?.routerOsVersion || 'RouterOS 7.24.6').slice(0, 48),
      identity: String(rawPayload.routerInfo.identity || state.agentInfo?.identity || 'RB2011-ISP').slice(0, 64),
      boardName: String(rawPayload.routerInfo.boardName || state.agentInfo?.boardName || 'RB2011UiAS').slice(0, 64)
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
  return Date.now() - Date.parse(state.agentLastSeenAt) <= HEARTBEAT_TIMEOUT_MS;
}

export async function getIspOverview() {
  const connected = isAgentActuallyOnline();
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
    status: connected ? 'connected' : 'disconnected',
    agentConfigured: Boolean(String(process.env.ISP_AGENT_TOKEN || '').trim()),
    agentConnectedAt: state.agentConnectedAt,
    agentLastSeenAt: state.agentLastSeenAt,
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
