import React from 'react';

/**
 * Pixel-locked animated LED SVG overlay aligned 1:1 with /logos/cyber-shield-hero-lockup.jpg (1672x941).
 * Animates ONLY the 3 requested zones:
 *   1. Eagle's Eye: smooth electric-blue breathing pulse + living inner glint
 *   2. Padlock & 5 Circuit Traces inside lower shield: glowing blue/silver padlock + traveling blue LED pulses along exact paths
 *   3. Orbital Ribbon beside & under AI: flowing electric-blue & royal-purple LED energy arcs
 * Uses zero green anywhere and preserves 100% of the original artwork untouched.
 */
export function OfficialHeroLogoLed() {
  return (
    <div className="hero-lockup-feather relative w-full max-w-[920px] mx-auto overflow-hidden select-none">
      {/* Original High-Resolution CYBER SHIELD AI Logo (Untouched Artwork) */}
      <img
        src="/logos/cyber-shield-hero-lockup.jpg"
        alt="CYBER SHIELD AI — أمانك الرقمي أولويتنا"
        width={1672}
        height={941}
        loading="eager"
        decoding="async"
        draggable="false"
        className="w-full h-auto block select-none"
      />

      {/* Pixel-Locked Animated SVG LED Overlay (1672x941 exact match, responsive on mobile & desktop) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1672 941"
        fill="none"
        className="pointer-events-none absolute inset-0 w-full h-full mix-blend-screen"
      >
        <defs>
          {/* Soft LED Gaussian Glow Filters */}
          <filter id="ledGlowSoft" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="ledGlowTight" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* 1. Eagle Eye Electric Blue Radial Glow */}
          <radialGradient id="ledEyeHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="22%" stopColor="#7DD3FC" stopOpacity="0.92" />
            <stop offset="52%" stopColor="#00D8FF" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
          </radialGradient>

          {/* 2. Padlock Electric Blue & Metallic Silver Gradient */}
          <linearGradient id="ledPadlockGrad" x1="346" y1="500" x2="428" y2="614" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="35%" stopColor="#7DD3FC" />
            <stop offset="70%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#E2E8F0" />
          </linearGradient>

          {/* Circuit Line Electric Blue-Silver LED Beam */}
          <linearGradient id="ledCircuitBeam" x1="290" y1="735" x2="476" y2="555" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#00E5FF" />
          </linearGradient>

          {/* 3. AI Orbital Swoosh Electric Blue & Royal Purple LED Gradient */}
          <linearGradient id="ledAiArcUpper" x1="1398" y1="326" x2="1624" y2="415" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="45%" stopColor="#A855F7" />
            <stop offset="72%" stopColor="#E9D5FF" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
          <linearGradient id="ledAiArcLower" x1="1345" y1="505" x2="1466" y2="518" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A855F7" />
            <stop offset="50%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>
        </defs>

        {/* ===================================================================
            ZONE 1: EAGLE'S EYE — PULSING ELECTRIC BLUE LED + LIVING GLINT
        ==================================================================== */}
        <g className="led-eye-group" style={{ transformOrigin: '469.3px 272.6px' }}>
          {/* Ambient Electric-Blue Breathing Aura */}
          <circle cx="469.3" cy="272.6" r="34" fill="url(#ledEyeHalo)" className="led-eye-halo" />
          {/* Focused Iris Rim Pulse */}
          <circle
            cx="469.3"
            cy="272.6"
            r="10.5"
            stroke="#7DD3FC"
            strokeWidth="2.4"
            filter="url(#ledGlowTight)"
            className="led-eye-iris"
          />
          {/* Living Inner Specular Glint + 4-Point Micro Star */}
          <g className="led-eye-glint" style={{ transformOrigin: '469.3px 272.6px' }}>
            <circle cx="466.5" cy="270.4" r="3.2" fill="#FFFFFF" />
            <path
              d="M469.3 259.5 L470.8 271.1 L482.5 272.6 L470.8 274.1 L469.3 285.7 L467.8 274.1 L456.1 272.6 L467.8 271.1 Z"
              fill="#E0F2FE"
              opacity="0.92"
            />
          </g>
        </g>

        {/* ===================================================================
            ZONE 2: PADLOCK & 5 CIRCUIT PATHS INSIDE LOWER SHIELD
        ==================================================================== */}
        <g>
          {/* Ambient Soft LED Illumination Behind Padlock */}
          <ellipse
            cx="386.5"
            cy="568"
            rx="58"
            ry="66"
            fill="url(#ledEyeHalo)"
            className="led-padlock-aura"
          />

          {/* Subtle Constant Inner Circuit Base Glow (Exact Original 5 Paths) */}
          <g stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" opacity="0.32" filter="url(#ledGlowTight)">
            <path d="M 348 706 L 348 669 L 290 614 L 290 573" />
            <path d="M 366 717 L 366 649 L 319 603 L 319 583" />
            <path d="M 386 735 L 386 611" />
            <path d="M 403 717 L 403 650 L 451 605 L 451 587 L 471 568" />
            <path d="M 420 704 L 420 668 L 454 636" />
          </g>

          {/* Traveling Electric-Blue LED Energy Pulses Along Exact 5 Circuit Paths */}
          <g
            stroke="url(#ledCircuitBeam)"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#ledGlowTight)"
          >
            <path
              d="M 348 706 L 348 669 L 290 614 L 290 573"
              pathLength="100"
              className="led-circuit-pulse led-circuit-d1"
            />
            <path
              d="M 366 717 L 366 649 L 319 603 L 319 583"
              pathLength="100"
              className="led-circuit-pulse led-circuit-d2"
            />
            <path
              d="M 386 735 L 386 611"
              pathLength="100"
              className="led-circuit-pulse led-circuit-d3"
            />
            <path
              d="M 403 717 L 403 650 L 451 605 L 451 587 L 471 568"
              pathLength="100"
              className="led-circuit-pulse led-circuit-d4"
            />
            <path
              d="M 420 704 L 420 668 L 454 636"
              pathLength="100"
              className="led-circuit-pulse led-circuit-d5"
            />
          </g>

          {/* 4 Glowing Circuit Endpoint Nodes (Synchronized LED Flare) */}
          <g filter="url(#ledGlowTight)">
            <circle cx="290" cy="567" r="6.5" stroke="#7DD3FC" strokeWidth="2.8" fill="#E0F2FE" fillOpacity="0.4" className="led-node-flare led-node-d1" />
            <circle cx="319" cy="577" r="6.5" stroke="#7DD3FC" strokeWidth="2.8" fill="#E0F2FE" fillOpacity="0.4" className="led-node-flare led-node-d2" />
            <circle cx="476" cy="563" r="6.5" stroke="#7DD3FC" strokeWidth="2.8" fill="#E0F2FE" fillOpacity="0.4" className="led-node-flare led-node-d4" />
            <circle cx="459" cy="631" r="6.5" stroke="#7DD3FC" strokeWidth="2.8" fill="#E0F2FE" fillOpacity="0.4" className="led-node-flare led-node-d5" />
          </g>

          {/* Padlock Shackle & Chamfered Body — Gradual Blue & Metallic Silver LED Breathing + Edge Trace */}
          <g filter="url(#ledGlowTight)">
            {/* Breathing Base Glow on Exact Padlock Contour */}
            <path
              d="M 359 545 V 525 A 27 24 0 0 1 413 525 V 545"
              stroke="url(#ledPadlockGrad)"
              strokeWidth="4.5"
              strokeLinecap="round"
              className="led-padlock-breathe"
            />
            <path
              d="M 352 544 H 421 L 427 550 V 603 L 419 611 H 354 L 346 603 V 550 Z"
              stroke="url(#ledPadlockGrad)"
              strokeWidth="3.6"
              fill="url(#ledPadlockGrad)"
              fillOpacity="0.14"
              className="led-padlock-breathe"
            />
            {/* Smooth Traveling Silver-Blue LED Perimeter Trace Around Padlock Body */}
            <path
              d="M 352 544 H 421 L 427 550 V 603 L 419 611 H 354 L 346 603 V 550 Z"
              stroke="#E0F2FE"
              strokeWidth="3.2"
              strokeLinecap="round"
              pathLength="100"
              className="led-padlock-trace"
            />
            {/* Subtle Keyhole Rim Glow */}
            <circle cx="386.5" cy="571" r="9.5" stroke="#7DD3FC" strokeWidth="2" className="led-padlock-breathe" />
          </g>
        </g>

        {/* ===================================================================
            ZONE 3: ORBITAL SYMBOL BESIDE & UNDER "AI" — BLUE & PURPLE LED FLOW
        ==================================================================== */}
        <g>
          {/* Upper-Right Orbital Crescent: Base Soft Blue-Purple Neon Glow */}
          <path
            d="M 1398 326 C 1480 296, 1588 294, 1618 336 C 1636 364, 1614 398, 1582 422"
            stroke="url(#ledAiArcUpper)"
            strokeWidth="12"
            strokeLinecap="round"
            filter="url(#ledGlowSoft)"
            className="led-ai-base-glow"
          />
          {/* Upper-Right Orbital Crescent: Flowing Luminous Blue-Purple LED Stream */}
          <path
            d="M 1398 326 C 1480 296, 1588 294, 1618 336 C 1636 364, 1614 398, 1582 422"
            stroke="url(#ledAiArcUpper)"
            strokeWidth="7.5"
            strokeLinecap="round"
            pathLength="100"
            filter="url(#ledGlowTight)"
            className="led-ai-arc-flow"
          />
          {/* Upper-Right Bright Core Specular Comet */}
          <path
            d="M 1398 326 C 1480 296, 1588 294, 1618 336 C 1636 364, 1614 398, 1582 422"
            stroke="#F0F9FF"
            strokeWidth="3.2"
            strokeLinecap="round"
            pathLength="100"
            className="led-ai-arc-comet"
          />

          {/* Lower-Left Orbital Tail (Under "A"): Base Soft Violet-Blue LED Glow */}
          <path
            d="M 1345 498 C 1348 525, 1384 534, 1422 527 C 1442 523, 1456 518, 1466 513"
            stroke="url(#ledAiArcLower)"
            strokeWidth="9"
            strokeLinecap="round"
            filter="url(#ledGlowSoft)"
            className="led-ai-base-glow"
          />
          {/* Lower-Left Orbital Tail: Flowing Blue-Purple LED Energy Pulse */}
          <path
            d="M 1345 498 C 1348 525, 1384 534, 1422 527 C 1442 523, 1456 518, 1466 513"
            stroke="url(#ledAiArcLower)"
            strokeWidth="5.2"
            strokeLinecap="round"
            pathLength="100"
            filter="url(#ledGlowTight)"
            className="led-ai-tail-flow"
          />
          {/* Lower-Left Bright Core Comet */}
          <path
            d="M 1345 498 C 1348 525, 1384 534, 1422 527 C 1442 523, 1456 518, 1466 513"
            stroke="#E0F2FE"
            strokeWidth="2.4"
            strokeLinecap="round"
            pathLength="100"
            className="led-ai-tail-comet"
          />
        </g>
      </svg>
    </div>
  );
}
