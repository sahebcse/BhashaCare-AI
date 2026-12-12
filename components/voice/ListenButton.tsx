"use client";

import { useEffect, useRef, useState } from "react";
import { speak, stopSpeaking, speakNatural } from "@/lib/voice";
import { useI18n } from "@/components/i18n/LanguageContext";
import { Button } from "@/components/ui/Button";

const RATES = [0.8, 0.95, 1.1];

/** Hindi audio prescription playback (plan.md §7-Phase 3).
 *  `natural` tries the Sarvam bulbul voice first (finale demo), falling
 *  back to free browser speech when no key is set. */
export function ListenButton({
  text,
  lang,
  natural = false,
}: {
  text: string;
  lang?: string;
  natural?: boolean;
}) {
  const { tr, lang: uiLang } = useI18n();
  const speakLang = lang ?? uiLang;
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
    setSpeaking(true);
    const ms = Math.min(120000, Math.max(4000, (text.length / 800) * 60000));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setSpeaking(false), ms);
    if (natural) {
      // Server voice when keyed, browser voice otherwise — no dead ends.
      void speakNatural(text, speakLang).then((ok) => {
        if (!ok) speak(text, speakLang, rate);
      });
    } else {
      speak(text, speakLang, rate);
    }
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
          ■ {tr("case.stop")}
        </Button>
      ) : (
        <Button onClick={play}>🔊 {tr("case.listen")}</Button>
      )}
      <label className="flex items-center gap-1 text-sm text-slate-600">
        {tr("case.speed")}
        <select
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          className="min-h-[44px] rounded-lg border border-slate-200 px-2"
          aria-label={tr("case.speed")}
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
