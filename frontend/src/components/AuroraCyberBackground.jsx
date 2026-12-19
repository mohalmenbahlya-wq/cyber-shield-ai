import React from 'react';

const DIGITAL_PARTICLES = [
  { id: 'p1', left: '8%', top: '18%', size: 3, color: 'gold', delay: '0s', duration: '15s' },
  { id: 'p2', left: '16%', top: '72%', size: 2.5, color: 'purple', delay: '-4s', duration: '19s' },
  { id: 'p3', left: '24%', top: '34%', size: 2, color: 'cyan', delay: '-8s', duration: '17s' },
  { id: 'p4', left: '33%', top: '84%', size: 3, color: 'purple', delay: '-2s', duration: '21s' },
  { id: 'p5', left: '42%', top: '22%', size: 2.5, color: 'gold', delay: '-10s', duration: '16s' },
  { id: 'p6', left: '51%', top: '62%', size: 2, color: 'purple', delay: '-6s', duration: '20s' },
  { id: 'p7', left: '61%', top: '15%', size: 3, color: 'purple', delay: '-12s', duration: '18s' },
  { id: 'p8', left: '69%', top: '78%', size: 2.5, color: 'gold', delay: '-5s', duration: '22s' },
  { id: 'p9', left: '77%', top: '40%', size: 2, color: 'cyan', delay: '-9s', duration: '17s' },
  { id: 'p10', left: '86%', top: '26%', size: 3, color: 'gold', delay: '-3s', duration: '19s' },
  { id: 'p11', left: '92%', top: '68%', size: 2.5, color: 'purple', delay: '-11s', duration: '16s' },
  { id: 'p12', left: '12%', top: '48%', size: 2, color: 'gold', delay: '-7s', duration: '23s' },
  { id: 'p13', left: '47%', top: '90%', size: 2.5, color: 'cyan', delay: '-13s', duration: '18s' },
  { id: 'p14', left: '82%', top: '86%', size: 2, color: 'purple', delay: '-1s', duration: '20s' }
];

const PARTICLE_COLORS = {
  gold: 'bg-amber-300 shadow-[0_0_10px_rgba(250,204,21,0.85)]',
  purple: 'bg-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.9)]',
  cyan: 'bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.8)]'
};

export function AuroraCyberBackground() {
  return (
    <div
      aria-hidden="true"
      className="aurora-cyber-backdrop hidden dark:block fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {/* 1. Deep Charcoal-Black & Midnight-Navy Volumetric Base */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_90%_70%_at_50%_0%,#0C0924_0%,#050718_48%,#03030A_100%)]" />

      {/* 2. Slow Drifting Royal Purple Aurora Clouds */}
      <div className="aurora-blob-purple-a absolute -top-[18%] -start-[12%] w-[58vw] h-[58vw] max-w-[820px] max-h-[820px] rounded-full" />
      <div className="aurora-blob-purple-b absolute top-[28%] -end-[16%] w-[54vw] h-[54vw] max-w-[780px] max-h-[780px] rounded-full" />
      <div className="aurora-blob-navy-cyan absolute -bottom-[22%] start-[22%] w-[52vw] h-[48vw] max-w-[760px] max-h-[640px] rounded-full" />

      {/* 3. Subtle Breathing Royal Gold Ambient Lights */}
      <div className="aurora-blob-gold-a absolute top-[14%] end-[18%] w-[36vw] h-[36vw] max-w-[520px] max-h-[520px] rounded-full" />
      <div className="aurora-blob-gold-b absolute bottom-[10%] start-[10%] w-[34vw] h-[30vw] max-w-[480px] max-h-[420px] rounded-full" />

      {/* 4. Flowing Purple & Gold Aurora Light Waves + Glowing Electronic Circuit Traces */}
      <svg
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full opacity-55"
      >
        <defs>
          <linearGradient id="bgWavePurple" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9333EA" stopOpacity="0" />
            <stop offset="28%" stopColor="#A855F7" stopOpacity="0.45" />
            <stop offset="52%" stopColor="#E9D5FF" stopOpacity="0.6" />
            <stop offset="76%" stopColor="#7E22CE" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#9333EA" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bgWaveGold" x1="100%" y1="0%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#FACC15" stopOpacity="0" />
            <stop offset="32%" stopColor="#FDE047" stopOpacity="0.34" />
            <stop offset="55%" stopColor="#FEF9C3" stopOpacity="0.48" />
            <stop offset="78%" stopColor="#D97706" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bgCircuitViolet" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#A855F7" stopOpacity="0.06" />
            <stop offset="50%" stopColor="#C084FC" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.08" />
          </linearGradient>
          <filter id="bgSoftGlow" x="-15%" y="-15%" width="130%" height="130%">
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Cinematic Slow Flowing Purple & Gold Waves */}
        <path
          d="M-60 290 C 260 190, 560 390, 920 260 C 1160 175, 1320 265, 1500 215"
          stroke="url(#bgWavePurple)"
          strokeWidth="2.4"
          filter="url(#bgSoftGlow)"
          className="aurora-wave-purple"
        />
        <path
          d="M-60 640 C 310 735, 620 520, 980 650 C 1200 730, 1340 610, 1500 660"
          stroke="url(#bgWaveGold)"
          strokeWidth="2"
          filter="url(#bgSoftGlow)"
          className="aurora-wave-gold"
        />
        <path
          d="M-60 470 C 300 410, 640 540, 1020 445 C 1220 395, 1350 470, 1500 430"
          stroke="url(#bgWavePurple)"
          strokeWidth="1.4"
          strokeOpacity="0.6"
          className="aurora-wave-purple-slow"
        />

        {/* Quiet Glowing Electronic Circuit Traces */}
        <g stroke="url(#bgCircuitViolet)" strokeWidth="1.1">
          <path d="M0 140 H190 L240 190 H410" />
          <path d="M1440 170 H1220 L1170 220 H980" />
          <path d="M0 760 H220 L270 710 H460" />
          <path d="M1440 740 H1210 L1160 690 H960" />
        </g>
        {/* Animated Energy Pulses Along Circuit Traces */}
        <g strokeWidth="1.8" strokeLinecap="round">
          <path d="M0 140 H190 L240 190 H410" stroke="#C084FC" className="aurora-circuit-pulse" />
          <path d="M1440 170 H1220 L1170 220 H980" stroke="#FDE047" className="aurora-circuit-pulse-alt" />
          <path d="M0 760 H220 L270 710 H460" stroke="#38BDF8" className="aurora-circuit-pulse-alt" />
          <path d="M1440 740 H1210 L1160 690 H960" stroke="#C084FC" className="aurora-circuit-pulse" />
        </g>
      </svg>

      {/* 5. Quiet Drifting Digital Particles */}
      <div className="absolute inset-0">
        {DIGITAL_PARTICLES.map((p) => (
          <span
            key={p.id}
            style={{
              left: p.left,
              top: p.top,
              width: `${p.size}px`,
              height: `${p.size}px`,
              animationDelay: p.delay,
              animationDuration: p.duration
            }}
            className={`aurora-particle absolute rounded-full ${PARTICLE_COLORS[p.color]}`}
          />
        ))}
      </div>

      {/* 6. Subtle 3D Architectural Cyber Grid + Edge Depth Vignette */}
      <div className="aurora-depth-grid absolute inset-0 opacity-35" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_85%_80%_at_50%_45%,transparent_48%,rgba(2,2,8,0.68)_100%)]" />
    </div>
  );
}
