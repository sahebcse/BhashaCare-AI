"use client";

import { useEffect, useRef, useState } from "react";
import { speak, stopSpeaking } from "@/lib/voice";
import { Button } from "@/components/ui/Button";

const RATES = [0.8, 0.95, 1.1];

/** Hindi audio prescription playback (plan.md §7-Phase 3). */
export function ListenButton({ text, lang = "hi" }: { text: string; lang?: string }) {
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRate] = useState(0.95);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      stopSpeaking();
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const play = () => {
    stopSpeaking();
    speak(text, lang, rate);
    setSpeaking(true);
    // Fallback reset: estimated ~800 chars/min Hindi speech.
    const ms = Math.min(120000, Math.max(4000, (text.length / 800) * 60000));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSpeaking(false), ms);
  };

  const stop = () => {
    stopSpeaking();
    if (timer.current) clearTimeout(timer.current);
    setSpeaking(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {speaking ? (
        <Button onClick={stop} variant="secondary">
          <span lang="hi">■ रोकें (Stop)</span>
        </Button>
      ) : (
        <Button onClick={play}>
          <span lang="hi">🔊 नुस्खा सुनें (Listen)</span>
        </Button>
      )}
      <label className="flex items-center gap-1 text-sm text-slate-600">
        Speed
        <select
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          className="min-h-[44px] rounded-lg border border-slate-200 px-2"
          aria-label="Speech speed"
        >
          {RATES.map((r) => (
            <option key={r} value={r}>
              {r}x
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
