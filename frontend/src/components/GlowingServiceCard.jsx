import React from 'react';
import { Link } from 'react-router-dom';

export function GlowingServiceCard({ to, className = '', children }) {
  return (
    <Link
      to={to}
      className={`group flex flex-col justify-between h-full rounded-2xl bg-white dark:bg-[#0B0E17] border border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/25 p-5 sm:p-6 transition-all duration-300 hover:-translate-y-0.5 shadow-[0_8px_28px_-20px_rgba(0,0,0,0.2)] dark:shadow-[0_20px_50px_-28px_rgba(0,0,0,0.85)] ${className}`}
    >
      {children}
    </Link>
  );
}
