import React from 'react';

export function AcademicLogos({ size = 'sm', className = '' }) {
  const isLarge = size === 'lg';
  const slotClass = isLarge
    ? 'w-28 h-28 sm:w-44 sm:h-44 md:w-48 md:h-48'
    : size === 'md'
    ? 'w-12 h-12 sm:w-14 sm:h-14'
    : 'w-9 h-9 sm:w-11 sm:h-11';

  const gapClass = isLarge ? 'gap-4 sm:gap-10' : 'gap-2.5 sm:gap-3.5';
  const dividerHeight = isLarge ? 'h-24 sm:h-32' : 'h-7';

  return (
    <div className={`emblem-3d-stage max-w-full inline-flex items-center justify-center shrink-0 ${gapClass} ${className}`}>
      {/* University Emblem — Transparent PNG, No Background, 3D Floating Depth */}
      <div className={`relative ${slotClass} flex flex-col items-center justify-center`}>
        <img
          src="/logos/university-logo.png"
          alt="Al-Mustaqbal University Logo"
          decoding="async"
          className={`max-w-full max-h-full w-auto h-auto object-contain ${
            isLarge ? 'emblem-3d-left' : 'drop-shadow-[0_4px_10px_rgba(56,189,248,0.35)]'
          }`}
        />
        {isLarge && (
          <span
            aria-hidden="true"
            className="pointer-events-none -mt-1 h-3 w-24 rounded-full bg-sky-300/25 blur-lg"
          />
        )}
      </div>

      <span
        aria-hidden="true"
        className={`w-px ${dividerHeight} bg-gradient-to-b from-transparent via-sky-200/35 to-transparent shrink-0`}
      />

      {/* College Emblem — Transparent PNG, No Background, 3D Floating Depth */}
      <div className={`relative ${slotClass} flex flex-col items-center justify-center`}>
        <img
          src="/logos/college-logo.png"
          alt="College of Technical Engineering Logo"
          decoding="async"
          className={`max-w-full max-h-full w-auto h-auto object-contain ${
            isLarge ? 'emblem-3d-right' : 'drop-shadow-[0_4px_10px_rgba(56,189,248,0.35)]'
          }`}
        />
        {isLarge && (
          <span
            aria-hidden="true"
            className="pointer-events-none -mt-1 h-3 w-24 rounded-full bg-cyan-400/25 blur-lg"
          />
        )}
      </div>
    </div>
  );
}
