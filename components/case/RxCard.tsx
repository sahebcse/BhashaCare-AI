"use client";

import { Badge } from "@/components/ui/Badge";
import { useI18n } from "@/components/i18n/LanguageContext";
import { freqLabel, rxSentence, type LocalDoseItem } from "@/lib/i18n";

export function RxCard({ items }: { items: LocalDoseItem[] }) {
  const { tr, lang } = useI18n();
  const instructions = rxSentence(lang, items);
  return (
    <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4" lang={lang}>
      <h3 className="font-bold text-teal-900">{tr("rx.title")}</h3>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((it, i) => (
          <li key={i} className="rounded-xl bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900">{it.name}</span>
              {it.dose && <Badge tone="neutral">{it.dose}</Badge>}
              {it.days !== null && it.days !== undefined && (
                <Badge tone="neutral">
                  {it.days} {tr("sym.sinceDays")}
                </Badge>
              )}
              {it.needsConfirm === true && <Badge tone="warn">{tr("rx.confirmDose")}</Badge>}
            </div>
            <p className="mt-1 text-sm text-slate-700">
              {freqLabel(it.freqKey, lang, it.freqHi)}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-teal-100 pt-2 text-base font-semibold text-slate-900">
        🗣 {instructions}
      </p>
    </div>
  );
}
