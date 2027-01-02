import React from 'react';

// =========================================================================
// GLOBAL INTELLIGENCE SWARM X — 12 Bespoke 3D Holographic Visual Icons
// Deep Dark Navy + Metallic Gold (#FCD34D/#F59E0B) + Neon Purple (#A855F7) + Electric Blue (#00D2FF)
// =========================================================================

export function SwarmAgentIcon({ type, className = 'w-20 h-20' }) {
  const uid = `sw_${type}`;

  const sharedDefs = (
    <defs>
      <radialGradient id={`${uid}_bg`} cx="50%" cy="42%" r="55%">
        <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.28" />
        <stop offset="55%" stopColor="#7c3aed" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#030614" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={`${uid}_gold`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="45%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#b45309" />
      </linearGradient>
      <linearGradient id={`${uid}_cyan`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#bae6fd" />
        <stop offset="50%" stopColor="#00d2ff" />
        <stop offset="100%" stopColor="#2563eb" />
      </linearGradient>
      <linearGradient id={`${uid}_purple`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#e9d5ff" />
        <stop offset="50%" stopColor="#a855f7" />
        <stop offset="100%" stopColor="#581c87" />
      </linearGradient>
      <radialGradient id={`${uid}_sphere`} cx="35%" cy="30%" r="68%">
        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.65" />
        <stop offset="55%" stopColor="#1e3a8a" stopOpacity="0.85" />
        <stop offset="100%" stopColor="#050816" stopOpacity="0.98" />
      </radialGradient>
    </defs>
  );

  switch (type) {
    // 1. WORLD WATCH — Holographic Earth
    case 'world_watch':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <ellipse cx="60" cy="60" rx="50" ry="18" fill="none" stroke={`url(#${uid}_gold)`} strokeWidth="1.6" strokeDasharray="5 4" transform="rotate(-18 60 60)" opacity="0.8" />
          <circle cx="60" cy="60" r="33" fill={`url(#${uid}_sphere)`} stroke={`url(#${uid}_cyan)`} strokeWidth="2.2" />
          <ellipse cx="60" cy="60" rx="16" ry="33" fill="none" stroke="#7dd3fc" strokeWidth="1" opacity="0.5" />
          <ellipse cx="60" cy="60" rx="28" ry="33" fill="none" stroke="#38bdf8" strokeWidth="0.9" opacity="0.35" />
          <path d="M29 50 H91 M29 70 H91 M27 60 H93" stroke="#7dd3fc" strokeWidth="0.9" opacity="0.45" />
          <path d="M44 45 C49 42, 57 44, 62 49 C67 53, 75 51, 78 57 C74 64, 66 67, 60 63 C55 60, 48 62, 43 56 Z" fill="#00d2ff" opacity="0.55" />
          <circle cx="72" cy="52" r="3.2" fill={`url(#${uid}_gold)`} />
          <circle cx="48" cy="64" r="2.6" fill="#e9d5ff" />
          <circle cx="60" cy="40" r="2.4" fill="#38bdf8" />
        </svg>
      );

    // 2. MIDDLE EAST INTELLIGENCE — Middle East Holographic Map
    case 'middle_east':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <circle cx="60" cy="60" r="42" fill="none" stroke={`url(#${uid}_purple)`} strokeWidth="1.4" strokeDasharray="3 5" opacity="0.7" />
          <circle cx="60" cy="60" r="28" fill="none" stroke="#00d2ff" strokeWidth="0.9" opacity="0.35" />
          {/* Stylized Middle East + Arabian Peninsula holographic landmass */}
          <path
            d="M32 34 L56 30 L76 36 L88 46 L82 58 L72 60 L79 74 L68 88 L50 86 L42 70 L34 56 Z"
            fill={`url(#${uid}_sphere)`}
            stroke={`url(#${uid}_gold)`}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
          <path d="M46 42 L64 46 L72 56 M54 58 L65 74" stroke="#00d2ff" strokeWidth="1.4" opacity="0.85" />
          <circle cx="58" cy="46" r="4" fill={`url(#${uid}_gold)`} />
          <circle cx="72" cy="56" r="3" fill="#00d2ff" />
          <circle cx="46" cy="54" r="2.8" fill="#c084fc" />
          <circle cx="64" cy="74" r="2.8" fill="#38bdf8" />
        </svg>
      );

    // 3. IRAQ INTELLIGENCE — Sculpted Iraq Holographic Map
    case 'iraq_intel':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <polygon points="60,12 102,36 102,84 60,108 18,84 18,36" fill="none" stroke={`url(#${uid}_gold)`} strokeWidth="1.3" opacity="0.45" />
          {/* Iconic Iraq map silhouette */}
          <path
            d="M46 25 L62 24 L74 33 L76 47 L86 64 L82 78 L71 86 L56 89 L42 76 L31 64 L34 49 L41 37 Z"
            fill={`url(#${uid}_sphere)`}
            stroke={`url(#${uid}_gold)`}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Tigris & Euphrates luminous rivers */}
          <path d="M52 28 C55 42, 62 52, 74 79" fill="none" stroke="#00d2ff" strokeWidth="1.7" opacity="0.9" />
          <path d="M40 46 C49 56, 58 66, 74 79" fill="none" stroke="#38bdf8" strokeWidth="1.4" opacity="0.75" />
          {/* Key cities nodes */}
          <circle cx="61" cy="56" r="4.2" fill={`url(#${uid}_gold)`} />
          <circle cx="57" cy="34" r="2.8" fill="#00d2ff" />
          <circle cx="76" cy="78" r="3" fill="#c084fc" />
        </svg>
      );

    // 4. AVIATION MONITOR — Futuristic Aircraft & Radar
    case 'aviation':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <circle cx="60" cy="60" r="40" fill="none" stroke={`url(#${uid}_cyan)`} strokeWidth="1.6" opacity="0.55" />
          <circle cx="60" cy="60" r="25" fill="none" stroke={`url(#${uid}_purple)`} strokeWidth="1.2" strokeDasharray="4 4" opacity="0.7" />
          <path d="M60 60 L92 34 A40 40 0 0 1 99 60 Z" fill="#00d2ff" opacity="0.18" />
          {/* Futuristic delta aircraft */}
          <path
            d="M60 24 L67 52 L92 68 L92 74 L67 66 L65 84 L74 90 L74 94 L60 90 L46 94 L46 90 L55 84 L53 66 L28 74 L28 68 L53 52 Z"
            fill={`url(#${uid}_gold)`}
            stroke="#fef9c3"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="60" cy="48" r="3" fill="#00d2ff" />
        </svg>
      );

    // 5. OFFICIAL SOURCES MONITOR — Official Intelligence Document
    case 'official_sources':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <rect x="30" y="20" width="54" height="72" rx="10" fill={`url(#${uid}_sphere)`} stroke={`url(#${uid}_cyan)`} strokeWidth="2.2" />
          <path d="M40 36 H74 M40 47 H74 M40 58 H64 M40 69 H58" stroke="#bae6fd" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
          {/* Metallic Gold Official Wax/Holographic Seal */}
          <circle cx="78" cy="78" r="18" fill={`url(#${uid}_gold)`} stroke="#fef9c3" strokeWidth="1.8" />
          <path d="M71 78 L76 83 L86 72" fill="none" stroke="#050816" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // 6. SATELLITE OPEN INTELLIGENCE — Advanced Satellite
    case 'satellite':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          {/* Thermal scan cone */}
          <polygon points="56,64 28,104 84,104" fill={`url(#${uid}_gold)`} opacity="0.18" />
          {/* Solar wing arrays */}
          <rect x="16" y="38" width="26" height="16" rx="3" fill={`url(#${uid}_cyan)`} stroke="#e0f2fe" strokeWidth="1.2" transform="rotate(-24 29 46)" />
          <rect x="76" y="54" width="26" height="16" rx="3" fill={`url(#${uid}_cyan)`} stroke="#e0f2fe" strokeWidth="1.2" transform="rotate(-24 89 62)" />
          {/* Satellite gold body */}
          <rect x="48" y="38" width="22" height="28" rx="5" fill={`url(#${uid}_gold)`} stroke="#fef9c3" strokeWidth="1.4" transform="rotate(-24 59 52)" />
          <circle cx="56" cy="72" r="6" fill={`url(#${uid}_purple)`} stroke="#e9d5ff" strokeWidth="1.4" />
          <path d="M44 84 Q56 92 68 84" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" />
          <path d="M36 94 Q56 105 76 94" fill="none" stroke="#00d2ff" strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
        </svg>
      );

    // 7. SOCIAL SIGNAL MONITOR — Digital Communication Network
    case 'social_signal':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <path d="M60 60 L28 36 M60 60 L92 34 M60 60 L26 82 M60 60 L94 84 M28 36 L92 34 M26 82 L94 84" stroke={`url(#${uid}_cyan)`} strokeWidth="1.8" opacity="0.7" />
          <circle cx="60" cy="60" r="14" fill={`url(#${uid}_purple)`} stroke={`url(#${uid}_gold)`} strokeWidth="2.2" />
          <circle cx="28" cy="36" r="8" fill={`url(#${uid}_sphere)`} stroke="#00d2ff" strokeWidth="2" />
          <circle cx="92" cy="34" r="8" fill={`url(#${uid}_sphere)`} stroke={`url(#${uid}_gold)`} strokeWidth="2" />
          <circle cx="26" cy="82" r="8" fill={`url(#${uid}_sphere)`} stroke="#a855f7" strokeWidth="2" />
          <circle cx="94" cy="84" r="8" fill={`url(#${uid}_sphere)`} stroke="#00d2ff" strokeWidth="2" />
          <circle cx="60" cy="60" r="4.5" fill="#fef08a" />
        </svg>
      );

    // 8. THREAT INTELLIGENCE — Cybersecurity Shield
    case 'threat_intel':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <path
            d="M60 16 L96 31 V60 C96 84 79 99 60 107 C41 99 24 84 24 60 V31 Z"
            fill={`url(#${uid}_sphere)`}
            stroke={`url(#${uid}_gold)`}
            strokeWidth="2.6"
          />
          <path
            d="M60 25 L87 37 V59 C87 77 74 90 60 97 C46 90 33 77 33 59 V37 Z"
            fill="none"
            stroke={`url(#${uid}_cyan)`}
            strokeWidth="1.4"
            opacity="0.85"
          />
          <rect x="49" y="56" width="22" height="18" rx="4" fill={`url(#${uid}_gold)`} />
          <path d="M53 56 V49 A7 7 0 0 1 67 49 V56" fill="none" stroke="#fef08a" strokeWidth="2.6" />
          <circle cx="60" cy="65" r="2.8" fill="#050816" />
        </svg>
      );

    // 9. EARLY SIGNAL DETECTOR — Advanced Radar Scanner
    case 'early_signal':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <circle cx="60" cy="60" r="42" fill={`url(#${uid}_sphere)`} stroke={`url(#${uid}_cyan)`} strokeWidth="2.2" />
          <circle cx="60" cy="60" r="29" fill="none" stroke="#38bdf8" strokeWidth="1.1" opacity="0.5" />
          <circle cx="60" cy="60" r="16" fill="none" stroke="#a855f7" strokeWidth="1.1" opacity="0.6" />
          <path d="M60 18 V102 M18 60 H102" stroke="#38bdf8" strokeWidth="0.9" opacity="0.35" />
          <path d="M60 60 L90 31 A42 42 0 0 1 102 60 Z" fill={`url(#${uid}_gold)`} opacity="0.38" />
          <line x1="60" y1="60" x2="90" y2="31" stroke="#fef08a" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="77" cy="46" r="4" fill="#f59e0b" />
          <circle cx="44" cy="72" r="3" fill="#00d2ff" />
          <circle cx="60" cy="60" r="4" fill="#ffffff" />
        </svg>
      );

    // 10. VERIFICATION ENGINE — Verified Evidence & Shield
    case 'verification':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          <circle cx="60" cy="60" r="43" fill="none" stroke={`url(#${uid}_purple)`} strokeWidth="1.6" strokeDasharray="6 4" />
          <path
            d="M60 18 L92 32 V58 C92 79 77 93 60 101 C43 93 28 79 28 58 V32 Z"
            fill={`url(#${uid}_sphere)`}
            stroke={`url(#${uid}_cyan)`}
            strokeWidth="2.4"
          />
          <circle cx="60" cy="58" r="18" fill={`url(#${uid}_gold)`} opacity="0.22" />
          <path d="M46 58 L56 68 L76 47" fill="none" stroke={`url(#${uid}_gold)`} strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // 11. AI CORRELATION ENGINE — Neural Intelligence Network
    case 'ai_correlation':
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          {/* Hexagonal Neural Lattice */}
          <polygon points="60,22 92,41 92,79 60,98 28,79 28,41" fill="none" stroke={`url(#${uid}_purple)`} strokeWidth="1.8" opacity="0.75" />
          <path d="M60 22 L60 98 M28 41 L92 79 M92 41 L28 79" stroke="#00d2ff" strokeWidth="1.4" opacity="0.6" />
          <circle cx="60" cy="60" r="13" fill={`url(#${uid}_gold)`} stroke="#fef9c3" strokeWidth="1.8" />
          {[
            [60, 22, '#00d2ff'],
            [92, 41, '#a855f7'],
            [92, 79, '#00d2ff'],
            [60, 98, '#f59e0b'],
            [28, 79, '#a855f7'],
            [28, 41, '#00d2ff']
          ].map(([cx, cy, col], i) => (
            <circle key={i} cx={cx} cy={cy} r="5.5" fill={col} stroke="#050816" strokeWidth="1.5" />
          ))}
          <circle cx="60" cy="60" r="4.5" fill="#050816" />
        </svg>
      );

    // 12. INTELLIGENCE REPORTER — Holographic Intelligence Report
    default:
      return (
        <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
          {sharedDefs}
          <circle cx="60" cy="60" r="54" fill={`url(#${uid}_bg)`} />
          {/* Emitter Pedestal */}
          <ellipse cx="60" cy="96" rx="28" ry="7" fill={`url(#${uid}_gold)`} opacity="0.85" />
          <polygon points="36,92 84,92 94,30 26,30" fill={`url(#${uid}_cyan)`} opacity="0.14" />
          {/* Floating Hologram Screen */}
          <rect x="28" y="24" width="64" height="50" rx="8" fill={`url(#${uid}_sphere)`} stroke={`url(#${uid}_cyan)`} strokeWidth="2.1" />
          {/* Mini Bar Chart + Lines */}
          <rect x="37" y="52" width="7" height="14" rx="2" fill="#00d2ff" />
          <rect x="47" y="44" width="7" height="22" rx="2" fill="#a855f7" />
          <rect x="57" y="38" width="7" height="28" rx="2" fill={`url(#${uid}_gold)`} />
          <path d="M70 40 H84 M70 48 H84 M70 56 H80" stroke="#bae6fd" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
  }
}

