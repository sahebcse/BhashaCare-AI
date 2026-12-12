"use client";

import { useState } from "react";
import { Button } from "../ui/Button";
import { useI18n } from "../i18n/LanguageContext";
import { buildPadText } from "@/lib/pad";
import { freqLabel } from "@/lib/i18n";

/** Minimal Rx item shape (covers both DoseItem and LocalDoseItem). */
export interface PadRxItem {
  name: string;
  dose: string | null;
  freqKey: string;
  freqHi: string;
  freqEn?: string;
  days: number | null;
}

export interface PadCase {
  id: string;
  patientName: string;
  transcript: string;
  symptoms: { key: string; labelHi: string; labelEn: string }[];
  lang: string;
  doctorName?: string | null;
}

/**
 * Finale — the compounder's pad, written up (Kirana-scribe pattern:
 * voice in, canonical document out). Clinic letterhead, spoken symptoms
 * as bullets, doctor's Rx table, print-to-PDF + copy-for-WhatsApp sharing.
 * Print CSS (`#rx-pad` in globals.css) isolates the pad for clean PDFs.
 */
export function PrescriptionPad({
  caseData,
  items,
  instructions,
  advice = [],
}: {
  caseData: PadCase;
  items: PadRxItem[];
  instructions: string;
  advice?: string[];
}) {
  const { tr, lang } = useI18n();
  const [copied, setCopied] = useState(false);
  const date = new Date().toLocaleDateString();
  const doctor = caseData.doctorName ?? "—";

  const padText = () =>
    buildPadText({
      patientName: caseData.patientName,
      doctorName: caseData.doctorName ?? null,
      caseId: caseData.id,
      date,
      lang,
      symptoms: caseData.symptoms,
      transcript: caseData.transcript,
      items: items.map((it) => ({
        name: it.name,
        dose: it.dose,
        freqHi: it.freqHi,
        freqEn: it.freqEn,
        days: it.days,
      })),
      instructions,
      advice,
    });

  const copy = async () => {
    const text = padText();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard API unavailable (permissions / old browser): textarea fallback.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        /* give up silently — typed fallback remains */
      }
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="flex flex-col gap-3">
      <div id="rx-pad" className="rounded-2xl border-2 border-teal-800 bg-white p-5 text-slate-900">
        <div className="border-b-2 border-teal-800 pb-3">
          <p className="text-xl font-extrabold">BhashaCare · {tr("app.speakCare")}</p>
          <p className="text-sm text-slate-600">
            {tr("pad.title")} · {date}
          </p>
        </div>
        <dl className="mt-3 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-bold">{tr("pad.patient")}</dt>
            <dd>{caseData.patientName}</dd>
          </div>
          <div>
            <dt className="font-bold">{tr("pad.doctor")}</dt>
            <dd>{doctor}</dd>
          </div>
        </dl>
        <h3 className="mt-3 font-bold">{tr("pad.symptoms")}</h3>
        <ul className="list-disc pl-5 text-sm">
          {caseData.symptoms.length > 0 ? (
            caseData.symptoms.map((s) => (
              <li key={s.key}>
                {s.labelEn} ({s.labelHi})
              </li>
            ))
          ) : (
            <li>{caseData.transcript}</li>
          )}
        </ul>
        <h3 className="mt-3 font-bold">{tr("rx.title")}</h3>
        <table className="mt-1 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-300 text-left">
              <th className="py-1 pr-2">#</th>
              <th className="py-1 pr-2">{tr("pad.medicine")}</th>
              <th className="py-1 pr-2">{tr("pad.dose")}</th>
              <th className="py-1 pr-2">{tr("pad.schedule")}</th>
              <th className="py-1">{tr("pad.days")}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, i) => (
              <tr key={i} className="border-b border-slate-100 align-top">
                <td className="py-1 pr-2">{i + 1}</td>
                <td className="py-1 pr-2 font-semibold">{it.name}</td>
                <td className="py-1 pr-2">{it.dose ?? "—"}</td>
                <td className="py-1 pr-2">{freqLabel(it.freqKey, lang, it.freqHi)}</td>
                <td className="py-1">
                  {it.days !== null && it.days !== undefined ? it.days : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {instructions && (
          <p className="mt-3 text-sm">
            <span className="font-bold">{tr("pad.instructions")}: </span>
            {instructions}
          </p>
        )}
        {advice.length > 0 && (
          <div className="mt-3 text-sm">
            <p className="font-bold">{tr("doctor.adviceTitle")}</p>
            <ul className="mt-1 list-disc pl-5">
              {advice.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-6 flex items-end justify-between gap-4">
          <p className="text-xs text-slate-500">{tr("pad.audioNote")}</p>
          <p className="text-center text-sm">
            <span className="block border-t border-slate-400 px-6 pt-1">{tr("pad.signature")}</span>
          </p>
        </div>
      </div>
      <div className="no-print flex flex-wrap gap-2">
        <Button onClick={() => window.print()}>🖨️ {tr("pad.print")}</Button>
        <Button variant="secondary" onClick={copy}>
          📋 {copied ? tr("pad.copied") : tr("pad.copy")}
        </Button>
      </div>
    </div>
  );
}
