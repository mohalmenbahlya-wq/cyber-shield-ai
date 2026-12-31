import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, FlaskConical, Radar, Server, ShieldCheck, Crown, Minimize2, Megaphone, X } from 'lucide-react';
import { CyberWorldMapCanvas } from './CyberWorldMapCanvas';
import { CyberOrbitalRadarCanvas } from './CyberOrbitalRadarCanvas';
import { decodeVipParam } from './SovereignSecretGateway';
import { useApp } from '../context/AppContext';
import { apiGet } from '../utils/api';

export function LiquidChromeHero({ lang = 'ar' }) {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const { sovereignConfig, openSecretGateway, warRoomMode, setWarRoomMode, isModuleHiddenForVisitor } = useApp();

  const stageRef = useRef(null);
  const parallaxRef = useRef(null);
  const tapStateRef = useRef({ count: 0, lastAt: 0 });

  const [latencyMs, setLatencyMs] = useState(null);
  const [apiOnline, setApiOnline] = useState(true);
  const [vipGuest, setVipGuest] = useState(null);

  // Detect VIP invitation link (?vip=...) and show 3.5s cinematic welcome once per session
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawVip = params.get('vip');
      if (!rawVip) return;
      const decoded = decodeVipParam(rawVip);
      if (!decoded) return;
      const seenKey = `cs_vip_seen_${rawVip.slice(0, 16)}`;
      if (sessionStorage.getItem(seenKey)) return;
      sessionStorage.setItem(seenKey, '1');
      setVipGuest(decoded);
      const timer = setTimeout(() => setVipGuest(null), 4200);
      return () => clearTimeout(timer);
    } catch {
      return undefined;
    }
  }, []);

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

  // Stealth 3-tap trigger on Shield/Eagle (zero visible button — opens Sovereign Secret Gateway!)
  const handleStealthShieldTap = () => {
    const now = Date.now();
    if (now - tapStateRef.current.lastAt > 1200) {
      tapStateRef.current.count = 0;
    }
    tapStateRef.current.lastAt = now;
    tapStateRef.current.count += 1;
    if (tapStateRef.current.count >= 3) {
      tapStateRef.current.count = 0;
      openSecretGateway();
    }
  };

  const scene = sovereignConfig?.scene || 'worldmap';
  const alertLevel = sovereignConfig?.alertLevel || 'normal';
  const eagleEyePulse = sovereignConfig?.eagleEyePulse !== false;
  const arcSpeed = sovereignConfig?.arcSpeed || 'normal';
  const bannerText = isAr ? sovereignConfig?.bannerTextAr : (sovereignConfig?.bannerTextEn || sovereignConfig?.bannerTextAr);

  const leftGlowRgba = alertLevel === 'critical' ? 'rgba(255,42,75,0.22)' : alertLevel === 'elevated' ? 'rgba(245,158,11,0.18)' : 'rgba(0,210,255,0.16)';
  const rightGlowRgba = alertLevel === 'critical' ? 'rgba(255,42,75,0.22)' : 'rgba(255,94,26,0.16)';

  return (
    <section
      ref={stageRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className={`liquid-monolith-stage relative w-full overflow-hidden bg-[#05070a] text-white border-b border-white/[0.08] ${
        warRoomMode ? 'fixed inset-0 z-[95] min-h-screen flex flex-col justify-center border-none' : ''
      }`}
    >
      {/* VIP Royal Cinematic Welcome Overlay (only when opened via generated VIP link) */}
      {vipGuest && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[105] bg-[#05070a]/95 backdrop-blur-xl flex items-center justify-center p-6 page-enter-luxury"
        >
          <div className="max-w-xl w-full text-center space-y-5 rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#0b1526] to-[#060912] p-8 shadow-[0_0_90px_rgba(0,210,255,0.22)]">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-300/40 flex items-center justify-center">
              <Crown className="w-7 h-7 text-amber-300" />
            </div>
            <div className="font-mono text-[11px] uppercase tracking-[0.26em] text-[#00d2ff]">
              CYBER SHIELD AI • VIP ACCESS GRANTED
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-black text-white leading-snug">
              {isAr ? `أهلاً وسهلاً بك، ${vipGuest.name}` : `Welcome, ${vipGuest.name}`}
            </h2>
            {vipGuest.note && (
              <p className="text-sm text-slate-300 leading-relaxed">{vipGuest.note}</p>
            )}
            <button
              type="button"
              onClick={() => setVipGuest(null)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#05070a] text-xs font-bold hover:bg-cyan-100 transition-colors"
            >
              <span>{isAr ? 'دخول مباشر' : 'Enter Now'}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Optional Sovereign Broadcast Announcement Banner */}
      {sovereignConfig?.bannerEnabled && bannerText && !warRoomMode && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="relative z-20 border-b border-cyan-400/25 bg-gradient-to-r from-[#08172b] via-[#0c1d34] to-[#1a0b12] px-4 py-2 text-center text-xs font-semibold text-cyan-100 flex items-center justify-center gap-2"
        >
          <Megaphone className="w-3.5 h-3.5 text-[#00d2ff] shrink-0" />
          <span>{bannerText}</span>
        </div>
      )}

      {/* War-Room Exit Pill */}
      {warRoomMode && (
        <button
          type="button"
          onClick={() => setWarRoomMode(false)}
          className="fixed top-4 end-4 z-[100] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white backdrop-blur-md"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>{isAr ? 'خروج من العرض المسرحي (ESC)' : 'Exit War-Room (ESC)'}</span>
        </button>
      )}

      {/* Seamless Full-Bleed Dual Ambient Glow (Zero Clipped Edges or Center Seam) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 55% 48% at 22% 34%, ${leftGlowRgba} 0%, transparent 74%), radial-gradient(ellipse 55% 48% at 78% 34%, ${rightGlowRgba} 0%, transparent 74%)`
        }}
      />

      <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 pt-10 pb-8 sm:pt-8 sm:pb-10 min-h-[calc(100svh-4rem)] sm:min-h-0 flex flex-col justify-between w-full">
        {/* CENTERPIECE STAGE */}
        <div
          dir="ltr"
          className="relative flex-1 flex flex-col items-center justify-center py-2 sm:py-4"
          style={{ perspective: '1200px' }}
        >
          <div
            ref={parallaxRef}
            className="liquid-parallax-layer relative w-full flex flex-col items-center justify-center"
          >
            {/* Full-Presence Emblem Stage */}
            <div className="relative w-full max-w-[1240px] min-h-[340px] sm:aspect-[136/58] sm:min-h-[380px] lg:min-h-[480px] flex items-center justify-center">
              {/* Layer 1: Live Dynamic Scene controlled from Sovereign Secret Gateway */}
              {scene === 'worldmap' && (
                <CyberWorldMapCanvas
                  arcSpeed={arcSpeed}
                  alertLevel={alertLevel}
                  className="absolute inset-0 w-full h-full object-cover sm:object-contain scale-[1.2] sm:scale-100"
                />
              )}
              {scene === 'radar' && (
                <CyberOrbitalRadarCanvas
                  arcSpeed={arcSpeed}
                  alertLevel={alertLevel}
                  className="absolute inset-0 w-full h-full object-contain"
                />
              )}

              {/* Layer 2: World-Map Holographic Blue-Steel Shield + Fixed Static Blue/Red Rim + Pulsing Eagle (3 rapid taps opens Stealth Gateway!) */}
              <div
                onClick={handleStealthShieldTap}
                className="chrome-shield-float relative z-10 w-[260px] h-[260px] sm:w-[345px] sm:h-[345px] lg:w-[435px] lg:h-[435px] flex items-center justify-center shrink-0 select-none"
              >
                {/* Calm Harmonized Blue & Orange Ambient Halo Behind Shield */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle_at_28%_48%,rgba(0,210,255,0.24),transparent_56%),radial-gradient(circle_at_72%_48%,rgba(255,94,26,0.24),transparent_56%)] blur-2xl"
                />

                {/* Sculpted World-Map Blue-Steel Shield with Steady Fixed Blue (Left) & Crimson Red (Right) Rim */}
                <svg
                  viewBox="0 0 420 460"
                  className="pointer-events-none relative z-10 w-[84%] h-[88%] overflow-visible drop-shadow-[0_26px_48px_rgba(0,0,0,0.95)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="cyberShieldMetal" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#93d5f6" />
                      <stop offset="28%" stopColor="#2c5d82" />
                      <stop offset="52%" stopColor="#0c1d31" />
                      <stop offset="78%" stopColor="#234e70" />
                      <stop offset="100%" stopColor="#6bbce4" />
                    </linearGradient>
                    <linearGradient id="cyberShieldCore" x1="50%" y1="0%" x2="50%" y2="100%">
                      <stop offset="0%" stopColor="#122a45" stopOpacity="0.96" />
                      <stop offset="52%" stopColor="#0a192c" stopOpacity="0.98" />
                      <stop offset="100%" stopColor="#06101e" stopOpacity="0.98" />
                    </linearGradient>
                    <linearGradient id="staticBlueRim" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#7dd3fc" />
                      <stop offset="50%" stopColor={alertLevel === 'critical' ? '#ff2a4b' : '#00d2ff'} />
                      <stop offset="100%" stopColor={alertLevel === 'critical' ? '#b91c1c' : '#0284c7'} />
                    </linearGradient>
                    <linearGradient id="staticOrangeRim" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#fed7aa" />
                      <stop offset="50%" stopColor="#ff5e1a" />
                      <stop offset="100%" stopColor="#c2410c" />
                    </linearGradient>
                    <clipPath id="cyberShieldClip">
                      <path d="M210 22 L366 78 V218 C366 322 298 398 210 436 C122 398 54 322 54 218 V78 Z" />
                    </clipPath>
                  </defs>

                  <path
                    d="M210 14 L374 72 V220 C374 328 302 406 210 446 C118 406 46 328 46 220 V72 Z"
                    fill="url(#cyberShieldMetal)"
                    stroke="rgba(128,212,248,0.28)"
                    strokeWidth="1.2"
                  />

                  <g clipPath="url(#cyberShieldClip)">
                    <path
                      d="M210 22 L366 78 V218 C366 322 298 398 210 436 C122 398 54 322 54 218 V78 Z"
                      fill="url(#cyberShieldCore)"
                    />
                    <path
                      d="M210 26 V430 M86 122 L152 162 V282 L210 326 L268 282 V162 L334 122 M64 218 H126 L160 250 M356 218 H294 L260 250 M114 316 L162 288 M306 316 L258 288"
                      stroke="rgba(128,212,248,0.22)"
                      strokeWidth="1.15"
                      fill="none"
                    />
                  </g>

                  {/* FIXED STATIC ELECTRIC BLUE OUTLINE — Left Half */}
                  <path
                    d="M210 14 L46 72 V220 C46 328 118 406 210 446"
                    fill="none"
                    stroke={alertLevel === 'critical' ? '#ff2a4b' : '#00d2ff'}
                    strokeOpacity="0.22"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M210 14 L46 72 V220 C46 328 118 406 210 446"
                    fill="none"
                    stroke="url(#staticBlueRim)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* FIXED STATIC NEON ORANGE OUTLINE — Right Half */}
                  <path
                    d="M210 14 L374 72 V220 C374 328 302 406 210 446"
                    fill="none"
                    stroke="#ff5e1a"
                    strokeOpacity="0.24"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M210 14 L374 72 V220 C374 328 302 406 210 446"
                    fill="none"
                    stroke="url(#staticOrangeRim)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                {/* Front Independent 3D Layer: Living Swooping Liquid-Titanium Eagle #3 + Optional Pulsing Eye */}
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
                  {eagleEyePulse && (
                    <span
                      aria-hidden="true"
                      className="eagle-eye-flare absolute w-6 h-6 rounded-full bg-[radial-gradient(circle,#ffffff_0%,rgba(0,229,255,0.9)_35%,transparent_72%)]"
                      style={{ left: '65.3%', top: '54.4%' }}
                    />
                  )}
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

        {/* Clean Responsive Executive Launch Strip Underneath (Hidden during Fullscreen War-Room Keynote Mode) */}
        {!warRoomMode && (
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

            {/* Direct Action Capsules (respecting Admin Module Visibility Switch) */}
            <div className="flex flex-wrap items-center justify-center lg:justify-end gap-2">
              <Link
                to="/app"
                className="inline-flex items-center gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full bg-white text-[#05070a] font-bold text-xs sm:text-sm shadow-[0_0_24px_rgba(255,255,255,0.2)] hover:bg-cyan-100 transition-all"
              >
                <span>{isAr ? 'دخول المنظومة' : 'Enter Platform'}</span>
                <ArrowIcon className="w-4 h-4" />
              </Link>

              {!isModuleHiddenForVisitor('isp-command-center') && (
                <Link
                  to="/app/isp-command-center"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#ff2a4b]/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
                >
                  <Server className="w-3.5 h-3.5 text-[#ff2a4b]" />
                  <span>{isAr ? 'قيادة MikroTik' : 'MikroTik NOC'}</span>
                </Link>
              )}

              {!isModuleHiddenForVisitor('cyber-shield-lab') && (
                <Link
                  to="/app/cyber-shield-lab"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#00d2ff]/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-[#00d2ff]" />
                  <span>{isAr ? 'المختبر المستقل' : 'Security Lab'}</span>
                </Link>
              )}

              {!isModuleHiddenForVisitor('osint-engine') && (
                <Link
                  to="/app/osint-engine"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#00d2ff]/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
                >
                  <Radar className="w-3.5 h-3.5 text-emerald-300" />
                  <span>OSINT</span>
                </Link>
              )}

              {!isModuleHiddenForVisitor('ai-analyst') && (
                <Link
                  to="/app/ai-analyst"
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-purple-400/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
                >
                  <Bot className="w-3.5 h-3.5 text-purple-300" />
                  <span>{isAr ? 'المساعد AI' : 'AI Assistant'}</span>
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
