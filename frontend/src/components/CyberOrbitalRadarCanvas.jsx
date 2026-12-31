import React, { useEffect, useRef } from 'react';

const VW = 1200;
const VH = 560;

export function CyberOrbitalRadarCanvas({ className = '', alertLevel = 'normal', arcSpeed = 'normal' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(VW * dpr);
    canvas.height = Math.round(VH * dpr);
    const ctx = canvas.getContext('2d');

    const cx = VW / 2;
    const cy = VH / 2;
    const speedMul = arcSpeed === 'fast' ? 1.7 : arcSpeed === 'calm' ? 0.55 : 1;
    const primary = alertLevel === 'critical' ? '#ff2a4b' : alertLevel === 'elevated' ? '#f59e0b' : '#00d2ff';
    const secondary = alertLevel === 'critical' ? '#ff6b81' : '#ff2a4b';

    let angle = 0;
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

    const blips = [
      { r: 155, a: 0.6, color: primary },
      { r: 215, a: 2.3, color: secondary },
      { r: 185, a: 3.9, color: primary },
      { r: 245, a: 5.2, color: secondary },
      { r: 130, a: 4.6, color: primary }
    ];

    const frame = (ts) => {
      rafId = requestAnimationFrame(frame);
      if (!inView || document.hidden) {
        lastTs = ts;
        return;
      }
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      angle = (angle + dt * 0.55 * speedMul) % (Math.PI * 2);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, VW, VH);

      // Concentric precision radar rings
      const rings = [105, 165, 225, 265];
      rings.forEach((r, idx) => {
        ctx.save();
        ctx.strokeStyle = idx % 2 === 0 ? primary : '#94a3b8';
        ctx.globalAlpha = idx === 3 ? 0.14 : 0.22;
        ctx.lineWidth = idx === 2 ? 1.3 : 1;
        if (idx === 1) ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Crosshairs
      ctx.save();
      ctx.strokeStyle = primary;
      ctx.globalAlpha = 0.13;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 310, cy);
      ctx.lineTo(cx + 310, cy);
      ctx.moveTo(cx, cy - 270);
      ctx.lineTo(cx, cy + 270);
      ctx.stroke();
      ctx.restore();

      // Compass degree ticks on outer ring
      ctx.save();
      ctx.strokeStyle = primary;
      for (let d = 0; d < 72; d += 1) {
        const rad = (d * 5 * Math.PI) / 180;
        const major = d % 6 === 0;
        const r1 = 225;
        const r2 = major ? 236 : 231;
        ctx.globalAlpha = major ? 0.42 : 0.16;
        ctx.lineWidth = major ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
        ctx.lineTo(cx + Math.cos(rad) * r2, cy + Math.sin(rad) * r2);
        ctx.stroke();
      }
      ctx.restore();

      // Target brackets (left & right arcs)
      ctx.save();
      ctx.strokeStyle = secondary;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 248, -0.35, 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 248, Math.PI - 0.35, Math.PI + 0.35);
      ctx.stroke();
      ctx.restore();

      // Volumetric sweeping radar wedge
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sweepSpan = 0.72;
      const steps = 16;
      for (let i = 0; i < steps; i += 1) {
        const f = i / steps;
        const a0 = angle - sweepSpan * (1 - f);
        const a1 = angle - sweepSpan * (1 - (i + 1) / steps);
        ctx.fillStyle = primary;
        ctx.globalAlpha = f * f * 0.16;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, 224, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      // Crisp leading radar beam
      ctx.strokeStyle = primary;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(angle) * 224, cy + Math.sin(angle) * 224);
      ctx.stroke();
      ctx.restore();

      // Radar target blips that brighten as sweep passes
      blips.forEach((b) => {
        let diff = (angle - b.a) % (Math.PI * 2);
        if (diff < 0) diff += Math.PI * 2;
        const glow = Math.max(0.25, 1 - diff / 3.2);
        const bx = cx + Math.cos(b.a) * b.r;
        const by = cy + Math.sin(b.a) * b.r;
        ctx.save();
        ctx.fillStyle = b.color;
        ctx.globalAlpha = glow;
        ctx.beginPath();
        ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = glow * 0.5;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(bx, by, 8 + (1 - glow) * 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, [alertLevel, arcSpeed]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
