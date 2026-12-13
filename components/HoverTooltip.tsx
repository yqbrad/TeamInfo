'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface HoverTooltipProps {
  label?: string;
  value?: string;
  hint?: string;
  accent?: 'sky' | 'emerald' | 'rose' | 'slate';
  disabled?: boolean;
  children: React.ReactNode;
}

const ACCENT_LABEL_CLASSES: Record<
  NonNullable<HoverTooltipProps['accent']>,
  string
> = {
  sky: 'text-sky-300',
  emerald: 'text-emerald-300',
  rose: 'text-rose-300',
  slate: 'text-slate-200',
};

export default function HoverTooltip({
  label,
  value,
  hint,
  accent = 'slate',
  disabled = false,
  children,
}: HoverTooltipProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    placement: 'top' | 'bottom';
    ready: boolean;
  }>({
    left: 0,
    top: 0,
    placement: 'top',
    ready: false,
  });

  const hasContent = Boolean(label || value || hint);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const tipWidth = tooltipRef.current?.offsetWidth ?? 220;
    const tipHeight = tooltipRef.current?.offsetHeight ?? 48;
    const margin = 10;
    const gap = 8;

    const placement: 'top' | 'bottom' =
      rect.top - tipHeight - gap < margin ? 'bottom' : 'top';

    const rawCenterX = rect.left + rect.width / 2;
    const minLeft = margin;
    const maxLeft = Math.max(margin, window.innerWidth - tipWidth - margin);
    const left = Math.min(Math.max(rawCenterX - tipWidth / 2, minLeft), maxLeft);
    const top =
      placement === 'top' ? rect.top - tipHeight - gap : rect.bottom + gap;

    setCoords({
      left: Math.round(left),
      top: Math.round(top),
      placement,
      ready: true,
    });
  }, []);

  const handleOpen = () => {
    if (disabled || !hasContent) return;
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, label, value, hint, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const closeOnScroll = () => setOpen(false);
    window.addEventListener('scroll', closeOnScroll, true);
    window.addEventListener('resize', closeOnScroll);
    return () => {
      window.removeEventListener('scroll', closeOnScroll, true);
      window.removeEventListener('resize', closeOnScroll);
    };
  }, [open]);

  return (
    <span
      ref={triggerRef}
      onMouseEnter={handleOpen}
      onMouseLeave={handleClose}
      onFocus={handleOpen}
      onBlur={handleClose}
      className="inline-flex items-center"
    >
      {children}
      {open &&
        !disabled &&
        hasContent &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            data-testid="hover-tooltip"
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              opacity: coords.ready ? 1 : 0,
            }}
            className="pointer-events-none z-[100] max-w-[360px] rounded-md border border-slate-600/90 bg-[#0c1426] px-2.5 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.85)] transition-opacity duration-75"
          >
            {(label || hint) && (
              <div className="flex items-center justify-between gap-3 text-xs leading-tight">
                {label && (
                  <span className={`font-semibold ${ACCENT_LABEL_CLASSES[accent]}`}>
                    {label}
                  </span>
                )}
                {hint && (
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    {hint}
                  </span>
                )}
              </div>
            )}
            {value && (
              <p
                className={`font-mono text-xs text-slate-100 break-all leading-snug ${
                  label || hint ? 'mt-1' : ''
                }`}
              >
                {value}
              </p>
            )}
          </div>,
          document.body
        )}
    </span>
  );
}
