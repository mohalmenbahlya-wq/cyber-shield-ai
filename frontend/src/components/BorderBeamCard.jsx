import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

/**
 * Curated Neon Border Beam Palettes
 * Modeled after high-precision OLED LED perimeter tracers (emerald, cyan, amber, etc.)
 * with distinct dark-mode glow + crisp light-mode jewel accents.
 */
export const BEAM_THEMES = {
  emerald: {
    color: '#22c55e',
    peak: '#bbf7d0',
    tail: 'rgba(34, 197, 94, 0.22)',
    glow: 'rgba(52, 211, 153, 0.72)',
    glowSoft: 'rgba(16, 185, 129, 0.26)',
    borderDark: 'rgba(34, 197, 94, 0.24)',
    borderLight: 'rgba(16, 185, 129, 0.30)',
    tint: 'rgba(16, 185, 129, 0.085)',
    spot: 'rgba(52, 211, 153, 0.11)',
    hoverShadow: 'rgba(16, 185, 129, 0.32)'
  },
  cyan: {
    color: '#06b6d4',
    peak: '#cffafe',
    tail: 'rgba(6, 182, 212, 0.24)',
    glow: 'rgba(56, 189, 248, 0.76)',
    glowSoft: 'rgba(6, 182, 212, 0.28)',
    borderDark: 'rgba(56, 189, 248, 0.26)',
    borderLight: 'rgba(8, 145, 178, 0.30)',
    tint: 'rgba(6, 182, 212, 0.09)',
    spot: 'rgba(56, 189, 248, 0.12)',
    hoverShadow: 'rgba(56, 189, 248, 0.34)'
  },
  amber: {
    color: '#f59e0b',
    peak: '#fef3c7',
    tail: 'rgba(245, 158, 11, 0.24)',
    glow: 'rgba(251, 191, 36, 0.74)',
    glowSoft: 'rgba(245, 158, 11, 0.26)',
    borderDark: 'rgba(245, 158, 11, 0.25)',
    borderLight: 'rgba(217, 119, 6, 0.30)',
    tint: 'rgba(245, 158, 11, 0.085)',
    spot: 'rgba(251, 191, 36, 0.11)',
    hoverShadow: 'rgba(245, 158, 11, 0.32)'
  },
  violet: {
    color: '#8b5cf6',
    peak: '#ede9fe',
    tail: 'rgba(139, 92, 246, 0.24)',
    glow: 'rgba(167, 139, 250, 0.74)',
    glowSoft: 'rgba(139, 92, 246, 0.28)',
    borderDark: 'rgba(139, 92, 246, 0.26)',
    borderLight: 'rgba(124, 58, 237, 0.28)',
    tint: 'rgba(139, 92, 246, 0.09)',
    spot: 'rgba(167, 139, 250, 0.12)',
    hoverShadow: 'rgba(139, 92, 246, 0.34)'
  },
  blue: {
    color: '#3b82f6',
    peak: '#dbeafe',
    tail: 'rgba(59, 130, 246, 0.24)',
    glow: 'rgba(96, 165, 250, 0.76)',
    glowSoft: 'rgba(59, 130, 246, 0.26)',
    borderDark: 'rgba(59, 130, 246, 0.26)',
    borderLight: 'rgba(37, 99, 235, 0.28)',
    tint: 'rgba(59, 130, 246, 0.085)',
    spot: 'rgba(96, 165, 250, 0.12)',
    hoverShadow: 'rgba(59, 130, 246, 0.34)'
  },
  teal: {
    color: '#14b8a6',
    peak: '#ccfbf1',
    tail: 'rgba(20, 184, 166, 0.24)',
    glow: 'rgba(45, 212, 191, 0.74)',
    glowSoft: 'rgba(20, 184, 166, 0.26)',
    borderDark: 'rgba(20, 184, 166, 0.25)',
    borderLight: 'rgba(13, 148, 136, 0.28)',
    tint: 'rgba(20, 184, 166, 0.085)',
    spot: 'rgba(45, 212, 191, 0.11)',
    hoverShadow: 'rgba(20, 184, 166, 0.32)'
  },
  rose: {
    color: '#f43f5e',
    peak: '#ffe4e6',
    tail: 'rgba(244, 63, 94, 0.24)',
    glow: 'rgba(251, 113, 133, 0.74)',
    glowSoft: 'rgba(244, 63, 94, 0.26)',
    borderDark: 'rgba(244, 63, 94, 0.25)',
    borderLight: 'rgba(225, 29, 72, 0.28)',
    tint: 'rgba(244, 63, 94, 0.085)',
    spot: 'rgba(251, 113, 133, 0.11)',
    hoverShadow: 'rgba(244, 63, 94, 0.32)'
  },
  fuchsia: {
    color: '#d946ef',
    peak: '#fae8ff',
    tail: 'rgba(217, 70, 239, 0.24)',
    glow: 'rgba(232, 121, 249, 0.74)',
    glowSoft: 'rgba(217, 70, 239, 0.26)',
    borderDark: 'rgba(217, 70, 239, 0.25)',
    borderLight: 'rgba(192, 38, 211, 0.28)',
    tint: 'rgba(217, 70, 239, 0.085)',
    spot: 'rgba(232, 121, 249, 0.11)',
    hoverShadow: 'rgba(217, 70, 239, 0.32)'
  },
  orange: {
    color: '#f97316',
    peak: '#ffedd5',
    tail: 'rgba(249, 115, 22, 0.24)',
    glow: 'rgba(251, 146, 60, 0.74)',
    glowSoft: 'rgba(249, 115, 22, 0.26)',
    borderDark: 'rgba(249, 115, 22, 0.25)',
    borderLight: 'rgba(234, 88, 12, 0.28)',
    tint: 'rgba(249, 115, 22, 0.085)',
    spot: 'rgba(251, 146, 60, 0.11)',
    hoverShadow: 'rgba(249, 115, 22, 0.32)'
  },
  indigo: {
    color: '#6366f1',
    peak: '#e0e7ff',
    tail: 'rgba(99, 102, 241, 0.24)',
    glow: 'rgba(129, 140, 248, 0.76)',
    glowSoft: 'rgba(99, 102, 241, 0.26)',
    borderDark: 'rgba(99, 102, 241, 0.26)',
    borderLight: 'rgba(79, 70, 229, 0.28)',
    tint: 'rgba(99, 102, 241, 0.09)',
    spot: 'rgba(129, 140, 248, 0.12)',
    hoverShadow: 'rgba(99, 102, 241, 0.34)'
  },
  gold: {
    color: '#eab308',
    peak: '#fef9c3',
    tail: 'rgba(234, 179, 8, 0.24)',
    glow: 'rgba(250, 204, 21, 0.76)',
    glowSoft: 'rgba(234, 179, 8, 0.26)',
    borderDark: 'rgba(234, 179, 8, 0.26)',
    borderLight: 'rgba(202, 138, 4, 0.30)',
    tint: 'rgba(234, 179, 8, 0.085)',
    spot: 'rgba(250, 204, 21, 0.11)',
    hoverShadow: 'rgba(234, 179, 8, 0.32)'
  }
};

