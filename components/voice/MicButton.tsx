"use client";

import { isVoiceSupported } from "@/lib/voice";

/** Big elderly-friendly mic button (≥72px). Pulse + waveform while listening. */
export function MicButton({
  listening,
  onTap,
  disabled = false,
  labelHi = "बोलें",
}: {
  listening: boolean;
  onTap: () => void;
  disabled?: boolean;
  labelHi?: string;
}) {
  const supported = isVoiceSupported();
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={onTap}
        disabled={disabled}
        aria-label={listening ? "सुन रहे हैं…" : "बोलने के लिए दबाएं"}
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
      <span className="text-sm font-bold text-slate-700" lang="hi">
        {listening ? "सुन रहे हैं… बोलिए" : labelHi}
      </span>
      {!supported && (
        <span className="text-xs text-amber-700">
          Voice needs Chrome — tap-to-type fallback below still works.
        </span>
      )}
    </div>
  );
}
