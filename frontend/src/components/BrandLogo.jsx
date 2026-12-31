import React, { useId } from 'react';

export function BrandLogo({ size = 44, showText = true, lightText = false }) {
  const uid = useId();
  const eyeGradId = `miniLedEye-${uid.replace(/:/g, '')}`;
  const mobileSize = Math.min(size, 36);
  return (
    <div className="group flex items-center gap-2 sm:gap-3 select-none min-w-0">
      {/* 3D Metallic Chrome Eagle-in-Shield Emblem (Transparent PNG with Electric Blue & Purple Glow) */}
      <div
        className="brand-eagle-stage relative flex items-center justify-center shrink-0"
        style={{
          '--eagle-size-sm': `${mobileSize}px`,
          '--eagle-size-lg': `${size}px`
        }}
      >
        {/* Seamless Electric Blue & Royal Purple Ambient Aura (No box background) */}
        <span aria-hidden="true" className="brand-eagle-aura" />

        {/* 3D Floating Shield Image */}
        <div className="brand-eagle-3d relative w-full h-full flex items-center justify-center">
          <img
            src="/logos/cyber-shield-official-crest.png"
            alt="CYBER SHIELD AI Official Crest"
            width={size}
            height={size}
            decoding="async"
            draggable="false"
            className="brand-eagle-img w-full h-full object-contain pointer-events-none"
          />
          {/* Masked Metallic Chrome Sheen Sweep strictly on shield silhouette */}
          <span aria-hidden="true" className="brand-eagle-sheen" />
          {/* Synchronized Micro LED Overlay on Compact Crest (Eagle Eye Pulse + Padlock Glow) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 512 512"
            fill="none"
            className="pointer-events-none absolute inset-0 w-full h-full mix-blend-screen"
          >
            <defs>
              <radialGradient id={eyeGradId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
                <stop offset="35%" stopColor="#38BDF8" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
              </radialGradient>
            </defs>
            {/* Eagle Eye Living Electric-Blue Pulse */}
            <circle cx="321.6" cy="146" r="24" fill={`url(#${eyeGradId})`} className="led-eye-halo" />
            <circle cx="321.6" cy="146" r="6" fill="#E0F2FE" className="led-eye-iris" />
            {/* Lower Shield Padlock & Circuit Blue LED Breathe */}
            <ellipse cx="263.6" cy="358" rx="44" ry="48" fill={`url(#${eyeGradId})`} className="led-padlock-aura" />
          </svg>
        </div>
      </div>

      {showText && (
        <div className="leading-tight min-w-0">
          <div
            className={`font-display font-bold tracking-normal sm:tracking-wider text-[13px] sm:text-lg whitespace-nowrap ${
              lightText
                ? 'text-white'
                : 'text-slate-900 dark:bg-gradient-to-r dark:from-white dark:via-slate-200 dark:to-slate-300 dark:bg-clip-text dark:text-transparent'
            }`}
          >
            CYBER SHIELD{' '}
            <span className="bg-gradient-to-r from-sky-400 via-cyan-300 to-purple-400 bg-clip-text text-transparent">
              AI
            </span>
          </div>
          <div
            className={`text-[8px] sm:text-[10px] tracking-[0.11em] sm:tracking-[0.16em] uppercase font-medium whitespace-nowrap ${
              lightText ? 'text-purple-200/85' : 'text-slate-500 dark:text-sky-300/80'
            }`}
          >
            Intelligent Security
          </div>
        </div>
      )}
    </div>
  );
}
