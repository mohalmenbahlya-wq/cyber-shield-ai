import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, FlaskConical, Radar, Server, ShieldCheck } from 'lucide-react';
import { apiGet } from '../utils/api';

/**
 * Symmetrical Neon Cyber-Circuit Wing Half (Left side drawn in 1200x500 viewBox;
 * Right side is rendered via exact mathematical mirror transform).
 * Multi-pass crisp neon tube outlines + bold glowing PCB trunk & outer traces + circular terminal nodes.
 */
function NeonCircuitWingHalf({ color, coreColor, glowGradId }) {
  // Sculpted organic eagle wing feather plumes (upper long sweeping primaries + lower arched secondaries)
  const featherContours = [
    // 5 Upper primary sweeping feathers (sharp graceful tips curving up-left)
    'M 425 182 C 335 162, 212 132, 86 98 C 145 144, 248 176, 392 198',
    'M 404 202 C 306 188, 194 166, 76 144 C 142 184, 246 208, 378 218',
    'M 382 222 C 292 214, 192 200, 102 188 C 166 220, 258 236, 368 238',
    'M 366 242 C 284 240, 198 234, 128 228 C 190 254, 272 264, 364 258',
    'M 362 262 C 292 266, 220 268, 160 268 C 218 286, 290 288, 366 276',
    // 5 Lower arched secondary feathers fanning beneath the PCB wing core
    'M 358 278 C 298 292, 236 302, 186 308 C 238 318, 298 312, 362 292',
    'M 364 294 C 314 316, 260 330, 216 340 C 266 344, 320 332, 372 306',
    'M 374 308 C 334 334, 288 352, 250 364 C 296 362, 342 344, 384 318',
    'M 388 320 C 356 346, 322 364, 288 376 C 328 370, 364 352, 396 326',
    'M 402 326 C 378 350, 354 366, 328 376 C 362 366, 388 348, 412 328'
  ];

  // Bold illuminated PCB main trunk lines running horizontally from behind the shield into the wing arch
  const boldPcbTrunks = [
    'M 492 216 L 386 216 L 346 176 L 266 176',
    'M 490 236 L 372 236 L 330 194 L 244 194',
    'M 488 256 L 362 256 L 318 212 L 222 212',
    'M 486 274 L 384 274 L 348 310 L 298 310'
  ];

  // Outer architectural PCB network traces branching cleanly around & under the wing
  const outerPcbTraces = [
    'M 476 178 L 404 178 L 366 140 L 298 140',
    'M 440 144 L 392 144 L 364 116 L 318 116',
    'M 468 308 L 398 308 L 348 358 L 284 358 L 244 398 L 178 398',
    'M 478 332 L 420 332 L 368 384 L 318 384 L 284 418 L 236 418',
    'M 492 356 L 444 356 L 402 398 L 362 398 L 334 426',
    'M 348 358 L 310 358 L 274 322',
    'M 284 358 L 252 358 L 214 396 L 136 396',
    'M 248 290 L 188 290 L 154 324 L 112 324'
  ];

  // Circular PCB terminal nodes (bright core nodes + subtle outer circuit pads)
  const mainNodes = [
    [266, 176, 4.4],
    [244, 194, 4.0],
    [222, 212, 3.8],
    [298, 310, 4.0],
    [298, 140, 3.6],
    [318, 116, 3.2]
  ];

  const outerNodes = [
    [178, 398, 3.4],
    [236, 418, 3.4],
    [334, 426, 3.2],
    [136, 396, 3.4],
    [112, 324, 3.2],
    [274, 322, 3.0],
    [364, 116, 2.6],
    [386, 216, 2.8]
  ];

  return (
    <g>
      {/* Soft ambient translucent feather wash behind contours */}
      <path
        d="M 480 190 C 370 162, 220 128, 86 98 C 98 158, 134 238, 190 306 C 258 366, 344 374, 466 322 Z"
        fill={`url(#${glowGradId})`}
      />

      {/* LAYER 1: Wide Soft Neon Halo for Feather Plumes */}
      <g fill="none" stroke={color} strokeOpacity="0.22" strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round">
        {featherContours.map((d, i) => (
          <path key={`fh-${i}`} d={d} />
        ))}
      </g>

      {/* LAYER 2: Vivid Mid Neon Glow for Feather Plumes */}
      <g fill="none" stroke={color} strokeOpacity="0.68" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round">
        {featherContours.map((d, i) => (
          <path key={`fm-${i}`} d={d} />
        ))}
      </g>

      {/* LAYER 3: Razor-Crisp Bright Core for Feather Plumes */}
      <g fill="none" stroke={coreColor} strokeOpacity="0.92" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
        {featherContours.map((d, i) => (
          <path key={`fc-${i}`} d={d} />
        ))}
      </g>

      {/* Outer Dark-Etched Architectural PCB Traces */}
      <g fill="none" stroke={color} strokeOpacity="0.34" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {outerPcbTraces.map((d, i) => (
          <path key={`op-${i}`} d={d} />
        ))}
      </g>

      {/* Bold Illuminated Main PCB Trunk Lines (Halo + Vivid + Bright Core) */}
      <g fill="none" stroke={color} strokeOpacity="0.26" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
        {boldPcbTrunks.map((d, i) => (
          <path key={`th-${i}`} d={d} />
        ))}
      </g>
      <g fill="none" stroke={color} strokeOpacity="0.88" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        {boldPcbTrunks.map((d, i) => (
          <path key={`tm-${i}`} d={d} />
        ))}
      </g>
      <g fill="none" stroke={coreColor} strokeOpacity="0.95" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round">
        {boldPcbTrunks.map((d, i) => (
          <path key={`tc-${i}`} d={d} />
        ))}
      </g>

      {/* Smooth Animated Energy Pulses Streaming Along PCB Lines */}
      <g fill="none" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path className="circuit-trace-flow" d={boldPcbTrunks[0]} />
        <path className="circuit-trace-flow-slow" d={boldPcbTrunks[2]} />
        <path className="circuit-trace-flow" d={outerPcbTraces[2]} />
      </g>

      {/* Bright Glowing Main Circular PCB Nodes */}
      <g className="circuit-node-pulse">
        {mainNodes.map(([cx, cy, r], i) => (
          <g key={`mn-${i}`}>
            <circle cx={cx} cy={cy} r={r * 2.1} fill={color} fillOpacity="0.26" />
            <circle cx={cx} cy={cy} r={r} fill={coreColor} stroke={color} strokeWidth="1.6" />
          </g>
        ))}
      </g>

      {/* Crisp Outer Circular Terminal Pads */}
      <g>
        {outerNodes.map(([cx, cy, r], i) => (
          <g key={`on-${i}`}>
            <circle cx={cx} cy={cy} r={r} fill="#05070a" stroke={color} strokeOpacity="0.72" strokeWidth="1.5" />
            <circle cx={cx} cy={cy} r={r * 0.36} fill={coreColor} fillOpacity="0.85" />
          </g>
        ))}
      </g>
    </g>
  );
}

