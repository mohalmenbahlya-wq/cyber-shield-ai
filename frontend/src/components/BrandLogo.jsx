import React from 'react';

export function BrandLogo({ size = 38, showText = true, lightText = false }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <div className="absolute inset-0 rounded-xl bg-gradient-to-tr from-blue-600/35 to-cyan-400/35 blur-md" />
        <svg
          viewBox="0 0 48 48"
          width={size}
          height={size}
          className="relative drop-shadow-[0_0_12px_rgba(34,211,238,0.45)]"
          fill="none"
        >
          <defs>
            <linearGradient id="cs-shield-grad" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2563EB" />
              <stop offset="55%" stopColor="#06B6D4" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          <path
            d="M24 3L7 10.2V22.4C7 33.4 14.3 42.3 24 45C33.7 42.3 41 33.4 41 22.4V10.2L24 3Z"
            fill="#071126"
            stroke="url(#cs-shield-grad)"
            strokeWidth="2.5"
          />
          <path
            d="M24 9.5L13 14.3V22.2C13 29.8 17.7 36.1 24 38.3C30.3 36.1 35 29.8 35 22.2V14.3L24 9.5Z"
            fill="url(#cs-shield-grad)"
            fillOpacity="0.16"
          />
          <circle cx="24" cy="22" r="5" stroke="#22D3EE" strokeWidth="2" />
          <path d="M24 14V17M24 27V30M16 22H19M29 22H32" stroke="#60A5FA" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
      {showText && (
        <div className="leading-tight">
          <div
            className={`font-display font-bold tracking-wider text-base sm:text-lg ${
              lightText ? 'text-white' : 'text-slate-900 dark:text-white'
            }`}
          >
            CYBER SHIELD <span className="text-cyan-500 dark:text-cyan-400">AI</span>
          </div>
          <div
            className={`text-[10px] tracking-[0.16em] uppercase font-medium ${
              lightText ? 'text-cyan-200/80' : 'text-slate-500 dark:text-cyan-300/75'
            }`}
          >
            Intelligent Security
          </div>
        </div>
      )}
    </div>
  );
}
