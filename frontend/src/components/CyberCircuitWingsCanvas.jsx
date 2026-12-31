import React, { useEffect, useRef } from 'react';

/**
 * Live 60fps Transparent HTML5 Canvas Renderer for CYBER SHIELD Circuit Wings.
 * - Zero pasted images / zero boxes: 100% real-time neon rendering directly over #05070a.
 * - Pre-renders crisp multi-pass volumetric neon feather plumes & PCB traces onto an offscreen canvas.
 * - Animates real electric light packets streaming outward from behind the shield along every PCB trace
 *   and illuminating circular terminal nodes on arrival.
 */

const VW = 1200;
const VH = 520;

// Left-wing closed, tapered eagle feather plumes (upper sweeping primaries + lower arched secondaries)
// Each plume: [rootTopX, rootTopY, cp1X, cp1Y, tipX, tipY, cp2X, cp2Y, rootBotX, rootBotY]
const FEATHER_PLUMES = [
  // 5 Dramatic Upper Primary Feathers
  [412, 186, 282, 154, 92, 96, 212, 166, 366, 206],
  [378, 206, 250, 184, 78, 144, 204, 198, 348, 224],
  [354, 224, 238, 212, 102, 190, 212, 226, 338, 242],
  [340, 242, 236, 238, 134, 232, 228, 252, 334, 258],
  [334, 258, 248, 264, 168, 268, 246, 278, 336, 274],
  // 5 Curved Lower Secondary Feathers forming the inner wing arc
  [336, 274, 266, 288, 200, 300, 274, 302, 344, 288],
  [344, 288, 288, 312, 236, 326, 298, 322, 356, 300],
  [356, 300, 314, 330, 276, 344, 324, 334, 370, 310],
  [370, 310, 340, 340, 314, 352, 350, 340, 386, 318],
  [386, 318, 366, 344, 352, 350, 378, 338, 404, 322]
];

// Bold primary PCB trunk paths emerging from behind the shield (x = 468) into the wing
const BOLD_TRUNKS = [
  [[468, 214], [386, 214], [344, 172], [278, 172]],
  [[468, 232], [374, 232], [326, 184], [244, 184]],
  [[468, 250], [364, 250], [312, 198], [214, 198]],
  [[468, 268], [372, 268], [336, 304], [286, 304]],
  [[468, 286], [394, 286], [358, 322], [318, 322]]
];

// Outer architectural PCB circuit board branches above & below the wings
const OUTER_TRACES = [
  [[462, 186], [406, 186], [360, 140], [292, 140]],
  [[432, 152], [386, 152], [354, 120], [234, 120]],
  [[386, 152], [386, 108]],
  [[462, 306], [408, 306], [352, 362], [280, 362], [244, 398], [164, 398]],
  [[468, 326], [422, 326], [368, 380], [312, 380], [278, 414], [226, 414]],
  [[474, 346], [438, 346], [396, 388], [362, 388], [334, 416]],
  [[352, 362], [306, 362], [272, 396], [198, 396]],
  [[276, 344], [246, 374], [148, 374]],
  [[234, 300], [180, 300], [146, 334], [116, 334]]
];

// Helper: measure polyline segments for smooth constant-speed electric packet travel
function buildPolylineMeta(points) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    segs.push({ x1, y1, x2, y2, len, start: total });
    total += len;
  }
  return { points, segs, total };
}

function samplePolyline(meta, dist) {
  const d = Math.max(0, Math.min(meta.total, dist));
  for (let i = 0; i < meta.segs.length; i += 1) {
    const s = meta.segs[i];
    if (d <= s.start + s.len || i === meta.segs.length - 1) {
      const t = s.len > 0 ? (d - s.start) / s.len : 0;
      return [s.x1 + (s.x2 - s.x1) * t, s.y1 + (s.y2 - s.y1) * t];
    }
  }
  const last = meta.points[meta.points.length - 1];
  return [last[0], last[1]];
}