export function LiquidChromeHero({ lang = 'ar' }) {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const stageRef = useRef(null);
  const parallaxRef = useRef(null);

  const [latencyMs, setLatencyMs] = useState(null);
  const [apiOnline, setApiOnline] = useState(true);

  useEffect(() => {
    let active = true;
    const t0 = performance.now();
    apiGet('/health')
      .then(() => {
        if (!active) return;
        setLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
        setApiOnline(true);
      })
      .catch(() => {
        if (active) setApiOnline(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handlePointerMove = (e) => {
    const el = stageRef.current;
    const layer = parallaxRef.current;
    if (!el || !layer) return;
    const r = el.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    layer.style.transform = `rotateY(${(nx * 8).toFixed(2)}deg) rotateX(${(-ny * 6).toFixed(2)}deg)`;
  };

  const handlePointerLeave = () => {
    if (parallaxRef.current) {
      parallaxRef.current.style.transform = 'rotateY(0deg) rotateX(0deg)';
    }
  };

  return (
    <section
      ref={stageRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="liquid-monolith-stage relative w-full overflow-hidden bg-[#05070a] text-white border-b border-white/[0.08]"
    >
      {/* Subtle Radial Cyan (#00d2ff) & Neon Orange (#ff5e1a) Ambient Wing Glows on Deep #05070a */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[44%] -translate-y-1/2 left-[6%] w-[48vw] max-w-[560px] h-[360px] rounded-full bg-[radial-gradient(circle,rgba(0,210,255,0.22)_0%,rgba(0,210,255,0.06)_44%,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[44%] -translate-y-1/2 right-[6%] w-[48vw] max-w-[560px] h-[360px] rounded-full bg-[radial-gradient(circle,rgba(255,94,26,0.22)_0%,rgba(255,94,26,0.06)_44%,transparent_72%)]"
      />

      <div className="relative z-10 max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-10 pt-5 pb-6 sm:pt-8 sm:pb-9">
        {/* CENTERPIECE STAGE: Neon Circuit Wings + Metallic 3D Dual-Tone Shield & Crisp Eagle + CYBER SHIELD Below */}
        <div
          dir="ltr"
          className="relative flex flex-col items-center justify-center"
          style={{ perspective: '1200px' }}
        >
          <div
            ref={parallaxRef}
            className="liquid-parallax-layer relative w-full flex flex-col items-center justify-center"
          >
            {/* Visual Emblem Container (Scales Harmoniously on Mobile & Desktop with Zero Clipping) */}
            <div className="relative w-full max-w-[1140px] aspect-[12/5.4] min-h-[215px] sm:min-h-[340px] lg:min-h-[435px] flex items-center justify-center">
              {/* Back Layer: Bold Glowing Symmetrical PCB Circuit Wings (Cyan Left #00d2ff / Orange Right #ff5e1a) */}
              <svg
                viewBox="0 0 1200 500"
                className="pointer-events-none select-none absolute inset-0 w-full h-full"
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="wingCyanAmbient" cx="72%" cy="50%" r="68%">
                    <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.18" />
                    <stop offset="55%" stopColor="#00d2ff" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#00d2ff" stopOpacity="0" />
                  </radialGradient>
                  <radialGradient id="wingOrangeAmbient" cx="72%" cy="50%" r="68%">
                    <stop offset="0%" stopColor="#ff5e1a" stopOpacity="0.18" />
                    <stop offset="55%" stopColor="#ff5e1a" stopOpacity="0.06" />
                    <stop offset="100%" stopColor="#ff5e1a" stopOpacity="0" />
                  </radialGradient>
                </defs>

                <g className="circuit-wings-breathe">
                  {/* Left Wing — Neon Cyan #00d2ff */}
                  <NeonCircuitWingHalf
                    color="#00d2ff"
                    coreColor="#ccf7ff"
                    glowGradId="wingCyanAmbient"
                  />
                  {/* Right Wing — Neon Orange #ff5e1a (Exact Mirror) */}
                  <g transform="translate(1200, 0) scale(-1, 1)">
                    <NeonCircuitWingHalf
                      color="#ff5e1a"
                      coreColor="#ffe1cf"
                      glowGradId="wingOrangeAmbient"
                    />
                  </g>
                </g>
              </svg>

              {/* Center Foreground: 3D Faceted Brushed-Steel Dual-Tone Shield + Crisp Metallic Eagle */}
              <div className="chrome-shield-float relative z-10 w-[180px] h-[180px] sm:w-[310px] sm:h-[310px] lg:w-[410px] lg:h-[410px] flex items-center justify-center shrink-0">
                {/* Restrained Dual-Tone Shield Aura */}
                <div
                  aria-hidden="true"
                  className="shield-aura-breathe absolute inset-4 rounded-full bg-[radial-gradient(circle_at_26%_48%,rgba(0,210,255,0.28),transparent_54%),radial-gradient(circle_at_74%_48%,rgba(255,94,26,0.28),transparent_54%)] blur-xl"
                />

                {/* 3D Faceted Brushed-Steel Heraldic Shield with Sharp Permanent Dual-Tone Outline */}
                <svg
                  viewBox="0 0 420 460"
                  className="relative z-10 w-[82%] h-[88%] overflow-visible drop-shadow-[0_24px_44px_rgba(0,0,0,0.94)]"
                  aria-hidden="true"
                >
                  <defs>
                    {/* Outer Sculpted Metallic Titanium Bevel */}
                    <linearGradient id="shieldOuterBevel" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f1f5f9" />
                      <stop offset="28%" stopColor="#64748b" />
                      <stop offset="52%" stopColor="#1e293b" />
                      <stop offset="78%" stopColor="#475569" />
                      <stop offset="100%" stopColor="#cbd5e1" />
                    </linearGradient>

                    {/* Left Half Facet — Brighter Brushed Steel (Catches Cyan & Specular Light) */}
                    <linearGradient id="shieldLeftFacet" x1="15%" y1="0%" x2="100%" y2="95%">
                      <stop offset="0%" stopColor="#8fa0b5" />
                      <stop offset="28%" stopColor="#4b5a6e" />
                      <stop offset="68%" stopColor="#1c2432" />
                      <stop offset="100%" stopColor="#111722" />
                    </linearGradient>

                    {/* Right Half Facet — Deeper Brushed Gunmetal (Creates 3D Vertical Center Ridge) */}
                    <linearGradient id="shieldRightFacet" x1="0%" y1="0%" x2="90%" y2="100%">
                      <stop offset="0%" stopColor="#3c4654" />
                      <stop offset="35%" stopColor="#1e2531" />
                      <stop offset="72%" stopColor="#10151e" />
                      <stop offset="100%" stopColor="#1b1412" />
                    </linearGradient>

                    {/* Subtle Brushed Metallic Vertical Texture Lines */}
                    <pattern id="brushedMetalLines" width="6" height="460" patternUnits="userSpaceOnUse">
                      <line x1="1" y1="0" x2="1" y2="460" stroke="#ffffff" strokeOpacity="0.035" strokeWidth="1" />
                      <line x1="4" y1="0" x2="4" y2="460" stroke="#000000" strokeOpacity="0.08" strokeWidth="1" />
                    </pattern>

                    <clipPath id="shieldInnerClip">
                      <path d="M210 26 L362 80 V218 C362 320 296 394 210 432 C124 394 58 320 58 218 V80 Z" />
                    </clipPath>
                  </defs>

                  {/* Outer Sculpted Titanium Rim */}
                  <path
                    d="M210 12 L378 72 V220 C378 330 304 408 210 448 C116 408 42 330 42 220 V72 Z"
                    fill="url(#shieldOuterBevel)"
                    stroke="rgba(255,255,255,0.34)"
                    strokeWidth="1.5"
                  />

                  {/* Recessed Inner Frame Channel */}
                  <path
                    d="M210 22 L366 78 V218 C366 322 298 398 210 436 C122 398 54 322 54 218 V78 Z"
                    fill="#080b10"
                  />

                  {/* 3D Faceted Brushed-Steel Shield Core (Left & Right Halves Meeting at Crisp Central Ridge) */}
                  <g clipPath="url(#shieldInnerClip)">
                    <path
                      d="M210 26 L58 80 V218 C58 320 124 394 210 432 Z"
                      fill="url(#shieldLeftFacet)"
                    />
                    <path
                      d="M210 26 L362 80 V218 C362 320 296 394 210 432 Z"
                      fill="url(#shieldRightFacet)"
                    />
                    {/* Fine Brushed-Steel Vertical Grain */}
                    <rect x="54" y="22" width="312" height="416" fill="url(#brushedMetalLines)" />
                    {/* Sharp 3D Center Ridge Highlight */}
                    <line x1="210" y1="26" x2="210" y2="432" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
                    {/* Subtle Specular Diagonal Chrome Glint */}
                    <rect
                      x="0"
                      y="0"
                      width="105"
                      height="460"
                      fill="rgba(255,255,255,0.16)"
                      className="shield-sheen-bar"
                    />
                  </g>

                  {/* SHARP PERMANENT DUAL-TONE GLOWING OUTLINE: Left Half Cyan (#00d2ff) */}
                  <path
                    d="M210 26 L58 80 V218 C58 320 124 394 210 432"
                    fill="none"
                    stroke="#00d2ff"
                    strokeOpacity="0.28"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M210 26 L58 80 V218 C58 320 124 394 210 432"
                    fill="none"
                    stroke="#00d2ff"
                    strokeOpacity="0.95"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M210 26 L58 80 V218 C58 320 124 394 210 432"
                    fill="none"
                    stroke="#e0faff"
                    strokeOpacity="0.95"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* SHARP PERMANENT DUAL-TONE GLOWING OUTLINE: Right Half Neon Orange (#ff5e1a) */}
                  <path
                    d="M210 26 L362 80 V218 C362 320 296 394 210 432"
                    fill="none"
                    stroke="#ff5e1a"
                    strokeOpacity="0.28"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M210 26 L362 80 V218 C362 320 296 394 210 432"
                    fill="none"
                    stroke="#ff5e1a"
                    strokeOpacity="0.95"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M210 26 L362 80 V218 C362 320 296 394 210 432"
                    fill="none"
                    stroke="#ffe6d6"
                    strokeOpacity="0.95"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                {/* Front Independent 3D Layer: Crisp Metallic Liquid-Titanium Eagle (Zero Excessive Eye Fog!) */}
                <div className="eagle-living-flight absolute inset-[-8%] z-20 flex items-center justify-center pointer-events-none">
                  <img
                    src="/hero/cyber-eagle-3.png"
                    alt="CYBER SHIELD AI Metallic Cyber Eagle"
                    width={640}
                    height={640}
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-contain drop-shadow-[0_22px_30px_rgba(0,0,0,0.92)]"
                  />
                </div>
              </div>
            </div>

            {/* Clean Bold Metallic "CYBER SHIELD" Typography Below Shield (Zero Overlap) */}
            <div className="relative z-20 mt-3 sm:mt-4 px-2 text-center">
              <h1 className="select-none font-display font-black uppercase tracking-[0.1em] sm:tracking-[0.13em] leading-none bg-gradient-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-transparent drop-shadow-[0_8px_24px_rgba(0,0,0,0.9)] text-[clamp(1.8rem,5.2vw,4.35rem)]">
                CYBER SHIELD
              </h1>
            </div>
          </div>
        </div>

        {/* Clean Responsive Executive Launch Strip Underneath (Generous Spacing on Mobile & Desktop) */}
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="mt-6 sm:mt-8 pt-5 sm:pt-6 border-t border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3 text-center lg:text-start">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/10 text-xs font-mono">
              <span className={`w-2 h-2 rounded-full ${apiOnline ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_#34D399]' : 'bg-rose-400'}`} />
              <span className={apiOnline ? 'text-emerald-300' : 'text-rose-300'}>
                {apiOnline
                  ? isAr
                    ? `الخادم متصل${latencyMs ? ` • ${latencyMs}ms` : ''}`
                    : `Server Online${latencyMs ? ` • ${latencyMs}ms` : ''}`
                  : isAr
                    ? 'الخادم غير متصل'
                    : 'Server Offline'}
              </span>
            </span>

            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-300/90">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00d2ff] shrink-0" />
              <span>
                {isAr
                  ? 'جامعة المستقبل • كلية الهندسة • هندسة تقنيات الأمن السيبراني'
                  : 'Al-Mustaqbal University • College of Engineering • Cybersecurity'}
              </span>
            </span>
          </div>

          {/* Direct Action Capsules */}
          <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2">
            <Link
              to="/app"
              className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full bg-white text-[#05070a] font-bold text-xs sm:text-sm shadow-[0_0_24px_rgba(255,255,255,0.2)] hover:bg-cyan-100 transition-all"
            >
              <span>{isAr ? 'دخول المنظومة' : 'Enter Platform'}</span>
              <ArrowIcon className="w-4 h-4" />
            </Link>

            <Link
              to="/app/isp-command-center"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#ff5e1a]/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <Server className="w-3.5 h-3.5 text-[#ff5e1a]" />
              <span>{isAr ? 'قيادة MikroTik' : 'MikroTik NOC'}</span>
            </Link>

            <Link
              to="/app/cyber-shield-lab"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#00d2ff]/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#00d2ff]" />
              <span>{isAr ? 'المختبر المستقل' : 'Security Lab'}</span>
            </Link>

            <Link
              to="/app/osint-engine"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#00d2ff]/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <Radar className="w-3.5 h-3.5 text-emerald-300" />
              <span>OSINT</span>
            </Link>

            <Link
              to="/app/ai-analyst"
              className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-purple-400/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <Bot className="w-3.5 h-3.5 text-purple-300" />
              <span>{isAr ? 'المساعد AI' : 'AI Assistant'}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
