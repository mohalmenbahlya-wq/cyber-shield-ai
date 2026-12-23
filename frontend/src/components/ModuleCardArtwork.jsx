import React from 'react';
import { IRAQ_GOVERNORATES } from '../data/iraqGovernorates';

export const MODULE_IMAGE_MAP = {
  'website-scanner': '/modules/website-scanner.jpg',
  'password-security': '/modules/password-security.jpg',
  'phishing-analyzer': '/modules/phishing-analyzer.jpg',
  'file-hash-analyzer': '/modules/file-hash-analyzer.jpg',
  'log-analyzer': '/modules/log-analyzer.jpg',
  'ip-reputation': '/modules/ip-reputation.jpg',
  'incident-response': '/modules/incident-response.jpg',
  'target-links': '/modules/target-links.jpg'
};

function IraqObsidianMapArt() {
  const beacons = [
    { cx: 349.7, cy: 306.5, color: '#FDE68A', r: 8 }, // Baghdad
    { cx: 472, cy: 525, color: '#BAE6FD', r: 5 },     // Basra
    { cx: 332, cy: 132, color: '#BAE6FD', r: 5 },     // Erbil
    { cx: 268, cy: 138, color: '#E2E8F0', r: 4.5 },   // Mosul
    { cx: 316.9, cy: 459.9, color: '#BAE6FD', r: 4 }  // Najaf
  ];
  return (
    <svg viewBox="0 0 640 400" className="w-full h-full bg-[#070910]" role="img" aria-label="Iraq Threat Map">
      <defs>
        <radialGradient id="iqBg" cx="50%" cy="48%" r="60%">
          <stop offset="0%" stopColor="#172033" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#070910" stopOpacity="1" />
        </radialGradient>
        <linearGradient id="iqMetal" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#64748B" stopOpacity="0.55" />
          <stop offset="50%" stopColor="#1E293B" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.98" />
        </linearGradient>
        <filter id="iqSoftGlow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="7" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect width="640" height="400" fill="url(#iqBg)" />
      {/* Subtle reflective ground ring */}
      <ellipse cx="320" cy="348" rx="170" ry="22" fill="#BAE6FD" opacity="0.06" />
      <ellipse cx="320" cy="200" rx="145" ry="145" fill="none" stroke="#94A3B8" strokeOpacity="0.12" strokeWidth="1" />
      <g transform="translate(160, 26) scale(0.51)">
        {/* Shadow extrusion */}
        <g transform="translate(0, 12)" opacity="0.55">
          {IRAQ_GOVERNORATES.map((g) => (
            <path key={`s-${g.id}`} d={g.d} fill="#020617" />
          ))}
        </g>
        {/* Sculpted smoked-titanium ADM1 governorates */}
        {IRAQ_GOVERNORATES.map((g) => (
          <path
            key={g.id}
            d={g.d}
            fill="url(#iqMetal)"
            stroke="#CBD5E1"
            strokeOpacity="0.45"
            strokeWidth="1.6"
          />
        ))}
        {/* Minimalist telemetry pinpoints */}
        {beacons.map((b, i) => (
          <g key={i} filter="url(#iqSoftGlow)">
            <circle cx={b.cx} cy={b.cy} r={b.r * 2.2} fill={b.color} opacity="0.18" />
            <circle cx={b.cx} cy={b.cy} r={b.r} fill={b.color} />
          </g>
        ))}
      </g>
    </svg>
  );
}

function UsbObsidianArt() {
  return (
    <svg viewBox="0 0 640 400" className="w-full h-full bg-[#070910]" role="img" aria-label="USB Device Inspector">
      <defs>
        <radialGradient id="usbBg" cx="50%" cy="50%" r="58%">
          <stop offset="0%" stopColor="#172033" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#070910" stopOpacity="1" />
        </radialGradient>
        <linearGradient id="tiBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="38%" stopColor="#64748B" />
          <stop offset="75%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="tiPlug" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="50%" stopColor="#475569" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id="scanBeam" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#BAE6FD" stopOpacity="0" />
          <stop offset="50%" stopColor="#BAE6FD" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#usbBg)" />
      {/* Precision smoked-glass inspection halo */}
      <circle cx="320" cy="200" r="126" fill="none" stroke="#94A3B8" strokeOpacity="0.22" strokeWidth="1.5" />
      <circle cx="320" cy="200" r="110" fill="none" stroke="#BAE6FD" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="10 14" />
      {/* Diagonal brushed-titanium USB-C connector */}
      <g transform="translate(320,200) rotate(-32)">
        {/* Cable tail */}
        <rect x="-195" y="-8" width="60" height="16" rx="8" fill="#1E293B" stroke="#475569" strokeWidth="1.2" />
        {/* Strain relief */}
        <rect x="-138" y="-14" width="28" height="28" rx="6" fill="#0F172A" stroke="#64748B" strokeWidth="1.5" />
        {/* Machined titanium housing */}
        <rect x="-112" y="-34" width="166" height="68" rx="14" fill="url(#tiBody)" stroke="#E2E8F0" strokeOpacity="0.4" strokeWidth="1.2" />
        <rect x="-92" y="-16" width="110" height="32" rx="8" fill="#0B1120" opacity="0.55" />
        {/* USB-C metal tip */}
        <rect x="54" y="-20" width="52" height="40" rx="8" fill="url(#tiPlug)" stroke="#F8FAFC" strokeOpacity="0.5" strokeWidth="1" />
        <rect x="64" y="-6" width="32" height="12" rx="3" fill="#0F172A" opacity="0.7" />
        {/* Delicate ice-blue scan line */}
        <rect x="46" y="-82" width="4" height="164" fill="url(#scanBeam)" />
      </g>
    </svg>
  );
}

function OsintObsidianArt() {
  return (
    <svg viewBox="0 0 640 400" className="w-full h-full bg-[#070910]" role="img" aria-label="OSINT Intelligence Engine">
      <defs>
        <radialGradient id="osBg" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#172033" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#070910" stopOpacity="1" />
        </radialGradient>
        <radialGradient id="lensCore" cx="42%" cy="38%" r="55%">
          <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.75" />
          <stop offset="28%" stopColor="#38BDF8" stopOpacity="0.22" />
          <stop offset="65%" stopColor="#0F172A" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#020617" stopOpacity="1" />
        </radialGradient>
        <linearGradient id="ringTi" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.85" />
          <stop offset="50%" stopColor="#475569" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#osBg)" />
      {/* Subtle orbital crosshairs */}
      <line x1="150" y1="200" x2="490" y2="200" stroke="#94A3B8" strokeOpacity="0.14" strokeWidth="1" />
      <line x1="320" y1="45" x2="320" y2="355" stroke="#94A3B8" strokeOpacity="0.14" strokeWidth="1" />
      {/* Outer brushed-titanium lens barrel rings */}
      <circle cx="320" cy="200" r="132" fill="#0B0F1A" stroke="url(#ringTi)" strokeWidth="10" />
      <circle cx="320" cy="200" r="110" fill="none" stroke="#CBD5E1" strokeOpacity="0.25" strokeWidth="1.5" />
      <circle cx="320" cy="200" r="88" fill="#070C17" stroke="url(#ringTi)" strokeWidth="5" />
      {/* Smoked sapphire glass center element */}
      <circle cx="320" cy="200" r="76" fill="url(#lensCore)" />
      <circle cx="320" cy="200" r="46" fill="none" stroke="#BAE6FD" strokeOpacity="0.3" strokeWidth="1.2" />
      <circle cx="320" cy="200" r="20" fill="none" stroke="#F8FAFC" strokeOpacity="0.35" strokeWidth="1" />
      {/* Subtle specular arc */}
      <path d="M 262 162 A 72 72 0 0 1 358 138" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" />
      {/* Delicate champagne pinpoint */}
      <circle cx="394" cy="144" r="4" fill="#FDE68A" />
      <circle cx="394" cy="144" r="11" fill="#FDE68A" opacity="0.2" />
    </svg>
  );
}

export function ModuleCardArtwork({ id, alt, index = 0 }) {
  const src = MODULE_IMAGE_MAP[id];
  const num = String(index + 1).padStart(2, '0');

  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#070910] border-b border-slate-200/40 dark:border-white/[0.06]">
      {src ? (
        <img
          src={src}
          alt={alt}
          width={820}
          height={461}
          loading={index < 6 ? 'eager' : 'lazy'}
          decoding="async"
          className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.045]"
        />
      ) : id === 'iraq-threat-map' ? (
        <div className="w-full h-full transition-transform duration-700 ease-out group-hover:scale-[1.04]">
          <IraqObsidianMapArt />
        </div>
      ) : id === 'usb-inspector' ? (
        <div className="w-full h-full transition-transform duration-700 ease-out group-hover:scale-[1.04]">
          <UsbObsidianArt />
        </div>
      ) : (
        <div className="w-full h-full transition-transform duration-700 ease-out group-hover:scale-[1.04]">
          <OsintObsidianArt />
        </div>
      )}

      {/* Subtle bottom vignette blending cleanly into card surface */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#070910]/65 via-[#070910]/20 to-transparent dark:from-[#0B0E17] dark:via-[#0B0E17]/40"
      />
      <span
        dir="ltr"
        className="absolute top-3 start-3 font-mono text-[10px] tracking-[0.2em] text-white/75 bg-[#070910]/65 backdrop-blur-md px-2.5 py-0.5 rounded-full border border-white/10"
      >
        {num}
      </span>
    </div>
  );
}
