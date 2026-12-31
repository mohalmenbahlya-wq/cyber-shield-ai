import React, { useId, useRef } from 'react';

/**
 * CyberEagleWaterShield — Unified Brand Emblem for CYBER SHIELD AI
 * Combines:
 *   1. Crystal-clear watery liquid-glass Cyber Shield (lets text behind shine cleanly through!)
 *   2. Continuous prismatic watery shimmer sweep + interactive pointer-tracking refraction & hover surge
 *   3. Dual opposing Ice-Cyan & Molten-Lava laser beams tracing the sculpted shield rim
 *   4. Living 3D swooping Liquid-Titanium Eagle #3 hovering in front with pulsing cyan laser eye
 *
 * Variants:
 *   - 'hero'   : Full monumental interactive showcase (LiquidChromeHero)
 *   - 'lockup' : Grand showcase paired with audio awakening surge (OfficialHeroLogoLed)
 *   - 'badge'  : Medium 76px emblem (TargetLinkPage)
 *   - 'nav'    : Compact 36-46px navbar/sidebar logo (BrandLogo)
 */
export function CyberEagleWaterShield({
  variant = 'hero',
  size,
  awakening = false,
  className = ''
}) {
  const uid = useId().replace(/:/g, '');
  const stageRef = useRef(null);

  const isNav = variant === 'nav';
  const isBadge = variant === 'badge';
  const isInteractive = variant === 'hero' || variant === 'lockup' || variant === 'badge';

  const handleMouseMove = (e) => {
    const el = stageRef.current;
    if (!el || !isInteractive) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    el.style.setProperty('--sx', `${x.toFixed(1)}%`);
    el.style.setProperty('--sy', `${y.toFixed(1)}%`);
  };

  const handleMouseLeave = () => {
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty('--sx', '50%');
    el.style.setProperty('--sy', '38%');
  };

  const glassGradId = `waterGlass-${uid}`;
  const bevelGradId = `waterBevel-${uid}`;
  const cyanRimId = `waterCyan-${uid}`;
  const lavaRimId = `waterLava-${uid}`;
  const sheenGradId = `waterSheen-${uid}`;
  const clipId = `waterClip-${uid}`;
  const causticGradId = `waterCaustic-${uid}`;

  const inlineSize = size
    ? { width: `${size}px`, height: `${size}px` }
    : undefined;

  return (
    <div
      ref={stageRef}
      onMouseMove={isInteractive ? handleMouseMove : undefined}
      onMouseLeave={isInteractive ? handleMouseLeave : undefined}
      style={inlineSize}
      className={`water-shield-stage group relative flex items-center justify-center select-none ${
        isInteractive ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
      } ${awakening ? 'water-shield-awakening' : ''} ${
        isNav ? 'water-shield-nav' : isBadge ? 'water-shield-badge' : 'chrome-shield-float'
      } ${className}`}
    >
      {/* Subtle Breathing Ice-Cyan & Lava Volumetric Aura */}
      {!isNav && (
        <div
          aria-hidden="true"
          className="shield-aura-breathe pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle_at_72%_26%,rgba(0,229,255,0.28),transparent_56%),radial-gradient(circle_at_26%_74%,rgba(255,61,0,0.28),transparent_58%)] blur-2xl transition-opacity duration-500 group-hover:opacity-100"
        />
      )}

      {/* Watery Glass Optical Backdrop Layer (Translucent Crystal Glass so text behind shines cleanly through!) */}
      <div
        aria-hidden="true"
        className={`water-glass-backdrop pointer-events-none absolute z-10 ${
          isNav ? 'w-[86%] h-[90%]' : 'w-[82%] h-[86%]'
        }`}
      />

      {/* Sculpted Watery Crystal Shield SVG + Prismatic Sheen + Dual Laser Beams */}
      <svg
        viewBox="0 0 420 460"
        className={`relative z-10 overflow-visible transition-transform duration-500 ${
          isNav ? 'w-[90%] h-[94%]' : 'w-[84%] h-[88%]'
        } ${isInteractive ? 'group-hover:scale-[1.03]' : ''}`}
        aria-hidden="true"
      >
        <defs>
          {/* Ultra-Clear Watery Liquid Glass Fill (Low opacity so background text stays crisp & readable!) */}
          <linearGradient id={glassGradId} x1="12%" y1="0%" x2="88%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="28%" stopColor="#7DD3FC" stopOpacity="0.09" />
            <stop offset="56%" stopColor="#0EA5E9" stopOpacity="0.05" />
            <stop offset="82%" stopColor="#FF5722" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#E0F2FE" stopOpacity="0.16" />
          </linearGradient>

          {/* Refractive Liquid-Crystal Glass Edge Bevel */}
          <linearGradient id={bevelGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="26%" stopColor="#67E8F9" stopOpacity="0.72" />
            <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.30" />
            <stop offset="78%" stopColor="#FF7043" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.88" />
          </linearGradient>

          {/* Moving Prismatic Watery Glint Sweep Gradient */}
          <linearGradient id={sheenGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00E5FF" stopOpacity="0" />
            <stop offset="26%" stopColor="#38BDF8" stopOpacity="0.32" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <stop offset="72%" stopColor="#FFB74D" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#FF3D00" stopOpacity="0" />
          </linearGradient>

          {/* Soft Aquatic Caustic Highlight */}
          <radialGradient id={causticGradId} cx="32%" cy="22%" r="60%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
            <stop offset="45%" stopColor="#00E5FF" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#00E5FF" stopOpacity="0" />
          </radialGradient>

          {/* Dual Opposing Laser Perimeter Beams */}
          <linearGradient id={cyanRimId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="45%" stopColor="#00E5FF" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <linearGradient id={lavaRimId} x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#FFF7ED" />
            <stop offset="45%" stopColor="#FF5722" />
            <stop offset="100%" stopColor="#FF3D00" />
          </linearGradient>

          <clipPath id={clipId}>
            <path d="M210 18 L370 74 V220 C370 326 300 403 210 442 C120 403 50 326 50 220 V74 Z" />
          </clipPath>
        </defs>

        {/* Main Watery Crystal Glass Shield Body */}
        <path
          d="M210 16 L372 73 V220 C372 327 301 404 210 444 C119 404 48 327 48 220 V73 Z"
          fill={`url(#${glassGradId})`}
          stroke={`url(#${bevelGradId})`}
          strokeWidth={isNav ? '7' : '3'}
        />

        {/* Inside Watery Shield: Refraction Highlights, Liquid Ripples & Epic Sweeping Prism Sheen */}
        <g clipPath={`url(#${clipId})`}>
          {/* Curved Top Liquid Glass Meniscus Reflection */}
          <path
            d="M46 72 Q210 14 374 72 Q265 138 118 148 Q72 152 46 126 Z"
            fill={`url(#${causticGradId})`}
            className="water-meniscus-breathe"
          />

          {/* Subtle Aquatic Refraction Wave Arcs (never obstruct text behind) */}
          {!isNav && (
            <>
              <path
                d="M40 245 Q135 205 215 245 T385 235"
                fill="none"
                stroke="rgba(186,230,253,0.34)"
                strokeWidth="1.6"
                className="water-ripple-1"
              />
              <path
                d="M40 288 Q145 322 230 280 T385 292"
                fill="none"
                stroke="rgba(255,167,38,0.24)"
                strokeWidth="1.3"
                className="water-ripple-2"
              />
              {/* Fine Crystal Inner Bevel Frame */}
              <path
                d="M210 30 L358 83 V218 C358 317 293 389 210 426 C127 389 62 317 62 218 V83 Z"
                fill="none"
                stroke="rgba(255,255,255,0.24)"
                strokeWidth="1.2"
              />
            </>
          )}

          {/* Epic Continuous Prismatic Liquid Shimmer Sweeping Across the Glass */}
          <rect
            x="-40"
            y="-20"
            width="145"
            height="500"
            fill={`url(#${sheenGradId})`}
            className="water-prism-sheen"
          />

          {/* Instant Secondary High-Voltage Hover Flash Sweep */}
          {isInteractive && (
            <rect
              x="-40"
              y="-20"
              width="130"
              height="500"
              fill={`url(#${sheenGradId})`}
              className="water-hover-surge-bar"
            />
          )}
        </g>

        {/* Continuous Dual Opposing Living Laser Beams Racing Around the Crystal Rim */}
        <path
          d="M210 16 L372 73 V220 C372 327 301 404 210 444 C119 404 48 327 48 220 V73 Z"
          fill="none"
          stroke={`url(#${cyanRimId})`}
          strokeWidth={isNav ? '9' : '3.6'}
          strokeLinecap="round"
          className="shield-rim-cyan"
        />
        <path
          d="M210 16 L372 73 V220 C372 327 301 404 210 444 C119 404 48 327 48 220 V73 Z"
          fill="none"
          stroke={`url(#${lavaRimId})`}
          strokeWidth={isNav ? '9' : '3.6'}
          strokeLinecap="round"
          className="shield-rim-lava"
        />
      </svg>

      {/* Rising Energy Water-Sparks (Hero & Lockup Only) */}
      {(variant === 'hero' || variant === 'lockup') && (
        <>
          <span aria-hidden="true" className="cyber-ember-dot pointer-events-none absolute z-15 w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_#00E5FF]" style={{ left: '22%', bottom: '24%', '--edur': '4.2s', '--edel': '0s', '--ex': '-12px' }} />
          <span aria-hidden="true" className="cyber-ember-dot pointer-events-none absolute z-15 w-1.5 h-1.5 rounded-full bg-[#FF5722] shadow-[0_0_8px_#FF3D00]" style={{ left: '76%', bottom: '28%', '--edur': '4.8s', '--edel': '-1.4s', '--ex': '14px' }} />
          <span aria-hidden="true" className="cyber-ember-dot pointer-events-none absolute z-15 w-1 h-1 rounded-full bg-white shadow-[0_0_6px_#fff]" style={{ left: '30%', bottom: '40%', '--edur': '3.8s', '--edel': '-2.2s', '--ex': '-8px' }} />
          <span aria-hidden="true" className="cyber-ember-dot pointer-events-none absolute z-15 w-1.5 h-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_#00E5FF]" style={{ left: '68%', bottom: '18%', '--edur': '5.1s', '--edel': '-0.9s', '--ex': '10px' }} />
        </>
      )}

      {/* Front Independent 3D Layer: Living Swooping Liquid-Titanium Eagle #3 */}
      <div
        className={`pointer-events-none absolute z-20 flex items-center justify-center transition-transform duration-500 ${
          isNav ? 'inset-[-10%]' : 'inset-[-7%] eagle-living-flight'
        } ${isInteractive ? 'group-hover:scale-[1.06]' : ''}`}
      >
        <img
          src="/hero/cyber-eagle-3.png"
          alt="CYBER SHIELD AI Living Cyber Eagle Emblem"
          width={isNav ? 48 : 640}
          height={isNav ? 48 : 640}
          loading="eager"
          decoding="async"
          draggable="false"
          className={`w-full h-full object-contain ${
            isNav
              ? 'drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]'
              : 'drop-shadow-[0_22px_32px_rgba(0,0,0,0.88)]'
          }`}
        />
        {/* Living Pulsing Ice-Cyan Laser Eye Glint aligned to Eagle #3's Eye */}
        <span
          aria-hidden="true"
          className={`eagle-eye-flare absolute rounded-full bg-[radial-gradient(circle,#ffffff_0%,rgba(0,229,255,0.95)_36%,transparent_72%)] ${
            isNav ? 'w-2 h-2' : isBadge ? 'w-3.5 h-3.5' : 'w-6 h-6'
          }`}
          style={{ left: '65.3%', top: '54.4%' }}
        />
      </div>
    </div>
  );
}
