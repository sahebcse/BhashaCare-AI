"use client";

import { isVoiceSupported } from "@/lib/voice";
import { useI18n } from "@/components/i18n/LanguageContext";

/** Big elderly-friendly mic button (≥96px). Pulse + waveform while listening. */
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
  const { tr } = useI18n();
  const speakLabel = labelSpeak ?? tr("home.micHint");
  const listeningLabel = labelListening ?? tr("home.listening");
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
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className="wave-bar w-1.5 rounded bg-white"
                style={{ height: "100%", animationDelay: `${i * 0.15}s` }}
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
      {!supported && (
        <span className="text-xs text-amber-700">{unsupportedNote ?? tr("home.typeFallback")}</span>
      )}
    </div>
  );
}
