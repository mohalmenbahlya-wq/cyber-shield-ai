#!/usr/bin/env node
// =========================================================================
// CYBER SHIELD AI — Local MikroTik RB2011 Outbound Agent (RouterOS 7.24.6)
// Runs INSIDE your private LAN so MikroTik management ports stay CLOSED to
// the public internet!
//
// Security Properties:
// - Strictly READ-ONLY RouterOS v7 REST calls (never modifies router config).
// - Outbound encrypted WebSocket (wss://) authenticated via ISP_AGENT_TOKEN.
// - Auto-reconnect with exponential backoff.
//
// Usage:
//   1. Copy mikrotik-isp-agent.env.example -> .env
//   2. Fill ROUTER_HOST, ROUTER_USER, ROUTER_PASS, BACKEND_WS_URL, ISP_AGENT_TOKEN
//   3. Run: node mikrotik-isp-agent.mjs   (Node.js 20+ required)
// =========================================================================

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Minimal .env loader (no external dependencies needed on LAN host)
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) {
      const k = t.slice(0, i).trim();
      const v = t.slice(i + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  }
}

const ROUTER_BASE = String(process.env.ROUTER_URL || 'http://192.168.88.1').replace(/\/+$/, '');
const ROUTER_USER = String(process.env.ROUTER_USER || '');
const ROUTER_PASS = String(process.env.ROUTER_PASS || '');
const BACKEND_WS_URL = String(process.env.BACKEND_WS_URL || 'wss://cyber-shield-ai-hdd0.onrender.com/ws/isp-agent');
const ISP_AGENT_TOKEN = String(process.env.ISP_AGENT_TOKEN || '');
const WAN1_IFACE = String(process.env.WAN1_IFACE || 'ether1');
const WAN2_IFACE = String(process.env.WAN2_IFACE || 'ether2');
const WAN1_CAP_MBPS = Number(process.env.WAN1_CAP_MBPS || 100);
const WAN2_CAP_MBPS = Number(process.env.WAN2_CAP_MBPS || 100);
const POLL_MS = Math.max(2000, Number(process.env.POLL_INTERVAL_MS || 5000));

if (!ROUTER_USER || !ROUTER_PASS || !ISP_AGENT_TOKEN) {
  console.error('[Agent] Missing required env vars: ROUTER_USER, ROUTER_PASS, ISP_AGENT_TOKEN.');
  process.exit(1);
}

const authHeader = 'Basic ' + Buffer.from(`${ROUTER_USER}:${ROUTER_PASS}`, 'utf8').toString('base64');

async function rosGet(endpoint) {
  const res = await fetch(`${ROUTER_BASE}/rest${endpoint}`, {
    method: 'GET',
    headers: { Authorization: authHeader, Accept: 'application/json' },
    signal: AbortSignal.timeout(6000)
  });
  if (!res.ok) throw new Error(`RouterOS ${endpoint} HTTP ${res.status}`);
  return res.json();
}

function parseRouterOsUptimeSeconds(str = '') {
  const s = String(str || '');
  let total = 0;
  const w = /(\d+)w/i.exec(s); if (w) total += Number(w[1]) * 604800;
  const d = /(\d+)d/i.exec(s); if (d) total += Number(d[1]) * 86400;
  const h = /(\d+)h/i.exec(s); if (h) total += Number(h[1]) * 3600;
  const m = /(\d+)m/i.exec(s); if (m) total += Number(m[1]) * 60;
  const sec = /(\d+)s/i.exec(s); if (sec) total += Number(sec[1]);
  return total;
}

const prevCounters = new Map(); // iface -> { rx, tx, ts }

function calcRate(name, rxBytes, txBytes, nowMs) {
  const prev = prevCounters.get(name);
  prevCounters.set(name, { rx: rxBytes, tx: txBytes, ts: nowMs });
  if (!prev || nowMs <= prev.ts) return { rxBps: 0, txBps: 0 };
  const dtSec = (nowMs - prev.ts) / 1000;
  return {
    rxBps: rxBytes >= prev.rx ? Math.round(((rxBytes - prev.rx) * 8) / dtSec) : 0,
    txBps: txBytes >= prev.tx ? Math.round(((txBytes - prev.tx) * 8) / dtSec) : 0
  };
}

