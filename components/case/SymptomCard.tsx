import { Badge } from "@/components/ui/Badge";
import type { Severity } from "@/lib/parse-hinglish";

const TONE: Record<Severity, "good" | "warn" | "bad"> = {
  LOW: "good",
  MEDIUM: "warn",
  HIGH: "bad",
};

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
  return (
    <div className="rounded-2xl border border-teal-100 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[severity]}>
          {severity === "HIGH" ? "गंभीर · urgent" : severity === "MEDIUM" ? "मध्यम" : "हल्का"}
        </Badge>
        {durationDays !== null && (
          <span className="text-sm text-slate-600" lang="hi">
            {durationDays === 0 ? "आज से" : `${durationDays} दिन से`}
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {symptoms.map((s) => (
          <span
            key={s.key}
            className="rounded-full bg-teal-50 px-3 py-1.5 text-sm font-semibold text-teal-900"
            lang="hi"
          >
            {s.labelHi} <span className="font-normal text-teal-700">· {s.labelEn}</span>
          </span>
        ))}
        {symptoms.length === 0 && (
          <span className="text-sm text-slate-500" lang="hi">
            कोई लक्षण नहीं पहचाना — फिर से बोलें
          </span>
        )}
      </div>
      <p className="mt-3 border-t border-teal-50 pt-2 text-base text-slate-800" lang="hi">
        🗣 {followUpQ}
      </p>
    </div>
  );
}
