import React from 'react';
import { Link } from 'react-router-dom';

function updateSpotlightCoords(e) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
}

export function GlowingServiceCard({ to, className = '', children }) {
  return (
    <Link
      to={to}
      onMouseMove={updateSpotlightCoords}
      className="luxury-hover-card group block h-full shadow-[0_8px_28px_-20px_rgba(0,0,0,0.2)] dark:shadow-[0_20px_50px_-28px_rgba(0,0,0,0.85)]"
    >
      <div
        className={`luxury-hover-inner flex flex-col justify-between bg-white dark:bg-[#0B0E17] p-5 sm:p-6 ${className}`}
      >
        {children}
      </div>
    </Link>
  );
}
