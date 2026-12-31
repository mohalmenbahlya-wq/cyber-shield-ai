import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';

/**
 * Pixel-locked animated LED SVG overlay aligned 1:1 with /logos/cyber-shield-hero-lockup.jpg (1672x941),
 * paired with the on-demand "ROYAL EAGLE AWAKENING" (3.90s) cinematic brand audio experience.
 *
 * Audio behavior:
 *   - NEVER autoplays without explicit user interaction (preload="none", plays strictly on click/tap).
 *   - Plays once per click (loop={false}); never repeats when navigating between pages.
 *   - Synchronizes a 3.90s 4-stage visual awakening surge directly on the Eagle & Shield LEDs.
 *   - Stops cleanly on Stop button click, scrolling out of viewport, or route unmount.
 *
 * Zero green anywhere; preserves 100% of the original artwork untouched.
 */
export function OfficialHeroLogoLed({ lang = 'ar' }) {
  const containerRef = useRef(null);
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [awakeningRunId, setAwakeningRunId] = useState(0);
  const [audioError, setAudioError] = useState(null);

  const stopAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.pause();
        if (audio.readyState > 0) {
          audio.currentTime = 0;
        }
      } catch {
        // Ignore media reset errors during unmount
      }
    }
    setIsPlaying(false);
    setIsLoading(false);
  }, []);

  // Stop playback cleanly on page navigation / unmount (never replays on return)
  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  // Stop playback automatically if the user scrolls the logo completely out of view
  useEffect(() => {
    if (!isPlaying && !isLoading) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry && !entry.isIntersecting) {
          stopAudio();
        }
      },
      { threshold: 0.02 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [isPlaying, isLoading, stopAudio]);

  const handleToggleAudio = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying || isLoading) {
      stopAudio();
      return;
    }

    setAudioError(null);
    setIsLoading(true);

    try {
      if (audio.readyState > 0) {
        audio.currentTime = 0;
      }
      audio.volume = 0.95;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          setIsLoading(false);
          setIsPlaying(false);
          setAudioError(
            lang === 'ar'
              ? 'تعذر تشغيل الصوت حالياً. تأكد من عدم كتم صوت الجهاز ثم حاول مجدداً.'
              : 'Unable to play audio right now. Check device sound settings and try again.'
          );
        });
      }
    } catch {
      setIsLoading(false);
      setIsPlaying(false);
      setAudioError(
        lang === 'ar'
          ? 'تعذر تشغيل الصوت على هذا المتصفح.'
          : 'Unable to play audio on this browser.'
      );
    }
  };

  const handleAudioPlaying = () => {
    setIsLoading(false);
    setAudioError(null);
    setIsPlaying(true);
    setAwakeningRunId((prev) => prev + 1);
  };

  const handleAudioEnded = () => {
    setIsPlaying(false);
    setIsLoading(false);
  };

  const handleAudioError = () => {
    setIsLoading(false);
    setIsPlaying(false);
    setAudioError(
      lang === 'ar'
        ? 'تعذر تحميل ملف المؤثر الصوتي. يرجى المحاولة لاحقاً.'
        : 'Unable to load the sound effect file. Please try again later.'
    );
  };

  const isAr = lang === 'ar';

  return (
    <div ref={containerRef} className="w-full flex flex-col items-center">
      {/* On-Demand Cinematic Brand Audio (Zero Autoplay, Zero Loop, Zero Initial Bandwidth) */}
      <audio
        ref={audioRef}
        src="/audio/royal-eagle-awakening.wav"
        preload="none"
        loop={false}
        playsInline
        onPlaying={handleAudioPlaying}
        onEnded={handleAudioEnded}
        onError={handleAudioError}
      />

      {/* Official High-Resolution CYBER SHIELD AI Logo + Synchronized LED & Awakening FX */}
      <div
        className={`hero-lockup-feather relative w-full max-w-[920px] mx-auto overflow-hidden select-none transition-transform duration-700 ${
          isPlaying ? 'led-awakening-active' : ''
        }`}
      >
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

            {/* Royal Awakening Metallic Chrome Resonance Sweep */}
            <linearGradient id="awakeningChromeBeam" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
              <stop offset="35%" stopColor="#7DD3FC" stopOpacity="0.22" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.62" />
              <stop offset="65%" stopColor="#C084FC" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#A855F7" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* ===================================================================
              SYNCHRONIZED ROYAL EAGLE AWAKENING FX (3.90s — ONLY WHILE PLAYING)
              Stage 1 (0.0s–1.05s): Majestic Wing-Flap Aerodynamic Shockwaves
              Stage 2 (0.76s–2.65s): Eagle Eye Royal Blue Ignition Flare
              Stage 3 (1.92s–3.00s): Cyber Shield Crest & Padlock Activation Pulse
              Stage 4 (2.79s–3.90s): Metallic Chrome Resonance Specular Sweep
          ==================================================================== */}
          {isPlaying && (
            <g key={awakeningRunId} className="royal-awakening-svg-fx">
              {/* Stage 1: Twin Wing-Flap Shockwave Rings Emanating From Eagle & Shield */}
              <circle
                cx="388"
                cy="420"
                r="175"
                stroke="#7DD3FC"
                strokeWidth="5"
                filter="url(#ledGlowSoft)"
                className="awakening-wing-wave-1"
                style={{ transformOrigin: '388px 420px' }}
              />
              <circle
                cx="388"
                cy="420"
                r="185"
                stroke="#C084FC"
                strokeWidth="4.5"
                filter="url(#ledGlowSoft)"
                className="awakening-wing-wave-2"
                style={{ transformOrigin: '388px 420px' }}
              />

              {/* Stage 2: Royal Eagle Cry — Eye Electric-Blue Ignition Flare */}
              <g className="awakening-eye-flare" style={{ transformOrigin: '469.3px 272.6px' }}>
                <circle cx="469.3" cy="272.6" r="68" fill="url(#ledEyeHalo)" />
                <path
                  d="M469.3 224 L473.5 268.4 L526 272.6 L473.5 276.8 L469.3 321 L465.1 276.8 L412.6 272.6 L465.1 268.4 Z"
                  fill="#F0F9FF"
                  filter="url(#ledGlowSoft)"
                />
              </g>

              {/* Stage 3: Deep Cyber Shield Activation — Padlock & Lower Shield Energy Halo */}
              <ellipse
                cx="386.5"
                cy="575"
                rx="135"
                ry="145"
                fill="url(#ledEyeHalo)"
                className="awakening-shield-surge"
                style={{ transformOrigin: '386.5px 575px' }}
              />

              {/* Stage 4: Luxurious Metallic Chrome Resonance Beam Sweeping Across Logo */}
              <rect
                x="-360"
                y="-80"
                width="340"
                height="1120"
                fill="url(#awakeningChromeBeam)"
                className="awakening-chrome-sweep"
              />
            </g>
          )}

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

      {/* ROYAL EAGLE AWAKENING — Elegant Play / Stop Audio Control Pill */}
      <div className="relative z-10 mt-3 flex flex-col items-center">
        <button
          type="button"
          onClick={handleToggleAudio}
          aria-pressed={isPlaying}
          data-testid="royal-eagle-audio-btn"
          aria-label={
            isPlaying
              ? isAr
                ? 'إيقاف المؤثر الصوتي للشعار ROYAL EAGLE AWAKENING'
                : 'Stop ROYAL EAGLE AWAKENING logo sound effect'
              : isAr
                ? 'تشغيل المؤثر الصوتي السينمائي للشعار ROYAL EAGLE AWAKENING'
                : 'Play ROYAL EAGLE AWAKENING cinematic logo sound effect'
          }
          className={`group relative overflow-hidden inline-flex items-center gap-2.5 sm:gap-3 rounded-full px-4 sm:px-5 py-2 text-xs sm:text-sm font-medium backdrop-blur-xl transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/80 ${
            isPlaying
              ? 'border border-sky-300/75 bg-gradient-to-r from-[#0B1738]/95 via-[#171246]/95 to-[#0B1738]/95 text-white shadow-[0_0_28px_rgba(56,189,248,0.42),0_0_20px_rgba(168,85,247,0.34)]'
              : 'border border-sky-400/35 bg-gradient-to-r from-[#071028]/90 via-[#100D32]/90 to-[#071028]/90 text-slate-100 hover:border-sky-300/65 hover:shadow-[0_0_24px_rgba(56,189,248,0.28),0_0_16px_rgba(168,85,247,0.22)]'
          }`}
        >
          {/* Icon Badge */}
          <span
            className={`relative flex items-center justify-center w-7 h-7 rounded-full border transition-all duration-300 shrink-0 ${
              isPlaying
                ? 'border-sky-300/80 bg-gradient-to-tr from-sky-500/35 to-purple-500/40 text-sky-200 shadow-[0_0_14px_rgba(56,189,248,0.65)]'
                : 'border-slate-300/30 bg-gradient-to-tr from-sky-500/20 to-purple-500/20 text-sky-300 group-hover:border-sky-300/60 group-hover:text-white'
            }`}
          >
            {isLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isPlaying ? (
              <Square className="w-3 h-3 fill-current" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </span>

          {/* Label + Brand Title */}
          <span className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 leading-tight">
            <span className="font-semibold tracking-tight text-white">
              {isLoading
                ? isAr
                  ? 'جاري تجهيز الصوت...'
                  : 'Preparing Audio...'
                : isPlaying
                  ? isAr
                    ? 'إيقاف الصوت'
                    : 'Stop Sound'
                  : isAr
                    ? 'تشغيل صوت الشعار'
                    : 'Play Logo Sound'}
            </span>
            <span className="hidden sm:inline text-sky-400/50" aria-hidden="true">
              •
            </span>
            <span
              dir="ltr"
              className="text-[10px] sm:text-[11px] font-semibold tracking-[0.14em] uppercase bg-gradient-to-r from-slate-200 via-sky-300 to-purple-300 bg-clip-text text-transparent"
            >
              ROYAL EAGLE AWAKENING
            </span>
          </span>

          {/* Animated Equalizer Bars (Active) or Duration Pill (Idle) */}
          {isPlaying ? (
            <span className="inline-flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
              <span className="awakening-eq-bar awakening-eq-1" />
              <span className="awakening-eq-bar awakening-eq-2" />
              <span className="awakening-eq-bar awakening-eq-3" />
              <span className="awakening-eq-bar awakening-eq-4" />
            </span>
          ) : (
            <span
              dir="ltr"
              className="text-[10px] font-mono px-1.5 py-0.5 rounded-md border border-slate-400/25 bg-slate-900/60 text-slate-300/90 shrink-0"
            >
              3.9s
            </span>
          )}

          {/* Synchronized 3.9s Progress Hairline Along Bottom Edge While Playing */}
          {isPlaying && (
            <span
              key={`prog-${awakeningRunId}`}
              aria-hidden="true"
              className="awakening-btn-progress pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-sky-400 via-white to-purple-400"
            />
          )}
        </button>

        {audioError && (
          <p role="alert" className="mt-2 text-xs text-rose-300/95 text-center max-w-sm">
            {audioError}
          </p>
        )}
      </div>
    </div>
  );
}
