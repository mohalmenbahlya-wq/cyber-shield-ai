import React from 'react';
import { GreatIraqSection } from './GreatIraqSection';

export function SecurityPillarsSection({ lang = 'ar' }) {
  return (
    <section
      id="digital-safety-pillars"
      className="relative max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-6"
    >
      <div className="relative overflow-hidden rounded-[2rem] border border-sky-400/20 bg-gradient-to-b from-[#040A18] via-[#060B20] to-[#070822] p-6 sm:p-10 lg:p-12 shadow-[0_25px_75px_-20px_rgba(56,189,248,0.22),0_18px_60px_-20px_rgba(147,51,234,0.28)]">
        {/* Subtle Electronic Circuit Lines SVG Overlay */}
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

        {/* Patriotic 3D Metallic Showcase: Great Iraq */}
        <GreatIraqSection lang={lang} />
      </div>
    </section>
  );
}
