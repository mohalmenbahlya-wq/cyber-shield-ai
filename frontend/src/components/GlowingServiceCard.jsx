import React from 'react';
import { BorderBeamCard } from './BorderBeamCard';

export function GlowingServiceCard({
  to,
  moduleId,
  accent,
  index = 0,
  duration = 8,
  className = '',
  children
}) {
  return (
    <BorderBeamCard
      to={to}
      moduleId={moduleId}
      accent={accent}
      index={index}
      duration={duration}
      radius="md"
      className="h-full shadow-[0_8px_28px_-20px_rgba(0,0,0,0.2)] dark:shadow-[0_20px_50px_-28px_rgba(0,0,0,0.85)]"
      surfaceClassName={`flex flex-col justify-between bg-white dark:bg-[#0B0E17] p-5 sm:p-6 ${className}`}
    >
      {children}
    </BorderBeamCard>
  );
}
