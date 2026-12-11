'use client';

import { PartyPopper, Sparkles } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

interface ConfettiPiece {
  id: number;
  leftPercent: number;
  width: number;
  height: number;
  color: string;
  duration: number;
  delay: number;
  driftX: number;
  rotateStart: number;
  rotateEnd: number;
  isStreamer: boolean;
}

const CONFETTI_PIECES: ConfettiPiece[] = [
  { id: 1, leftPercent: 4, width: 4, height: 14, color: '#fbbf24', duration: 3.4, delay: 0.0, driftX: 10, rotateStart: -15, rotateEnd: 240, isStreamer: true },
  { id: 2, leftPercent: 10, width: 6, height: 6, color: '#fb7185', duration: 3.1, delay: 0.7, driftX: -12, rotateStart: 0, rotateEnd: 320, isStreamer: false },
  { id: 3, leftPercent: 16, width: 3, height: 16, color: '#38bdf8', duration: 3.8, delay: 1.4, driftX: 14, rotateStart: 20, rotateEnd: 290, isStreamer: true },
  { id: 4, leftPercent: 22, width: 5, height: 5, color: '#34d399', duration: 2.9, delay: 0.3, driftX: -8, rotateStart: 10, rotateEnd: 360, isStreamer: false },
  { id: 5, leftPercent: 29, width: 4, height: 15, color: '#a78bfa', duration: 4.1, delay: 1.9, driftX: 9, rotateStart: -25, rotateEnd: 220, isStreamer: true },
  { id: 6, leftPercent: 35, width: 6, height: 6, color: '#fbbf24', duration: 3.3, delay: 1.1, driftX: -14, rotateStart: 15, rotateEnd: 340, isStreamer: false },
  { id: 7, leftPercent: 42, width: 3, height: 17, color: '#fb7185', duration: 3.6, delay: 0.2, driftX: 12, rotateStart: 0, rotateEnd: 280, isStreamer: true },
  { id: 8, leftPercent: 48, width: 5, height: 5, color: '#f97316', duration: 3.0, delay: 2.1, driftX: -10, rotateStart: 30, rotateEnd: 380, isStreamer: false },
  { id: 9, leftPercent: 55, width: 4, height: 14, color: '#38bdf8', duration: 3.9, delay: 0.8, driftX: 11, rotateStart: -20, rotateEnd: 250, isStreamer: true },
  { id: 10, leftPercent: 61, width: 6, height: 6, color: '#34d399', duration: 3.2, delay: 1.6, driftX: -9, rotateStart: 5, rotateEnd: 330, isStreamer: false },
  { id: 11, leftPercent: 68, width: 3, height: 16, color: '#fbbf24', duration: 3.7, delay: 0.4, driftX: 13, rotateStart: 15, rotateEnd: 270, isStreamer: true },
  { id: 12, leftPercent: 74, width: 5, height: 5, color: '#a78bfa', duration: 2.8, delay: 1.3, driftX: -11, rotateStart: -10, rotateEnd: 350, isStreamer: false },
  { id: 13, leftPercent: 80, width: 4, height: 15, color: '#fb7185', duration: 4.0, delay: 2.4, driftX: 8, rotateStart: 25, rotateEnd: 260, isStreamer: true },
  { id: 14, leftPercent: 86, width: 6, height: 6, color: '#38bdf8', duration: 3.1, delay: 0.6, driftX: -13, rotateStart: 0, rotateEnd: 310, isStreamer: false },
  { id: 15, leftPercent: 92, width: 3, height: 15, color: '#34d399', duration: 3.5, delay: 1.8, driftX: 10, rotateStart: -18, rotateEnd: 290, isStreamer: true },
  { id: 16, leftPercent: 96, width: 5, height: 5, color: '#fbbf24', duration: 3.2, delay: 0.9, driftX: -9, rotateStart: 12, rotateEnd: 340, isStreamer: false },
];

export function BirthdayConfettiOverlay() {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden z-10"
      >
        {CONFETTI_PIECES.slice(0, 8).map((p, idx) => (
          <span
            key={p.id}
            style={{
              left: `${p.leftPercent}%`,
              top: `${12 + (idx % 3) * 14}%`,
              width: `${p.width}px`,
              height: `${p.height}px`,
              backgroundColor: p.color,
              transform: `rotate(${p.rotateStart}deg)`,
            }}
            className={`absolute opacity-60 ${p.isStreamer ? 'rounded-full' : 'rounded-[1px]'}`}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden z-10"
    >
      {CONFETTI_PIECES.map((p) => (
        <motion.span
          key={p.id}
          initial={{ y: -24, x: 0, rotate: p.rotateStart, opacity: 0 }}
          animate={{
            y: [-24, 240],
            x: [0, p.driftX, -p.driftX * 0.6, p.driftX * 0.4],
            rotate: [p.rotateStart, p.rotateEnd],
            opacity: [0, 0.92, 0.85, 0],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: 'linear',
          }}
          style={{
            left: `${p.leftPercent}%`,
            width: `${p.width}px`,
            height: `${p.height}px`,
            backgroundColor: p.color,
          }}
          className={`absolute top-0 ${p.isStreamer ? 'rounded-full' : 'rounded-[1px]'}`}
        />
      ))}
    </div>
  );
}

export function BirthdayBanner({ firstName }: { firstName: string }) {
  return (
    <div
      data-testid="birthday-banner"
      className="relative z-20 flex items-center justify-between gap-2 px-3.5 py-1.5 bg-gradient-to-r from-amber-500/20 via-rose-500/20 to-sky-500/20 border-b border-amber-400/35"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <PartyPopper
          className="h-3.5 w-3.5 text-amber-300 shrink-0"
          aria-hidden="true"
        />
        <span className="text-[11px] font-semibold tracking-wide text-amber-200 truncate">
          Happy Birthday, {firstName}!
        </span>
      </div>
      <Sparkles
        className="h-3.5 w-3.5 text-rose-300 shrink-0"
        aria-hidden="true"
      />
    </div>
  );
}
