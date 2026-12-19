import React from 'react';

function RoyalShieldCrownCrest() {
  return (
    <svg
      viewBox="0 0 180 156"
      fill="none"
      aria-hidden="true"
      className="royal-crest-float w-28 h-24 sm:w-36 sm:h-32 mx-auto"
    >
      <defs>
        <linearGradient id="royalGoldMain" x1="25" y1="8" x2="155" y2="148" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFDF2" />
          <stop offset="22%" stopColor="#FDE68A" />
          <stop offset="48%" stopColor="#EAB308" />
          <stop offset="68%" stopColor="#9A670E" />
          <stop offset="88%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#FFF3C4" />
        </linearGradient>
        <linearGradient id="royalGoldDark" x1="40" y1="30" x2="140" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A16207" />
          <stop offset="50%" stopColor="#451A03" />
          <stop offset="100%" stopColor="#713F12" />
        </linearGradient>
        <linearGradient id="royalPurpleNeon" x1="30" y1="20" x2="150" y2="140" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E9D5FF" />
          <stop offset="35%" stopColor="#C084FC" />
          <stop offset="70%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#581C87" />
        </linearGradient>
        <radialGradient id="shieldCoreBg" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#3B0764" stopOpacity="0.95" />
          <stop offset="58%" stopColor="#120524" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#04020A" />
        </radialGradient>
        <filter id="royalNeonBlur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Ambient Purple-Gold Aura Behind Crest */}
      <ellipse cx="90" cy="86" rx="66" ry="52" fill="#9333EA" fillOpacity="0.16" filter="url(#royalNeonBlur)" />

      {/* Royal 5-Point Sculpted Crown (Gold Metallic + Amethyst Gems) */}
      <g filter="url(#royalNeonBlur)">
        <path
          d="M52 43L43 19L67 31L90 10L113 31L137 19L128 43H52Z"
          fill="url(#royalGoldMain)"
          stroke="#FFF7CC"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M55 43H125L122 50H58L55 43Z" fill="url(#royalGoldDark)" stroke="url(#royalGoldMain)" strokeWidth="1.3" />
        {/* Crown Tip Jewels */}
        <circle cx="90" cy="9" r="3.4" fill="#FDE047" stroke="#FFFBEB" strokeWidth="1" />
        <circle cx="43" cy="18" r="2.6" fill="#C084FC" stroke="#FDE68A" strokeWidth="0.9" />
        <circle cx="137" cy="18" r="2.6" fill="#C084FC" stroke="#FDE68A" strokeWidth="0.9" />
        {/* Crown Center Amethyst Diamond */}
        <path d="M90 24L96 32L90 39L84 32L90 24Z" fill="url(#royalPurpleNeon)" stroke="#FEF08A" strokeWidth="1" />
        <circle cx="68" cy="35" r="2.4" fill="#C084FC" />
        <circle cx="112" cy="35" r="2.4" fill="#C084FC" />
      </g>

      {/* 3D Extruded Outer Cyber Shield Rim */}
      <path
        d="M90 48L142 63V96C142 122 119 141 90 151C61 141 38 122 38 96V63L90 48Z"
        fill="url(#royalGoldDark)"
        stroke="url(#royalGoldMain)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      {/* Neon Purple Inner Bevel Rim */}
      <path
        d="M90 54L135 67V95.5C135 117.5 115 134 90 143.5C65 134 45 117.5 45 95.5V67L90 54Z"
        fill="url(#shieldCoreBg)"
        stroke="url(#royalPurpleNeon)"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* Digital Cyber Circuit Veins Inside Shield */}
      <path
        d="M54 78H66L71 84M126 78H114L109 84M56 106H68L73 101M124 106H112L107 101M90 56V69M90 124V139"
        stroke="#C084FC"
        strokeOpacity="0.6"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <circle cx="54" cy="78" r="2" fill="#E9D5FF" />
      <circle cx="126" cy="78" r="2" fill="#E9D5FF" />
      <circle cx="56" cy="106" r="2" fill="#FDE047" />
      <circle cx="124" cy="106" r="2" fill="#FDE047" />

      {/* 3D Digital Padlock Inside Shield */}
      <g filter="url(#royalNeonBlur)">
        {/* Shackle */}
        <path
          d="M78 90V80C78 73.4 83.4 68 90 68C96.6 68 102 73.4 102 80V90"
          stroke="url(#royalGoldMain)"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Lock Body */}
        <rect
          x="70"
          y="88"
          width="40"
          height="32"
          rx="7"
          fill="url(#royalGoldMain)"
          stroke="#FFF7CC"
          strokeWidth="1.4"
        />
        {/* Inner Purple-Obsidian Core Plate */}
        <rect
          x="75"
          y="93"
          width="30"
          height="22"
          rx="4.5"
          fill="#16062B"
          stroke="#C084FC"
          strokeWidth="1.2"
        />
        {/* Glowing Digital Keyhole */}
        <circle cx="90" cy="101.5" r="3.4" fill="#FDE047" />
        <path d="M90 104.5V110.5" stroke="#E9D5FF" strokeWidth="2.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

function PillarIcon3D({ kind }) {
  if (kind === 'detection') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(34,211,238,0.65)]">
        <defs>
          <linearGradient id="det-bg" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop stopColor="#22D3EE" stopOpacity="0.32" />
            <stop offset="1" stopColor="#2563EB" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="det-ring" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
            <stop stopColor="#67E8F9" />
            <stop offset="1" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="24" fill="url(#det-bg)" stroke="url(#det-ring)" strokeWidth="1.8" />
        <circle cx="32" cy="32" r="16" stroke="#38BDF8" strokeOpacity="0.55" strokeWidth="1.4" strokeDasharray="4 3" />
        <circle cx="32" cy="32" r="8.5" stroke="#67E8F9" strokeWidth="1.5" />
        <path d="M32 32L47 18" stroke="#A5F3FC" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="32" cy="32" r="3.5" fill="#22D3EE" />
        <circle cx="44" cy="21" r="2.8" fill="#34D399" />
        <path d="M16 32H11M53 32H48M32 16V11M32 53V48" stroke="#38BDF8" strokeOpacity="0.7" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'analysis') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(59,130,246,0.68)]">
        <defs>
          <linearGradient id="ana-shield" x1="14" y1="8" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop stopColor="#38BDF8" stopOpacity="0.34" />
            <stop offset="1" stopColor="#1D4ED8" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="ana-stroke" x1="14" y1="8" x2="50" y2="54" gradientUnits="userSpaceOnUse">
            <stop stopColor="#7DD3FC" />
            <stop offset="1" stopColor="#3B82F6" />
          </linearGradient>
        </defs>
        <path
          d="M28 10L44 16V29C44 40 37 48.2 28 52C19 48.2 12 40 12 29V16L28 10Z"
          fill="url(#ana-shield)"
          stroke="url(#ana-stroke)"
          strokeWidth="1.9"
        />
        <path d="M20 26H34M20 32H30M20 38H27" stroke="#BAE6FD" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="41" cy="39" r="9.5" fill="#061432" stroke="#22D3EE" strokeWidth="2.1" />
        <path d="M48 46L55 53" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M37.5 39L40 41.5L44.8 36.5" stroke="#67E8F9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'intelligence') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(99,102,241,0.68)]">
        <defs>
          <linearGradient id="int-core" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop stopColor="#22D3EE" stopOpacity="0.35" />
            <stop offset="1" stopColor="#6366F1" stopOpacity="0.16" />
          </linearGradient>
        </defs>
        <rect x="16" y="16" width="32" height="32" rx="9" fill="url(#int-core)" stroke="#38BDF8" strokeWidth="1.9" />
        <rect x="23" y="23" width="18" height="18" rx="5" fill="#071535" stroke="#67E8F9" strokeWidth="1.7" />
        <circle cx="32" cy="32" r="4" fill="#22D3EE" />
        <path
          d="M24 8V16M32 8V16M40 8V16M24 48V56M32 48V56M40 48V56M8 24H16M8 32H16M8 40H16M48 24H56M48 32H56M48 40H56"
          stroke="#60A5FA"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(16,185,129,0.58)]">
      <defs>
        <linearGradient id="awa-fill" x1="14" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#22D3EE" stopOpacity="0.3" />
          <stop offset="1" stopColor="#10B981" stopOpacity="0.12" />
        </linearGradient>
      </defs>
      <path
        d="M32 9L50 16.5V30.5C50 42.5 42.3 51.3 32 55.5C21.7 51.3 14 42.5 14 30.5V16.5L32 9Z"
        fill="url(#awa-fill)"
        stroke="#22D3EE"
        strokeWidth="1.9"
      />
      <circle cx="32" cy="27" r="7.5" fill="#071836" stroke="#67E8F9" strokeWidth="1.8" />
      <path d="M28.5 38.5H35.5M29.8 42.5H34.2" stroke="#34D399" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 23.5V27.5L34.5 29.5" stroke="#A7F3D0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const PILLARS = [
  {
    id: 'early-detection',
    kind: 'detection',
    glowBar: 'from-cyan-400 via-sky-400 to-blue-500',
    hoverGlow: 'hover:border-cyan-400/65 hover:shadow-[0_20px_50px_-15px_rgba(34,211,238,0.42)]',
    iconHalo: 'from-cyan-500/25 via-blue-500/15 to-transparent border-cyan-400/40',
    title: { ar: 'الاكتشاف المبكر', en: 'Early Detection' },
    desc: {
      ar: 'التعرّف على مؤشرات التهديدات الرقمية.',
      en: 'Identify digital threat indicators early.'
    }
  },
  {
    id: 'security-analysis',
    kind: 'analysis',
    glowBar: 'from-blue-400 via-cyan-400 to-sky-300',
    hoverGlow: 'hover:border-blue-400/65 hover:shadow-[0_20px_50px_-15px_rgba(59,130,246,0.42)]',
    iconHalo: 'from-blue-500/25 via-cyan-500/15 to-transparent border-blue-400/40',
    title: { ar: 'التحليل الأمني', en: 'Security Analysis' },
    desc: {
      ar: 'تحليل الروابط والمخاطر والثغرات.',
      en: 'Analyze links, risks, and vulnerabilities.'
    }
  },
  {
    id: 'cyber-intelligence',
    kind: 'intelligence',
    glowBar: 'from-indigo-400 via-cyan-400 to-blue-400',
    hoverGlow: 'hover:border-indigo-400/65 hover:shadow-[0_20px_50px_-15px_rgba(99,102,241,0.42)]',
    iconHalo: 'from-indigo-500/25 via-cyan-500/15 to-transparent border-indigo-400/40',
    title: { ar: 'الذكاء السيبراني', en: 'Cyber Intelligence' },
    desc: {
      ar: 'تفسير النتائج وتقديم التوصيات.',
      en: 'Interpret findings and deliver recommendations.'
    }
  },
  {
    id: 'digital-awareness',
    kind: 'awareness',
    glowBar: 'from-emerald-400 via-cyan-400 to-blue-500',
    hoverGlow: 'hover:border-emerald-400/65 hover:shadow-[0_20px_50px_-15px_rgba(16,185,129,0.38)]',
    iconHalo: 'from-emerald-500/25 via-cyan-500/15 to-transparent border-emerald-400/40',
    title: { ar: 'الوعي الرقمي', en: 'Digital Awareness' },
    desc: {
      ar: 'تعزيز ثقافة الأمن والحماية.',
      en: 'Strengthen cybersecurity culture and protection.'
    }
  }
];

