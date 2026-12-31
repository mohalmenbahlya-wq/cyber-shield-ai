import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Cpu, Clock, Zap, Thermometer, Radio, WifiOff, TrendingUp, Network, CalendarDays, ShieldCheck, ShieldAlert, Activity } from 'lucide-react';

export function formatBps(bps = 0) {
  const n = Math.max(0, Number(bps) || 0);
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} Gbps`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)} Mbps`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} Kbps`;
  return `${Math.round(n)} bps`;
}

export function formatMbpsNum(bps = 0) {
  const n = Math.max(0, Number(bps) || 0) / 1e6;
  if (n >= 100) return String(Math.round(n));
  if (n >= 10) return n.toFixed(1);
  return n.toFixed(2);
}

export function formatBytes(bytes = 0) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} GB`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)} MB`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} KB`;
  return `${Math.round(n)} B`;
}

export function formatDuration(seconds = 0) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

// =========================================================================
// SCREEN 1 HERO: MIKROTIK RACK ROUTER + GLOWING PPPoE RING + FIBER FLOW TREE
// (Strictly excludes ether2; zero billing/debts; honest disconnected state)
// =========================================================================
export function MikroTikRackHeroCard({
  connected = false,
  telemetry = null,
  hardware = null,
  agentInfo = null,
  recentSeries = [],
  flappingCount = 0,
  isAr = true
}) {
  const pppActive = connected ? (telemetry?.pppoeActive || 0) : 0;
  const pppTotal = connected ? Math.max(pppActive, telemetry?.pppoeTotal || 0) : 0;
  const pppRatio = pppTotal > 0 ? Math.min(1, pppActive / pppTotal) : 0;
  const ringR = 80;
  const ringCirc = 2 * Math.PI * ringR;
  const ringDash = ringCirc * (1 - (connected ? Math.max(0.04, pppRatio) : 0));

  const txBps = connected ? (telemetry?.totalTxBps || 0) : 0;
  const rxBps = connected ? (telemetry?.totalRxBps || 0) : 0;

  // Build up to 6 interface/link flow capsules (ether1, ether3 + active router ports)
  const rawIfaces = telemetry?.interfaces || [];
  const w1Name = telemetry?.wan1Name || 'ether1';
  const w2Name = telemetry?.wan2Name || 'ether3';
  const baseNodes = [
    {
      name: w1Name,
      sub: 'WAN 1',
      rateBps: connected ? Math.max(telemetry?.wan1RxBps || 0, telemetry?.wan1TxBps || 0) : 0,
      rxBps: connected ? (telemetry?.wan1RxBps || 0) : 0,
      txBps: connected ? (telemetry?.wan1TxBps || 0) : 0,
      up: connected ? Boolean(telemetry?.wan1Up) : false,
      pingMs: telemetry?.wan1PingMs,
      lossPct: telemetry?.wan1LossPct,
      accent: '#38D9FF'
    },
    {
      name: w2Name,
      sub: 'WAN 2',
      rateBps: connected ? Math.max(telemetry?.wan2RxBps || 0, telemetry?.wan2TxBps || 0) : 0,
      rxBps: connected ? (telemetry?.wan2RxBps || 0) : 0,
      txBps: connected ? (telemetry?.wan2TxBps || 0) : 0,
      up: connected ? Boolean(telemetry?.wan2Up) : false,
      pingMs: telemetry?.wan2PingMs,
      lossPct: telemetry?.wan2LossPct,
      accent: '#34D399'
    }
  ];

  const extraNodes = rawIfaces
    .filter((i) => i.name !== w1Name && i.name !== w2Name)
    .slice(0, 4)
    .map((i) => ({
      name: i.name,
      sub: i.type || 'link',
      rateBps: connected ? Math.max(i.rxBps || 0, i.txBps || 0) : 0,
      up: connected && i.running && !i.disabled,
      accent: i.running ? '#38D9FF' : '#64748B'
    }));

  const flowNodes = [...baseNodes, ...extraNodes];
  while (flowNodes.length < 4) {
    flowNodes.push({
      name: `port-${flowNodes.length + 1}`,
      sub: 'idle',
      rateBps: 0,
      up: false,
      accent: '#475569'
    });
  }

  // Mini live TX/RX sparkline SVG path from recentSeries
  const seriesPts = Array.isArray(recentSeries) && recentSeries.length > 1 ? recentSeries.slice(-24) : [];
  const sparkW = 300;
  const sparkH = 92;
  const maxSpark = Math.max(
    1,
    ...seriesPts.map((p) => Math.max(Number(p.totalRxBps || 0), Number(p.totalTxBps || 0)))
  );
  const rxPath = seriesPts.length > 1
    ? seriesPts
        .map((p, i) => {
          const x = (i / (seriesPts.length - 1)) * sparkW;
          const y = sparkH - 10 - ((Number(p.totalRxBps || 0) / maxSpark) * (sparkH - 22));
          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ')
    : '';
  const rxArea = rxPath ? `${rxPath} L${sparkW},${sparkH} L0,${sparkH} Z` : '';
  const txPath = seriesPts.length > 1
    ? seriesPts
        .map((p, i) => {
          const x = (i / (seriesPts.length - 1)) * sparkW;
          const y = sparkH - 8 - ((Number(p.totalTxBps || 0) / maxSpark) * (sparkH - 26));
          return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ')
    : '';

  const nodeCount = flowNodes.length;
  const hubX = 480;
  const hubY = 12;

  return (
    <div className="isp-noc-surface rounded-3xl p-5 sm:p-7 space-y-6 relative overflow-hidden">
      {/* Ambient Cyber Shield Cyan + Bronze Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[540px] h-[220px] rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #38D9FF 0%, rgba(56,217,255,0) 70%)' }}
      />

      {/* TOP CENTERED 3D MIKROTIK RACK CHASSIS + UPTIME / CPU / VOLTAGE / TEMP */}
      <div className="relative z-10 flex flex-col items-center gap-2.5">
        <div className="w-full max-w-[330px]">
          <svg viewBox="0 0 360 66" className="w-full h-auto drop-shadow-[0_14px_24px_rgba(0,0,0,0.85)]">
            <defs>
              <linearGradient id="mtTopPlate" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#E6EEF4" />
                <stop offset="100%" stopColor="#9FB0BE" />
              </linearGradient>
              <linearGradient id="mtFacePlate" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#C9D6DF" />
                <stop offset="50%" stopColor="#AABAC6" />
                <stop offset="100%" stopColor="#7C8D9B" />
              </linearGradient>
            </defs>
            {/* Top chassis perspective */}
            <polygon points="28,6 332,6 346,24 14,24" fill="url(#mtTopPlate)" stroke="#536574" strokeWidth="1" />
            {/* Rack ears */}
            <rect x="6" y="24" width="12" height="34" rx="2" fill="#64748B" stroke="#94A3B8" strokeWidth="0.8" />
            <rect x="342" y="24" width="12" height="34" rx="2" fill="#64748B" stroke="#94A3B8" strokeWidth="0.8" />
            <circle cx="12" cy="34" r="2.2" fill="#071019" />
            <circle cx="12" cy="48" r="2.2" fill="#071019" />
            <circle cx="348" cy="34" r="2.2" fill="#071019" />
            <circle cx="348" cy="48" r="2.2" fill="#071019" />
            {/* Front faceplate */}
            <rect x="18" y="24" width="324" height="34" rx="3" fill="url(#mtFacePlate)" stroke="#475569" strokeWidth="1" />
            {/* Cooling chevron vents */}
            <path
              d="M30 33 L36 28 L42 33 L48 28 L54 33 L60 28 L66 33 L72 28 L78 33 L84 28 L90 33 L96 28 L102 33 L108 28 L114 33 L120 28 L126 33 L132 28 L138 33 L144 28 L150 33 L156 28 L162 33 L168 28 L174 33 L180 28 L186 33 L192 28 L198 33"
              fill="none"
              stroke="#1E293B"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* 10 Ethernet ports + SFP cage */}
            {Array.from({ length: 10 }).map((_, idx) => {
              const px = 30 + idx * 17;
              const isActivePort = connected && (idx === 0 || idx === 2 || idx < 6);
              return (
                <g key={idx}>
                  <rect x={px} y="39" width="13" height="12" rx="1.5" fill="#071019" stroke="#334155" strokeWidth="0.8" />
                  <circle
                    cx={px + 3.5}
                    cy="42"
                    r="1.3"
                    fill={idx === 1 ? '#334155' : isActivePort ? '#34D399' : '#475569'}
                  />
                  <circle
                    cx={px + 9.5}
                    cy="42"
                    r="1.3"
                    fill={idx === 1 ? '#334155' : isActivePort ? '#38D9FF' : '#334155'}
                  />
                </g>
              );
            })}
            {/* SFP cage */}
            <rect x="206" y="39" width="17" height="12" rx="1.5" fill="#0F172A" stroke="#38D9FF" strokeOpacity={connected ? 0.65 : 0.25} strokeWidth="0.9" />
            {/* Mini touchscreen LCD */}
            <rect x="242" y="29" width="44" height="24" rx="2.5" fill="#071019" stroke="#334155" strokeWidth="1" />
            <path
              d="M246 47 L253 41 L260 44 L268 35 L276 38 L282 33"
              fill="none"
              stroke={connected ? '#38D9FF' : '#D97845'}
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            {/* Model stamp */}
            <text x="294" y="39" fontSize="6.5" fontWeight="700" fill="#1E293B" fontFamily="monospace">
              MikroTik
            </text>
            <text x="294" y="48" fontSize="6" fontWeight="600" fill="#334155" fontFamily="monospace">
              {String(agentInfo?.boardName || 'RB2011').slice(0, 10)}
            </text>
          </svg>
        </div>

        {/* Live Telemetry Strip right below Router Chassis */}
        <div dir="ltr" className="flex flex-wrap items-center justify-center gap-3 text-xs font-mono text-[#C9D6DF]">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-bold text-white">{connected ? (telemetry?.uptimeText || '—') : 'OFFLINE'}</span>
          </span>
          <span className="text-slate-600">•</span>
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-[#38D9FF]" />
            <span className="font-bold text-white">{connected ? `${telemetry?.cpuLoad ?? 0}%` : '—'}</span>
          </span>
          {hardware?.voltage !== null && hardware?.voltage !== undefined && (
            <>
              <span className="text-slate-600">•</span>
              <span className="inline-flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-[#D97845]" />
                <span className="font-bold text-white">{hardware.voltage}V</span>
              </span>
            </>
          )}
          {hardware?.temperature !== null && hardware?.temperature !== undefined && (
            <>
              <span className="text-slate-600">•</span>
              <span className="inline-flex items-center gap-1">
                <Thermometer className="w-3.5 h-3.5 text-amber-300" />
                <span className="font-bold text-white">{hardware.temperature}°C</span>
              </span>
            </>
          )}
        </div>
      </div>

      {/* MAIN NOC RING + LIVE TX/RX GRAPH SPLIT */}
      <div className="relative z-10 grid lg:grid-cols-12 gap-6 items-center">
        {/* Left/Start: Glowing Circular Connected PPPoE Ring */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center">
          <div className="relative w-52 h-52 sm:w-56 sm:h-56 flex items-center justify-center">
            <svg viewBox="0 0 200 200" className="w-full h-full -rotate-90 drop-shadow-[0_0_24px_rgba(56,217,255,0.28)]">
              <defs>
                <linearGradient id="ispPppRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#34D399" />
                  <stop offset="55%" stopColor="#38D9FF" />
                  <stop offset="100%" stopColor="#A7F3D0" />
                </linearGradient>
              </defs>
              <circle cx="100" cy="100" r={ringR} fill="none" stroke="rgba(201,214,223,0.10)" strokeWidth="14" />
              <circle cx="100" cy="100" r={ringR - 13} fill="none" stroke="rgba(56,217,255,0.15)" strokeWidth="1.2" strokeDasharray="3 5" />
              <circle
                cx="100"
                cy="100"
                r={ringR}
                fill="none"
                stroke={connected ? 'url(#ispPppRingGrad)' : '#334155'}
                strokeWidth="14"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={ringDash}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
              {connected ? (
                <>
                  <span className="font-exo font-black text-5xl tracking-tight text-emerald-300 leading-none">
                    {pppActive}
                  </span>
                  <span className="text-sm font-bold text-[#C9D6DF] mt-1.5">
                    {isAr ? 'متصل الآن' : 'Connected'}
                  </span>
                  <span dir="ltr" className="text-xs font-mono text-slate-400 mt-1">
                    {pppActive} / {pppTotal}
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="w-8 h-8 text-amber-300 mb-1" />
                  <span className="font-exo font-bold text-sm text-amber-200">DISCONNECTED</span>
                  <span className="text-[11px] text-slate-400 mt-0.5">{isAr ? 'بانتظار الراوتر' : 'Awaiting Push'}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right/End: Live TX/RX Wave Graph + Split Numeric Readouts */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl bg-[#071019]/90 border border-white/[0.08] p-4">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-2">
              <span className="inline-flex items-center gap-1.5 text-[#C9D6DF]">
                <Radio className={`w-3.5 h-3.5 ${connected ? 'text-[#38D9FF] animate-pulse' : 'text-slate-500'}`} />
                {isAr ? 'تدفق الباندويث اللحظي (ether1 + ether3)' : 'Live Aggregate Throughput (ether1 + ether3)'}
              </span>
              <span>{connected ? `${telemetry?.healthScore ?? 0}/100 HEALTH` : 'NO SIGNAL'}</span>
            </div>

            {seriesPts.length > 1 ? (
              <svg viewBox={`0 0 ${sparkW} ${sparkH}`} className="w-full h-28 block">
                <defs>
                  <linearGradient id="ispHeroRxFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34D399" stopOpacity="0.42" />
                    <stop offset="100%" stopColor="#34D399" stopOpacity="0.01" />
                  </linearGradient>
                </defs>
                <line x1="0" y1={sparkH * 0.33} x2={sparkW} y2={sparkH * 0.33} stroke="rgba(201,214,223,0.08)" strokeDasharray="3 3" />
                <line x1="0" y1={sparkH * 0.66} x2={sparkW} y2={sparkH * 0.66} stroke="rgba(201,214,223,0.08)" strokeDasharray="3 3" />
                <path d={rxArea} fill="url(#ispHeroRxFill)" />
                <path d={rxPath} fill="none" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                <path d={txPath} fill="none" stroke="#38D9FF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <div className="h-28 flex items-center justify-center text-xs text-slate-400 border border-dashed border-white/10 rounded-xl">
                {isAr ? 'بانتظار عينتين على الأقل لرسم الموجة اللحظية الحقيقية' : 'Awaiting live telemetry samples to render real-time wave'}
              </div>
            )}

            {/* Split TX ↑ | RX ↓ Big Readout (like user's confirmed design) */}
            <div dir="ltr" className="grid grid-cols-2 divide-x divide-white/10 pt-3 mt-2 border-t border-white/[0.08] text-center">
              <div className="px-3">
                <div className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#38D9FF]">
                  <span>TX</span>
                  <ArrowUp className="w-3.5 h-3.5" />
                </div>
                <div className="font-exo font-black text-3xl sm:text-4xl text-white mt-0.5">
                  {connected ? formatMbpsNum(txBps) : '—'}
                </div>
                <div className="text-[11px] font-mono text-slate-400">Mbps Upload</div>
              </div>
              <div className="px-3">
                <div className="inline-flex items-center gap-1 text-xs font-mono font-bold text-emerald-300">
                  <span>RX</span>
                  <ArrowDown className="w-3.5 h-3.5" />
                </div>
                <div className="font-exo font-black text-3xl sm:text-4xl text-white mt-0.5">
                  {connected ? formatMbpsNum(rxBps) : '—'}
                </div>
                <div className="text-[11px] font-mono text-slate-400">Mbps Download</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* GLOWING CURVED FIBER-OPTIC FLOW-TREE HUB -> INTERFACE CAPSULES */}
      <div className="relative z-10 space-y-2">
        <div className="w-full overflow-hidden">
          <svg viewBox="0 0 960 72" className="w-full h-16 block" preserveAspectRatio="none">
            <defs>
              <radialGradient id="ispHubOrb" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="40%" stopColor="#38D9FF" />
                <stop offset="100%" stopColor="rgba(56,217,255,0)" />
              </radialGradient>
            </defs>
            {flowNodes.map((node, idx) => {
              const targetX = ((idx + 0.5) / nodeCount) * 960;
              const d = `M ${hubX} ${hubY} C ${hubX} 48, ${targetX} 26, ${targetX} 70`;
              const pathId = `ispFlowPath-${idx}`;
              const activeStroke = node.up ? (idx === 0 ? '#38D9FF' : '#34D399') : 'rgba(148,163,184,0.22)';
              return (
                <g key={node.name}>
                  <path id={pathId} d={d} fill="none" stroke={activeStroke} strokeWidth={node.up ? '2.2' : '1.4'} strokeOpacity={node.up ? 0.55 : 0.4} />
                  {node.up && (
                    <>
                      <path d={d} fill="none" stroke={activeStroke} strokeWidth="2.4" className="isp-fiber-stream" />
                      <circle r="4.2" fill="#E0F2FE">
                        <animateMotion dur={`${2.1 + idx * 0.28}s`} repeatCount="indefinite" path={d} />
                      </circle>
                    </>
                  )}
                </g>
              );
            })}
            {/* Center Glowing Emitter Hub */}
            <circle cx={hubX} cy={hubY} r="14" fill="url(#ispHubOrb)" className="isp-hub-pulse" />
            <circle cx={hubX} cy={hubY} r="5.5" fill={connected ? '#34D399' : '#D97845'} stroke="#071019" strokeWidth="2" />
          </svg>
        </div>

        {/* Capsules Row (ether1, ether3 & active tower ports — ZERO ether2) */}
        <div
          className="grid gap-2.5"
          style={{ gridTemplateColumns: `repeat(${Math.min(6, Math.max(2, flowNodes.length))}, minmax(0, 1fr))` }}
        >
          {flowNodes.map((node) => (
            <div
              key={node.name}
              className={`rounded-2xl border px-3 py-3 text-center transition-colors ${
                node.up
                  ? 'bg-[#081523]/95 border-[#38D9FF]/30 shadow-[0_0_20px_-10px_rgba(56,217,255,0.45)]'
                  : 'bg-[#071019]/75 border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5">
                <span className={`w-2 h-2 rounded-full ${node.up ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                <span className="font-exo font-bold text-xs sm:text-sm text-white truncate">{node.name}</span>
              </div>
              <div dir="ltr" className={`font-mono font-bold text-sm mt-1 ${node.up ? 'text-emerald-300' : 'text-slate-500'}`}>
                {node.up ? `${formatMbpsNum(node.rateBps)} ↓` : '0.00 ↓'}
              </div>
              <div dir="ltr" className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
                {node.pingMs !== undefined && node.pingMs !== null
                  ? `${node.pingMs}ms • ${node.lossPct ?? 0}% loss`
                  : node.sub}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CLEAN NOC STATUS SUMMARY STRIP (Zero billing / debts / expired) */}
      <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/[0.07] text-xs">
        <div className="rounded-xl bg-[#071019]/80 border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-400">{isAr ? 'مشتركو PPPoE الكلي' : 'Total PPPoE'}</span>
          <span className="font-mono font-bold text-white">{connected ? pppTotal : '—'}</span>
        </div>
        <div className="rounded-xl bg-[#071019]/80 border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-400">{isAr ? 'غير متصل حالياً' : 'Offline PPPoE'}</span>
          <span className="font-mono font-bold text-[#C9D6DF]">{connected ? (telemetry?.pppoeOffline ?? 0) : '—'}</span>
        </div>
        <div className="rounded-xl bg-[#071019]/80 border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-400">{isAr ? 'تقطيع متكرر (Flapping)' : 'Flapping Alerts'}</span>
          <span className={`font-mono font-bold ${flappingCount > 0 ? 'text-[#D97845]' : 'text-emerald-300'}`}>
            {connected ? flappingCount : '—'}
          </span>
        </div>
        <div className="rounded-xl bg-[#071019]/80 border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between">
          <span className="text-slate-400">{isAr ? 'الاتصالات النشطة' : 'Active Conns'}</span>
          <span className="font-mono font-bold text-[#38D9FF]">
            {connected ? (telemetry?.activeConnections || 0).toLocaleString() : '—'}
          </span>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// SERVER HEALTH STATUS CARD (أخضر ممتاز • أزرق متوسط • أحمر خطرة)
// =========================================================================
export function ServerHealthStatusCard({
  connected = false,
  telemetry = null,
  cyberDefense = null,
  isAr = true
}) {
  const cpu = connected ? Number(telemetry?.cpuLoad ?? 0) : 0;
  const ramFree = connected ? Number(telemetry?.ramFreePct ?? 0) : 0;
  const ramUsedPct = connected && telemetry?.ramTotalBytes > 0 ? Math.max(0, 100 - ramFree) : 0;
  const score = connected ? Number(telemetry?.healthScore ?? 0) : 0;
  const w1Up = Boolean(telemetry?.wan1Up);
  const w2Up = Boolean(telemetry?.wan2Up);
  const ddos = Boolean(cyberDefense?.ddosSuspected);

  // Strict 3-tier color system requested by user:
  // Red (Danger): offline, CPU >= 85%, RAM free < 12%, both WANs down, DDoS flood, or score < 55
  // Blue (Moderate): CPU 65..84%, one WAN down, RAM free 12..22%, or score 55..79
  // Green (Excellent): score >= 80, CPU < 65%, both WANs UP, no DDoS
  let level = 'excellent'; // excellent | moderate | danger
  let reasonAr = 'كل مؤشرات السيرفر ممتازة ومستقرة بدون ضغط غير طبيعي.';
  let reasonEn = 'All router metrics are healthy and operating smoothly.';

  if (!connected) {
    level = 'danger';
    reasonAr = 'السيرفر غير متصل حالياً — بانتظار قراءة من MikroTik RB2011.';
    reasonEn = 'Router is offline — awaiting telemetry push.';
  } else if (ddos) {
    level = 'danger';
    reasonAr = 'خطر: رصد قفزة اتصالات غير طبيعية (احتمال هجوم DDoS).';
    reasonEn = 'Critical: Abnormal connection flood / DDoS spike detected.';
  } else if (!w1Up && !w2Up) {
    level = 'danger';
    reasonAr = 'خطر: انقطاع خطّي الإنترنت (ether1 و ether3) معاً.';
    reasonEn = 'Critical: Both WAN links (ether1 & ether3) are down.';
  } else if (cpu >= 85) {
    level = 'danger';
    reasonAr = `خطر: استهلاك المعالج مرتفع جداً (${cpu}%) — تأكد إن فترة الإرسال بالسكربت 20–30 ثانية لتخفيف الضغط على RB2011.`;
    reasonEn = `Critical: High CPU load (${cpu}%) — use 20–30s push interval to reduce TLS load on RB2011.`;
  } else if (ramFree < 12 || score < 55) {
    level = 'danger';
    reasonAr = `خطر: تراجع عام في صحة السيرفر (${score}/100) أو انخفاض حاد في الذاكرة المتاحة.`;
    reasonEn = `Critical: Router health dropped (${score}/100) or critically low memory.`;
  } else if (cpu >= 65 || !w1Up || !w2Up || ramFree < 22 || score < 80) {
    level = 'moderate';
    reasonAr = !w1Up || !w2Up
      ? 'حالة متوسطة: أحد خطي الإنترنت متوقف بينما الخط الآخر يعمل.'
      : `حالة متوسطة: ضغط متوسط على المعالج (${cpu}%) أو الذاكرة — يُنصح بالمراقبة.`;
    reasonEn = !w1Up || !w2Up
      ? 'Moderate: One WAN link is down while the other carries traffic.'
      : `Moderate: Elevated CPU (${cpu}%) or memory utilization.`;
  }

  const styles =
    level === 'excellent'
      ? {
          wrap: 'border-emerald-400/50 bg-gradient-to-br from-emerald-500/[0.14] via-[#091821] to-[#071019] shadow-[0_0_32px_-14px_rgba(52,211,153,0.75)]',
          badge: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
          accent: 'text-emerald-300',
          dot: 'bg-emerald-400',
          labelAr: 'ممتاز',
          labelEn: 'EXCELLENT',
          Icon: ShieldCheck
        }
      : level === 'moderate'
        ? {
            wrap: 'border-sky-400/55 bg-gradient-to-br from-sky-500/[0.15] via-[#081728] to-[#071019] shadow-[0_0_32px_-14px_rgba(56,217,255,0.75)]',
            badge: 'bg-sky-500/20 border-sky-400/60 text-sky-200',
            accent: 'text-sky-300',
            dot: 'bg-sky-400',
            labelAr: 'متوسط',
            labelEn: 'MODERATE',
            Icon: Activity
          }
        : {
            wrap: 'border-rose-500/60 bg-gradient-to-br from-rose-500/[0.16] via-[#1C0D16] to-[#071019] shadow-[0_0_32px_-14px_rgba(244,63,94,0.8)]',
            badge: 'bg-rose-500/25 border-rose-400/65 text-rose-200',
            accent: 'text-rose-300',
            dot: 'bg-rose-500 animate-pulse',
            labelAr: 'خطرة',
            labelEn: 'DANGER',
            Icon: ShieldAlert
          };

  const StatusIcon = styles.Icon;

  return (
    <div className={`rounded-3xl border p-5 sm:p-6 transition-all duration-500 ${styles.wrap}`}>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4">
          <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0 ${styles.badge}`}>
            <StatusIcon className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-slate-300">
                {isAr ? 'حالة السيرفر الرئيسي' : 'MAIN SERVER HEALTH'}
              </span>
              <span className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-black border ${styles.badge}`}>
                <span className={`w-2 h-2 rounded-full ${styles.dot}`} />
                <span>{isAr ? styles.labelAr : styles.labelEn}</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{isAr ? reasonAr : reasonEn}</p>
          </div>
        </div>

        {/* Live 4 KPI Chips */}
        <div dir="ltr" className="grid grid-cols-4 gap-2.5 text-center font-mono shrink-0">
          <div className="rounded-2xl bg-[#071019]/80 border border-white/10 px-3 py-2">
            <div className="text-[10px] text-slate-400">SCORE</div>
            <div className={`font-exo font-black text-lg ${styles.accent}`}>{connected ? `${score}` : '—'}</div>
          </div>
          <div className="rounded-2xl bg-[#071019]/80 border border-white/10 px-3 py-2">
            <div className="text-[10px] text-slate-400">CPU</div>
            <div className={`font-exo font-black text-lg ${cpu >= 85 ? 'text-rose-300' : cpu >= 65 ? 'text-sky-300' : 'text-emerald-300'}`}>
              {connected ? `${cpu}%` : '—'}
            </div>
          </div>
          <div className="rounded-2xl bg-[#071019]/80 border border-white/10 px-3 py-2">
            <div className="text-[10px] text-slate-400">RAM</div>
            <div className="font-exo font-black text-lg text-white">{connected ? `${ramUsedPct}%` : '—'}</div>
          </div>
          <div className="rounded-2xl bg-[#071019]/80 border border-white/10 px-3 py-2">
            <div className="text-[10px] text-slate-400">WAN</div>
            <div className={`font-exo font-black text-lg ${w1Up && w2Up ? 'text-emerald-300' : w1Up || w2Up ? 'text-sky-300' : 'text-rose-300'}`}>
              {connected ? `${(w1Up ? 1 : 0) + (w2Up ? 1 : 0)}/2` : '0/2'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// MONTHLY PEAK TRAFFIC TRACKER (أعلى ترفك خلال الشهر مع عدّاد الأيام وتصفير شهري)
// =========================================================================
export function DualWanPeaksAndBalanceCard({
  connected = false,
  telemetry = null,
  peaks = null,
  monthCycle = null,
  isAr = true
}) {
  const p = peaks || {};
  const now = new Date();
  const fallbackDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const cycle = monthCycle || {
    monthKey: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
    dayOfMonth: now.getDate(),
    daysInMonth: fallbackDays,
    daysRemaining: Math.max(0, fallbackDays - now.getDate()),
    progressPct: Math.round((now.getDate() / fallbackDays) * 100),
    nextResetDate: `${now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear()}-${String(((now.getMonth() + 1) % 12) + 1).padStart(2, '0')}-01`
  };
  const w1Name = telemetry?.wan1Name || 'ether1';
  const w2Name = telemetry?.wan2Name || 'ether3';
  const w1PeakBest = Math.max(p.wan1PeakRxBps || 0, p.wan1PeakTxBps || 0);
  const w2PeakBest = Math.max(p.wan2PeakRxBps || 0, p.wan2PeakTxBps || 0);
  const totPeakBest = Math.max(p.totalPeakRxBps || 0, p.totalPeakTxBps || 0);

  const fmtPeakDate = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return `${d.toLocaleDateString([], { day: '2-digit', month: '2-digit' })} • ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  return (
    <div className="isp-noc-surface rounded-3xl p-5 sm:p-6 space-y-5">
      {/* Header + Monthly Day Counter & Auto-Reset Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#38D9FF]">
            MONTHLY PEAK TRAFFIC TRACKER • AUTO-RESET EVERY MONTH
          </div>
          <h2 className="font-exo font-bold text-base sm:text-lg text-white flex items-center gap-2 mt-0.5">
            <TrendingUp className="w-5 h-5 text-[#38D9FF]" />
            {isAr ? `أعلى ترفك شهري لـ ${w1Name} و ${w2Name}` : `Monthly Peak Traffic (${w1Name} & ${w2Name})`}
          </h2>
        </div>

        {/* Sleek Day Counter Pill Strip */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071019] border border-[#38D9FF]/35 text-[#38D9FF] font-bold">
            <CalendarDays className="w-3.5 h-3.5" />
            <span>{isAr ? `اليوم ${cycle.dayOfMonth} من ${cycle.daysInMonth}` : `Day ${cycle.dayOfMonth} of ${cycle.daysInMonth}`}</span>
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-[#071019] border border-white/10 text-[#C9D6DF] font-mono text-[11px]">
            {isAr ? `متبقي ${cycle.daysRemaining} يوم للتصفير` : `${cycle.daysRemaining}d to reset`}
          </span>
          <span dir="ltr" className="px-3 py-1.5 rounded-xl bg-[#D97845]/10 border border-[#D97845]/35 text-amber-200 font-mono text-[11px]">
            Reset: {cycle.nextResetDate}
          </span>
        </div>
      </div>

      {/* Monthly Day Progress Strip */}
      <div className="rounded-2xl bg-[#071019] border border-white/[0.08] p-3 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
          <span>{isAr ? `دورة شهر ${cycle.monthKey} (تصفير تلقائي يوم 1 بالشهر)` : `Cycle ${cycle.monthKey} (auto-resets on 1st)`}</span>
          <span className="text-[#38D9FF] font-bold">{cycle.progressPct}%</span>
        </div>
        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#38D9FF] via-emerald-400 to-[#D97845] transition-all duration-700"
            style={{ width: `${cycle.progressPct}%` }}
          />
        </div>
      </div>

      {/* 3 Clean Monthly Peak Cards */}
      <div className="grid md:grid-cols-3 gap-4">
        {/* Monthly Peak ether1 */}
        <div className="isp-noc-card rounded-2xl p-4 sm:p-5 space-y-3 border-[#38D9FF]/35">
          <div className="flex items-center justify-between text-xs">
            <span className="font-exo font-bold text-sm text-[#38D9FF]">{isAr ? `أعلى ترفك وصل له ${w1Name}` : `Monthly Peak ${w1Name}`}</span>
            <span dir="ltr" className="font-mono text-[10px] text-slate-400 bg-white/[0.05] px-2 py-0.5 rounded-md">
              {fmtPeakDate(p.wan1PeakAt)}
            </span>
          </div>
          <div dir="ltr" className="font-exo font-black text-3xl text-white tracking-tight">
            {w1PeakBest > 0 ? formatBps(w1PeakBest) : '—'}
          </div>
          <div dir="ltr" className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.07] text-[11px] font-mono">
            <div className="text-slate-400">
              Peak RX: <strong className="text-emerald-300 block">{p.wan1PeakRxBps > 0 ? formatBps(p.wan1PeakRxBps) : '—'}</strong>
            </div>
            <div className="text-slate-400">
              Peak TX: <strong className="text-[#38D9FF] block">{p.wan1PeakTxBps > 0 ? formatBps(p.wan1PeakTxBps) : '—'}</strong>
            </div>
          </div>
        </div>

        {/* Monthly Peak ether3 */}
        <div className="isp-noc-card rounded-2xl p-4 sm:p-5 space-y-3 border-emerald-400/35">
          <div className="flex items-center justify-between text-xs">
            <span className="font-exo font-bold text-sm text-emerald-300">{isAr ? `أعلى ترفك وصل له ${w2Name}` : `Monthly Peak ${w2Name}`}</span>
            <span dir="ltr" className="font-mono text-[10px] text-slate-400 bg-white/[0.05] px-2 py-0.5 rounded-md">
              {fmtPeakDate(p.wan2PeakAt)}
            </span>
          </div>
          <div dir="ltr" className="font-exo font-black text-3xl text-white tracking-tight">
            {w2PeakBest > 0 ? formatBps(w2PeakBest) : '—'}
          </div>
          <div dir="ltr" className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.07] text-[11px] font-mono">
            <div className="text-slate-400">
              Peak RX: <strong className="text-emerald-300 block">{p.wan2PeakRxBps > 0 ? formatBps(p.wan2PeakRxBps) : '—'}</strong>
            </div>
            <div className="text-slate-400">
              Peak TX: <strong className="text-[#38D9FF] block">{p.wan2PeakTxBps > 0 ? formatBps(p.wan2PeakTxBps) : '—'}</strong>
            </div>
          </div>
        </div>

        {/* Monthly Total Peak + Subscribers + CPU */}
        <div className="isp-noc-card rounded-2xl p-4 sm:p-5 space-y-3 border-[#D97845]/35">
          <div className="flex items-center justify-between text-xs">
            <span className="font-exo font-bold text-sm text-[#D97845]">{isAr ? 'أعلى ذروة شهرية كلية' : 'Monthly Aggregate Peak'}</span>
            <span dir="ltr" className="font-mono text-[10px] text-slate-400 bg-white/[0.05] px-2 py-0.5 rounded-md">
              {fmtPeakDate(p.totalPeakAt)}
            </span>
          </div>
          <div dir="ltr" className="font-exo font-black text-3xl text-white tracking-tight">
            {totPeakBest > 0 ? formatBps(totPeakBest) : '—'}
          </div>
          <div dir="ltr" className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.07] text-[11px] font-mono">
            <div className="text-slate-400">
              Peak PPPoE: <strong className="text-emerald-300 block">{p.peakPppoeActive || (connected ? telemetry?.pppoeActive || 0 : 0)}</strong>
            </div>
            <div className="text-slate-400">
              Peak CPU: <strong className="text-amber-300 block">{p.peakCpuLoad || 0}%</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// ALL ETHERNETS / ROUTER PORTS LIVE PANEL (قراءة كل الإيثرات - عرض بطاقات أو جدول)
// =========================================================================
export function AllEthernetsLivePanel({ connected = false, interfaces = [], isAr = true }) {
  const [viewMode, setViewMode] = useState('cards'); // cards | table
  const list = Array.isArray(interfaces) ? interfaces : [];
  const maxRate = Math.max(1, ...list.map((i) => Math.max(i.rxBps || 0, i.txBps || 0)));

  return (
    <div className="isp-noc-surface rounded-3xl overflow-hidden">
      <div className="px-5 py-4 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-exo font-bold text-base text-white flex items-center gap-2">
            <Network className="w-4 h-4 text-[#38D9FF]" />
            {isAr ? 'قراءة كل الإيثرات والمنافذ لحظة بلحظة' : 'All Router Ports Live'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {isAr ? 'سرعة التحميل والرفع اللحظية وإجمالي البيانات لكل منفذ' : 'Real-time RX/TX and total transferred bytes per port'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-[#071019] border border-white/10 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-3 py-1 rounded-lg transition-colors ${viewMode === 'cards' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              {isAr ? 'بطاقات' : 'Cards'}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-1 rounded-lg transition-colors ${viewMode === 'table' ? 'bg-[#38D9FF] text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              {isAr ? 'جدول تفصيلي' : 'Table'}
            </button>
          </div>
          <span className="font-mono text-[11px] text-[#38D9FF] px-2.5 py-1 rounded-full bg-[#38D9FF]/10 border border-[#38D9FF]/30">
            {connected ? `${list.filter((i) => i.running && !i.disabled).length}/${list.length} UP` : 'OFFLINE'}
          </span>
        </div>
      </div>

      {/* Cards Mode */}
      {viewMode === 'cards' && (
        <div className="p-4">
          {connected && list.length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
              {list.map((iface) => {
                const active = iface.running && !iface.disabled;
                const loadPct = Math.min(100, Math.round((Math.max(iface.rxBps || 0, iface.txBps || 0) / maxRate) * 100));
                return (
                  <div
                    key={iface.name}
                    className={`rounded-2xl p-3.5 border transition-all ${
                      active
                        ? 'bg-[#081523] border-[#38D9FF]/30 shadow-[0_0_16px_-10px_rgba(56,217,255,0.55)]'
                        : 'bg-[#071019]/70 border-white/[0.06] opacity-65'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-exo font-bold text-xs text-white truncate">{iface.name}</span>
                      <span className={`w-2 h-2 rounded-full shrink-0 ${iface.disabled ? 'bg-rose-500' : active ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                    </div>
                    <div dir="ltr" className="mt-2.5 space-y-0.5 font-mono text-[11px]">
                      <div className="text-emerald-300 font-bold">↓ {formatBps(iface.rxBps)}</div>
                      <div className="text-[#38D9FF]">↑ {formatBps(iface.txBps)}</div>
                    </div>
                    <div className="mt-2 h-1 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-[#38D9FF] to-emerald-400" style={{ width: `${active ? Math.max(4, loadPct) : 0}%` }} />
                    </div>
                    <div dir="ltr" className="mt-1.5 text-[9px] font-mono text-slate-500 truncate">
                      {formatBytes(iface.rxBytes)} / {formatBytes(iface.txBytes)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-slate-400">
              {isAr ? 'بانتظار قراءة الإيثرات الحقيقية من الراوتر الرئيسي.' : 'Awaiting live router Ethernet port telemetry.'}
            </div>
          )}
        </div>
      )}

      {/* Detailed Table Mode */}
      {viewMode === 'table' && (
        <div className="overflow-x-auto max-h-[380px]">
          <table className="w-full text-xs font-mono">
            <thead className="bg-[#071019] text-slate-400 text-[10px] uppercase sticky top-0">
              <tr>
                <th className="px-5 py-2.5 text-start">Port</th>
                <th className="px-5 py-2.5 text-start">Type</th>
                <th className="px-5 py-2.5 text-start">Status</th>
                <th className="px-5 py-2.5 text-start">Download (RX ↓)</th>
                <th className="px-5 py-2.5 text-start">Upload (TX ↑)</th>
                <th className="px-5 py-2.5 text-start">Total RX / TX</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {connected && list.length > 0 ? (
                list.map((iface) => (
                  <tr key={iface.name} className="hover:bg-white/[0.02]">
                    <td className="px-5 py-2.5 text-white font-bold">{iface.name}</td>
                    <td className="px-5 py-2.5 text-slate-400">{iface.type}</td>
                    <td className="px-5 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        iface.disabled ? 'bg-rose-500/20 text-rose-300'
                        : iface.running ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-slate-600/20 text-slate-400'
                      }`}>
                        {iface.disabled ? 'DISABLED' : iface.running ? 'RUNNING' : 'IDLE'}
                      </span>
                    </td>
                    <td className="px-5 py-2.5 text-emerald-300 font-bold">{formatBps(iface.rxBps)}</td>
                    <td className="px-5 py-2.5 text-[#38D9FF] font-bold">{formatBps(iface.txBps)}</td>
                    <td className="px-5 py-2.5 text-slate-400">
                      {formatBytes(iface.rxBytes)} / {formatBytes(iface.txBytes)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-400 font-sans">
                    {isAr ? 'بانتظار قراءة الإيثرات الحقيقية من الراوتر الرئيسي.' : 'Awaiting live router Ethernet port telemetry.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// SECTOR HEALTH SCORE 0-100 RADIAL RING
// =========================================================================
export function SectorHealthRing({ score = 0, offline = false, size = 62 }) {
  const pct = offline ? 0 : Math.min(100, Math.max(0, Math.round(score)));
  const color = offline
    ? '#475569'
    : pct >= 80
      ? '#34D399'
      : pct >= 55
        ? '#D97845'
        : '#FB7185';
  const r = 24;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 60 60" className="w-full h-full -rotate-90">
        <circle cx="30" cy="30" r={r} fill="none" stroke="rgba(201,214,223,0.12)" strokeWidth="5.5" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="5.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center font-exo font-black text-sm" style={{ color }}>
        {offline ? '—' : pct}
      </div>
    </div>
  );
}

// =========================================================================
// SPECTRUM SCAN BAR CHART (Current, Cleanest Recommended, Overlap, Blacklist)
// =========================================================================
export function SpectrumBarChart({ channels = [], isAr = true, onSelectFreq }) {
  if (!Array.isArray(channels) || channels.length === 0) {
    return (
      <div className="h-56 rounded-2xl border border-dashed border-white/10 bg-[#071019]/70 flex items-center justify-center text-xs text-slate-400 px-4 text-center">
        {isAr
          ? 'لا توجد بيانات فحص طيف (spectral-scan) بعد لهذا السكتر — شغّل الفحص أو ادفع القراءات من الراوتر.'
          : 'No spectral-scan readings yet for this sector.'}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
        <span className="inline-flex items-center gap-1.5 text-[#38D9FF]">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#38D9FF]" />
          {isAr ? 'هذا السكتر' : 'Current'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-emerald-300">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400" />
          {isAr ? 'التردد المقترح الأنظف' : 'Recommended Cleanest'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-rose-300">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-400" />
          {isAr ? 'تداخل برج / ازدحام' : 'Tower Overlap / Busy'}
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#D97845]">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#D97845]" />
          {isAr ? 'قائمة سوداء (فشل سابقاً)' : 'Blacklisted'}
        </span>
      </div>

      <div dir="ltr" className="rounded-2xl bg-[#071019] border border-white/[0.08] p-4 overflow-x-auto">
        <div className="min-w-[460px] flex items-end gap-2.5 h-52 pt-6 pb-2">
          {channels.map((ch) => {
            // Map noiseDbm (-110 clean .. -45 loud) -> height 10%..100%
            const norm = Math.max(8, Math.min(100, Math.round(((ch.noiseDbm + 112) / 65) * 100)));
            const isRec = ch.isRecommended;
            const isCur = ch.isCurrent;
            const isBlk = ch.isBlacklisted;
            const isOv = ch.overlapsTower;

            const barStyle = isRec
              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
              : isCur
                ? 'bg-[#38D9FF]/20 border-[#38D9FF] text-[#38D9FF]'
                : isBlk
                  ? 'bg-[#D97845]/25 border-[#D97845] text-[#D97845]'
                  : isOv || ch.busyPct >= 25
                    ? 'bg-rose-500/25 border-rose-400 text-rose-300'
                    : 'bg-slate-600/20 border-slate-500/50 text-slate-300';

            return (
              <button
                key={ch.freqMhz}
                type="button"
                onClick={() => onSelectFreq && !isBlk && onSelectFreq(ch.freqMhz)}
                title={`${ch.freqMhz} MHz | Noise: ${ch.noiseDbm} dBm | Busy: ${ch.busyPct}%`}
                className="flex-1 flex flex-col items-center justify-end h-full group"
              >
                <span className="text-[10px] font-mono text-slate-400 mb-1 opacity-85 group-hover:opacity-100">
                  {ch.noiseDbm}
                </span>
                <div className="w-full flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg border-2 transition-all duration-300 relative ${barStyle}`}
                    style={{ height: `${norm}%` }}
                  >
                    {isRec && (
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] font-bold bg-emerald-400 text-slate-950 px-1.5 py-0.5 rounded whitespace-nowrap">
                        BEST
                      </span>
                    )}
                    {isCur && (
                      <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] font-bold bg-[#38D9FF] text-slate-950 px-1.5 py-0.5 rounded whitespace-nowrap">
                        NOW
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-2 text-center">
                  <div className={`text-[11px] font-mono font-bold ${isRec ? 'text-emerald-300' : isCur ? 'text-[#38D9FF]' : 'text-slate-300'}`}>
                    {ch.freqMhz}
                  </div>
                  <div className="text-[9px] font-mono text-slate-500">{ch.busyPct}%</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Clean, zero-dependency interactive multi-series area SVG chart
export function NocAreaChart({
  points = [],
  series = [],
  height = 210,
  valueFormatter = (v) => String(Math.round(v)),
  emptyText = 'No telemetry samples recorded yet.'
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!Array.isArray(points) || points.length === 0) {
    return (
      <div
        className="w-full rounded-2xl border border-dashed border-white/10 bg-[#071019]/70 flex items-center justify-center text-xs text-slate-400 px-4 text-center"
        style={{ height }}
      >
        {emptyText}
      </div>
    );
  }

  const W = 720;
  const H = height;
  const padL = 54;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  let maxVal = 0;
  for (const p of points) {
    for (const s of series) {
      const v = Number(p[s.key] || 0);
      if (v > maxVal) maxVal = v;
    }
  }
  maxVal = maxVal <= 0 ? 1 : maxVal * 1.15;

  const xAt = (i) => (points.length === 1 ? padL + innerW / 2 : padL + (i / (points.length - 1)) * innerW);
  const yAt = (v) => padT + innerH - (Math.max(0, Number(v) || 0) / maxVal) * innerH;

  const makeLinePath = (key) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p[key]).toFixed(1)}`).join(' ');

  const makeAreaPath = (key) => {
    const line = makeLinePath(key);
    const lastX = xAt(points.length - 1).toFixed(1);
    const firstX = xAt(0).toFixed(1);
    const baseY = (padT + innerH).toFixed(1);
    return `${line} L${lastX},${baseY} L${firstX},${baseY} Z`;
  };

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5 text-slate-300">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              <span>{s.label}</span>
            </span>
          ))}
        </div>
        {activePoint && (
          <div dir="ltr" className="font-mono text-[10px] text-amber-200 bg-white/[0.06] border border-white/10 rounded-lg px-2.5 py-0.5 flex flex-wrap gap-3">
            <span>{new Date(activePoint.ts || activePoint.recordedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            {series.map((s) => (
              <span key={s.key} style={{ color: s.color }}>
                {s.label}: {valueFormatter(activePoint[s.key] || 0)}
              </span>
            ))}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`nocGrad-${s.key}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.32" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0.01" />
            </linearGradient>
          ))}
        </defs>

        {gridTicks.map((t) => {
          const y = padT + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(201,214,223,0.12)" strokeWidth="1" />
              <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="9.5" fill="#94A3B8" fontFamily="monospace">
                {valueFormatter(maxVal * t).replace(/\s*(bps|Kbps|Mbps|Gbps|ms|%)$/i, '')}
              </text>
            </g>
          );
        })}

        {series.map((s) => (
          <g key={s.key}>
            <path d={makeAreaPath(s.key)} fill={`url(#nocGrad-${s.key})`} />
            <path d={makeLinePath(s.key)} fill="none" stroke={s.color} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round" />
          </g>
        ))}

        {hoverIdx !== null && (
          <g>
            <line
              x1={xAt(hoverIdx)}
              y1={padT}
              x2={xAt(hoverIdx)}
              y2={padT + innerH}
              stroke="rgba(56,217,255,0.45)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            {series.map((s) => (
              <circle
                key={s.key}
                cx={xAt(hoverIdx)}
                cy={yAt(points[hoverIdx][s.key])}
                r="4"
                fill={s.color}
                stroke="#071019"
                strokeWidth="1.5"
              />
            ))}
          </g>
        )}

        {points.map((p, i) => {
          const bw = innerW / Math.max(1, points.length);
          return (
            <rect
              key={i}
              x={xAt(i) - bw / 2}
              y={padT}
              width={Math.max(6, bw)}
              height={innerH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}

        {[0, Math.floor((points.length - 1) / 2), points.length - 1]
          .filter((v, i, arr) => arr.indexOf(v) === i)
          .map((idx) => (
            <text
              key={idx}
              x={xAt(idx)}
              y={H - 6}
              textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
              fontSize="9.5"
              fill="#64748B"
              fontFamily="monospace"
            >
              {new Date(points[idx].ts || points[idx].recordedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </text>
          ))}
      </svg>
    </div>
  );
}

// Compact circular radial gauge for CPU / RAM / Health
export function NocRingGauge({ value = 0, label, sublabel, color = '#38D9FF', offline = false }) {
  const pct = offline ? 0 : Math.min(100, Math.max(0, Math.round(value)));
  const r = 34;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - pct / 100);

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative w-20 h-20 shrink-0">
        <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90">
          <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(201,214,223,0.14)" strokeWidth="7" />
          <circle
            cx="44"
            cy="44"
            r={r}
            fill="none"
            stroke={offline ? '#475569' : color}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center font-exo font-black text-sm text-white">
          {offline ? '—' : `${pct}%`}
        </div>
      </div>
      <div className="min-w-0">
        <div className="text-xs font-bold text-[#C9D6DF] truncate">{label}</div>
        <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">{sublabel}</div>
      </div>
    </div>
  );
}
