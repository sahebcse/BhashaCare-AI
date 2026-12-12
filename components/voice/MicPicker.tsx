"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/components/i18n/LanguageContext";
import {
  listMicDevices,
  openMicStream,
  saveDeviceId,
  selectedDeviceId,
} from "@/lib/voice";

/**
 * Meet-style microphone chooser: opened on mic tap when several inputs
 * exist and none is saved yet. Unlocks labels with a throwaway stream,
 * then lets the user pick — the choice persists for every voice flow.
 */
export function MicPicker({
  open,
  onPick,
  onClose,
}: {
  open: boolean;
  onPick: () => void;
  onClose: () => void;
}) {
  const { tr, lang } = useI18n();
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setBusy(true);
    setDenied(false);
    setPicked(selectedDeviceId());
    (async () => {
      try {
        // Throwaway stream: labels stay empty until permission is granted.
        const s = await openMicStream(null).catch(() => null);
        // openMicStream(null) forces the system default; release it now and
        // enumerate — this keeps the chooser honest even with a saved pick.
        s?.getTracks().forEach((t) => t.stop());
        if (cancelled) return;
        const list = await listMicDevices();
        if (!cancelled) setMics(list);
      } catch {
        if (!cancelled) setDenied(true);
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open ]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={tr("mic.choose")}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-xl">
        <h2 className="text-lg font-extrabold text-slate-900">🎙️ {tr("mic.choose")}</h2>
        {busy && <p className="mt-2 text-sm text-slate-500">{tr("diag.checking")}</p>}
        {denied && !busy && (
          <p className="mt-2 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">
            {tr("home.micQuiet")}
          </p>
        )}
        {!busy && !denied && (
          <div className="mt-2 flex flex-col gap-2" role="radiogroup">
            <label
              key="__default"
              className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 ${
                picked === null ? "border-teal-600 bg-teal-50" : "border-slate-200"
              }`}
            >
              <input
                type="radio"
                name="mic-pick"
                checked={picked === null}
                onChange={() => setPicked(null)}
                className="h-5 w-5"
              />
              <span className="text-sm font-semibold text-slate-800">{tr("diag.micDefault")}</span>
            </label>
            {mics.map((m, i) => (
              <label
                key={m.deviceId || i}
                className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 ${
                  picked === m.deviceId ? "border-teal-600 bg-teal-50" : "border-slate-200"
                }`}
              >
                <input
                  type="radio"
                  name="mic-pick"
                  checked={picked === m.deviceId}
                  onChange={() => setPicked(m.deviceId)}
                  className="h-5 w-5"
                />
                <span className="text-sm font-semibold text-slate-800">
                  {m.label || `${tr("diag.micDevice")} ${i + 1}`}
                </span>
              </label>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500" lang={lang}>
          {tr("diag.micChrome")}
        </p>
        <div className="mt-3 flex gap-2">
          <Button
            disabled={busy}
            onClick={() => {
              saveDeviceId(picked);
              onPick();
            }}
          >
            {tr("mic.use")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {tr("common.back")}
          </Button>
        </div>
      </div>
    </div>
  );
}