async function collectTelemetry() {
  const nowMs = Date.now();
  const [resource, identityObj, interfaces, pppActive, pppSecrets, connCount] = await Promise.all([
    rosGet('/system/resource'),
    rosGet('/system/identity').catch(() => ({ name: 'RB2011-ISP' })),
    rosGet('/interface'),
    rosGet('/ppp/active').catch(() => []),
    rosGet('/ppp/secret').catch(() => []),
    rosGet('/ip/firewall/connection?count-only=').catch(() => ({ ret: 0 }))
  ]);

  const totalMem = Number(resource['total-memory'] || 0);
  const freeMem = Number(resource['free-memory'] || 0);
  const usedMem = Math.max(0, totalMem - freeMem);

  const mappedIfaces = (Array.isArray(interfaces) ? interfaces : []).map((i) => {
    const rxBytes = Number(i['rx-byte'] || 0);
    const txBytes = Number(i['tx-byte'] || 0);
    const rates = calcRate(i.name, rxBytes, txBytes, nowMs);
    return {
      name: i.name,
      type: i.type || 'ether',
      running: String(i.running) === 'true' || i.running === true,
      disabled: String(i.disabled) === 'true' || i.disabled === true,
      rxBps: rates.rxBps,
      txBps: rates.txBps,
      rxBytes,
      txBytes
    };
  });

  const w1 = mappedIfaces.find((i) => i.name === WAN1_IFACE) || { name: WAN1_IFACE, running: false, rxBps: 0, txBps: 0 };
  const w2 = mappedIfaces.find((i) => i.name === WAN2_IFACE) || { name: WAN2_IFACE, running: false, rxBps: 0, txBps: 0 };

  const activeConnections = Number(connCount?.ret ?? (Array.isArray(connCount) ? connCount.length : 0)) || 0;

  return {
    routerInfo: {
      model: resource['board-name'] || 'MikroTik RB2011',
      boardName: resource['board-name'] || 'RB2011UiAS',
      routerOsVersion: `RouterOS ${resource.version || '7.24.6'}`,
      identity: identityObj?.name || 'RB2011-ISP'
    },
    cpuLoad: Number(resource['cpu-load'] || 0),
    ramTotalBytes: totalMem,
    ramUsedBytes: usedMem,
    uptimeText: resource.uptime || '—',
    uptimeSeconds: parseRouterOsUptimeSeconds(resource.uptime),
    activeConnections,
    pppoeActive: Array.isArray(pppActive) ? pppActive.length : 0,
    pppoeTotal: Array.isArray(pppSecrets) ? pppSecrets.length : (Array.isArray(pppActive) ? pppActive.length : 0),
    wan1: { name: w1.name, up: Boolean(w1.running), rxBps: w1.rxBps, txBps: w1.txBps, capacityBps: WAN1_CAP_MBPS * 1e6 },
    wan2: { name: w2.name, up: Boolean(w2.running), rxBps: w2.rxBps, txBps: w2.txBps, capacityBps: WAN2_CAP_MBPS * 1e6 },
    interfaces: mappedIfaces.slice(0, 24)
  };
}

let backoffMs = 2000;
let pollTimer = null;

function connectWs() {
  console.log(`[Agent] Connecting outbound to ${BACKEND_WS_URL} ...`);
  const ws = new WebSocket(BACKEND_WS_URL);

  ws.addEventListener('open', () => {
    backoffMs = 2000;
    ws.send(JSON.stringify({
      type: 'agent_auth',
      token: ISP_AGENT_TOKEN,
      info: { model: 'MikroTik RB2011', routerOsVersion: 'RouterOS 7.24.6' }
    }));
  });

  ws.addEventListener('message', (evt) => {
    try {
      const msg = JSON.parse(String(evt.data || ''));
      if (msg.type === 'agent_authed') {
        console.log('[Agent] Authenticated with ISP Command Center. Starting read-only polling...');
        if (pollTimer) clearInterval(pollTimer);
        const tick = async () => {
          if (ws.readyState !== WebSocket.OPEN) return;
          try {
            const payload = await collectTelemetry();
            ws.send(JSON.stringify({ type: 'telemetry', payload }));
          } catch (err) {
            console.warn('[Agent] RouterOS read warning:', err.message);
          }
        };
        tick();
        pollTimer = setInterval(tick, POLL_MS);
      }
    } catch {
      // ignore malformed server frame
    }
  });

  ws.addEventListener('close', (ev) => {
    if (pollTimer) clearInterval(pollTimer);
    console.warn(`[Agent] Disconnected (code=${ev.code}). Reconnecting in ${backoffMs / 1000}s...`);
    setTimeout(connectWs, backoffMs);
    backoffMs = Math.min(30000, backoffMs * 2);
  });

  ws.addEventListener('error', (err) => {
    console.warn('[Agent] WebSocket error:', err?.message || 'network');
  });
}

connectWs();
