"use client";

import { useCallback, useEffect, useState } from "react";

// Hidden demo route (no navbar link — open from the address bar).
// Shows the finale pitch deck, then jump back to / for the live product.
const TOTAL = 10;
const src = (n: number) => `/deck/slide-${String(n).padStart(2, "0")}.png`;

export default function DeckPage() {
  const [n, setN] = useState(1);
  const go = useCallback(
    (d: number) => setN((v) => Math.min(TOTAL, Math.max(1, v + d))),
    []
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        go(-1);
      } else if (e.key === "Home") {
        setN(1);
      } else if (e.key === "End") {
        setN(TOTAL);
      } else if (e.key.toLowerCase() === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  // Preload neighbours for instant flips.
  useEffect(() => {
    for (const m of [n - 1, n + 1]) {
      if (m >= 1 && m <= TOTAL) {
        const img = new Image();
        img.src = src(m);
      }
    }
  }, [n]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white select-none">
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={n}
          src={src(n)}
          alt={`Deck slide ${n} of ${TOTAL}`}
          className="max-h-full max-w-full object-contain"
          draggable={false}
        />
        {/* click zones */}
        <button
          aria-label="Previous slide"
          onClick={() => go(-1)}
          className="absolute inset-y-0 left-0 w-1/4 cursor-w-resize opacity-0"
        />
        <button
          aria-label="Next slide"
          onClick={() => go(1)}
          className="absolute inset-y-0 right-0 w-1/4 cursor-e-resize opacity-0"
        />
      </div>
      <div className="flex items-center justify-between px-4 py-2 text-xs text-white/60">
        <span>
          ←/→ or click sides to flip · <kbd>F</kbd> fullscreen
        </span>
        <span className="tabular-nums">
          {n}/{TOTAL}
        </span>
      </div>
    </div>
  );
}
