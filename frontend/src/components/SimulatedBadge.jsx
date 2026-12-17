import React from 'react';
import { FlaskConical } from 'lucide-react';
import { useApp } from '../context/AppContext';

export function SimulatedBadge({ label, compact = false }) {
  const { t } = useApp();
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-300 font-medium ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      }`}
    >
      <FlaskConical className="w-3 h-3 shrink-0" />
      <span>{label || t.simBadge}</span>
    </span>
  );
}

export function SimulationNoticeBanner() {
  const { t } = useApp();
  return (
    <div className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200 backdrop-blur-md">
      <FlaskConical className="w-4 h-4 shrink-0 text-amber-500" />
      <span>{t.simBanner}</span>
    </div>
  );
}