const PALETTE_CYCLE = [
  'emerald',
  'cyan',
  'amber',
  'violet',
  'blue',
  'rose',
  'teal',
  'orange',
  'indigo',
  'fuchsia'
];

export const MODULE_BEAM_MAP = {
  // Main Platform Modules
  'website-scanner': 'cyan',
  'password-security': 'emerald',
  'phishing-analyzer': 'amber',
  'file-hash-analyzer': 'violet',
  'log-analyzer': 'blue',
  'ip-reputation': 'teal',
  'incident-response': 'rose',
  'target-links': 'fuchsia',
  'usb-inspector': 'orange',
  'iraq-threat-map': 'emerald',
  'osint-engine': 'indigo',
  'isp-command-center': 'cyan',
  'ai-analyst': 'violet',

  // Cyber Shield Lab Independent Tools
  'keystroke-dna': 'cyan',
  'stego-vault': 'violet',
  'sonic-key': 'emerald',
  'voice-deepfake': 'rose',
  'metadata-cleaner': 'amber',
  'safe-qr': 'blue'
};

export function resolveBeamTheme(accent, moduleId, index = 0) {
  if (accent && BEAM_THEMES[accent]) return BEAM_THEMES[accent];
  if (moduleId && MODULE_BEAM_MAP[moduleId]) {
    return BEAM_THEMES[MODULE_BEAM_MAP[moduleId]];
  }
  const key = PALETTE_CYCLE[Math.abs(Number(index) || 0) % PALETTE_CYCLE.length];
  return BEAM_THEMES[key];
}

// Single shared IntersectionObserver so offscreen cards pause animations automatically (60fps mobile scrolling)
let sharedObserver = null;
const observedCallbacks = new WeakMap();

