import React from 'react';

function PillarIcon3D({ kind }) {
  if (kind === 'detection') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(168,85,247,0.72)]">
        <defs>
          <linearGradient id="det-bg" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop stopColor="#C084FC" stopOpacity="0.34" />
            <stop offset="1" stopColor="#6B21A8" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="det-ring" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
            <stop stopColor="#E9D5FF" />
            <stop offset="0.55" stopColor="#A855F7" />
            <stop offset="1" stopColor="#FACC15" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="24" fill="url(#det-bg)" stroke="url(#det-ring)" strokeWidth="1.8" />
        <circle cx="32" cy="32" r="16" stroke="#C084FC" strokeOpacity="0.58" strokeWidth="1.4" strokeDasharray="4 3" />
        <circle cx="32" cy="32" r="8.5" stroke="#E9D5FF" strokeWidth="1.5" />
        <path d="M32 32L47 18" stroke="#FDE68A" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="32" cy="32" r="3.5" fill="#C084FC" />
        <circle cx="44" cy="21" r="2.8" fill="#FDE047" />
        <path d="M16 32H11M53 32H48M32 16V11M32 53V48" stroke="#A855F7" strokeOpacity="0.78" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 'analysis') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(168,85,247,0.72)]">
        <defs>
          <linearGradient id="ana-shield" x1="14" y1="8" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop stopColor="#C084FC" stopOpacity="0.34" />
            <stop offset="1" stopColor="#581C87" stopOpacity="0.12" />
          </linearGradient>
          <linearGradient id="ana-stroke" x1="14" y1="8" x2="50" y2="54" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F3E8FF" />
            <stop offset="0.6" stopColor="#A855F7" />
            <stop offset="1" stopColor="#FACC15" />
          </linearGradient>
        </defs>
        <path
          d="M28 10L44 16V29C44 40 37 48.2 28 52C19 48.2 12 40 12 29V16L28 10Z"
          fill="url(#ana-shield)"
          stroke="url(#ana-stroke)"
          strokeWidth="1.9"
        />
        <path d="M20 26H34M20 32H30M20 38H27" stroke="#E9D5FF" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="41" cy="39" r="9.5" fill="#140729" stroke="#C084FC" strokeWidth="2.1" />
        <path d="M48 46L55 53" stroke="#FDE047" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M37.5 39L40 41.5L44.8 36.5" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (kind === 'intelligence') {
    return (
      <svg viewBox="0 0 64 64" fill="none" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(168,85,247,0.72)]">
        <defs>
          <linearGradient id="int-core" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop stopColor="#C084FC" stopOpacity="0.36" />
            <stop offset="1" stopColor="#6D28D9" stopOpacity="0.16" />
          </linearGradient>
          <linearGradient id="int-stroke" x1="16" y1="16" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop stopColor="#E9D5FF" />
            <stop offset="0.6" stopColor="#A855F7" />
            <stop offset="1" stopColor="#FACC15" />
          </linearGradient>
        </defs>
        <rect x="16" y="16" width="32" height="32" rx="9" fill="url(#int-core)" stroke="url(#int-stroke)" strokeWidth="1.9" />
        <rect x="23" y="23" width="18" height="18" rx="5" fill="#16072E" stroke="#D8B4FE" strokeWidth="1.7" />
        <circle cx="32" cy="32" r="4" fill="#FDE047" />
        <path
          d="M24 8V16M32 8V16M40 8V16M24 48V56M32 48V56M40 48V56M8 24H16M8 32H16M8 40H16M48 24H56M48 32H56M48 40H56"
          stroke="#C084FC"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 64 64" fill="none" className="w-12 h-12 drop-shadow-[0_0_16px_rgba(168,85,247,0.72)]">
      <defs>
        <linearGradient id="awa-fill" x1="14" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C084FC" stopOpacity="0.32" />
          <stop offset="1" stopColor="#581C87" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id="awa-stroke" x1="14" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F3E8FF" />
          <stop offset="0.58" stopColor="#A855F7" />
          <stop offset="1" stopColor="#FACC15" />
        </linearGradient>
      </defs>
      <path
        d="M32 9L50 16.5V30.5C50 42.5 42.3 51.3 32 55.5C21.7 51.3 14 42.5 14 30.5V16.5L32 9Z"
        fill="url(#awa-fill)"
        stroke="url(#awa-stroke)"
        strokeWidth="1.9"
      />
      <circle cx="32" cy="27" r="7.5" fill="#15072B" stroke="#E9D5FF" strokeWidth="1.8" />
      <path d="M28.5 38.5H35.5M29.8 42.5H34.2" stroke="#FDE047" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 23.5V27.5L34.5 29.5" stroke="#FDE68A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const PILLARS = [
  {
    id: 'early-detection',
    kind: 'detection',
    glowBar: 'from-purple-500/85 via-amber-300/80 to-fuchsia-400/85',
    hoverGlow:
      'hover:border-purple-300/65 hover:shadow-[0_22px_54px_-14px_rgba(168,85,247,0.52),0_0_24px_-8px_rgba(250,204,21,0.25)]',
    iconHalo: 'from-purple-500/28 via-fuchsia-500/14 to-[#120726]/80 border-purple-300/35',
    title: { ar: 'الاكتشاف المبكر', en: 'Early Detection' },
    desc: {
      ar: 'التعرّف على مؤشرات التهديدات الرقمية.',
      en: 'Identify digital threat indicators early.'
    }
  },
  {
    id: 'security-analysis',
    kind: 'analysis',
    glowBar: 'from-fuchsia-400/85 via-purple-400/85 to-amber-300/80',
    hoverGlow:
      'hover:border-purple-300/65 hover:shadow-[0_22px_54px_-14px_rgba(168,85,247,0.52),0_0_24px_-8px_rgba(250,204,21,0.25)]',
    iconHalo: 'from-violet-500/28 via-purple-500/14 to-[#120726]/80 border-purple-300/35',
    title: { ar: 'التحليل الأمني', en: 'Security Analysis' },
    desc: {
      ar: 'تحليل الروابط والمخاطر والثغرات.',
      en: 'Analyze links, risks, and vulnerabilities.'
    }
  },
  {
    id: 'cyber-intelligence',
    kind: 'intelligence',
    glowBar: 'from-amber-300/80 via-purple-400/85 to-violet-500/85',
    hoverGlow:
      'hover:border-purple-300/65 hover:shadow-[0_22px_54px_-14px_rgba(168,85,247,0.52),0_0_24px_-8px_rgba(250,204,21,0.25)]',
    iconHalo: 'from-purple-500/28 via-indigo-500/14 to-[#120726]/80 border-purple-300/35',
    title: { ar: 'الذكاء السيبراني', en: 'Cyber Intelligence' },
    desc: {
      ar: 'تفسير النتائج وتقديم التوصيات.',
      en: 'Interpret findings and deliver recommendations.'
    }
  },
  {
    id: 'digital-awareness',
    kind: 'awareness',
    glowBar: 'from-purple-400/85 via-amber-300/80 to-purple-500/85',
    hoverGlow:
      'hover:border-purple-300/65 hover:shadow-[0_22px_54px_-14px_rgba(168,85,247,0.52),0_0_24px_-8px_rgba(250,204,21,0.25)]',
    iconHalo: 'from-fuchsia-500/26 via-purple-500/14 to-[#120726]/80 border-purple-300/35',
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
      <div className="relative overflow-hidden rounded-[2rem] border border-purple-400/25 bg-gradient-to-b from-[#070416] via-[#0C0826] to-[#050C22] p-7 sm:p-10 lg:p-12 shadow-[0_25px_75px_-20px_rgba(147,51,234,0.32)]">
        {/* Subtle Electronic Circuit Lines SVG Overlay (Harmonized Violet & Gold) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 420"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
        >
          <path d="M0 70 H210 L250 110 H430" stroke="#A855F7" strokeWidth="1" strokeOpacity="0.48" />
          <circle cx="430" cy="110" r="3" fill="#C084FC" />
          <path d="M1200 85 H970 L930 125 H760" stroke="#A855F7" strokeWidth="1" strokeOpacity="0.45" />
          <circle cx="760" cy="125" r="3" fill="#FDE047" />
          <path d="M0 350 H180 L220 310 H360" stroke="#9333EA" strokeWidth="1" strokeOpacity="0.35" />
          <path d="M1200 340 H1010 L970 300 H820" stroke="#C084FC" strokeWidth="1" strokeOpacity="0.35" />
        </svg>

        {/* Ambient Royal Purple & Subtle Gold Aurora Glows */}
        <div className="pointer-events-none absolute -top-28 start-1/2 -translate-x-1/2 w-[36rem] h-56 rounded-full bg-purple-600/22 blur-[100px]" />
        <div className="pointer-events-none absolute -bottom-24 -start-20 w-80 h-80 rounded-full bg-purple-700/20 blur-[95px]" />
        <div className="pointer-events-none absolute -bottom-24 -end-20 w-80 h-80 rounded-full bg-fuchsia-600/14 blur-[95px]" />

        {/* Luminous Top Edge Hairline */}
        <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-purple-400/80 via-50% to-amber-300/60" />

        {/* Seamless Floating Royal 3D Gold & Neon Purple Banner (Frameless Native Integration) */}
        <div className="relative z-10 max-w-6xl mx-auto mb-10">
          <h2 className="sr-only">
            {lang === 'ar' ? 'أمانك الرقمي — أولويتنا' : 'Your Digital Safety — Our Priority'}
          </h2>

          <div className="royal-banner-integrated relative py-2 sm:py-4">
            {/* Ambient Royal Purple, Warm Gold & Cyan Atmospheric Halo Behind Emblem */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-6 top-1/2 -translate-y-1/2 h-[82%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(147,51,234,0.28)_0%,rgba(234,179,8,0.12)_38%,rgba(34,211,238,0.08)_62%,transparent_78%)] blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute start-[18%] top-1/2 -translate-y-1/2 w-56 h-40 rounded-full bg-purple-600/20 blur-[70px]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute end-[18%] top-1/2 -translate-y-1/2 w-64 h-40 rounded-full bg-amber-400/12 blur-[75px]"
            />

            {/* Ultra-Subtle Transparent Cyber Circuit & Electronic Lines Behind Emblem */}
            <svg
              aria-hidden="true"
              viewBox="0 0 1200 380"
              fill="none"
              preserveAspectRatio="none"
              className="pointer-events-none absolute -inset-x-4 inset-y-0 w-[calc(100%+2rem)] h-full opacity-20"
            >
              <path d="M0 110 H145 L185 150 H320" stroke="#A855F7" strokeWidth="1" strokeOpacity="0.65" />
              <circle cx="320" cy="150" r="2.5" fill="#C084FC" />
              <path d="M0 265 H115 L155 225 H265" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.55" />
              <circle cx="265" cy="225" r="2.2" fill="#38BDF8" />
              <path d="M1200 105 H1045 L1005 145 H875" stroke="#FACC15" strokeWidth="1" strokeOpacity="0.55" />
              <circle cx="875" cy="145" r="2.5" fill="#FDE047" />
              <path d="M1200 265 H1075 L1035 225 H915" stroke="#A855F7" strokeWidth="1" strokeOpacity="0.6" />
              <circle cx="915" cy="225" r="2.2" fill="#E9D5FF" />
              <ellipse cx="600" cy="190" rx="515" ry="132" stroke="#38BDF8" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="6 10" />
            </svg>

            {/* Frameless Edge-Feathered Emblem Layer */}
            <div className="royal-banner-feather overflow-hidden">
              <img
                src="/banners/digital-safety-royal-banner.jpg"
                alt="أمانك الرقمي — أولويتنا"
                width={2000}
                height={666}
                loading="eager"
                decoding="async"
                className="royal-banner-img w-full h-auto block select-none"
              />

              {/* Elegant Animated Light Beam Sweeping Over Emblem (Feathered With Edges) */}
              <div aria-hidden="true" className="royal-banner-sheen" />
            </div>

            {/* Subtle Floating Ground Shadow Glow Under Emblem */}
            <div
              aria-hidden="true"
              className="pointer-events-none mx-auto -mt-3 h-5 w-3/4 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(147,51,234,0.34)_0%,rgba(6,182,212,0.14)_52%,transparent_75%)] blur-xl"
            />
          </div>

          {/* Section Subtitle Below Royal Banner */}
          <p className="text-center text-sm sm:text-base lg:text-lg text-purple-100/85 leading-relaxed mt-6 max-w-3xl mx-auto">
            {lang === 'ar'
              ? 'منصة متكاملة للحماية والتحليل في عالم الأمن السيبراني.'
              : 'An integrated platform for protection and analysis in the world of cybersecurity.'}
          </p>
          <div className="mx-auto mt-3.5 w-32 h-1 rounded-full bg-gradient-to-r from-purple-500 via-amber-300 to-purple-400 shadow-[0_0_18px_rgba(168,85,247,0.75)]" />
        </div>

        {/* 4 Royal Purple Cyber Luxury Glassmorphism Cards */}
        <div className="relative z-10">
          {/* Soft Royal Purple Aurora Behind the 4 Cards */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-6 top-1/2 -translate-y-1/2 h-44 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(147,51,234,0.28)_0%,rgba(192,132,252,0.12)_45%,rgba(250,204,21,0.06)_68%,transparent_80%)] blur-3xl"
          />

          <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {PILLARS.map((pillar) => (
              <div
                key={pillar.id}
                className={`group relative overflow-hidden rounded-2xl border border-purple-400/25 bg-gradient-to-b from-[#170C36]/90 via-[#100727]/85 to-[#0B061E]/90 backdrop-blur-xl p-6 flex flex-col items-center text-center transition-all duration-300 hover:-translate-y-1.5 hover:from-[#1D0F42]/95 hover:via-[#140932]/90 ${pillar.hoverGlow}`}
              >
                {/* Top Luminous Purple & Gold Accent Line */}
                <div
                  className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${pillar.glowBar} opacity-55 group-hover:opacity-100 transition-opacity duration-300`}
                />

                {/* Subtle Inner Royal Purple & Gold Corner Sheen */}
                <div className="pointer-events-none absolute -top-12 -end-12 w-28 h-28 rounded-full bg-purple-400/18 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                <div className="pointer-events-none absolute -bottom-12 -start-12 w-24 h-24 rounded-full bg-amber-300/10 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                {/* Royal Purple Glass Icon Pedestal */}
                <div
                  className={`relative mb-5 w-20 h-20 rounded-2xl bg-gradient-to-br ${pillar.iconHalo} border flex items-center justify-center shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),0_12px_28px_-8px_rgba(147,51,234,0.48)] transition-transform duration-300 group-hover:scale-110`}
                >
                  <PillarIcon3D kind={pillar.kind} />
                </div>

                {/* Card Title & Light Lavender Description */}
                <h3 className="font-display text-lg sm:text-xl font-bold text-white group-hover:text-amber-200 transition-colors">
                  {pillar.title[lang]}
                </h3>
                <p className="text-xs sm:text-sm text-purple-100/80 mt-2.5 leading-relaxed">
                  {pillar.desc[lang]}
                </p>

                {/* Subtle Bottom Royal Purple & Gold Indicator */}
                <div className="mt-5 w-10 h-0.5 rounded-full bg-gradient-to-r from-purple-400/60 via-amber-300/75 to-purple-400/60 group-hover:w-16 group-hover:via-amber-200 transition-all duration-300" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
