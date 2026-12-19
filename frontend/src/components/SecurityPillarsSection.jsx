import React from 'react';
import { OfficialHeroLogoLed } from './OfficialHeroLogoLed';
import { GreatIraqSection } from './GreatIraqSection';

export function SecurityPillarsSection({ lang = 'ar' }) {
  return (
    <section
      id="digital-safety-pillars"
      className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-6"
    >
      <div className="relative overflow-hidden rounded-[2rem] border border-sky-400/20 bg-gradient-to-b from-[#040A18] via-[#060B20] to-[#070822] p-6 sm:p-10 lg:p-12 shadow-[0_25px_75px_-20px_rgba(56,189,248,0.22),0_18px_60px_-20px_rgba(147,51,234,0.28)]">
        {/* Subtle Electronic Circuit Lines SVG Overlay (Harmonized Electric Blue & Purple) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 420"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
        >
          <path d="M0 70 H210 L250 110 H430" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.48" />
          <circle cx="430" cy="110" r="3" fill="#38BDF8" />
          <path d="M1200 85 H970 L930 125 H760" stroke="#A855F7" strokeWidth="1" strokeOpacity="0.45" />
          <circle cx="760" cy="125" r="3" fill="#C084FC" />
          <path d="M0 350 H180 L220 310 H360" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.35" />
          <path d="M1200 340 H1010 L970 300 H820" stroke="#A855F7" strokeWidth="1" strokeOpacity="0.35" />
        </svg>

        {/* Ambient Electric Blue & Soft Royal Purple Glows */}
        <div className="pointer-events-none absolute -top-28 start-1/2 -translate-x-1/2 w-[38rem] h-56 rounded-full bg-sky-500/16 blur-[105px]" />
        <div className="pointer-events-none absolute -bottom-24 -start-20 w-80 h-80 rounded-full bg-purple-700/20 blur-[95px]" />
        <div className="pointer-events-none absolute -bottom-24 -end-20 w-80 h-80 rounded-full bg-sky-600/14 blur-[95px]" />

        {/* Luminous Top Edge Hairline */}
        <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/80 via-50% to-purple-400/75" />

        {/* Official CYBER SHIELD AI 3D Silver Eagle & Shield Hero Lockup (Preserved Untouched) */}
        <div className="relative z-10 max-w-5xl mx-auto mb-9">
          <h2 className="sr-only">
            {lang === 'ar'
              ? 'CYBER SHIELD AI — أمانك الرقمي أولويتنا'
              : 'CYBER SHIELD AI — Your Digital Safety Is Our Priority'}
          </h2>

          <div className="relative flex flex-col items-center">
            {/* Soft Electric-Blue & Violet Atmospheric Aura Behind Official Lockup */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-6 top-1/2 -translate-y-1/2 h-[82%] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.22)_0%,rgba(168,85,247,0.16)_46%,transparent_76%)] blur-3xl"
            />

            {/* Frameless Edge-Feathered Official CYBER SHIELD AI Lockup with Animated LED Effects & Royal Eagle Awakening Audio */}
            <OfficialHeroLogoLed lang={lang} />

            {/* Subtle Luminous Reflection Bar Under Lockup */}
            <div className="relative z-10 mt-3 flex items-center justify-center gap-2">
              <span className="h-px w-16 sm:w-24 bg-gradient-to-r from-transparent to-sky-400/80" />
              <span className="w-2 h-2 rotate-45 bg-gradient-to-tr from-sky-400 to-purple-400 shadow-[0_0_12px_rgba(56,189,248,0.9)]" />
              <span className="h-px w-16 sm:w-24 bg-gradient-to-l from-transparent to-purple-400/80" />
            </div>
          </div>

          {/* Concise Section Subtitle */}
          <p className="text-center text-sm sm:text-base text-slate-300/90 leading-relaxed mt-4 max-w-2xl mx-auto">
            {lang === 'ar'
              ? 'منصة متكاملة للحماية والتحليل في عالم الأمن السيبراني.'
              : 'An integrated platform for protection and analysis in the world of cybersecurity.'}
          </p>
        </div>

        {/* Patriotic 3D Metallic Showcase: Great Iraq (Replaced the 4 Pillar Cards Only) */}
        <GreatIraqSection lang={lang} />
      </div>
    </section>
  );
}
