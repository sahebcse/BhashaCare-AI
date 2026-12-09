"use client";

import { useEffect, useState } from "react";
import { isVoiceSupported, monitorMicLevel, listenErrorText } from "@/lib/voice";
import { useI18n } from "@/components/i18n/LanguageContext";

/** Big elderly-friendly mic button (≥96px). Live level meter while
 *  listening — bars move with the user's voice; a flat line means the
 *  mic hears nothing (wrong device), the top cause of repeat failures. */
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
  const [level, setLevel] = useState(0);
  const [micFail, setMicFail] = useState(false);

  useEffect(() => {
    if (!listening) {
      setLevel(0);
      setMicFail(false);
      return;
    }
    const stop = monitorMicLevel(setLevel, () => setMicFail(true));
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
                className="w-1.5 rounded bg-white"
                style={{
                  height: `${Math.round(15 + Math.min(1, level * (1 + i * 0.25)) * 85)}%`,
                  transition: "height 80ms linear",
                }}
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
      {listening && !micFail && level < 0.02 && (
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