function getSharedObserver() {
  if (sharedObserver || typeof window === 'undefined' || !('IntersectionObserver' in window)) {
    return sharedObserver;
  }
  sharedObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const cb = observedCallbacks.get(entry.target);
        if (cb) cb(entry.isIntersecting);
      }
    },
    { rootMargin: '100px 0px 100px 0px', threshold: 0.01 }
  );
  return sharedObserver;
}

function updateSpotlightCoords(e) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
}

/**
 * BorderBeamCard — GPU-Accelerated Continuous Neon Comet Perimeter Tracer
 * - Uniform speed along straight sides and rounded corners (CSS Motion Path inset())
 * - Crisp 1.75px masked luminous comet tail + synchronized incandescent LED halo orb
 * - Optional dual opposing beams for flagship/hero cards
 * - Zero filter:blur() overhead + automatic offscreen pause via shared IntersectionObserver
 */
export function BorderBeamCard({
  to,
  as,
  accent,
  secondaryAccent,
  moduleId,
  index = 0,
  duration = 9,
  delay,
  radius = 'md', // 'md' (16px / rounded-2xl) | 'lg' (24px / rounded-3xl)
  beamLength = 280,
  dual = false,
  interactive = true,
  className = '',
  surfaceClassName = '',
  dir,
  children,
  ...rest
}) {
  const hostRef = useRef(null);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = hostRef.current;
    const obs = getSharedObserver();
    if (!el || !obs) return undefined;
    observedCallbacks.set(el, setInView);
    obs.observe(el);
    return () => {
      obs.unobserve(el);
      observedCallbacks.delete(el);
    };
  }, []);

  const primary = resolveBeamTheme(accent, moduleId, index);
  const secondary = secondaryAccent && BEAM_THEMES[secondaryAccent]
    ? BEAM_THEMES[secondaryAccent]
    : BEAM_THEMES.gold;

  const computedDelay =
    typeof delay === 'number'
      ? `${delay}s`
      : `${-((index * 2.35) % duration).toFixed(2)}s`;

  const secondDelay = `${-((index * 2.35 + duration / 2) % duration).toFixed(2)}s`;
  const radiusPx = radius === 'lg' ? '24px' : '16px';

  const cssVars = {
    '--beam-radius': radiusPx,
    '--beam-duration': `${duration}s`,
    '--beam-delay': computedDelay,
    '--beam-delay-2': secondDelay,
    '--beam-len': `${beamLength}px`,
    '--beam-color': primary.color,
    '--beam-peak': primary.peak,
    '--beam-tail': primary.tail,
    '--beam-glow': primary.glow,
    '--beam-glow-soft': primary.glowSoft,
    '--beam-border-dark': primary.borderDark,
    '--beam-border-light': primary.borderLight,
    '--beam-tint': primary.tint,
    '--beam-spot': primary.spot,
    '--beam-hover-shadow': primary.hoverShadow,
    ...(dual
      ? {
          '--beam2-color': secondary.color,
          '--beam2-peak': secondary.peak,
          '--beam2-tail': secondary.tail,
          '--beam2-glow': secondary.glow,
          '--beam2-glow-soft': secondary.glowSoft
        }
      : {})
  };

  const Component = to ? Link : as || 'div';
  const interactiveCls = interactive ? 'beam-card-interactive group' : '';
  const radiusCls = radius === 'lg' ? 'beam-card-lg' : '';

  return (
    <Component
      ref={hostRef}
      to={to}
      dir={dir}
      onMouseMove={interactive ? updateSpotlightCoords : undefined}
      data-beam-active={inView ? 'true' : 'false'}
      style={cssVars}
      className={`beam-card ${radiusCls} ${interactiveCls} ${className}`}
      {...rest}
    >
      {/* Layer 1: Precision 1.75px Masked Border Ring Comet */}
      <div aria-hidden="true" dir="ltr" className="beam-ring-track">
        <span className="beam-comet" />
        {dual && <span className="beam-comet beam-comet-2" />}
      </div>

      {/* Layer 2: Synchronized Soft LED Pinpoint + Ambient Halo Bloom (Zero blur() cost!) */}
      <div aria-hidden="true" dir="ltr" className="beam-bloom-track">
        <span className="beam-bloom-orb" />
        {dual && <span className="beam-bloom-orb beam-bloom-orb-2" />}
      </div>

      {/* Layer 3: Clipped Card Surface + Subtle Ambient Corner Wash + Hover Cursor Spotlight */}
      <div className={`beam-card-surface ${surfaceClassName}`}>
        {children}
      </div>
    </Component>
  );
}