const ALL_ANIM_TRACES = [
  ...BOLD_TRUNKS.map((p) => ({ meta: buildPolylineMeta(p), bold: true })),
  ...OUTER_TRACES.slice(0, 6).map((p) => ({ meta: buildPolylineMeta(p), bold: false }))
];

function drawPolyline(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();
}

function drawWingSide(ctx, { color, midColor, coreColor, ambientRgba }) {
  // 1) Soft radial ambient wing glow (completely transparent edges!)
  const rad = ctx.createRadialGradient(295, 245, 20, 295, 245, 275);
  rad.addColorStop(0, ambientRgba(0.24));
  rad.addColorStop(0.55, ambientRgba(0.08));
  rad.addColorStop(1, ambientRgba(0));
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 560, VH);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 2) Outer etched PCB traces (clean subtle glow)
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.44;
  ctx.lineWidth = 1.65;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  OUTER_TRACES.forEach((pts) => drawPolyline(ctx, pts));
  ctx.restore();

  // 3) Sculpted Feathered Wing Plumes — 3-Pass True Volumetric Neon Tube Rendering
  const drawAllFeathers = () => {
    FEATHER_PLUMES.forEach(([rtx, rty, cp1x, cp1y, tx, ty, cp2x, cp2y, rbx, rby]) => {
      ctx.beginPath();
      ctx.moveTo(rtx, rty);
      ctx.quadraticCurveTo(cp1x, cp1y, tx, ty);
      ctx.quadraticCurveTo(cp2x, cp2y, rbx, rby);
      ctx.stroke();
    });
  };

  // Subtle translucent fill inside wing feathers for body depth
  ctx.save();
  FEATHER_PLUMES.forEach(([rtx, rty, cp1x, cp1y, tx, ty, cp2x, cp2y, rbx, rby]) => {
    const fg = ctx.createLinearGradient(rtx, rty, tx, ty);
    fg.addColorStop(0, ambientRgba(0.14));
    fg.addColorStop(0.6, ambientRgba(0.06));
    fg.addColorStop(1, ambientRgba(0.02));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(rtx, rty);
    ctx.quadraticCurveTo(cp1x, cp1y, tx, ty);
    ctx.quadraticCurveTo(cp2x, cp2y, rbx, rby);
    ctx.closePath();
    ctx.fill();
  });
  ctx.restore();

  // Pass A: Wide luminous neon bloom halo
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.36;
  ctx.lineWidth = 6.5;
  ctx.shadowColor = color;
  ctx.shadowBlur = 22;
  drawAllFeathers();
  ctx.restore();

  // Pass B: Vivid neon tube body
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = midColor;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 2.6;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  drawAllFeathers();
  ctx.restore();

  // Pass C: Razor-sharp white-hot filament core
  ctx.save();
  ctx.strokeStyle = coreColor;
  ctx.globalAlpha = 0.94;
  ctx.lineWidth = 1.1;
  drawAllFeathers();
  ctx.restore();

  // 4) Bold Illuminated Main PCB Trunks (Multi-pass Neon)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.34;
  ctx.lineWidth = 6.5;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  BOLD_TRUNKS.forEach((pts) => drawPolyline(ctx, pts));
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = midColor;
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 2.4;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  BOLD_TRUNKS.forEach((pts) => drawPolyline(ctx, pts));
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = coreColor;
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = 1.05;
  BOLD_TRUNKS.forEach((pts) => drawPolyline(ctx, pts));
  ctx.restore();

  // 5) Glowing Circular PCB Terminal Nodes at Trace Ends
  BOLD_TRUNKS.forEach((pts) => {
    const [nx, ny] = pts[pts.length - 1];
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = coreColor;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(nx, ny, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });

  OUTER_TRACES.forEach((pts) => {
    const [nx, ny] = pts[pts.length - 1];
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#05070a';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(nx, ny, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = coreColor;
    ctx.beginPath();
    ctx.arc(nx, ny, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function renderStaticBase(dpr) {
  const off = document.createElement('canvas');
  off.width = Math.round(VW * dpr);
  off.height = Math.round(VH * dpr);
  const ctx = off.getContext('2d');
  ctx.scale(dpr, dpr);

  // Left Wing — Electric Neon Cyan (#00d2ff)
  drawWingSide(ctx, {
    color: '#00d2ff',
    midColor: '#38e4ff',
    coreColor: '#dcf9ff',
    ambientRgba: (a) => `rgba(0, 210, 255, ${a})`
  });

  // Right Wing — Neon Molten Orange (#ff5e1a) (Exact Symmetrical Mirror)
  ctx.save();
  ctx.translate(VW, 0);
  ctx.scale(-1, 1);
  drawWingSide(ctx, {
    color: '#ff5e1a',
    midColor: '#ff7e3d',
    coreColor: '#ffe7d9',
    ambientRgba: (a) => `rgba(255, 94, 26, ${a})`
  });
  ctx.restore();

  return off;
}

export function CyberCircuitWingsCanvas({ className = '' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(VW * dpr);
    canvas.height = Math.round(VH * dpr);
    const ctx = canvas.getContext('2d');
    const baseCanvas = renderStaticBase(dpr);

    // Create smooth staggered electric packets traveling outward along PCB traces
    const packets = ALL_ANIM_TRACES.map((tr, idx) => ({
      ...tr,
      phase: (idx * 0.17) % 1,
      speed: tr.bold ? 0.24 + (idx % 3) * 0.04 : 0.16 + (idx % 4) * 0.03
    }));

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

    const drawElectricPackets = (mirror, color, coreColor) => {
      ctx.save();
      if (mirror) {
        ctx.translate(VW, 0);
        ctx.scale(-1, 1);
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      for (let i = 0; i < packets.length; i += 1) {
        const p = packets[i];
        const dist = p.phase * p.meta.total;
        const tailLen = p.bold ? 46 : 30;
        const head = samplePolyline(p.meta, dist);
        const tail = samplePolyline(p.meta, Math.max(0, dist - tailLen));

        // Glowing comet tail along exact trace segment
        const grad = ctx.createLinearGradient(tail[0], tail[1], head[0], head[1]);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.65, color);
        grad.addColorStop(1, '#ffffff');

        ctx.strokeStyle = grad;
        ctx.lineWidth = p.bold ? 3.2 : 2.1;
        ctx.beginPath();
        ctx.moveTo(tail[0], tail[1]);
        const mid = samplePolyline(p.meta, Math.max(0, dist - tailLen * 0.5));
        ctx.lineTo(mid[0], mid[1]);
        ctx.lineTo(head[0], head[1]);
        ctx.stroke();

        // Blazing spark head
        ctx.fillStyle = coreColor;
        ctx.beginPath();
        ctx.arc(head[0], head[1], p.bold ? 3.1 : 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Node arrival bloom flash near end of trace
        if (p.phase > 0.86) {
          const flash = Math.sin(((p.phase - 0.86) / 0.14) * Math.PI);
          const endPt = p.meta.points[p.meta.points.length - 1];
          const ng = ctx.createRadialGradient(endPt[0], endPt[1], 1, endPt[0], endPt[1], 16);
          ng.addColorStop(0, '#ffffff');
          ng.addColorStop(0.4, color);
          ng.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = flash * 0.9;
          ctx.fillStyle = ng;
          ctx.beginPath();
          ctx.arc(endPt[0], endPt[1], 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
    };

    const frame = (ts) => {
      rafId = requestAnimationFrame(frame);
      if (!inView || document.hidden) {
        lastTs = ts;
        return;
      }
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      for (let i = 0; i < packets.length; i += 1) {
        packets[i].phase = (packets[i].phase + dt * packets[i].speed) % 1;
      }

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Draw pre-rendered high-precision neon wings & PCB base (sub-millisecond blit!)
      ctx.drawImage(baseCanvas, 0, 0);

      // Overlay live electric pulses streaming through left cyan & right orange PCB wings
      ctx.scale(dpr, dpr);
      drawElectricPackets(false, '#00d2ff', '#ffffff');
      drawElectricPackets(true, '#ff5e1a', '#fff4ec');
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    />
  );
}
