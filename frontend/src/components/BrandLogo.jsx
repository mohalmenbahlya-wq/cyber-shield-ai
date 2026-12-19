import React from 'react';

export function BrandLogo({ size = 44, showText = true, lightText = false }) {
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
