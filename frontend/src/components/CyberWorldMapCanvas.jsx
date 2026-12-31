import React, { useEffect, useRef } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';

/**
 * Live 60fps Transparent HTML5 Canvas Holographic Dotted World Map & Global Cyber Defense Arcs.
 * - Uses real world geography (world-atlas + d3-geo NaturalEarth1, excluding Antarctica).
 * - Renders a crisp dot-matrix world map onto a cached offscreen canvas (zero static image, 100% transparent).
 * - Animates glowing cyan (#00d2ff) & neon orange (#ff5e1a) parabolic global cyber arcs with live flying data packets
 *   and pulsing city destination nodes radiating across all continents from behind the 3D Cyber Shield.
 */

const VW = 1360;
const VH = 580;

// Real global cyber defense telemetry destinations [lon, lat, colorType]
const GLOBAL_DESTINATIONS = [
  // Americas & Europe (West)
  { name: 'San Francisco', coords: [-122.42, 37.77], color: 'cyan', lift: 95 },
  { name: 'New York', coords: [-74.0, 40.71], color: 'cyan', lift: 110 },
  { name: 'Toronto', coords: [-79.38, 43.65], color: 'orange', lift: 78 },
  { name: 'Sao Paulo', coords: [-46.63, -23.55], color: 'cyan', lift: 52 },
  { name: 'London', coords: [-0.12, 51.51], color: 'cyan', lift: 72 },
  { name: 'Frankfurt', coords: [8.68, 50.11], color: 'orange', lift: 58 },
  // Asia, Middle East & Oceania (East)
  { name: 'Moscow', coords: [37.62, 55.75], color: 'cyan', lift: 54 },
  { name: 'Mumbai', coords: [72.88, 19.08], color: 'orange', lift: 48 },
  { name: 'Singapore', coords: [103.82, 1.35], color: 'orange', lift: 72 },
  { name: 'Tokyo', coords: [139.69, 35.69], color: 'cyan', lift: 112 },
  { name: 'Seoul', coords: [126.98, 37.57], color: 'cyan', lift: 86 },
  { name: 'Sydney', coords: [151.21, -33.87], color: 'orange', lift: 88 }
];

function quadPoint(p0, cp, p1, t) {
  const mt = 1 - t;
  return [
    mt * mt * p0[0] + 2 * mt * t * cp[0] + t * t * p1[0],
    mt * mt * p0[1] + 2 * mt * t * cp[1] + t * t * p1[1]
  ];
}

