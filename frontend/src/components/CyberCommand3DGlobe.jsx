import React, { useEffect, useRef } from 'react';
import { geoOrthographic, geoPath, geoGraticule10, geoInterpolate } from 'd3-geo';
import { feature } from 'topojson-client';
import worldAtlas from 'world-atlas/countries-110m.json';

const COUNTRIES = feature(worldAtlas, worldAtlas.objects.countries);
const GRATICULE = geoGraticule10();
const IRAQ_HUB = [44.3661, 33.3152]; // Baghdad

const DEFAULT_CORRIDORS = [
  { id: 'eu-iq', label: 'Frankfurt Node', from: [8.6821, 50.1109], to: IRAQ_HUB, color: '#00d2ff' },
  { id: 'us-iq', label: 'US East Threat Feed', from: [-77.0369, 38.9072], to: IRAQ_HUB, color: '#a855f7' },
  { id: 'sg-iq', label: 'Singapore Relay', from: [103.8198, 1.3521], to: IRAQ_HUB, color: '#f59e0b' },
  { id: 'ru-iq', label: 'Northern Telemetry', from: [37.6173, 55.7558], to: IRAQ_HUB, color: '#f43f5e' },
  { id: 'ae-iq', label: 'Gulf Regional Node', from: [55.2708, 25.2048], to: IRAQ_HUB, color: '#10b981' },
  { id: 'uk-iq', label: 'London SOC Feed', from: [-0.1276, 51.5072], to: IRAQ_HUB, color: '#38bdf8' }
];

const COUNTRY_COORDS = {
  US: [-98.5, 39.8],
  DE: [10.4, 51.1],
  RU: [37.6, 55.7],
  CN: [104.1, 35.8],
  GB: [-1.5, 52.3],
  FR: [2.2, 46.2],
  NL: [5.3, 52.1],
  SG: [103.8, 1.35],
  TR: [35.2, 38.9],
  AE: [54.3, 24.4],
  IR: [53.6, 32.4],
  IN: [78.9, 20.6],
  BR: [-51.9, -14.2]
};

