"use client";

import { useState } from "react";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { useI18n } from "@/components/i18n/LanguageContext";
import { startListeningAuto as startListening } from "@/lib/voice";
import { parsePrescription } from "@/lib/parse-hinglish";
import { freqLabel } from "@/lib/i18n";

export interface EditableRxItem {
  name: string;
  dose: string | null;
  freqKey: string;
  freqHi: string;
  freqEn?: string;
  days: number | null;
  needsConfirm: boolean;
  confirmReason?: string | null;
  confirmed: boolean;
}

const FREQ_KEYS = [
  "morning",
  "evening",
  "morning-evening",
  "night",
  "thrice",
  "after-food",
  "as-directed",
];

/**
 * Per-bullet prescription editor (doctor co-pilot): every medicine shows
 * its four compulsory fields — name, dose, schedule, days — each editable
 * by typing OR by the mic in front of that bullet (re-dictate just that
 * item). Nothing proceeds until the doctor confirms every bullet.
 */
export function RxItemEditor({
  items,
  advice,
  lang,
  saving,
  onItems,
  onAdvice,
  onSave,
}: {
  items: EditableRxItem[];
  advice: string[];
  lang: string;
  saving: boolean;
  onItems: (items: EditableRxItem[]) => void;
  onAdvice: (advice: string[]) => void;
  onSave: () => void;
}) {
  const { tr } = useI18n();
  const [listeningKey, setListeningKey] = useState<string | null>(null);
  const [newAdvice, setNewAdvice] = useState("");

  const dictateFor = (index: number) => {
    if (listeningKey !== null) return;
    const key = `item-${index}`;
    setListeningKey(key);
    const stop = startListening({
      lang,
      uiLang: lang,
      onFinal: (text) => {
        const parsed = parsePrescription(text)[0];
        if (parsed) {
          const next = items.slice();
          next[index] = {
            ...next[index],
            name: parsed.name || next[index].name,
            dose: parsed.dose ?? next[index].dose,
            freqKey: parsed.freqKey,
            freqHi: parsed.freqHi,
            freqEn: parsed.freqEn ?? next[index].freqEn,
            days: parsed.days ?? next[index].days,
            needsConfirm: parsed.dose == null || parsed.days == null,
            confirmed: false,
          };
          onItems(next);
        }
        setListeningKey(null);
      },
      onError: () => setListeningKey(null),
    });
    setTimeout(() => {
      stop();
      setListeningKey((cur) => (cur === key ? null : cur));
    }, 12000);
  };

  const setItem = (index: number, patch: Partial<EditableRxItem>) => {
    const next = items.slice();
    // Any hand edit un-confirms the bullet — the doctor must re-confirm.
    next[index] = { ...next[index], ...patch, confirmed: false };
    if (patch.dose !== undefined || patch.days !== undefined) {
      const d = patch.dose !== undefined ? patch.dose : next[index].dose;
      const dys = patch.days !== undefined ? patch.days : next[index].days;
      next[index] = { ...next[index], needsConfirm: d == null || dys == null };
    }
    onItems(next);
  };

  const dictateAdvice = (index: number | "new", initial = "") => {
    if (listeningKey !== null) return;
    const key = index === "new" ? "advice-new" : `advice-${index}`;
    setListeningKey(key);
    void initial;
    const stop = startListening({
      lang,
      uiLang: lang,
      onFinal: (text) => {
        if (index === "new") setNewAdvice(text);
        else {
          const next = advice.slice();
          next[index as number] = text;
          onAdvice(next);
        }
        setListeningKey(null);
      },
      onError: () => setListeningKey(null),
    });
    setTimeout(() => {
      stop();
      setListeningKey((cur) => (cur === key ? null : cur));
    }, 12000);
  };

  return (
    <div className="flex flex-col gap-3">
      {items.map((it, i) => (
        <div
          key={i}
          className={`rounded-xl border-2 bg-white p-3 ${it.confirmed ? "border-teal-200" : "border-amber-400"}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-slate-900">{it.name || `•`}</span>
            {it.needsConfirm && <Badge tone="warn">{tr("rx.confirmDose")}</Badge>}
            {it.confirmReason && (
              <span className="text-xs text-amber-700">{tr(`rx.reason.${it.confirmReason}`)}</span>
            )}
            <span className="ml-auto flex gap-2">
              <button
                type="button"
                onClick={() => dictateFor(i)}
                disabled={listeningKey !== null}
                aria-label={tr("home.speakBtn")}
                title={tr("home.speakBtn")}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-lg text-white ${
                  listeningKey === `item-${i}` ? "animate-pulse bg-red-600" : "bg-teal-700 hover:bg-teal-800"
                } disabled:opacity-50`}
              >
                🎤
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = items.slice();
                  next[i] = { ...next[i], confirmed: !next[i].confirmed };
                  onItems(next);
                }}
                className={`min-h-[44px] rounded-xl px-4 text-sm font-bold ${
                  it.confirmed ? "bg-teal-700 text-white" : "bg-amber-100 text-amber-900 hover:bg-amber-200"
                }`}
              >
                {it.confirmed ? "✓" : tr("doctor.confirmItem")}
              </button>
            </span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-600">{tr("pad.medicine")}</span>
              <input
                value={it.name}
                onChange={(e) => setItem(i, { name: e.target.value })}
                className="min-h-[44px] rounded-lg border border-slate-200 px-2"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-600">{tr("pad.dose")}</span>
              <input
                value={it.dose ?? ""}
                onChange={(e) => setItem(i, { dose: e.target.value.trim() || null })}
                placeholder="650mg"
                className="min-h-[44px] rounded-lg border border-slate-200 px-2"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-600">{tr("pad.schedule")}</span>
              <select
                value={it.freqKey}
                onChange={(e) => {
                  const k = e.target.value;
                  setItem(i, { freqKey: k, freqHi: freqLabel(k, "hi", it.freqHi) });
                }}
                className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-2"
              >
                {FREQ_KEYS.map((k) => (
                  <option key={k} value={k}>
                    {freqLabel(k, lang, it.freqHi)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-semibold text-slate-600">{tr("pad.days")}</span>
              <input
                type="number"
                min={1}
                max={90}
                value={it.days ?? ""}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  setItem(i, { days: Number.isFinite(v) && v > 0 ? v : null });
                }}
                className="min-h-[44px] rounded-lg border border-slate-200 px-2"
              />
            </label>
          </div>
        </div>
      ))}

      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <p className="font-bold text-slate-900">📋 {tr("doctor.adviceTitle")}</p>
        <ul className="mt-2 flex flex-col gap-2">
          {advice.map((a, i) => (
            <li key={i} className="flex items-center gap-2 text-sm">
              <input
                value={a}
                onChange={(e) => {
                  const next = advice.slice();
                  next[i] = e.target.value;
                  onAdvice(next);
                }}
                className="min-h-[44px] flex-1 rounded-lg border border-slate-200 px-2"
              />
              <button
                type="button"
                onClick={() => dictateAdvice(i)}
                disabled={listeningKey !== null}
                aria-label={tr("home.speakBtn")}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-teal-700 text-base text-white hover:bg-teal-800 disabled:opacity-50"
              >
                🎤
              </button>
              <button
                type="button"
                onClick={() => onAdvice(advice.filter((_, j) => j !== i))}
                aria-label={tr("doctor.remove")}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-slate-100 text-slate-600"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex gap-2">
          <input
            value={newAdvice}
            onChange={(e) => setNewAdvice(e.target.value)}
            placeholder={tr("doctor.advicePh")}
            className="min-h-[44px] flex-1 rounded-lg border border-slate-200 px-2 text-sm"
            onKeyDown={(e) => {
              if (e.key === "Enter" && newAdvice.trim()) {
                onAdvice([...advice, newAdvice.trim()]);
                setNewAdvice("");
              }
            }}
          />
          <button
            type="button"
            onClick={() => dictateAdvice("new")}
            disabled={listeningKey !== null}
            aria-label={tr("home.speakBtn")}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-teal-700 text-base text-white hover:bg-teal-800 disabled:opacity-50"
          >
            🎤
          </button>
          <Button
            variant="secondary"
            disabled={!newAdvice.trim()}
            onClick={() => {
              onAdvice([...advice, newAdvice.trim()]);
              setNewAdvice("");
            }}
          >
            {tr("home.go")}
          </Button>
        </div>
      </div>

      <Button onClick={onSave} disabled={saving}>
        {saving ? tr("doctor.working") : tr("doctor.saveRx")}
      </Button>
    </div>
  );
}
