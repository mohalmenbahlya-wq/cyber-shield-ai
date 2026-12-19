import React, { useMemo, useState } from 'react';
import { IRAQ_GOVERNORATES, IRAQ_MAP_VIEWBOX } from '../data/iraqGovernorates';

// Key historic & modern Iraqi landmark beacons aligned to exact geoBoundaries coordinates
const LANDMARK_NODES = [
  { id: 'baghdad', cx: 349.7, cy: 306.5, primary: true, nameAr: 'بغداد', nameEn: 'Baghdad' },
  { id: 'babil', cx: 357.3, cy: 353.4, primary: false, nameAr: 'بابل', nameEn: 'Babil' },
  { id: 'nineveh', cx: 246, cy: 118, primary: false, nameAr: 'نينوى', nameEn: 'Nineveh' },
  { id: 'erbil', cx: 338.9, cy: 101.2, primary: false, nameAr: 'أربيل', nameEn: 'Erbil' },
  { id: 'basra', cx: 528, cy: 504, primary: false, nameAr: 'البصرة', nameEn: 'Basra' }
];

// 3D forged metallic extrusion depth stack (deep obsidian shadow -> brushed gunmetal bevel)
const EXTRUSION_LAYERS = [
  { dy: 15, dx: 2.2, fill: '#03050B', stroke: 'rgba(15, 23, 42, 0.92)', strokeWidth: 1.5 },
  { dy: 12, dx: 1.75, fill: '#060A15', stroke: 'rgba(30, 41, 59, 0.85)', strokeWidth: 1.25 },
  { dy: 9.2, dx: 1.3, fill: '#0B1122', stroke: 'rgba(71, 85, 105, 0.72)', strokeWidth: 1.1 },
  { dy: 6.4, dx: 0.9, fill: '#121B31', stroke: 'rgba(148, 163, 184, 0.5)', strokeWidth: 1.0 },
  { dy: 3.6, dx: 0.45, fill: '#1B2742', stroke: 'rgba(226, 232, 240, 0.42)', strokeWidth: 0.9 }
];

