/**
 * Compact brass spirit-level (bubble) indicator reflecting the live board tilt.
 * Updates the bubble transform directly via requestAnimationFrame for zero React re-renders.
 */

import React, { useEffect, useRef } from 'react';
import type { TiltReading } from '../game/types';

interface TiltIndicatorProps {
  tiltRef: React.MutableRefObject<TiltReading>;
  size?: number;
}

export const TiltIndicator: React.FC<TiltIndicatorProps> = ({ tiltRef, size = 56 }) => {
  const dotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const maxOffset = size * 0.3;

    const update = () => {
      if (dotRef.current) {
        const { x, y } = tiltRef.current;
        const tx = (x * maxOffset).toFixed(2);
        const ty = (y * maxOffset).toFixed(2);
        dotRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      }
      rafId = window.requestAnimationFrame(update);
    };

    rafId = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(rafId);
  }, [tiltRef, size]);

  return (
    <div
      className="relative flex shrink-0 items-center justify-center rounded-full border border-[#c8a05c]/45 bg-[#1b120c]/90 shadow-inner"
      style={{ width: size, height: size }}
      aria-label="傾きインジケーター"
    >
      {/* Crosshair hairlines */}
      <div className="pointer-events-none absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-[#c8a05c]/22" />
      <div className="pointer-events-none absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-[#c8a05c]/22" />
      <div className="pointer-events-none absolute h-[42%] w-[42%] rounded-full border border-[#c8a05c]/25" />

      {/* Live tilt marble */}
      <div
        ref={dotRef}
        className="h-3 w-3 rounded-full bg-gradient-to-br from-[#f8e7be] via-[#c99846] to-[#7d5821] shadow-[0_1px_4px_rgba(0,0,0,0.65)] will-change-transform"
      />
    </div>
  );
};
