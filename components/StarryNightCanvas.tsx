'use client';

import { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  radius: number;
  baseAlpha: number;
  phase: number;
  speed: number;
  tint: string;
  hasCross: boolean;
}

const STAR_TINTS = [
  '248, 250, 252', // crisp starlight white
  '224, 242, 254', // pale ice sky
  '254, 243, 199', // warm moonlight gold
  '199, 210, 254', // soft celestial blue
];

function createStars(width: number, height: number, count: number): Star[] {
  const stars: Star[] = [];
  // Deterministic pseudo-random seed for calm, balanced star distribution
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const r = rand();
    const isBright = r > 0.88;
    stars.push({
      x: rand() * width,
      y: rand() * height,
      radius: isBright ? 1.45 + rand() * 0.9 : 0.55 + rand() * 0.9,
      baseAlpha: isBright ? 0.65 + rand() * 0.3 : 0.2 + rand() * 0.45,
      phase: rand() * Math.PI * 2,
      speed: 0.5 + rand() * 1.6,
      tint: STAR_TINTS[Math.floor(rand() * STAR_TINTS.length)],
      hasCross: r > 0.955,
    });
  }
  return stars;
}

export default function StarryNightCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let stars: Star[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const density = Math.min(180, Math.max(90, Math.floor((width * height) / 9500)));
      stars = createStars(width, height, density);
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastDraw = 0;

    const drawFrame = (timestamp: number) => {
      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(drawFrame);
        if (document.hidden || timestamp - lastDraw < 33) return;
      }
      lastDraw = timestamp;

      ctx.clearRect(0, 0, width, height);
      const t = timestamp * 0.001;

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const twinkle = prefersReduced
          ? 1
          : 0.45 + 0.55 * Math.sin(t * s.speed + s.phase);
        const alpha = Math.min(1, Math.max(0.08, s.baseAlpha * twinkle));

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.tint}, ${alpha.toFixed(3)})`;
        ctx.fill();

        if (s.hasCross && alpha > 0.52) {
          const arm = s.radius * 3.1;
          ctx.strokeStyle = `rgba(${s.tint}, ${(alpha * 0.42).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(s.x - arm, s.y);
          ctx.lineTo(s.x + arm, s.y);
          ctx.moveTo(s.x, s.y - arm);
          ctx.lineTo(s.x, s.y + arm);
          ctx.stroke();
        }
      }
    };

    if (prefersReduced) {
      drawFrame(0);
    } else {
      rafId = window.requestAnimationFrame(drawFrame);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Deep obsidian midnight atmospheric gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 50% at 18% 0%, rgba(15, 28, 68, 0.24) 0%, transparent 62%), radial-gradient(ellipse 60% 42% at 86% 12%, rgba(8, 51, 68, 0.13) 0%, transparent 58%), linear-gradient(180deg, #010206 0%, #03050d 52%, #050814 100%)',
        }}
      />
      <canvas
        ref={canvasRef}
        data-testid="starry-night-canvas"
        className="absolute inset-0 block"
      />
    </div>
  );
}