function parseSvgPolygon(d) {
  const pts = [];
  const regex = /([0-9]+(?:\.[0-9]+)?),([0-9]+(?:\.[0-9]+)?)/g;
  let match;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  while ((match = regex.exec(d)) !== null) {
    const x = parseFloat(match[1]);
    const y = parseFloat(match[2]);
    pts.push([x, y]);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { pts, minX, maxX, minY, maxY };
}

function pointInPolygon(x, y, poly) {
  if (x < poly.minX || x > poly.maxX || y < poly.minY || y > poly.maxY) return false;
  let inside = false;
  const { pts } = poly;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Deterministic constellation particle field strictly inside Iraq's real borders
function buildIraqConstellationParticles() {
  const polygons = IRAQ_GOVERNORATES.map((g) => parseSvgPolygon(g.d));
  const isInsideIraq = (x, y) => {
    for (let i = 0; i < polygons.length; i++) {
      if (pointInPolygon(x, y, polygons[i])) return true;
    }
    return false;
  };

  // Deterministic LCG PRNG for balanced, organic galaxy distribution
  let seed = 0x19212026;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  };

  const particles = [];

  const pickColor = (y, rVal) => {
    // Faithful purple + luminous white constellation aesthetic (reference image)
    // harmoniously accented with delicate Iraqi flag hues (Red north • White center • Green south)
    const roll = rand();
    if (y < 210 && roll < 0.14) return '#FB7185'; // Subtle Iraqi crimson starlight (north)
    if (y > 410 && roll < 0.16) return '#34D399'; // Subtle Iraqi emerald starlight (south)
    if (rVal > 2.65 || roll < 0.30) return '#FFFFFF'; // Crisp radiant white star
    if (roll < 0.56) return '#E9D5FF'; // Soft pale lilac glow
    if (roll < 0.80) return '#C084FC'; // Royal lavender-purple
    if (roll < 0.94) return '#A855F7'; // Deep neon purple
    return '#7DD3FC'; // Subtle CYBER SHIELD electric-blue micro-accent
  };

  // 1. Stratified jittered interior particle field across Iraq's exact bounding box
  //    Balanced density (~650-750 stars) so deep obsidian velvet space makes every star pop crisply
  const step = 14.5;
  for (let gx = 28; gx <= 592; gx += step) {
    for (let gy = 34; gy <= 608; gy += step) {
      const attempts = rand() < 0.36 ? 2 : 1;
      for (let a = 0; a < attempts; a++) {
        const x = gx + (rand() - 0.5) * step * 1.12;
        const y = gy + (rand() - 0.5) * step * 1.12;
        if (!isInsideIraq(x, y)) continue;

        const sizeRoll = rand();
        const r =
          sizeRoll > 0.90
            ? 2.7 + rand() * 1.15
            : sizeRoll > 0.58
              ? 1.7 + rand() * 0.9
              : 0.95 + rand() * 0.72;
        const opacity = sizeRoll > 0.85 ? 0.96 : 0.55 + rand() * 0.4;
        const twinkleClass =
          sizeRoll > 0.88
            ? 'great-iraq-star-a'
            : sizeRoll > 0.66
              ? 'great-iraq-star-b'
              : sizeRoll > 0.44
                ? 'great-iraq-star-c'
                : '';

        particles.push({
          x: +x.toFixed(1),
          y: +y.toFixed(1),
          r: +r.toFixed(2),
          fill: pickColor(y, r),
          opacity: +opacity.toFixed(2),
          glow: sizeRoll > 0.91,
          twinkleClass
        });
      }
    }
  }

  // 2. Crisp fine star dots tracing governorate/national vertices so Iraq's silhouette is razor-clear
  for (const poly of polygons) {
    const stride = Math.max(2, Math.floor(poly.pts.length / 14));
    for (let i = 0; i < poly.pts.length; i += stride) {
      const [vx, vy] = poly.pts[i];
      const r = 1.15 + rand() * 1.1;
      particles.push({
        x: +vx.toFixed(1),
        y: +vy.toFixed(1),
        r: +r.toFixed(2),
        fill: pickColor(vy, r),
        opacity: +(0.68 + rand() * 0.28).toFixed(2),
        glow: false,
        twinkleClass: i % 3 === 0 ? 'great-iraq-star-b' : ''
      });
    }
  }

  return particles;
}

export function GreatIraqSection({ lang = 'ar' }) {
  const isAr = lang === 'ar';
  const [hoveredGov, setHoveredGov] = useState(null);
  const constellationDots = useMemo(() => buildIraqConstellationParticles(), []);

  return (
    <div
      id="great-iraq-showcase"
      className="relative z-10 mt-2 overflow-hidden rounded-[1.75rem] border border-purple-300/20 bg-gradient-to-br from-[#040610]/96 via-[#080B1C]/94 to-[#03050C]/98 shadow-[0_26px_76px_-20px_rgba(2,6,23,0.92),inset_0_1px_0_rgba(248,250,252,0.1)]"
    >
      {/* Subtle Top Iraqi Flag Sovereign Light Hairline (Red • White • Black • Green) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-85"
        style={{
          background:
            'linear-gradient(90deg, transparent 4%, rgba(206,17,38,0.85) 24%, rgba(248,250,252,0.92) 48%, rgba(10,14,26,0.92) 56%, rgba(0,132,61,0.88) 76%, transparent 96%)'
        }}
      />

      {/* Calm, Luxurious Ambient Lighting in Iraqi Flag Colors + Royal Cyber Shield Purple */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -end-16 w-72 h-72 rounded-full bg-[#CE1126]/[0.11] blur-[105px] great-iraq-glow-soft"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 w-[26rem] h-48 rounded-full bg-purple-500/[0.08] blur-[100px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -start-16 w-72 h-72 rounded-full bg-[#007A3D]/[0.13] blur-[105px] great-iraq-glow-soft-alt"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 end-1/4 w-64 h-44 rounded-full bg-white/[0.04] blur-[95px]"
      />

      {/* Subtle Cyber-Tech Circuit Hairlines (Harmonized with CYBER SHIELD AI) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1120 440"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.15]"
      >
        <path d="M0 90 H240 L280 130 H440" stroke="#A855F7" strokeWidth="0.9" strokeOpacity="0.45" />
        <circle cx="440" cy="130" r="2.5" fill="#E9D5FF" />
        <path d="M1120 340 H860 L820 300 H680" stroke="#38BDF8" strokeWidth="0.9" strokeOpacity="0.42" />
        <circle cx="680" cy="300" r="2.5" fill="#7DD3FC" />
        <line x1="0" y1="220" x2="1120" y2="220" stroke="#CBD5E1" strokeWidth="0.5" strokeDasharray="4 8" strokeOpacity="0.24" />
      </svg>

      {/* Main Responsive Layout: Editorial Sovereign Copy + 3D Metallic Constellation Iraq Map */}
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-6 px-5 py-8 sm:px-8 sm:py-10 lg:px-11 lg:py-10">
        {/* Editorial Sovereign Copy Column */}
        <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-start space-y-5 order-2 lg:order-1">
          {/* Sovereign Patriotic Section Badge */}
          <div className="inline-flex items-center gap-3 rounded-full border border-slate-200/20 bg-[#0A1022]/88 px-4 py-1.5 backdrop-blur-xl shadow-[0_6px_22px_rgba(0,0,0,0.48)]">
            {/* Minimal Iraqi Flag Luxury Micro-Emblem (Red • White • Green • Black) */}
            <span
              aria-hidden="true"
              className="inline-flex flex-col w-5 h-3.5 rounded-[3px] overflow-hidden border border-white/25 shadow-[0_0_10px_rgba(255,255,255,0.18)] shrink-0"
            >
              <span className="flex-1 bg-[#CE1126]" />
              <span className="flex-1 bg-white flex items-center justify-center">
                <span className="w-2 h-[2px] rounded-full bg-[#007A3D]" />
              </span>
              <span className="flex-1 bg-[#090C14]" />
            </span>

            <span className="text-xs sm:text-sm font-bold tracking-wide bg-gradient-to-r from-white via-slate-100 to-purple-200 bg-clip-text text-transparent">
              {isAr ? 'العراق العظيم' : 'GREAT IRAQ'}
            </span>

            <span className="h-3.5 w-px bg-slate-400/30" aria-hidden="true" />

            <span
              dir="ltr"
              className="text-[10px] font-semibold tracking-[0.16em] uppercase text-sky-300/90"
            >
              IRAQ • CYBER SHIELD AI
            </span>
          </div>

          {/* Main Patriotic Headline */}
          <h3 className="font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-extrabold leading-[1.42] tracking-tight bg-gradient-to-b from-white via-slate-100 to-slate-300 bg-clip-text text-transparent drop-shadow-[0_4px_20px_rgba(168,85,247,0.18)] max-w-2xl">
            {isAr
              ? 'العراق العظيم… أرض الحضارة، وموطن العزّة والشموخ'
              : 'Great Iraq… Land of Civilization, Home of Pride and Majesty'}
          </h3>

          {/* Refined Subheadline */}
          <p className="text-sm sm:text-base lg:text-[1.06rem] text-slate-300/90 leading-relaxed max-w-xl font-medium">
            {isAr
              ? 'من أرض الرافدين انطلقت الحضارات، وبعقول أبنائها يُصنع المستقبل'
              : 'From Mesopotamia civilizations arose, and through the minds of its people the future is forged'}
          </p>

          {/* Subtle Sovereign Iraqi Flag Light Accent Bar + Tech Heritage Line */}
          <div className="pt-2 flex flex-col items-center lg:items-start gap-3 w-full">
            <div aria-hidden="true" className="flex items-center gap-1.5 w-48 sm:w-56">
              <span className="h-[3px] flex-1 rounded-full bg-gradient-to-r from-[#CE1126]/90 to-[#EF4444]/85 shadow-[0_0_10px_rgba(206,17,38,0.52)]" />
              <span className="h-[3px] flex-1 rounded-full bg-white/95 shadow-[0_0_10px_rgba(255,255,255,0.48)]" />
              <span className="h-[3px] w-6 rounded-full bg-[#090D16] border border-slate-400/45" />
              <span className="h-[3px] flex-1 rounded-full bg-gradient-to-r from-[#007A3D]/90 to-[#10B981]/85 shadow-[0_0_10px_rgba(0,132,61,0.52)]" />
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-1.5 text-[11px] sm:text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.9)]" />
                <span>
                  {isAr ? 'أصالة الرافدين • ريادة الأمن السيبراني' : 'Mesopotamian Heritage • Cybersecurity Leadership'}
                </span>
              </span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                |
              </span>
              <span className="text-slate-300/80 font-mono text-[11px]" dir="ltr">
                18 GOVERNORATES • 3D METALLIC CONSTELLATION
              </span>
            </div>
          </div>
        </div>

        {/* Sculpted 3D Metallic + Luminous Constellation Map of Iraq Column */}
        <div className="lg:col-span-5 relative flex flex-col items-center justify-center order-1 lg:order-2">
          <div className="great-iraq-map-stage relative w-full max-w-[330px] sm:max-w-[385px] lg:max-w-[410px] aspect-square flex items-center justify-center">
            {/* Calm Atmospheric Halo Around Iraq (Iraqi Flag Tints + Royal Purple Starlight) */}
            <div
              aria-hidden="true"
              className="great-iraq-orbital-halo pointer-events-none absolute inset-4 rounded-full"
            />

            {/* Subtle Cyber Precision Orbital Rings Around the 3D Map */}
            <svg
              aria-hidden="true"
              viewBox="0 0 420 420"
              fill="none"
              className="pointer-events-none absolute inset-0 w-full h-full"
            >
              <circle
                cx="210"
                cy="214"
                r="188"
                stroke="rgba(168, 85, 247, 0.16)"
                strokeWidth="1"
                strokeDasharray="3 7"
              />
              <circle
                cx="210"
                cy="214"
                r="158"
                stroke="rgba(148, 163, 184, 0.12)"
                strokeWidth="0.9"
              />
              {/* Calm Slow-Rotating Luminous Light Arc Around Map */}
              <circle
                cx="210"
                cy="214"
                r="174"
                stroke="url(#iraqOrbitalRingGrad)"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeDasharray="115 980"
                className="great-iraq-orbit-arc"
                style={{ transformOrigin: '210px 214px' }}
              />
              <defs>
                <linearGradient id="iraqOrbitalRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#CE1126" stopOpacity="0.82" />
                  <stop offset="35%" stopColor="#F8FAFC" stopOpacity="0.95" />
                  <stop offset="68%" stopColor="#C084FC" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#00843D" stopOpacity="0.85" />
                </linearGradient>
              </defs>
            </svg>

            {/* Ground Shadow Pedestal Under the Floating 3D Sculpture */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3 inset-x-10 h-10 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(2,4,12,0.95)_0%,rgba(15,23,42,0.48)_55%,transparent_80%)] blur-md"
            />

            {/* Floating 3D Perspective Metallic + Glowing Starlight Constellation Map of Iraq */}
            <div className="great-iraq-3d-body relative w-full h-full flex items-center justify-center">
              <svg
                viewBox={IRAQ_MAP_VIEWBOX}
                role="img"
                aria-label={
                  isAr
                    ? 'خريطة العراق العظيم ثلاثية الأبعاد بتصميم معدني مرصّع بنقاط ضوئية وإضاءة بألوان العلم العراقي'
                    : '3D metallic constellation map of Great Iraq with Iraqi national flag lighting'
                }
                className="w-[93%] h-[93%] overflow-visible drop-shadow-[0_24px_34px_rgba(2,4,12,0.9)]"
              >
                <defs>
                  {/* Deep Brushed Obsidian-Titanium Metallic Surface (high contrast for luminous stars) */}
                  <linearGradient id="greatIraqMetalTop" x1="12%" y1="5%" x2="88%" y2="95%">
                    <stop offset="0%" stopColor="#262F48" />
                    <stop offset="28%" stopColor="#12182B" />
                    <stop offset="56%" stopColor="#090D1A" />
                    <stop offset="80%" stopColor="#171E35" />
                    <stop offset="100%" stopColor="#0A0E1B" />
                  </linearGradient>

                  {/* Delicate Iraqi Flag & Royal Violet Sheen Overlay on Metallic Surface */}
                  <linearGradient id="greatIraqFlagTint" x1="25%" y1="6%" x2="72%" y2="94%">
                    <stop offset="0%" stopColor="#CE1126" stopOpacity="0.18" />
                    <stop offset="30%" stopColor="#FFFFFF" stopOpacity="0.10" />
                    <stop offset="54%" stopColor="#A855F7" stopOpacity="0.14" />
                    <stop offset="82%" stopColor="#00843D" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#04060D" stopOpacity="0.22" />
                  </linearGradient>

                  {/* Hover Highlight Metallic Chrome-Violet Gradient */}
                  <linearGradient id="greatIraqMetalHover" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#C084FC" stopOpacity="0.34" />
                    <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="#F8FAFC" stopOpacity="0.32" />
                  </linearGradient>

                  {/* Iraqi Flag Metallic Outer Rim Glow Stroke */}
                  <linearGradient id="greatIraqFlagRim" x1="18%" y1="4%" x2="80%" y2="96%">
                    <stop offset="0%" stopColor="#EF4444" stopOpacity="0.88" />
                    <stop offset="34%" stopColor="#F8FAFC" stopOpacity="0.92" />
                    <stop offset="66%" stopColor="#C084FC" stopOpacity="0.88" />
                    <stop offset="100%" stopColor="#10B981" stopOpacity="0.88" />
                  </linearGradient>

                  {/* Gentle Diagonal Specular Chrome Reflection */}
                  <linearGradient id="greatIraqSheenBeam" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                    <stop offset="40%" stopColor="#E9D5FF" stopOpacity="0.12" />
                    <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.26" />
                    <stop offset="60%" stopColor="#7DD3FC" stopOpacity="0.10" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                  </linearGradient>

                  {/* Tigris & Euphrates Subtle Silver-Violet Filaments */}
                  <linearGradient id="mesopotamiaRiverGrad" x1="25%" y1="8%" x2="88%" y2="90%">
                    <stop offset="0%" stopColor="#E9D5FF" stopOpacity="0.45" />
                    <stop offset="50%" stopColor="#F8FAFC" stopOpacity="0.62" />
                    <stop offset="100%" stopColor="#34D399" stopOpacity="0.48" />
                  </linearGradient>

                  {/* Soft Backlight Halo Filter */}
                  <filter id="greatIraqOuterGlow" x="-25%" y="-25%" width="150%" height="150%">
                    <feGaussianBlur stdDeviation="12" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  {/* Crisp Starlight Particle Glow */}
                  <filter id="greatIraqStarGlow" x="-80%" y="-80%" width="260%" height="260%">
                    <feGaussianBlur stdDeviation="2.6" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>

                  {/* Exact Iraq Silhouette Clip Path */}
                  <clipPath id="greatIraqSilhouetteClip">
                    {IRAQ_GOVERNORATES.map((gov) => (
                      <path key={`clip-${gov.id}`} d={gov.d} />
                    ))}
                  </clipPath>
                </defs>

                {/* LAYER 0: Soft Luminous Silhouette Backlight in Iraqi Flag & Violet Hues */}
                <g opacity="0.52" filter="url(#greatIraqOuterGlow)" className="great-iraq-backglow">
                  {IRAQ_GOVERNORATES.map((gov) => (
                    <path
                      key={`glow-${gov.id}`}
                      d={gov.d}
                      fill="none"
                      stroke="url(#greatIraqFlagRim)"
                      strokeWidth="6.2"
                      strokeLinejoin="round"
                    />
                  ))}
                </g>

                {/* LAYER 1: Multi-Step 3D Sculpted Metallic Extrusion Depth Stack */}
                {EXTRUSION_LAYERS.map((layer, index) => (
                  <g
                    key={`ext-${index}`}
                    transform={`translate(${layer.dx}, ${layer.dy})`}
                    pointerEvents="none"
                  >
                    {IRAQ_GOVERNORATES.map((gov) => (
                      <path
                        key={`ext-${index}-${gov.id}`}
                        d={gov.d}
                        fill={layer.fill}
                        stroke={layer.stroke}
                        strokeWidth={layer.strokeWidth}
                        strokeLinejoin="round"
                      />
                    ))}
                  </g>
                ))}

                {/* LAYER 2: Deep Brushed-Titanium Obsidian Top Surface (All 18 Governorates) */}
                <g>
                  {IRAQ_GOVERNORATES.map((gov) => {
                    const isHovered = hoveredGov?.id === gov.id;
                    return (
                      <path
                        key={`top-${gov.id}`}
                        d={gov.d}
                        fill={isHovered ? 'url(#greatIraqMetalHover)' : 'url(#greatIraqMetalTop)'}
                        stroke={isHovered ? '#F8FAFC' : 'rgba(203, 213, 225, 0.22)'}
                        strokeWidth={isHovered ? 1.65 : 0.78}
                        strokeLinejoin="round"
                        onMouseEnter={() => setHoveredGov(gov)}
                        onMouseLeave={() => setHoveredGov(null)}
                        className="transition-all duration-300 cursor-pointer"
                      />
                    );
                  })}
                </g>

                {/* LAYER 3: Iraqi Flag Reflection, Delicate Rivers & Chrome Light Sweep */}
                <g clipPath="url(#greatIraqSilhouetteClip)" pointerEvents="none">
                  <rect x="0" y="0" width="620" height="640" fill="url(#greatIraqFlagTint)" />

                  {/* Delicate Tigris & Euphrates Filaments */}
                  <path
                    d="M 238 54 C 246 86, 250 116, 268 148 C 292 184, 314 226, 336 268 C 345 286, 350 306, 368 326 C 402 346, 444 374, 488 416 C 508 438, 518 458, 526 476 C 542 504, 560 522, 576 536"
                    fill="none"
                    stroke="url(#mesopotamiaRiverGrad)"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    opacity="0.48"
                  />
                  <path
                    d="M 146 238 C 188 262, 236 286, 286 306 C 324 322, 348 344, 358 378 C 368 410, 396 438, 448 456 C 482 468, 506 472, 526 476"
                    fill="none"
                    stroke="url(#mesopotamiaRiverGrad)"
                    strokeWidth="1.35"
                    strokeLinecap="round"
                    opacity="0.42"
                  />

                  {/* Calm Diagonal Specular Chrome Reflection Passing Gently Across Iraq */}
                  <rect
                    x="-220"
                    y="-40"
                    width="190"
                    height="720"
                    fill="url(#greatIraqSheenBeam)"
                    className="great-iraq-chrome-sheen"
                  />
                </g>

                {/* LAYER 4: Luminous Purple & White Starlight Constellation Forming Iraq */}
                <g pointerEvents="none">
                  {constellationDots.map((dot, idx) =>
                    dot.glow ? null : (
                      <circle
                        key={`star-${idx}`}
                        cx={dot.x}
                        cy={dot.y}
                        r={dot.r}
                        fill={dot.fill}
                        fillOpacity={dot.opacity}
                        className={dot.twinkleClass || undefined}
                      />
                    )
                  )}
                </g>
                {/* Batched Soft Glow Pass for Hero Constellation Stars (60fps GPU-friendly) */}
                <g pointerEvents="none" filter="url(#greatIraqStarGlow)">
                  {constellationDots.map((dot, idx) =>
                    dot.glow ? (
                      <circle
                        key={`hstar-${idx}`}
                        cx={dot.x}
                        cy={dot.y}
                        r={dot.r}
                        fill={dot.fill}
                        fillOpacity={dot.opacity}
                        className={dot.twinkleClass || undefined}
                      />
                    ) : null
                  )}
                </g>

                {/* LAYER 5: Fine Luminous National Rim Highlight */}
                <g pointerEvents="none" opacity="0.72">
                  {IRAQ_GOVERNORATES.map((gov) => (
                    <path
                      key={`rim-${gov.id}`}
                      d={gov.d}
                      fill="none"
                      stroke="url(#greatIraqFlagRim)"
                      strokeWidth="1.05"
                      strokeLinejoin="round"
                      opacity="0.42"
                    />
                  ))}
                </g>

                {/* LAYER 6: Refined Sovereign Landmark Beacons (Baghdad Core + Key Nodes) */}
                <g pointerEvents="none" filter="url(#greatIraqStarGlow)">
                  {LANDMARK_NODES.map((node) => (
                    <g key={`landmark-${node.id}`}>
                      {node.primary ? (
                        <>
                          <circle
                            cx={node.cx}
                            cy={node.cy}
                            r="13"
                            fill="none"
                            stroke="#F8FAFC"
                            strokeWidth="1.4"
                            className="great-iraq-capital-pulse"
                            style={{ transformOrigin: `${node.cx}px ${node.cy}px` }}
                          />
                          <circle cx={node.cx} cy={node.cy} r="4.6" fill="#FFFFFF" stroke="#C084FC" strokeWidth="1.6" />
                        </>
                      ) : (
                        <circle cx={node.cx} cy={node.cy} r="3.0" fill="#FFFFFF" stroke="#C084FC" strokeWidth="1" opacity="0.92" />
                      )}
                    </g>
                  ))}
                </g>
              </svg>
            </div>

            {/* Subtle Governorate Hover Readout Pill */}
            <div
              className={`pointer-events-none absolute bottom-1 start-1/2 -translate-x-1/2 transition-all duration-300 ${
                hoveredGov ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
              }`}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-purple-300/30 bg-[#060916]/92 px-3 py-1 text-[11px] font-semibold text-slate-100 backdrop-blur-md shadow-lg whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                <span>{hoveredGov ? (isAr ? hoveredGov.nameAr : hoveredGov.nameEn) : ''}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