export function CyberCommand3DGlobe({
  arcs = [],
  autoRotate = true,
  focusTrigger = 0,
  height = 460
}) {
  const canvasRef = useRef(null);
  const rotationRef = useRef([-44, -28, 0]);
  const draggingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const autoRotateRef = useRef(autoRotate);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    if (focusTrigger > 0) {
      rotationRef.current = [-44.3, -31.5, 0];
    }
  }, [focusTrigger]);

  const resolvedArcs = React.useMemo(() => {
    if (Array.isArray(arcs) && arcs.length > 0) {
      const mapped = arcs
        .map((a, idx) => {
          const from = Array.isArray(a.from)
            ? a.from
            : COUNTRY_COORDS[String(a.countryCode || '').toUpperCase()];
          if (!from) return null;
          return {
            id: a.id || `arc-${idx}`,
            label: a.label || a.countryCode || 'Telemetry',
            from,
            to: a.to || IRAQ_HUB,
            color: a.severity === 'critical' ? '#f43f5e' : a.severity === 'high' ? '#f59e0b' : '#00d2ff'
          };
        })
        .filter(Boolean);
      if (mapped.length > 0) return mapped.slice(0, 12);
    }
    return DEFAULT_CORRIDORS;
  }, [arcs]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    // Pre-generate subtle starfield
    const stars = Array.from({ length: 85 }, (_, i) => ({
      x: ((i * 197.3) % 100) / 100,
      y: ((i * 313.7) % 100) / 100,
      r: 0.5 + (i % 3) * 0.45,
      a: 0.2 + (i % 5) * 0.12
    }));

    let rafId = 0;
    let width = 0;
    let h = height;

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect?.width || 600));
      h = height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = (now) => {
      const t = now * 0.001;
      if (autoRotateRef.current && !draggingRef.current) {
        rotationRef.current = [rotationRef.current[0] + 0.16, rotationRef.current[1], 0];
      }

      ctx.clearRect(0, 0, width, h);

      // Deep space background stars
      for (const st of stars) {
        ctx.fillStyle = `rgba(148, 197, 255, ${st.a * (0.7 + 0.3 * Math.sin(t * 1.5 + st.x * 10))})`;
        ctx.beginPath();
        ctx.arc(st.x * width, st.y * h, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const cx = width / 2;
      const cy = h / 2;
      const radius = Math.min(width, h) * 0.41;

      const projection = geoOrthographic()
        .scale(radius)
        .translate([cx, cy])
        .rotate(rotationRef.current)
        .clipAngle(90);

      const path = geoPath(projection, ctx);

      // Outer Holographic Atmosphere Halo
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.85, cx, cy, radius * 1.32);
      halo.addColorStop(0, 'rgba(0, 210, 255, 0.22)');
      halo.addColorStop(0.5, 'rgba(139, 92, 246, 0.12)');
      halo.addColorStop(1, 'rgba(5, 8, 22, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.32, 0, Math.PI * 2);
      ctx.fill();

      // Orbital Satellite Rings
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28);
      ctx.strokeStyle = 'rgba(0, 210, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.18, radius * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // Orbiting satellite dot
      const satAngle = t * 0.65;
      const sx = Math.cos(satAngle) * radius * 1.18;
      const sy = Math.sin(satAngle) * radius * 0.34;
      ctx.fillStyle = '#f59e0b';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Globe Ocean Sphere
      const sphereGrad = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, radius * 0.1, cx, cy, radius);
      sphereGrad.addColorStop(0, '#0c2044');
      sphereGrad.addColorStop(0.65, '#071128');
      sphereGrad.addColorStop(1, '#030714');
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Graticule Grid
      ctx.beginPath();
      path(GRATICULE);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.11)';
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Continents & Countries
      ctx.beginPath();
      path(COUNTRIES);
      ctx.fillStyle = 'rgba(18, 42, 82, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.34)';
      ctx.lineWidth = 0.85;
      ctx.stroke();

      // Highlight Iraq polygon (ISO numeric id 368)
      const iraqFeat = COUNTRIES.features.find((f) => String(f.id) === '368');
      if (iraqFeat) {
        ctx.beginPath();
        path(iraqFeat);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.38)';
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Globe Crisp Neon Rim
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 210, 255, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Animated Great-Circle Telemetry Arcs
      resolvedArcs.forEach((arc, idx) => {
        const interp = geoInterpolate(arc.from, arc.to);
        const steps = 28;
        ctx.beginPath();
        let started = false;
        for (let s = 0; s <= steps; s++) {
          const p = projection(interp(s / steps));
          if (p) {
            if (!started) {
              ctx.moveTo(p[0], p[1]);
              started = true;
            } else {
              ctx.lineTo(p[0], p[1]);
            }
          } else {
            started = false;
          }
        }
        ctx.strokeStyle = `${arc.color}55`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Moving energy pulse along the arc
        const prog = (t * 0.42 + idx * 0.21) % 1;
        const pulsePt = projection(interp(prog));
        if (pulsePt) {
          ctx.save();
          ctx.fillStyle = arc.color;
          ctx.shadowColor = arc.color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(pulsePt[0], pulsePt[1], 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      });

      // Baghdad / Iraq Hub Beacon
      const hubPt = projection(IRAQ_HUB);
      if (hubPt) {
        const pulse = (t * 1.4) % 1;
        ctx.strokeStyle = `rgba(245, 158, 11, ${(1 - pulse) * 0.85})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(hubPt[0], hubPt[1], 4 + pulse * 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.fillStyle = '#fbbf24';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(hubPt[0], hubPt[1], 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    const onPointerDown = (e) => {
      draggingRef.current = true;
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPosRef.current.x;
      const dy = e.clientY - lastPosRef.current.y;
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      const [lon, lat] = rotationRef.current;
      rotationRef.current = [lon + dx * 0.35, Math.max(-75, Math.min(75, lat - dy * 0.35)), 0];
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [resolvedArcs, height]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full cursor-grab active:cursor-grabbing select-none touch-none"
      aria-label="Interactive 3D Cyber Command Globe"
    />
  );
}
