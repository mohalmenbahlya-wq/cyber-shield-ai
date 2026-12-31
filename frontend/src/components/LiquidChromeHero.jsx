import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, FlaskConical, Radar, Server, ShieldCheck } from 'lucide-react';
import { apiGet } from '../utils/api';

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
        className="pointer-events-none absolute top-[44%] -translate-y-1/2 left-[4%] w-[46vw] max-w-[560px] h-[380px] rounded-full bg-[radial-gradient(circle,rgba(0,210,255,0.20)_0%,rgba(0,210,255,0.05)_44%,transparent_72%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[44%] -translate-y-1/2 right-[4%] w-[46vw] max-w-[560px] h-[380px] rounded-full bg-[radial-gradient(circle,rgba(255,94,26,0.20)_0%,rgba(255,94,26,0.05)_44%,transparent_72%)]"
      />

      <div className="relative z-10 max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-10 pt-4 pb-6 sm:pt-6 sm:pb-9">
        {/* CENTERPIECE STAGE: Photorealistic Studio Neon Circuit Wings + 3D Brushed-Steel Shield & Crisp Eagle + CYBER SHIELD Below */}
        <div
          dir="ltr"
          className="relative flex flex-col items-center justify-center"
          style={{ perspective: '1200px' }}
        >
          <div
            ref={parallaxRef}
            className="liquid-parallax-layer relative w-full flex flex-col items-center justify-center"
          >
            {/* Locked-Proportion Emblem Stage (Wings & Shield Scale Together Seamlessly from 360px Mobile to 4K!) */}
            <div className="relative w-full max-w-[1080px] aspect-[16/8.2] flex items-center justify-center">
              {/* Layer 1: Studio-Rendered Photorealistic Neon PCB Circuit Wings (Cyan Left #00d2ff / Orange Right #ff5e1a) */}
              <img
                src="/hero/cyber-circuit-wings-bg.jpg"
                alt=""
                aria-hidden="true"
                loading="eager"
                decoding="async"
                className="circuit-wings-img pointer-events-none select-none absolute inset-0 w-full h-full object-contain mix-blend-screen"
                style={{
                  WebkitMaskImage: 'radial-gradient(ellipse 88% 86% at 50% 50%, #000 68%, transparent 100%)',
                  maskImage: 'radial-gradient(ellipse 88% 86% at 50% 50%, #000 68%, transparent 100%)'
                }}
              />

              {/* Layer 2: Centered 3D Faceted Brushed-Steel Dual-Tone Shield + Crisp Metallic Eagle (41% width plugs PCB trunks directly behind shield rim!) */}
              <div className="chrome-shield-float relative z-10 w-[41%] aspect-square flex items-center justify-center shrink-0">
                {/* Restrained Dual-Tone Shield Aura */}
                <div
                  aria-hidden="true"
                  className="shield-aura-breathe absolute inset-[8%] rounded-full bg-[radial-gradient(circle_at_26%_48%,rgba(0,210,255,0.28),transparent_54%),radial-gradient(circle_at_74%_48%,rgba(255,94,26,0.28),transparent_54%)] blur-xl"
                />

                {/* 3D Faceted Brushed-Steel Heraldic Shield with Sharp Permanent Dual-Tone Outline */}
                <svg
                  viewBox="0 0 420 460"
                  className="relative z-10 w-[84%] h-[88%] overflow-visible drop-shadow-[0_24px_44px_rgba(0,0,0,0.95)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="shieldOuterBevel" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f1f5f9" />
                      <stop offset="28%" stopColor="#64748b" />
                      <stop offset="52%" stopColor="#1e293b" />
                      <stop offset="78%" stopColor="#475569" />
                      <stop offset="100%" stopColor="#cbd5e1" />
                    </linearGradient>

                    <linearGradient id="shieldLeftFacet" x1="15%" y1="0%" x2="100%" y2="95%">
                      <stop offset="0%" stopColor="#94a3b8" />
                      <stop offset="28%" stopColor="#4b5a6e" />
                      <stop offset="68%" stopColor="#1c2432" />
                      <stop offset="100%" stopColor="#111722" />
                    </linearGradient>

                    <linearGradient id="shieldRightFacet" x1="0%" y1="0%" x2="90%" y2="100%">
                      <stop offset="0%" stopColor="#3c4654" />
                      <stop offset="35%" stopColor="#1e2531" />
                      <stop offset="72%" stopColor="#10151e" />
                      <stop offset="100%" stopColor="#1b1412" />
                    </linearGradient>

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

                  {/* 3D Faceted Brushed-Steel Shield Core */}
                  <g clipPath="url(#shieldInnerClip)">
                    <path d="M210 26 L58 80 V218 C58 320 124 394 210 432 Z" fill="url(#shieldLeftFacet)" />
                    <path d="M210 26 L362 80 V218 C362 320 296 394 210 432 Z" fill="url(#shieldRightFacet)" />
                    <rect x="54" y="22" width="312" height="416" fill="url(#brushedMetalLines)" />
                    <line x1="210" y1="26" x2="210" y2="432" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
                    <rect x="0" y="0" width="105" height="460" fill="rgba(255,255,255,0.16)" className="shield-sheen-bar" />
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
                    strokeOpacity="0.96"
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
                    strokeOpacity="0.96"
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

                {/* Layer 3: Crisp Metallic Liquid-Titanium Eagle (Zero Artificial Eye Glow Fog) */}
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
            <div className="relative z-20 mt-1 sm:mt-2 px-2 text-center">
              <h1 className="select-none font-display font-black uppercase tracking-[0.1em] sm:tracking-[0.13em] leading-none bg-gradient-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-transparent drop-shadow-[0_8px_24px_rgba(0,0,0,0.9)] text-[clamp(1.75rem,5vw,4.3rem)]">
                CYBER SHIELD
              </h1>
            </div>
          </div>
        </div>

        {/* Clean Responsive Executive Launch Strip Underneath */}
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="mt-6 sm:mt-7 pt-5 sm:pt-6 border-t border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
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