function buildMapAndArcs(dpr) {
  const raw = feature(worldAtlas, worldAtlas.objects.countries);
  const landOnly = {
    type: 'FeatureCollection',
    features: raw.features.filter((f) => String(f.id) !== '010') // Exclude Antarctica
  };

  // Shift projection slightly so Middle East / Europe sit harmonically behind center shield
  const projection = geoNaturalEarth1()
    .rotate([-16, 0])
    .fitExtent(
      [
        [24, 18],
        [VW - 24, VH - 18]
      ],
      landOnly
    );

  // 1) Rasterize continents onto a 1x mask canvas to sample exact land dots
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = VW;
  maskCanvas.height = VH;
  const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  const maskPath = geoPath(projection, mCtx);
  mCtx.fillStyle = '#ffffff';
  mCtx.beginPath();
  maskPath(landOnly);
  mCtx.fill();
  const maskData = mCtx.getImageData(0, 0, VW, VH).data;

  // 2) Render high-DPI static dotted holographic world map + glowing parabolic arcs
  const off = document.createElement('canvas');
  off.width = Math.round(VW * dpr);
  off.height = Math.round(VH * dpr);
  const ctx = off.getContext('2d');
  ctx.scale(dpr, dpr);

  // Soft dual ambient glow behind center & continents (strictly inside bounds so zero edge clipping)
  const ambLeft = ctx.createRadialGradient(VW * 0.36, VH * 0.48, 16, VW * 0.36, VH * 0.48, 240);
  ambLeft.addColorStop(0, 'rgba(0, 210, 255, 0.14)');
  ambLeft.addColorStop(1, 'rgba(0, 210, 255, 0)');
  ctx.fillStyle = ambLeft;
  ctx.fillRect(0, 0, VW, VH);

  const ambRight = ctx.createRadialGradient(VW * 0.66, VH * 0.48, 16, VW * 0.66, VH * 0.48, 240);
  ambRight.addColorStop(0, 'rgba(255, 42, 75, 0.13)');
  ambRight.addColorStop(1, 'rgba(255, 42, 75, 0)');
  ctx.fillStyle = ambRight;
  ctx.fillRect(0, 0, VW, VH);

  // Subtle metallic coastline vector trace for sharp continent silhouettes
  const coastPath = geoPath(projection, ctx);
  ctx.save();
  ctx.strokeStyle = 'rgba(86, 178, 224, 0.22)';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  coastPath(landOnly);
  ctx.stroke();
  ctx.restore();

  // Crisp holographic dot-matrix lattice across every real continent
  const step = 7;
  const cx = VW * 0.5;
  const cy = VH * 0.48;

  for (let y = 14; y < VH - 14; y += step) {
    const rowOffset = ((y / step) % 2) * (step * 0.45);
    for (let x = 14; x < VW - 14; x += step) {
      const sx = Math.min(VW - 1, Math.round(x + rowOffset));
      const idx = (y * VW + sx) * 4 + 3;
      if (maskData[idx] > 100) {
        const distNorm = Math.min(1, Math.hypot((sx - cx) / (VW * 0.52), (y - cy) / (VH * 0.55)));
        const edgeFade = Math.max(0.36, 1 - distNorm * 0.44);
        const isWarmHint = sx > VW * 0.62 && y > VH * 0.45;
        ctx.fillStyle = isWarmHint
          ? `rgba(170, 206, 232, ${(0.56 * edgeFade).toFixed(3)})`
          : `rgba(128, 212, 248, ${(0.68 * edgeFade).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Compute global arcs originating from behind the central Shield (Baghdad / Center Hub)
  const origin = projection([44.36, 33.31]) || [VW * 0.52, VH * 0.46];
  const arcs = GLOBAL_DESTINATIONS.map((dest, idx) => {
    const target = projection(dest.coords);
    if (!target) return null;
    const midX = (origin[0] + target[0]) * 0.5;
    const midY = Math.min(origin[1], target[1]) - dest.lift;
    const cp = [midX, Math.max(18, midY)];
    const isCyan = dest.color === 'cyan';
    return {
      origin,
      cp,
      target,
      color: isCyan ? '#00d2ff' : '#ff2a4b',
      core: isCyan ? '#dffaff' : '#ffe0e6',
      phase: (idx * 0.13) % 1,
      speed: 0.19 + (idx % 4) * 0.035
    };
  }).filter(Boolean);

  // Paint permanent subtle luminous arc rails & destination nodes onto cached base
  ctx.lineCap = 'round';
  arcs.forEach((arc) => {
    // Soft outer arc glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = arc.color;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 4.2;
    ctx.shadowColor = arc.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(arc.origin[0], arc.origin[1]);
    ctx.quadraticCurveTo(arc.cp[0], arc.cp[1], arc.target[0], arc.target[1]);
    ctx.stroke();
    ctx.restore();

    // Crisp luminous arc filament
    ctx.save();
    ctx.strokeStyle = arc.color;
    ctx.globalAlpha = 0.62;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(arc.origin[0], arc.origin[1]);
    ctx.quadraticCurveTo(arc.cp[0], arc.cp[1], arc.target[0], arc.target[1]);
    ctx.stroke();
    ctx.restore();

    // Destination hub glowing dot
    ctx.save();
    ctx.shadowColor = arc.color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = arc.core;
    ctx.beginPath();
    ctx.arc(arc.target[0], arc.target[1], 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = arc.color;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(arc.target[0], arc.target[1], 6.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  return { baseCanvas: off, arcs };
}

export function CyberWorldMapCanvas({ className = '', arcSpeed = 'normal', alertLevel = 'normal' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(VW * dpr);
    canvas.height = Math.round(VH * dpr);
    const ctx = canvas.getContext('2d');

    const { baseCanvas, arcs } = buildMapAndArcs(dpr);
    const speedMul = arcSpeed === 'fast' ? 1.85 : arcSpeed === 'calm' ? 0.55 : 1;
    if (alertLevel === 'critical') {
      arcs.forEach((a) => {
        a.color = '#ff2a4b';
        a.core = '#ffe0e6';
      });
    } else if (alertLevel === 'elevated') {
      arcs.forEach((a, idx) => {
        if (idx % 2 === 1) {
          a.color = '#f59e0b';
          a.core = '#fef3c7';
        }
      });
    }

    let rafId = 0;
    let inView = true;
    let lastTs = performance.now();

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    const frame = (ts) => {
      rafId = requestAnimationFrame(frame);
      if (!inView || document.hidden) {
        lastTs = ts;
        return;
      }
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Blit pre-rendered dotted holographic world map + glowing arc rails (sub-ms GPU draw!)
      ctx.drawImage(baseCanvas, 0, 0);

      // Draw live flying cyber-defense data packets along each global parabolic arc
      ctx.scale(dpr, dpr);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      for (let i = 0; i < arcs.length; i += 1) {
        const arc = arcs[i];
        arc.phase = (arc.phase + dt * arc.speed * speedMul) % 1;

        const tHead = arc.phase;
        const tTail = Math.max(0, tHead - 0.16);
        const pHead = quadPoint(arc.origin, arc.cp, arc.target, tHead);
        const pMid = quadPoint(arc.origin, arc.cp, arc.target, (tHead + tTail) * 0.5);
        const pTail = quadPoint(arc.origin, arc.cp, arc.target, tTail);

        // Luminous comet trail following the curved trajectory
        const grad = ctx.createLinearGradient(pTail[0], pTail[1], pHead[0], pHead[1]);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.65, arc.color);
        grad.addColorStop(1, '#ffffff');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(pTail[0], pTail[1]);
        ctx.quadraticCurveTo(pMid[0], pMid[1], pHead[0], pHead[1]);
        ctx.stroke();

        // Blazing leading pulse dot
        ctx.fillStyle = arc.core;
        ctx.beginPath();
        ctx.arc(pHead[0], pHead[1], 3.0, 0, Math.PI * 2);
        ctx.fill();

        // Arrival radar ping ring at destination city node
        if (tHead > 0.84) {
          const p = (tHead - 0.84) / 0.16;
          ctx.strokeStyle = arc.color;
          ctx.globalAlpha = (1 - p) * 0.85;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(arc.target[0], arc.target[1], 5 + p * 18, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, [arcSpeed, alertLevel]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
