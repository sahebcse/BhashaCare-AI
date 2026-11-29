"use client";

import { Badge } from "@/components/ui/Badge";
import { symptomLabel } from "@/lib/i18n";
import { useI18n } from "@/components/i18n/LanguageContext";
import type { Severity } from "@/lib/parse-hinglish";

const TONE = { LOW: "good", MEDIUM: "warn", HIGH: "bad" } as const;

export function SymptomCard({
  symptoms,
  severity,
  durationDays,
  followUpQ,
}: {
  symptoms: { key: string; labelHi: string; labelEn: string }[];
  severity: Severity;
  durationDays: number | null;
  followUpQ: string;
}) {
  const { tr, lang } = useI18n();
  return (
    <div className="rounded-2xl border border-teal-100 bg-white p-4" lang={lang}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[severity]}>
          {tr(`sev.${severity}`)}
        </Badge>
        {durationDays !== null && (
          <span className="text-sm text-slate-600">
            {durationDays === 0
              ? tr("sym.today")
              : `${durationDays} ${tr("sym.sinceDays")}`}
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {symptoms.map((s) => (
          <span
            key={s.key}
            className="rounded-full bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-900"
          >
            {/* Monolingual pill: viewer language only (drug-style English
                appendages leaked English into Hindi/etc. views). */}
            {lang === "en" ? s.labelEn : symptomLabel(s.key, lang, s.labelHi)}
          </span>
        ))}
        {symptoms.length === 0 && (
          <span className="text-sm text-slate-500">{tr("sym.none")}</span>
        )}
      </div>
      <p className="mt-3 border-t border-teal-50 pt-2 text-base text-slate-800">
        🗣 {followUpQ}
      </p>
    </div>
  );
}