// Sculpted Metallic Gold Iraqi Eagle Emblem for Global Intelligence Swarm X Header
export function IraqiEagleCrest({ className = 'w-11 h-11' }) {
  return (
    <svg viewBox="0 0 80 80" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="eagleGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
      </defs>
      <circle cx="40" cy="40" r="37" fill="#060a1c" stroke="url(#eagleGold)" strokeWidth="2" />
      {/* Symmetric Saladin Eagle Wings */}
      <path d="M12 24 L32 34 L30 48 L16 40 Z" fill="url(#eagleGold)" opacity="0.92" />
      <path d="M68 24 L48 34 L50 48 L64 40 Z" fill="url(#eagleGold)" opacity="0.92" />
      <path d="M16 44 L31 50 L28 58 L19 52 Z" fill="url(#eagleGold)" opacity="0.72" />
      <path d="M64 44 L49 50 L52 58 L61 52 Z" fill="url(#eagleGold)" opacity="0.72" />
      {/* Eagle Head */}
      <path d="M40 13 C45 13 47 18 45 23 L48 25 L43 27 L37 27 L35 21 C35 16 37 13 40 13 Z" fill="url(#eagleGold)" />
      {/* Central Shield */}
      <path d="M32 30 H48 V48 C48 56 40 62 40 62 C40 62 32 56 32 48 Z" fill="#09122b" stroke="url(#eagleGold)" strokeWidth="2" />
      <path d="M35 36 H45 M35 43 H45 M37 50 H43" stroke="#00d2ff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
