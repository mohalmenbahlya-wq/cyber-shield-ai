import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, FlaskConical, Radar, Server, ShieldCheck } from 'lucide-react';
import { CyberWorldMapCanvas } from './CyberWorldMapCanvas';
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
      {/* Seamless Full-Bleed Dual Ambient Glow (Zero Clipped Edges or Center Seam on Mobile!) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_48%_at_22%_34%,rgba(0,210,255,0.18)_0%,rgba(0,210,255,0.04)_46%,transparent_74%),radial-gradient(ellipse_55%_48%_at_78%_34%,rgba(255,94,26,0.18)_0%,rgba(255,94,26,0.04)_46%,transparent_74%)]"
      />

      <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 pt-10 pb-8 sm:pt-8 sm:pb-10 min-h-[calc(100svh-4rem)] sm:min-h-0 flex flex-col justify-between">
        {/* CENTERPIECE STAGE: Live 60fps Transparent Holographic World Map + Royal-Scale 3D Shield & Eagle + CYBER SHIELD Below */}
        <div
          dir="ltr"
          className="relative flex-1 flex flex-col items-center justify-center py-2 sm:py-4"
          style={{ perspective: '1200px' }}
        >
          <div
            ref={parallaxRef}
            className="liquid-parallax-layer relative w-full flex flex-col items-center justify-center"
          >
            {/* Full-Presence Emblem Stage (Tall Luxury Poster on Mobile, Wide Cinematic Map on Desktop) */}
            <div className="relative w-full max-w-[1240px] min-h-[340px] sm:aspect-[136/58] sm:min-h-[380px] lg:min-h-[480px] flex items-center justify-center">
              {/* Layer 1: Live 60fps Transparent HTML5 Canvas Holographic Dotted World Map & Global Cyber Arcs */}
              <CyberWorldMapCanvas className="absolute inset-0 w-full h-full object-cover sm:object-contain scale-[1.2] sm:scale-100" />

              {/* Layer 2: Centered Original Obsidian-Circuit 3D Cyber Shield + Pulsing Living Eagle */}
              <div className="chrome-shield-float relative z-10 w-[260px] h-[260px] sm:w-[345px] sm:h-[345px] lg:w-[435px] lg:h-[435px] flex items-center justify-center shrink-0">
                {/* Living Breathing Volumetric Ice-Cyan & Molten-Lava Aura */}
                <div
                  aria-hidden="true"
                  className="shield-aura-breathe absolute inset-3 rounded-full bg-[radial-gradient(circle_at_72%_28%,rgba(0,229,255,0.34),transparent_56%),radial-gradient(circle_at_28%_72%,rgba(255,61,0,0.34),transparent_58%)] blur-2xl"
                />

                {/* Original Sculpted Brushed-Titanium Heraldic Cyber Shield + Etched Circuits + Dual Animated Laser Rim */}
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

                  {/* Outer Sculpted Titanium Bevel Shield */}
                  <path
                    d="M210 14 L374 72 V220 C374 328 302 406 210 446 C118 406 46 328 46 220 V72 Z"
                    fill="url(#cyberShieldMetal)"
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1.5"
                  />

                  {/* Deep Obsidian Inner Core with Etched Cyber Circuit Veins */}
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
                    {/* Diagonal Sweeping Specular Chrome Glint */}
                    <rect
                      x="0"
                      y="0"
                      width="110"
                      height="460"
                      fill="rgba(255,255,255,0.22)"
                      className="shield-sheen-bar"
                    />
                  </g>

                  {/* Continuous Dual Opposing Living Laser Energy Beams around Shield Perimeter */}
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

                {/* Front Independent 3D Layer: Living Swooping Liquid-Titanium Eagle #3 + Pulsing Eye Glint */}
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

            {/* Clean Bold Metallic "CYBER SHIELD" Typography Below Shield (Zero Overlap) */}
            <div className="relative z-20 mt-4 sm:mt-3 px-2 text-center">
              <h1 className="select-none font-display font-black uppercase tracking-[0.12em] sm:tracking-[0.14em] leading-none bg-gradient-to-b from-white via-slate-200 to-slate-400 bg-clip-text text-transparent drop-shadow-[0_10px_28px_rgba(0,0,0,0.92)] text-[clamp(2rem,5.4vw,4.5rem)]">
                CYBER SHIELD
              </h1>
            </div>
          </div>
        </div>

        {/* Clean Responsive Executive Launch Strip Underneath */}
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="mt-8 sm:mt-7 pt-6 border-t border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-4"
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
