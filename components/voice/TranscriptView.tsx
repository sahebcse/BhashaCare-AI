"use client";

export function TranscriptView({
  interim,
  finalText,
}: {
  interim: string;
  finalText: string;
}) {
  if (!interim && !finalText) return null;
  return (
    <div
      className="min-h-[76px] rounded-2xl border border-teal-100 bg-white p-4"
      aria-live="polite"
    >
      {finalText ? (
        <p className="text-lg text-slate-900">{finalText}</p>
      ) : (
        <p className="text-lg text-slate-400">{interim}…</p>
      )}
    </div>
  );
}
