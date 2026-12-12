"use client";

import { useEffect, useRef, useState } from "react";
import { isVoiceSupported, monitorMicLevel, listenErrorText } from "@/lib/voice";
import { useI18n } from "@/components/i18n/LanguageContext";

/** Big elderly-friendly mic button (≥96px). Live level meter while
 *  listening — bars move with the user's voice; a flat line means the
 *  mic hears nothing (wrong device), the top cause of repeat failures.
 *  Meter writes straight to the DOM: zero React re-renders, zero shake. */
export function MicButton({
  listening,
  onTap,
  disabled = false,
  labelSpeak,
  labelListening,
  unsupportedNote,
}: {
  listening: boolean;
  onTap: () => void;
  disabled?: boolean;
  labelSpeak?: string;
  labelListening?: string;
  unsupportedNote?: string;
}) {
  const supported = isVoiceSupported();
  const { tr, lang } = useI18n();
  const speakLabel = labelSpeak ?? tr("home.micHint");
  const listeningLabel = labelListening ?? tr("home.listening");
  const [micFail, setMicFail] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const quietSince = useRef(0);

  useEffect(() => {
    if (!listening) {
      setMicFail(false);
      setQuiet(false);
      quietSince.current = 0;
      barRefs.current.forEach((el) => {
        if (el) el.style.height = "15%";
      });
      return;
    }
    // Direct DOM writes: no React state at 60 fps, no layout thrash.
    // The "quiet" hint only flips on sustained silence / first sound.
    const stop = monitorMicLevel(
      (level) => {
        barRefs.current.forEach((el, i) => {
          if (!el) return;
          const h = Math.round(15 + Math.min(1, level * (1 + i * 0.25)) * 85);
          el.style.height = `${h}%`;
        });
        const now = Date.now();
        if (level < 0.02) {
          if (!quietSince.current) quietSince.current = now;
          else if (now - quietSince.current > 2000) setQuiet(true);
        } else {
          quietSince.current = 0;
          setQuiet(false);
        }
      },
      () => setMicFail(true)
    );
    return stop;
  }, [listening]);

  const bars = [0, 1, 2, 3, 4];
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onTap}
        disabled={disabled}
        aria-label={listening ? listeningLabel : speakLabel}
        className={`flex h-24 w-24 items-center justify-center rounded-full text-4xl text-white shadow-lg transition focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:opacity-50 ${
          listening ? "mic-listening bg-red-600" : "bg-teal-700 hover:bg-teal-800"
        }`}
      >
        {listening ? (
          <span className="flex h-8 items-end gap-1" aria-hidden>
            {bars.map((i) => (
              <span
                key={i}
                ref={(el) => {
                  barRefs.current[i] = el;
                }}
                className="w-1.5 rounded bg-white"
                style={{ height: "15%" }}
              />
            ))}
          </span>
        ) : (
          <span aria-hidden>🎤</span>
        )}
      </button>
      <span className="text-sm font-bold text-slate-700" lang={undefined}>
        {listening ? listeningLabel : speakLabel}
      </span>
      {listening && !micFail && quiet && (
        <span className="text-xs text-slate-500">{tr("home.micQuiet")}</span>
      )}
      {micFail && (
        <span className="max-w-xs text-center text-xs font-semibold text-red-700">
          {listenErrorText(lang, "mic-denied")}
        </span>
      )}
      {!supported && (
        <span className="text-xs text-amber-700">{unsupportedNote ?? tr("home.typeFallback")}</span>
      )}
    </div>
  );
}