export function SecurityPillarsSection({ lang = 'ar' }) {
  return (
    <section
      id="digital-safety-pillars"
      className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-6"
    >
      <div className="relative overflow-hidden rounded-[2rem] border border-cyan-400/25 bg-gradient-to-b from-[#040B1F] via-[#071535] to-[#040B1E] p-7 sm:p-10 lg:p-12 shadow-[0_25px_70px_-20px_rgba(6,182,212,0.28)]">
        {/* Subtle Electronic Circuit Lines SVG Overlay */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 420"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
        >
          <path d="M0 70 H210 L250 110 H430" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.45" />
          <circle cx="430" cy="110" r="3" fill="#22D3EE" />
          <path d="M1200 85 H970 L930 125 H760" stroke="#3B82F6" strokeWidth="1" strokeOpacity="0.45" />
          <circle cx="760" cy="125" r="3" fill="#60A5FA" />
          <path d="M0 350 H180 L220 310 H360" stroke="#22D3EE" strokeWidth="1" strokeOpacity="0.3" />
          <path d="M1200 340 H1010 L970 300 H820" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.3" />
        </svg>

        {/* Ambient Neon Blue & Cyan Glows */}
        <div className="pointer-events-none absolute -top-28 start-1/2 -translate-x-1/2 w-[34rem] h-52 rounded-full bg-cyan-500/18 blur-[95px]" />
        <div className="pointer-events-none absolute -bottom-24 -start-20 w-72 h-72 rounded-full bg-blue-600/18 blur-[90px]" />
        <div className="pointer-events-none absolute -bottom-24 -end-20 w-72 h-72 rounded-full bg-cyan-500/15 blur-[90px]" />

        {/* Luminous Top Edge Hairline */}
        <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/80 to-transparent" />

        {/* Luxury Royal 3D Arabic Calligraphy Emblem Stage */}
        <div className="relative z-10 max-w-5xl mx-auto mb-10">
          <div className="royal-emblem-stage relative overflow-hidden rounded-[1.75rem] px-4 sm:px-8 lg:px-12 pt-7 pb-8 sm:pt-9 sm:pb-10 text-center">
            {/* Orbiting Cinematic Neon Purple & Metallic Gold Light Trails */}
            <svg
              viewBox="0 0 1000 320"
              fill="none"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full"
            >
              <defs>
                <linearGradient id="orbitGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#FDE047" stopOpacity="0" />
                  <stop offset="35%" stopColor="#FACC15" stopOpacity="0.95" />
                  <stop offset="50%" stopColor="#FFFDF2" stopOpacity="1" />
                  <stop offset="65%" stopColor="#D97706" stopOpacity="0.9" />
                  <stop offset="100%" stopColor="#FDE047" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="orbitPurpleGrad" x1="100%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#A855F7" stopOpacity="0" />
                  <stop offset="40%" stopColor="#C084FC" stopOpacity="0.95" />
                  <stop offset="55%" stopColor="#F5D0FE" stopOpacity="1" />
                  <stop offset="75%" stopColor="#7E22CE" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#9333EA" stopOpacity="0" />
                </linearGradient>
                <filter id="orbitGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3.5" result="b" />
                  <feMerge>
                    <feMergeNode in="b" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Soft Static Base Ellipses */}
              <ellipse
                cx="500"
                cy="195"
                rx="435"
                ry="88"
                transform="rotate(-4 500 195)"
                stroke="#9333EA"
                strokeOpacity="0.28"
                strokeWidth="1.5"
              />
              <ellipse
                cx="500"
                cy="195"
                rx="410"
                ry="76"
                transform="rotate(4 500 195)"
                stroke="#EAB308"
                strokeOpacity="0.24"
                strokeWidth="1.2"
              />

              {/* Animated Orbiting Luminous Streaks */}
              <ellipse
                cx="500"
                cy="195"
                rx="435"
                ry="88"
                transform="rotate(-4 500 195)"
                stroke="url(#orbitPurpleGrad)"
                strokeWidth="3.2"
                strokeLinecap="round"
                filter="url(#orbitGlow)"
                className="royal-orbit-purple"
              />
              <ellipse
                cx="500"
                cy="195"
                rx="410"
                ry="76"
                transform="rotate(4 500 195)"
                stroke="url(#orbitGoldGrad)"
                strokeWidth="2.8"
                strokeLinecap="round"
                filter="url(#orbitGlow)"
                className="royal-orbit-gold"
              />

              {/* Cinematic Lens Sparkles */}
              <circle cx="122" cy="182" r="2.8" fill="#FEF08A" filter="url(#orbitGlow)" />
              <circle cx="878" cy="176" r="3" fill="#E9D5FF" filter="url(#orbitGlow)" />
              <circle cx="268" cy="98" r="2" fill="#C084FC" filter="url(#orbitGlow)" />
              <circle cx="732" cy="102" r="2.2" fill="#FDE047" filter="url(#orbitGlow)" />
            </svg>

            {/* Luxury Top & Bottom Metallic Hairlines */}
            <div className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/75 to-transparent" />
            <div className="pointer-events-none absolute inset-x-16 bottom-0 h-px bg-gradient-to-r from-transparent via-purple-400/75 to-transparent" />

            {/* Bespoke 3D Cyber Shield + Digital Lock + Royal Crown Crest */}
            <div className="relative z-10 mb-1 sm:mb-2">
              <RoyalShieldCrownCrest />
            </div>

            {/* Monumental 3-Layer 3D Metallic Gold + Neon Purple Typography */}
            <div className="relative z-10 flex justify-center items-center overflow-visible">
              <div className="relative inline-grid place-items-center max-w-full overflow-visible">
                {/* Back 3D Metallic Depth + Neon Purple Aura */}
                <span
                  aria-hidden="true"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className={`col-start-1 row-start-1 select-none pointer-events-none royal-3d-depth ${
                    lang === 'ar'
                      ? 'royal-arabic-type text-4xl sm:text-6xl lg:text-[4.4rem]'
                      : 'royal-latin-type text-2xl sm:text-5xl lg:text-6xl font-extrabold'
                  }`}
                >
                  {lang === 'ar' ? 'أمانك الرقمي — أولويتنا' : 'Your Digital Safety — Our Priority'}
                </span>

                {/* Main Semantic Heading: Royal Metallic Gold Sculpted Face */}
                <h2
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className={`col-start-1 row-start-1 relative z-10 royal-3d-gold-face ${
                    lang === 'ar'
                      ? 'royal-arabic-type text-4xl sm:text-6xl lg:text-[4.4rem]'
                      : 'royal-latin-type text-2xl sm:text-5xl lg:text-6xl font-extrabold'
                  }`}
                >
                  {lang === 'ar' ? 'أمانك الرقمي — أولويتنا' : 'Your Digital Safety — Our Priority'}
                </h2>

                {/* Animated Cinematic Light Sweep Reflection */}
                <span
                  aria-hidden="true"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className={`col-start-1 row-start-1 relative z-20 select-none pointer-events-none royal-3d-shine ${
                    lang === 'ar'
                      ? 'royal-arabic-type text-4xl sm:text-6xl lg:text-[4.4rem]'
                      : 'royal-latin-type text-2xl sm:text-5xl lg:text-6xl font-extrabold'
                  }`}
                >
                  {lang === 'ar' ? 'أمانك الرقمي — أولويتنا' : 'Your Digital Safety — Our Priority'}
                </span>
              </div>
            </div>
          </div>

          {/* Section Subtitle Below Royal Emblem */}
          <p className="text-center text-sm sm:text-base lg:text-lg text-slate-300/95 leading-relaxed mt-6 max-w-3xl mx-auto">
            {lang === 'ar'
              ? 'منصة متكاملة للحماية والتحليل في عالم الأمن السيبراني.'
              : 'An integrated platform for protection and analysis in the world of cybersecurity.'}
          </p>
          <div className="mx-auto mt-3.5 w-32 h-1 rounded-full bg-gradient-to-r from-purple-500 via-amber-300 to-cyan-400 shadow-[0_0_18px_rgba(168,85,247,0.7)]" />
        </div>

        {/* 4 Balanced Futuristic Glassmorphism Cards */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {PILLARS.map((pillar) => (
            <div
              key={pillar.id}
              className={`group relative overflow-hidden rounded-2xl border border-cyan-400/20 bg-white/[0.04] backdrop-blur-xl p-6 flex flex-col items-center text-center transition-all duration-300 hover:-translate-y-1.5 hover:bg-white/[0.07] ${pillar.hoverGlow}`}
            >
              {/* Top Luminous Hover Accent Line */}
              <div
                className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${pillar.glowBar} opacity-50 group-hover:opacity-100 transition-opacity duration-300`}
              />

              {/* Subtle Inner Corner Sheen */}
              <div className="pointer-events-none absolute -top-12 -end-12 w-28 h-28 rounded-full bg-cyan-400/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

              {/* 3D Glowing Pedestal Icon */}
              <div
                className={`relative mb-5 w-20 h-20 rounded-2xl bg-gradient-to-br ${pillar.iconHalo} border flex items-center justify-center shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_12px_28px_-8px_rgba(6,182,212,0.4)] transition-transform duration-300 group-hover:scale-110`}
              >
                <PillarIcon3D kind={pillar.kind} />
              </div>

              {/* Card Title & Description */}
              <h3 className="font-display text-lg sm:text-xl font-bold text-white group-hover:text-cyan-200 transition-colors">
                {pillar.title[lang]}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300/90 mt-2.5 leading-relaxed">
                {pillar.desc[lang]}
              </p>

              {/* Subtle Bottom Neon Indicator */}
              <div className="mt-5 w-10 h-0.5 rounded-full bg-cyan-400/35 group-hover:w-16 group-hover:bg-cyan-300 transition-all duration-300" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
