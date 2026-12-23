import React from 'react';

// Ultra-lightweight GPU-friendly Obsidian ambient backdrop.
// Zero per-frame SVG feGaussianBlur or giant blurred animating layers = silky 60fps scrolling on mobile & desktop!
export function AuroraCyberBackground() {
  return (
    <div
      aria-hidden="true"
      className="hidden dark:block fixed inset-0 z-0 pointer-events-none select-none"
      style={{
        background: [
          'radial-gradient(62% 48% at 14% 6%, rgba(88, 28, 135, 0.22) 0%, transparent 72%)',
          'radial-gradient(50% 42% at 88% 18%, rgba(251, 191, 36, 0.08) 0%, transparent 68%)',
          'radial-gradient(55% 45% at 80% 82%, rgba(14, 165, 233, 0.11) 0%, transparent 70%)',
          'radial-gradient(70% 55% at 50% 0%, #0C0924 0%, #050718 52%, #03030A 100%)'
        ].join(', ')
      }}
    />
  );
}
