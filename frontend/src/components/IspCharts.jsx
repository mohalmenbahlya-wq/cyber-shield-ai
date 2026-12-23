import React, { useState } from 'react';

export function formatBps(bps = 0) {
  const n = Math.max(0, Number(bps) || 0);
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)} Gbps`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)} Mbps`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)} Kbps`;
  return `${Math.round(n)} bps`;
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

// Clean, zero-dependency interactive multi-series area SVG chart
export function NocAreaChart({
  points = [],
  series = [], // [{ key, label, color }]
  height = 210,
  valueFormatter = (v) => String(Math.round(v)),
  emptyText = 'No telemetry samples recorded yet.'
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!Array.isArray(points) || points.length === 0) {
    return (
      <div
        className="w-full rounded-2xl border border-dashed border-white/10 bg-[#070910]/60 flex items-center justify-center text-xs text-slate-400 px-4 text-center"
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

        {/* Horizontal gridlines + Y labels */}
        {gridTicks.map((t) => {
          const y = padT + innerH * (1 - t);
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(148,163,184,0.14)" strokeWidth="1" />
              <text x={padL - 8} y={y + 3} textAnchor="end" fontSize="9.5" fill="#94A3B8" fontFamily="monospace">
                {valueFormatter(maxVal * t).replace(/\s*(bps|Kbps|Mbps|Gbps)$/i, '')}
              </text>
            </g>
          );
        })}

        {/* Areas & Lines */}
        {series.map((s) => (
          <g key={s.key}>
            <path d={makeAreaPath(s.key)} fill={`url(#nocGrad-${s.key})`} />
            <path d={makeLinePath(s.key)} fill="none" stroke={s.color} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round" />
          </g>
        ))}

        {/* Hover crosshair */}
        {hoverIdx !== null && (
          <g>
            <line
              x1={xAt(hoverIdx)}
              y1={padT}
              x2={xAt(hoverIdx)}
              y2={padT + innerH}
              stroke="rgba(253,230,138,0.45)"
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
                stroke="#070910"
                strokeWidth="1.5"
              />
            ))}
          </g>
        )}

        {/* Invisible hover columns */}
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

        {/* First / Mid / Last timestamps */}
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
export function NocRingGauge({ value = 0, label, sublabel, color = '#38BDF8', offline = false }) {
  const pct = offline ? 0 : Math.min(100, Math.max(0, Math.round(value)));
  const r = 34;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - pct / 100);

  return (
    <div className="flex items-center gap-3.5">
      <div className="relative w-20 h-20 shrink-0">
        <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90">
          <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(148,163,184,0.16)" strokeWidth="7" />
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
        <div className="absolute inset-0 flex items-center justify-center font-mono font-black text-sm text-white">
          {offline ? '—' : `${pct}%`}
        </div>
      </div>
      <div className="min-w-0">
        <div className="text-xs font-bold text-slate-200 truncate">{label}</div>
        <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">{sublabel}</div>
      </div>
    </div>
  );
}
