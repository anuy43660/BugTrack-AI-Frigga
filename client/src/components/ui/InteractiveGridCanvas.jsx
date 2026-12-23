import { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';

const CELL_SIZE = 48;
const RADIUS = 165;
const PUSH_STRENGTH = 26;
const STIFFNESS = 0.085;
const DAMPING = 0.78;

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function InteractiveGridCanvas() {
  const canvasRef = useRef(null);
  const { isDark } = useTheme();
  const isDarkRef = useRef(isDark);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Asymmetric per-edge fade depths & organic wave phases randomized per session
    const fadeProfile = {
      top: 0.14 + Math.random() * 0.14,
      bottom: 0.16 + Math.random() * 0.16,
      left: 0.12 + Math.random() * 0.15,
      right: 0.15 + Math.random() * 0.16,
      phaseA: Math.random() * Math.PI * 2,
      phaseB: Math.random() * Math.PI * 2,
      phaseC: Math.random() * Math.PI * 2,
      cornerTL: 0.24 + Math.random() * 0.14,
      cornerTR: 0.22 + Math.random() * 0.16,
      cornerBL: 0.26 + Math.random() * 0.14,
      cornerBR: 0.20 + Math.random() * 0.16,
    };

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let points = [];
    let rafId = null;

    const pointer = { x: -9999, y: -9999, active: false };

    function computeOrganicMask(x, y) {
      const nx = x / Math.max(width, 1);
      const ny = y / Math.max(height, 1);

      // Organic contour ripples so edge fade never looks like a fixed straight box
      const waveTop = Math.sin(nx * 5.2 + fadeProfile.phaseA) * 0.055;
      const waveBottom = Math.cos(nx * 4.7 + fadeProfile.phaseB) * 0.055;
      const waveLeft = Math.sin(ny * 4.9 + fadeProfile.phaseC) * 0.05;
      const waveRight = Math.cos(ny * 5.4 + fadeProfile.phaseA) * 0.05;

      const topAlpha = smoothstep(0.01, Math.max(0.08, fadeProfile.top + waveTop), ny);
      const bottomAlpha = smoothstep(0.01, Math.max(0.08, fadeProfile.bottom + waveBottom), 1 - ny);
      const leftAlpha = smoothstep(0.01, Math.max(0.08, fadeProfile.left + waveLeft), nx);
      const rightAlpha = smoothstep(0.01, Math.max(0.08, fadeProfile.right + waveRight), 1 - nx);

      // Independent soft corner shadows (top-left, top-right, bottom-left, bottom-right)
      const cTL = smoothstep(0.04, fadeProfile.cornerTL, Math.hypot(nx, ny));
      const cTR = smoothstep(0.04, fadeProfile.cornerTR, Math.hypot(1 - nx, ny));
      const cBL = smoothstep(0.04, fadeProfile.cornerBL, Math.hypot(nx, 1 - ny));
      const cBR = smoothstep(0.04, fadeProfile.cornerBR, Math.hypot(1 - nx, 1 - ny));

      // Subtle interior texture modulation so cells vary naturally across the screen
      const patchNoise =
        0.74 +
        0.26 *
          (0.5 +
            0.5 *
              Math.sin(nx * 7.5 + fadeProfile.phaseB) *
              Math.cos(ny * 6.3 + fadeProfile.phaseC));

      return topAlpha * bottomAlpha * leftAlpha * rightAlpha * cTL * cTR * cBL * cBR * patchNoise;
    }

    function buildGrid() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.ceil(width / CELL_SIZE) + 2;
      rows = Math.ceil(height / CELL_SIZE) + 2;
      const offsetX = -CELL_SIZE / 2;
      const offsetY = -CELL_SIZE / 2;

      points = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const ox = offsetX + c * CELL_SIZE;
          const oy = offsetY + r * CELL_SIZE;
          const mask = computeOrganicMask(ox, oy);
          points.push({ ox, oy, x: ox, y: oy, vx: 0, vy: 0, energy: 0, mask });
        }
      }
    }

    function drawFrame() {
      ctx.clearRect(0, 0, width, height);
      const dark = isDarkRef.current;

      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        let targetX = p.ox;
        let targetY = p.oy;
        let targetEnergy = 0;

        if (!prefersReducedMotion && pointer.active) {
          const dx = p.ox - pointer.x;
          const dy = p.oy - pointer.y;
          const dist = Math.hypot(dx, dy);

          if (dist < RADIUS && dist > 0.001) {
            const falloff = 1 - dist / RADIUS;
            const smoothFalloff = falloff * falloff * (3 - 2 * falloff);
            const push = smoothFalloff * PUSH_STRENGTH;
            targetX = p.ox + (dx / dist) * push;
            targetY = p.oy + (dy / dist) * push;
            targetEnergy = smoothFalloff;
          }
        }

        const ax = (targetX - p.x) * STIFFNESS;
        const ay = (targetY - p.y) * STIFFNESS;
        p.vx = (p.vx + ax) * DAMPING;
        p.vy = (p.vy + ay) * DAMPING;
        p.x += p.vx;
        p.y += p.vy;
        p.energy += (targetEnergy - p.energy) * 0.14;
      }

      // Highlight deformed square cells near cursor, softened by organic edge mask
      for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const tl = points[r * cols + c];
          const tr = points[r * cols + c + 1];
          const br = points[(r + 1) * cols + c + 1];
          const bl = points[(r + 1) * cols + c];

          const cellEnergy = (tl.energy + tr.energy + br.energy + bl.energy) * 0.25;
          const cellMask = (tl.mask + tr.mask + br.mask + bl.mask) * 0.25;
          const vis = Math.min(1, cellMask + cellEnergy * 0.45);

          if (cellEnergy > 0.03 && vis > 0.02) {
            ctx.beginPath();
            ctx.moveTo(tl.x, tl.y);
            ctx.lineTo(tr.x, tr.y);
            ctx.lineTo(br.x, br.y);
            ctx.lineTo(bl.x, bl.y);
            ctx.closePath();
            ctx.fillStyle = dark
              ? `rgba(59, 130, 246, ${(cellEnergy * 0.16 * vis).toFixed(3)})`
              : `rgba(37, 99, 235, ${(cellEnergy * 0.1 * vis).toFixed(3)})`;
            ctx.fill();
          }
        }
      }

      ctx.lineWidth = 1;
      const baseRgb = dark ? '51, 65, 85' : '148, 163, 184';
      const baseAlphaMax = dark ? 0.42 : 0.36;

      // Draw horizontal segments with organic edge fade
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols - 1; c++) {
          const a = points[r * cols + c];
          const b = points[r * cols + c + 1];
          const segMask = (a.mask + b.mask) * 0.5;
          const energy = Math.max(a.energy, b.energy);
          const vis = Math.min(1, segMask + energy * 0.35);

          if (vis < 0.015) continue;

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle =
            energy > 0.05
              ? dark
                ? `rgba(96, 165, 250, ${((0.2 + energy * 0.55) * vis).toFixed(3)})`
                : `rgba(37, 99, 235, ${((0.18 + energy * 0.45) * vis).toFixed(3)})`
              : `rgba(${baseRgb}, ${(baseAlphaMax * segMask).toFixed(3)})`;
          ctx.stroke();
        }
      }

      // Draw vertical segments with organic edge fade
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows - 1; r++) {
          const a = points[r * cols + c];
          const b = points[(r + 1) * cols + c];
          const segMask = (a.mask + b.mask) * 0.5;
          const energy = Math.max(a.energy, b.energy);
          const vis = Math.min(1, segMask + energy * 0.35);

          if (vis < 0.015) continue;

          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle =
            energy > 0.05
              ? dark
                ? `rgba(96, 165, 250, ${((0.2 + energy * 0.55) * vis).toFixed(3)})`
                : `rgba(37, 99, 235, ${((0.18 + energy * 0.45) * vis).toFixed(3)})`
              : `rgba(${baseRgb}, ${(baseAlphaMax * segMask).toFixed(3)})`;
          ctx.stroke();
        }
      }

      // Glowing intersection dots near cursor
      for (let i = 0; i < points.length; i++) {
        const p = points[i];
        const vis = Math.min(1, p.mask + p.energy * 0.45);
        if (p.energy > 0.12 && vis > 0.05) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.4 + p.energy * 1.4, 0, Math.PI * 2);
          ctx.fillStyle = dark
            ? `rgba(147, 197, 253, ${(p.energy * 0.85 * vis).toFixed(3)})`
            : `rgba(37, 99, 235, ${(p.energy * 0.7 * vis).toFixed(3)})`;
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(drawFrame);
    }

    const handlePointerMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    buildGrid();
    rafId = window.requestAnimationFrame(drawFrame);

    window.addEventListener('resize', buildGrid);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);
    window.addEventListener('blur', handlePointerLeave);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', buildGrid);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
