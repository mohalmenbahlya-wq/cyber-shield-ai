import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, FlaskConical, Radar, Server, ShieldCheck } from 'lucide-react';
import { apiGet } from '../utils/api';

function CyberCircuitWingHalf({ strokeGradId, fillGradId, pulseColor, nodeColor }) {
  return (
    <g>
      {/* Layered Sculpted Energy Feathers (7 Sweeping Pinions) */}
      <g fill={`url(#${fillGradId})`} stroke={`url(#${strokeGradId})`} strokeLinecap="round" strokeLinejoin="round">
        <path
          d="M 520 170 C 402 148, 238 106, 78 52 C 166 122, 300 162, 496 190 Z"
          strokeWidth="2.1"
        />
        <path
          d="M 506 194 C 388 180, 242 150, 98 112 C 190 168, 322 198, 488 214 Z"
          strokeWidth="1.9"
        />
        <path
          d="M 496 218 C 384 212, 254 196, 128 172 C 218 214, 338 234, 480 238 Z"
          strokeWidth="1.8"
        />
        <path
          d="M 488 242 C 392 246, 276 240, 166 232 C 254 260, 356 268, 478 262 Z"
          strokeWidth="1.7"
        />
        <path
          d="M 486 266 C 402 276, 302 282, 206 286 C 288 302, 378 300, 480 284 Z"
          strokeWidth="1.6"
        />
        <path
          d="M 490 290 C 418 306, 336 320, 256 334 C 328 338, 404 328, 486 308 Z"
          strokeWidth="1.5"
        />
        <path
          d="M 498 314 C 440 334, 374 352, 310 370 C 372 366, 434 350, 500 328 Z"
          strokeWidth="1.4"
        />
      </g>

      {/* Inner Feather Energy Spine Accents */}
      <g fill="none" stroke={pulseColor} strokeOpacity="0.45" strokeWidth="1.1" strokeLinecap="round">
        <path d="M 500 180 Q 320 144, 120 74" />
        <path d="M 488 206 Q 326 180, 146 132" />
        <path d="M 482 230 Q 336 218, 174 190" />
        <path d="M 480 256 Q 348 258, 212 248" />
        <path d="M 484 282 Q 368 292, 252 296" />
      </g>

      {/* Precision Architectural PCB Circuit Traces */}
      <g fill="none" stroke={`url(#${strokeGradId})`} strokeOpacity="0.48" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 496 150 L 418 150 L 386 118 L 288 118 L 256 86 L 176 86" />
        <path d="M 476 196 L 358 196 L 326 164 L 210 164" />
        <path d="M 470 242 L 314 242 L 284 214 L 138 214" />
        <path d="M 476 288 L 368 288 L 334 322 L 198 322" />
        <path d="M 494 326 L 418 326 L 380 364 L 266 364 L 242 388 L 154 388" />
        <path d="M 516 352 L 456 352 L 424 384 L 324 384" />
      </g>

      {/* Animated High-Speed Data Pulses Traveling Outward Along Circuit Traces */}
      <g fill="none" stroke={pulseColor} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path className="circuit-trace-flow" d="M 496 150 L 418 150 L 386 118 L 288 118 L 256 86 L 176 86" />
        <path className="circuit-trace-flow-slow" d="M 470 242 L 314 242 L 284 214 L 138 214" />
        <path className="circuit-trace-flow" d="M 494 326 L 418 326 L 380 364 L 266 364 L 242 388 L 154 388" />
      </g>

      {/* Luminous Terminal Circuit Nodes */}
      <g className="circuit-node-pulse" fill={nodeColor} stroke={pulseColor} strokeWidth="1.5">
        <circle cx="176" cy="86" r="3.4" />
        <circle cx="210" cy="164" r="3.2" />
        <circle cx="138" cy="214" r="3.8" />
        <circle cx="198" cy="322" r="3.2" />
        <circle cx="154" cy="388" r="3.6" />
        <circle cx="324" cy="384" r="3" />
        <circle cx="78" cy="52" r="2.8" />
        <circle cx="98" cy="112" r="2.6" />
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
    layer.style.transform = `rotateY(${(nx * 9).toFixed(2)}deg) rotateX(${(-ny * 7).toFixed(2)}deg)`;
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
      className="liquid-monolith-stage relative w-full overflow-hidden bg-[#060608] text-white border-b border-white/[0.08]"
    >
      {/* Precision Micro-Dot Matrix & Balanced Twin Volumetric Wing Glows */}
      <div aria-hidden="true" className="liquid-dot-matrix pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-[8%] w-[460px] h-[340px] rounded-full bg-[radial-gradient(circle,rgba(0,229,255,0.18)_0%,transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 -translate-y-1/2 end-[8%] w-[460px] h-[340px] rounded-full bg-[radial-gradient(circle,rgba(255,87,34,0.18)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 pt-8 pb-8 sm:pt-10 sm:pb-10">
        {/* CENTERPIECE STAGE: Symmetrical Glowing Cyber Circuit Wings + Living 3D Shield & Eagle + Clean CYBER SHIELD Underneath */}
        <div
          dir="ltr"
          className="relative flex flex-col items-center justify-center"
          style={{ perspective: '1200px' }}
        >
          <div
            ref={parallaxRef}
            className="liquid-parallax-layer relative w-full flex flex-col items-center justify-center"
          >
            {/* Visual Emblem Row: Circuit Wings Backdrop + Centered 3D Shield & Eagle */}
            <div className="relative w-full max-w-[1160px] min-h-[290px] sm:min-h-[390px] lg:min-h-[445px] flex items-center justify-center">
              {/* Back Layer: Symmetrical Illuminated Cyber Circuit Wings (Ice-Cyan Left / Molten-Orange Right) */}
              <svg
                viewBox="0 0 1200 460"
                className="pointer-events-none select-none absolute inset-0 w-full h-full object-contain overflow-visible"
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="wingCyanStroke" x1="100%" y1="50%" x2="0%" y2="30%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
                    <stop offset="35%" stopColor="#00E5FF" stopOpacity="0.92" />
                    <stop offset="100%" stopColor="#0284C7" stopOpacity="0.25" />
                  </linearGradient>
                  <linearGradient id="wingCyanFill" x1="100%" y1="50%" x2="0%" y2="50%">
                    <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.22" />
                    <stop offset="55%" stopColor="#0EA5E9" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#0284C7" stopOpacity="0.01" />
                  </linearGradient>
                  <linearGradient id="wingLavaStroke" x1="100%" y1="50%" x2="0%" y2="30%">
                    <stop offset="0%" stopColor="#FFF7ED" stopOpacity="0.95" />
                    <stop offset="35%" stopColor="#FF5722" stopOpacity="0.92" />
                    <stop offset="100%" stopColor="#EA580C" stopOpacity="0.25" />
                  </linearGradient>
                  <linearGradient id="wingLavaFill" x1="100%" y1="50%" x2="0%" y2="50%">
                    <stop offset="0%" stopColor="#FF5722" stopOpacity="0.22" />
                    <stop offset="55%" stopColor="#F97316" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#EA580C" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                <g className="circuit-wings-breathe">
                  {/* Left Wing — Ice Cyan */}
                  <CyberCircuitWingHalf
                    strokeGradId="wingCyanStroke"
                    fillGradId="wingCyanFill"
                    pulseColor="#38E8FF"
                    nodeColor="#E0F7FF"
                  />
                  {/* Right Wing — Molten Titanium Orange (Exact Mathematical Mirror) */}
                  <g transform="translate(1200, 0) scale(-1, 1)">
                    <CyberCircuitWingHalf
                      strokeGradId="wingLavaStroke"
                      fillGradId="wingLavaFill"
                      pulseColor="#FF7043"
                      nodeColor="#FFF3E0"
                    />
                  </g>
                </g>
              </svg>

              {/* Center Foreground: Sculpted Living 3D Cyber Shield + Swooping Liquid-Titanium Eagle #3 */}
              <div className="chrome-shield-float relative z-10 w-[250px] h-[250px] sm:w-[355px] sm:h-[355px] lg:w-[430px] lg:h-[430px] flex items-center justify-center shrink-0">
                {/* Living Breathing Volumetric Ice-Cyan & Molten-Lava Aura */}
                <div
                  aria-hidden="true"
                  className="shield-aura-breathe absolute inset-4 rounded-full bg-[radial-gradient(circle_at_28%_48%,rgba(0,229,255,0.34),transparent_56%),radial-gradient(circle_at_72%_48%,rgba(255,61,0,0.34),transparent_56%)] blur-2xl"
                />

                {/* Sculpted Brushed-Titanium Heraldic Cyber Shield + Dual Animated Laser Perimeter */}
                <svg
                  viewBox="0 0 420 460"
                  className="relative z-10 w-[84%] h-[88%] overflow-visible drop-shadow-[0_26px_48px_rgba(0,0,0,0.94)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="cyberShieldMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#E2E8F0" />
                      <stop offset="22%" stopColor="#475569" />
                      <stop offset="50%" stopColor="#0F172A" />
                      <stop offset="78%" stopColor="#64748B" />
                      <stop offset="100%" stopColor="#CBD5E1" />
                    </linearGradient>
                    <linearGradient id="cyberShieldCore" x1="50%" y1="0%" x2="50%" y2="100%">
                      <stop offset="0%" stopColor="#131927" stopOpacity="0.96" />
                      <stop offset="55%" stopColor="#070910" stopOpacity="0.98" />
                      <stop offset="100%" stopColor="#140A08" stopOpacity="0.96" />
                    </linearGradient>
                    <linearGradient id="rimCyanGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FFFFFF" />
                      <stop offset="45%" stopColor="#00E5FF" />
                      <stop offset="100%" stopColor="#0284C7" />
                    </linearGradient>
                    <linearGradient id="rimLavaGrad" x1="100%" y1="100%" x2="0%" y2="0%">
                      <stop offset="0%" stopColor="#FFF7ED" />
                      <stop offset="45%" stopColor="#FF5722" />
                      <stop offset="100%" stopColor="#FF3D00" />
                    </linearGradient>
                    <clipPath id="cyberShieldClip">
                      <path d="M210 22 L366 78 V218 C366 322 298 398 210 436 C122 398 54 322 54 218 V78 Z" />
                    </clipPath>
                  </defs>

                  <path
                    d="M210 14 L374 72 V220 C374 328 302 406 210 446 C118 406 46 328 46 220 V72 Z"
                    fill="url(#cyberShieldMetal)"
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1.5"
                  />

                  <g clipPath="url(#cyberShieldClip)">
                    <path
                      d="M210 22 L366 78 V218 C366 322 298 398 210 436 C122 398 54 322 54 218 V78 Z"
                      fill="url(#cyberShieldCore)"
                    />
                    <path
                      d="M210 26 V430 M86 122 L152 162 V282 L210 326 L268 282 V162 L334 122 M64 218 H126 L160 250 M356 218 H294 L260 250"
                      stroke="rgba(0,229,255,0.18)"
                      strokeWidth="1.2"
                      fill="none"
                    />
                    <path
                      d="M114 316 L162 288 M306 316 L258 288 M210 66 L296 104 V212 C296 280 256 336 210 364 C164 336 124 280 124 212 V104 Z"
                      stroke="rgba(255,87,34,0.22)"
                      strokeWidth="1.1"
                      fill="none"
                    />
                    <rect
                      x="0"
                      y="0"
                      width="110"
                      height="460"
                      fill="rgba(255,255,255,0.22)"
                      className="shield-sheen-bar"
                    />
                  </g>

                  <path
                    d="M210 14 L374 72 V220 C374 328 302 406 210 446 C118 406 46 328 46 220 V72 Z"
                    fill="none"
                    stroke="url(#rimCyanGrad)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    className="shield-rim-cyan"
                  />
                  <path
                    d="M210 14 L374 72 V220 C374 328 302 406 210 446 C118 406 46 328 46 220 V72 Z"
                    fill="none"
                    stroke="url(#rimLavaGrad)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    className="shield-rim-lava"
                  />
                </svg>

                {/* Rising Cyber Embers & Light Motes */}
                <span aria-hidden="true" className="cyber-ember-dot absolute z-15 w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_#00E5FF]" style={{ left: '22%', bottom: '24%', '--edur': '4.2s', '--edel': '0s', '--ex': '-12px' }} />
                <span aria-hidden="true" className="cyber-ember-dot absolute z-15 w-1.5 h-1.5 rounded-full bg-[#FF5722] shadow-[0_0_8px_#FF3D00]" style={{ left: '76%', bottom: '28%', '--edur': '4.8s', '--edel': '-1.4s', '--ex': '14px' }} />
                <span aria-hidden="true" className="cyber-ember-dot absolute z-15 w-1 h-1 rounded-full bg-white shadow-[0_0_6px_#fff]" style={{ left: '30%', bottom: '40%', '--edur': '3.8s', '--edel': '-2.2s', '--ex': '-8px' }} />
                <span aria-hidden="true" className="cyber-ember-dot absolute z-15 w-1.5 h-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_#00E5FF]" style={{ left: '68%', bottom: '18%', '--edur': '5.1s', '--edel': '-0.9s', '--ex': '10px' }} />

                {/* Front Independent 3D Layer: Living Swooping Liquid-Titanium Eagle #3 */}
                <div className="eagle-living-flight absolute inset-[-7%] z-20 flex items-center justify-center pointer-events-none">
                  <img
                    src="/hero/cyber-eagle-3.png"
                    alt="CYBER SHIELD AI Living Liquid-Titanium Cyber Eagle"
                    width={640}
                    height={640}
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-contain drop-shadow-[0_24px_34px_rgba(0,0,0,0.92)]"
                  />
                  {/* Living Pulsing Ice-Cyan Laser Eye Glint */}
                  <span
                    aria-hidden="true"
                    className="eagle-eye-flare absolute w-6 h-6 rounded-full bg-[radial-gradient(circle,#ffffff_0%,rgba(0,229,255,0.9)_35%,transparent_72%)]"
                    style={{ left: '65.3%', top: '54.4%' }}
                  />
                </div>
              </div>
            </div>

            {/* Clean Unobstructed Metallic CYBER SHIELD Title Underneath (Zero Overlap!) */}
            <div className="relative z-20 mt-2 sm:mt-3 flex flex-col items-center">
              <div className="flex items-center justify-center gap-3 sm:gap-5">
                <span aria-hidden="true" className="hidden sm:block h-px w-14 md:w-24 bg-gradient-to-r from-transparent via-cyan-400/75 to-cyan-300" />
                <h1 className="select-none font-display font-black uppercase tracking-[0.14em] leading-none text-center bg-gradient-to-b from-white via-slate-100 to-slate-400 bg-clip-text text-transparent drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)] text-[clamp(2.1rem,5.2vw,4.35rem)]">
                  CYBER SHIELD
                </h1>
                <span aria-hidden="true" className="hidden sm:block h-px w-14 md:w-24 bg-gradient-to-l from-transparent via-[#FF5722]/75 to-orange-300" />
              </div>
            </div>
          </div>
        </div>

        {/* Clean Executive Launch Strip Underneath */}
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="mt-7 pt-6 border-t border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
        >
          <div className="flex flex-wrap items-center gap-3">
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

            <span className="inline-flex items-center gap-1.5 text-xs text-slate-300/90">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>
                {isAr
                  ? 'جامعة المستقبل • كلية الهندسة • هندسة تقنيات الأمن السيبراني'
                  : 'Al-Mustaqbal University • College of Engineering • Cybersecurity'}
              </span>
            </span>
          </div>

          {/* Direct Action Capsules */}
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/app"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#060608] font-bold text-xs sm:text-sm shadow-[0_0_24px_rgba(255,255,255,0.22)] hover:bg-cyan-100 transition-all"
            >
              <span>{isAr ? 'دخول المنظومة' : 'Enter Platform'}</span>
              <ArrowIcon className="w-4 h-4" />
            </Link>

            <Link
              to="/app/isp-command-center"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#FF5722]/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <Server className="w-3.5 h-3.5 text-[#FF7043]" />
              <span>{isAr ? 'قيادة MikroTik' : 'MikroTik NOC'}</span>
            </Link>

            <Link
              to="/app/cyber-shield-lab"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-cyan-400/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <FlaskConical className="w-3.5 h-3.5 text-cyan-300" />
              <span>{isAr ? 'المختبر المستقل' : 'Security Lab'}</span>
            </Link>

            <Link
              to="/app/osint-engine"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-cyan-400/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <Radar className="w-3.5 h-3.5 text-emerald-300" />
              <span>OSINT</span>
            </Link>

            <Link
              to="/app/ai-analyst"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-purple-400/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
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
