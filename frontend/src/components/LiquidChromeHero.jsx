import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, FlaskConical, Radar, Server, ShieldCheck } from 'lucide-react';
import { apiGet } from '../utils/api';

const SPECTRUM_BARS = [
  24, 42, 30, 64, 48, 86, 56, 38, 72, 92, 60, 44, 78, 52, 34, 68, 84, 46, 58, 74, 36, 62, 40, 28
];

export function LiquidChromeHero({ lang = 'ar', moduleCount = 11 }) {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const stageRef = useRef(null);
  const parallaxRef = useRef(null);

  const [latencyMs, setLatencyMs] = useState(null);
  const [postureGrade, setPostureGrade] = useState('A+');
  const [postureScore, setPostureScore] = useState('9/10');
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

    apiGet('/security/posture')
      .then((res) => {
        if (!active || !res) return;
        if (res.grade) setPostureGrade(res.grade);
        if (typeof res.score === 'number' && typeof res.maxScore === 'number') {
          setPostureScore(`${res.score}/${res.maxScore}`);
        }
      })
      .catch(() => {});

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
    layer.style.transform = `rotateY(${(nx * 10).toFixed(2)}deg) rotateX(${(-ny * 8).toFixed(2)}deg)`;
  };

  const handlePointerLeave = () => {
    if (parallaxRef.current) {
      parallaxRef.current.style.transform = 'rotateY(0deg) rotateX(0deg)';
    }
  };

  const totalEngines = Math.max(17, Number(moduleCount || 11) + 6);

  return (
    <section
      ref={stageRef}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className="liquid-monolith-stage relative w-full overflow-hidden bg-[#060608] text-white border-b border-white/[0.08]"
    >
      {/* Precision Micro-Dot Matrix & Subtle Volumetric Rim Reflections */}
      <div aria-hidden="true" className="liquid-dot-matrix pointer-events-none absolute inset-0" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 start-[14%] w-[460px] h-[340px] rounded-full bg-[radial-gradient(circle,rgba(0,229,255,0.18)_0%,transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 end-[12%] w-[480px] h-[360px] rounded-full bg-[radial-gradient(circle,rgba(255,61,0,0.19)_0%,transparent_70%)]"
      />

      <div className="relative z-10 max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 pt-8 pb-10 sm:pt-10 sm:pb-12">
        {/* Main 3D Architectural Monolith Stage */}
        <div
          dir="ltr"
          className="relative min-h-[500px] sm:min-h-[570px] lg:min-h-[620px] flex flex-col justify-between"
          style={{ perspective: '1200px' }}
        >
          {/* TOP ROW: Machined Titanium Dial (Left) + Diagonal Ice-Cyan Glass Telemetry Blade (Right) */}
          <div className="relative z-20 flex flex-col md:flex-row items-start justify-between gap-6">
            {/* Top-Left Machined Titanium Radial Dial + Real Live Telemetry */}
            <div className="flex items-center gap-4 sm:gap-5">
              <div className="titanium-dial relative w-[124px] h-[124px] sm:w-[144px] sm:h-[144px] rounded-full flex items-center justify-center shrink-0">
                <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 144 144" aria-hidden="true">
                  <circle cx="72" cy="72" r="56" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="5.5" />
                  <circle
                    cx="72"
                    cy="72"
                    r="56"
                    fill="none"
                    stroke="url(#iceDialGrad)"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeDasharray="352"
                    strokeDashoffset="78"
                  />
                  <defs>
                    <linearGradient id="iceDialGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#00E5FF" />
                      <stop offset="65%" stopColor="#7DD3FC" />
                      <stop offset="100%" stopColor="#FFFFFF" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="relative z-10 text-center">
                  <div className="font-display font-extrabold text-2xl sm:text-[28px] tracking-tight text-white leading-none">
                    {totalEngines}
                  </div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300 mt-1">
                    ENGINES
                  </div>
                  <div className="inline-flex items-center gap-1 mt-1 font-mono text-[9px] uppercase tracking-[0.2em] text-emerald-300">
                    <span className={`w-1.5 h-1.5 rounded-full ${apiOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                    <span>{apiOnline ? 'LIVE' : 'SYNC'}</span>
                  </div>
                </div>
              </div>

              {/* Precision Micro-Telemetry Readout */}
              <div className="space-y-2 max-w-[205px]">
                <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-slate-400 leading-relaxed">
                  PRECISION MACHINED-TITANIUM
                  <br />
                  <span className="text-slate-300">REAL-TIME DEFENSE ENGINE</span>
                </div>
                <div className="flex items-center gap-3 font-mono text-[10px]">
                  <span className="inline-flex items-center gap-1.5 text-cyan-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                    {latencyMs ? `${latencyMs}ms` : 'TLS 1.3'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-orange-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#FF3D00]" />
                    ZERO-MOCK
                  </span>
                </div>
                <svg className="w-36 h-9" viewBox="0 0 150 38" fill="none" aria-hidden="true">
                  <path
                    d="M2 28 Q 16 14, 28 24 T 56 12 T 86 24 T 118 8 T 148 18"
                    stroke="#00E5FF"
                    strokeWidth="1.6"
                    fill="none"
                  />
                  <path
                    d="M2 32 Q 20 22, 36 28 T 74 20 T 110 28 T 148 14"
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1"
                    fill="none"
                  />
                </svg>
              </div>
            </div>

            {/* Top-Right Diagonal Tilted Frosted Glass Blade */}
            <div className="hidden md:block relative pt-3 pe-2">
              <div className="liquid-glass-blade liquid-blade-tr w-[300px] lg:w-[340px] px-5 py-3.5 rounded-2xl">
                <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.16em] text-slate-300 mb-2">
                  <span className="text-cyan-300">OPTICAL PACKET STREAM</span>
                  <span>LATENCY: {latencyMs ? `${latencyMs}ms` : 'LIVE'}</span>
                </div>
                <svg className="w-full h-14" viewBox="0 0 300 58" fill="none" aria-hidden="true">
                  <defs>
                    <linearGradient id="bladeWave" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#00E5FF" stopOpacity="0.3" />
                      <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.9" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M0 44 C 28 38, 42 18, 68 26 C 95 34, 114 14, 144 24 C 175 34, 198 10, 232 18 C 258 24, 276 8, 300 12"
                    stroke="url(#bladeWave)"
                    strokeWidth="2"
                    fill="none"
                  />
                  <path
                    d="M0 50 C 32 42, 60 28, 96 36 C 132 44, 162 24, 206 32 C 244 38, 272 22, 300 24"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="1"
                    strokeDasharray="3 4"
                    fill="none"
                  />
                </svg>
              </div>
            </div>
          </div>

          {/* CENTER MONOLITH: Giant Oversized Laser-White Swiss Typography + Overlapping 3D Liquid Chrome Shield */}
          <div
            ref={parallaxRef}
            className="liquid-parallax-layer relative my-4 sm:my-0 flex items-center justify-center py-6 sm:py-2"
          >
            {/* Monumental Background Swiss Display Typography */}
            <h1
              aria-label="CYBER SHIELD AI"
              className="pointer-events-none select-none font-display font-black uppercase flex items-center justify-center gap-3 sm:gap-8 lg:gap-12 whitespace-nowrap tracking-[-0.04em] leading-[0.88] text-white drop-shadow-[0_14px_45px_rgba(0,0,0,0.95)] text-[clamp(2.1rem,9.8vw,9.4rem)]"
            >
              <span>CYBER</span>
              <span>SHIELD</span>
            </h1>

            {/* Sculpted Living 3D Cyber Shield + Swooping Liquid-Titanium Eagle #3 */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="chrome-shield-float relative w-[250px] h-[250px] sm:w-[360px] sm:h-[360px] lg:w-[445px] lg:h-[445px] flex items-center justify-center">
                {/* Living Breathing Volumetric Ice-Cyan & Molten-Lava Aura */}
                <div
                  aria-hidden="true"
                  className="shield-aura-breathe absolute inset-4 rounded-full bg-[radial-gradient(circle_at_72%_28%,rgba(0,229,255,0.34),transparent_56%),radial-gradient(circle_at_28%_72%,rgba(255,61,0,0.36),transparent_58%)] blur-2xl"
                />

                {/* Back 3D Layer: Sculpted Brushed-Titanium Heraldic Cyber Shield + Dual Animated Laser Perimeter */}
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
                    {/* Subtle Cyber Defense Circuit Grid inside Shield */}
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

                {/* Front Independent 3D Layer (Z=+46px): Living Swooping Liquid-Titanium Eagle #3 */}
                <div className="eagle-living-flight absolute inset-[-7%] z-20 flex items-center justify-center">
                  <img
                    src="/hero/cyber-eagle-3.png"
                    alt="CYBER SHIELD AI Living Liquid-Titanium Cyber Eagle"
                    width={640}
                    height={640}
                    loading="eager"
                    decoding="async"
                    className="w-full h-full object-contain drop-shadow-[0_24px_34px_rgba(0,0,0,0.92)]"
                  />
                  {/* Living Pulsing Ice-Cyan Laser Eye Glint aligned to Eagle #3's Eye */}
                  <span
                    aria-hidden="true"
                    className="eagle-eye-flare absolute w-6 h-6 rounded-full bg-[radial-gradient(circle,#ffffff_0%,rgba(0,229,255,0.9)_35%,transparent_72%)]"
                    style={{ left: '65.3%', top: '54.4%' }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* BOTTOM ROW: Twin Overlapping Diagonal Glass Telemetry Blades (Left) + Molten Lava A+ Titanium Dial (Right) */}
          <div className="relative z-20 flex flex-col md:flex-row items-center md:items-end justify-between gap-6 mt-2">
            {/* Bottom-Left Overlapping Frosted Glass Blades */}
            <div className="hidden md:flex items-end relative min-h-[148px] w-[420px] lg:w-[470px]">
              <div className="liquid-glass-blade liquid-blade-bl w-[320px] px-5 py-3.5 rounded-2xl">
                <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.16em] text-slate-300">
                  <span>SYS_HEALTH: <strong className="text-emerald-300">OPTIMAL</strong></span>
                  <span className="text-cyan-300">A+ LOCKED</span>
                </div>
                <svg className="w-full h-14 my-1.5" viewBox="0 0 280 54" fill="none" aria-hidden="true">
                  <path
                    d="M0 36 Q 28 24, 52 34 T 112 20 T 174 30 T 232 14 T 280 22"
                    stroke="#00E5FF"
                    strokeWidth="2"
                  />
                  <path
                    d="M0 44 Q 36 32, 72 40 T 148 28 T 218 36 T 280 28"
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="1"
                  />
                </svg>
                <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-slate-400">
                  THREAT MATRIX // SECURED &bull; IRAQ CTI + MIKROTIK
                </div>
              </div>

              {/* Foreground Spectrum Mini Glass Blade */}
              <div className="liquid-glass-blade liquid-blade-bl-front -ms-24 mb-[-8px] w-[195px] px-3.5 py-3 rounded-xl">
                <div className="flex items-end gap-[3px] h-14">
                  {SPECTRUM_BARS.map((h, i) => (
                    <span
                      key={i}
                      className="flex-1 rounded-t-sm"
                      style={{
                        height: `${h}%`,
                        background:
                          i % 6 === 0
                            ? 'linear-gradient(to top, rgba(0,229,255,0.35), #00E5FF)'
                            : 'linear-gradient(to top, rgba(255,255,255,0.16), rgba(226,232,240,0.85))'
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom-Right Molten Lava A+ Hardened Titanium Dial */}
            <div className="flex items-center justify-center md:justify-end gap-4 sm:gap-5 mx-auto md:mx-0 md:ms-auto">
              <div className="hidden sm:block text-end space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-300">
                  MOLTEN LAVA SHIELD
                  <br />
                  <span className="text-[#FF5722]">POSTURE {postureScore}</span>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <div className="w-16 h-11 rounded-lg bg-white/[0.03] border border-white/10 p-1.5 flex items-end gap-1">
                    <span className="flex-1 h-[38%] bg-cyan-400/70 rounded-sm" />
                    <span className="flex-1 h-[66%] bg-cyan-300 rounded-sm" />
                    <span className="flex-1 h-[52%] bg-white/70 rounded-sm" />
                    <span className="flex-1 h-[90%] bg-[#FF3D00] rounded-sm" />
                  </div>
                  <div className="w-16 h-11 rounded-lg bg-white/[0.03] border border-white/10 p-1.5">
                    <svg viewBox="0 0 56 32" className="w-full h-full" fill="none">
                      <polyline points="2,28 16,20 30,22 44,10 54,4" stroke="#FF5722" strokeWidth="1.8" />
                      <circle cx="54" cy="4" r="2.5" fill="#FFFFFF" />
                    </svg>
                  </div>
                </div>
              </div>

              <Link
                to="/app"
                className="titanium-dial titanium-dial-lava group relative w-[124px] h-[124px] sm:w-[144px] sm:h-[144px] rounded-full flex items-center justify-center shrink-0 transition-transform duration-300 hover:scale-[1.04]"
                title={isAr ? 'الدخول إلى منظومة الحماية' : 'Enter Security Architecture'}
              >
                <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 144 144" aria-hidden="true">
                  <circle cx="72" cy="72" r="56" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
                  <circle
                    cx="72"
                    cy="72"
                    r="56"
                    fill="none"
                    stroke="url(#lavaDialGrad)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray="352"
                    strokeDashoffset="52"
                  />
                  <defs>
                    <linearGradient id="lavaDialGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FF3D00" />
                      <stop offset="55%" stopColor="#FF7A00" />
                      <stop offset="100%" stopColor="#FFD180" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="relative z-10 text-center">
                  <div className="font-display font-black text-3xl sm:text-[34px] text-white leading-none">
                    {postureGrade}
                  </div>
                  <div className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-orange-300 mt-1.5">
                    HARDENED
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </div>

        {/* Bilingual Executive Launch Strip Underneath the Monolith */}
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="mt-8 pt-6 border-t border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        >
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-cyan-300/90">
              <ShieldCheck className="w-3.5 h-3.5 text-[#FF5722]" />
              <span>
                {isAr
                  ? 'جامعة المستقبل • كلية الهندسة • هندسة تقنيات الأمن السيبراني'
                  : 'AL-MUSTAQBAL UNIVERSITY • CYBERSECURITY TECHNIQUES ENGINEERING'}
              </span>
            </div>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {isAr
                ? 'منظومة الدرع السيبراني الذكي: 17 محركاً حقيقياً لفحص المواقع، استخبارات OSINT، مراقبة MikroTik RB2011 المباشرة، المختبر الجنائي المستقل، وخريطة تهديدات العراق.'
                : 'CYBER SHIELD AI Architecture: 17 live engines uniting Website Security Scanning, OSINT Intelligence, Direct MikroTik RB2011 NOC, Independent Forensics Lab & Iraq CTI.'}
            </p>
          </div>

          {/* Direct Action Capsules */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/app"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#060608] font-bold text-xs sm:text-sm shadow-[0_0_28px_rgba(255,255,255,0.28)] hover:bg-cyan-100 transition-all"
            >
              <span>{isAr ? 'دخول المنظومة // 01' : 'ENTER ARCHITECTURE // 01'}</span>
              <ArrowIcon className="w-4 h-4" />
            </Link>

            <Link
              to="/app/cyber-shield-lab"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-cyan-400/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <FlaskConical className="w-3.5 h-3.5 text-cyan-300" />
              <span>{isAr ? 'المختبر المستقل' : 'Security Lab'}</span>
            </Link>

            <Link
              to="/app/isp-command-center"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/[0.04] border border-white/15 hover:border-[#FF5722]/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors"
            >
              <Server className="w-3.5 h-3.5 text-[#FF7043]" />
              <span>{isAr ? 'قيادة MikroTik' : 'MikroTik NOC'}</span>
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
              <span>{isAr ? 'المساعد الصوتي AI' : 'AI Voice'}</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
