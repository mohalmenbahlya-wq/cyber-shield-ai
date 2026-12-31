import React from 'react';
import { CyberEagleWaterShield } from './CyberEagleWaterShield';

export function BrandLogo({ size = 44, showText = true, lightText = false }) {
  const mobileSize = Math.min(size, 36);
  return (
    <div className="group flex items-center gap-2 sm:gap-3 select-none min-w-0">
      {/* Unified Living Watery-Glass Cyber Shield + Swooping Liquid-Titanium Eagle */}
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{
          '--eagle-size-sm': `${mobileSize}px`,
          '--eagle-size-lg': `${size}px`
        }}
      >
        <CyberEagleWaterShield variant="nav" />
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
            <span className="bg-gradient-to-r from-cyan-300 via-sky-300 to-orange-400 bg-clip-text text-transparent">
              AI
            </span>
          </div>
          <div
            className={`text-[8px] sm:text-[10px] tracking-[0.11em] sm:tracking-[0.16em] uppercase font-medium whitespace-nowrap ${
              lightText ? 'text-cyan-200/85' : 'text-slate-500 dark:text-sky-300/80'
            }`}
          >
            Intelligent Security
          </div>
        </div>
      )}
    </div>
  );
}
