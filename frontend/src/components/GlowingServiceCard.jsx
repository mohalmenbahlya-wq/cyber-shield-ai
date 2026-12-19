import React from 'react';
import { Link } from 'react-router-dom';

const CARD_THEMES = [
  // 1: Glowing Emerald Green
  {
    core: '#10B981',
    tail: 'rgba(16, 185, 129, 0.22)',
    peak: '#A7F3D0',
    glow: 'rgba(16, 185, 129, 0.55)',
    borderTint: 'rgba(16, 185, 129, 0.24)'
  },
  // 2: Glowing Sky Blue
  {
    core: '#38BDF8',
    tail: 'rgba(56, 189, 248, 0.22)',
    peak: '#E0F2FE',
    glow: 'rgba(56, 189, 248, 0.58)',
    borderTint: 'rgba(56, 189, 248, 0.24)'
  },
  // 3: Glowing Warm Orange
  {
    core: '#F97316',
    tail: 'rgba(249, 115, 22, 0.22)',
    peak: '#FFEDD5',
    glow: 'rgba(249, 115, 22, 0.55)',
    borderTint: 'rgba(249, 115, 22, 0.24)'
  },
  // 4: Glowing Electric Blue
  {
    core: '#3B82F6',
    tail: 'rgba(59, 130, 246, 0.22)',
    peak: '#DBEAFE',
    glow: 'rgba(59, 130, 246, 0.55)',
    borderTint: 'rgba(59, 130, 246, 0.24)'
  },
  // 5: Glowing Violet Purple
  {
    core: '#8B5CF6',
    tail: 'rgba(139, 92, 246, 0.22)',
    peak: '#EDE9FE',
    glow: 'rgba(139, 92, 246, 0.55)',
    borderTint: 'rgba(139, 92, 246, 0.24)'
  },
  // 6: Glowing Rose Pink
  {
    core: '#EC4899',
    tail: 'rgba(236, 72, 153, 0.22)',
    peak: '#FCE7F3',
    glow: 'rgba(236, 72, 153, 0.52)',
    borderTint: 'rgba(236, 72, 153, 0.24)'
  },
  // 7: Glowing Teal Aqua
  {
    core: '#14B8A6',
    tail: 'rgba(20, 184, 166, 0.22)',
    peak: '#CCFBF1',
    glow: 'rgba(20, 184, 166, 0.55)',
    borderTint: 'rgba(20, 184, 166, 0.24)'
  },
  // 8: Glowing Warm Amber Gold
  {
    core: '#F59E0B',
    tail: 'rgba(245, 158, 11, 0.22)',
    peak: '#FEF3C7',
    glow: 'rgba(245, 158, 11, 0.52)',
    borderTint: 'rgba(245, 158, 11, 0.24)'
  },
  // 9: Glowing Deep Cyan Indigo
  {
    core: '#06B6D4',
    tail: 'rgba(6, 182, 212, 0.24)',
    peak: '#CFFAFE',
    glow: 'rgba(6, 182, 212, 0.6)',
    borderTint: 'rgba(6, 182, 212, 0.26)'
  },
  // 10: Glowing Electric Indigo
  {
    core: '#6366F1',
    tail: 'rgba(99, 102, 241, 0.24)',
    peak: '#E0E7FF',
    glow: 'rgba(99, 102, 241, 0.58)',
    borderTint: 'rgba(99, 102, 241, 0.26)'
  },
  // 11: Glowing Royal Purple & Gold (Iraq CTI Map)
  {
    core: '#A855F7',
    tail: 'rgba(168, 85, 247, 0.25)',
    peak: '#FDE68A',
    glow: 'rgba(168, 85, 247, 0.62)',
    borderTint: 'rgba(245, 158, 11, 0.28)'
  }
];

export function GlowingServiceCard({ to, index = 0, className = '', children }) {
  const palette = CARD_THEMES[index % CARD_THEMES.length];

  const cssVars = {
    '--beam-core': palette.core,
    '--beam-tail': palette.tail,
    '--beam-peak': palette.peak,
    '--beam-glow': palette.glow,
    '--beam-delay': `${-(index * 0.75)}s`,
    backgroundColor: palette.borderTint
  };

  return (
    <Link to={to} style={cssVars} className={`glow-card-shell group block ${className}`}>
      {/* Soft outer halo behind the beam */}
      <span aria-hidden="true" className="glow-card-beam glow-card-beam-halo" />
      {/* Sharp luminous light beam */}
      <span aria-hidden="true" className="glow-card-beam" />
      {/* Crisp high-contrast inner glass card */}
      <div className="glow-card-inner h-full w-full bg-white/95 dark:bg-[#08132B]/95 backdrop-blur-xl p-5 sm:p-6 flex flex-col justify-between">
        {children}
      </div>
    </Link>
  );
}
