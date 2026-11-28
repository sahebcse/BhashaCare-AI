import { Badge } from "@/components/ui/Badge";
import type { DoseItem } from "@/lib/parse-hinglish";

export function RxCard({ items, instructionsHi }: { items: DoseItem[]; instructionsHi: string }) {
  return (
    <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4">
      <h3 className="font-bold text-teal-900" lang="hi">
        नुस्खा · Prescription
      </h3>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((it, i) => (
          <li key={i} className="rounded-xl bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900">{it.name}</span>
              {it.dose && <Badge tone="neutral">{it.dose}</Badge>}
              {it.days !== null && (
                <Badge tone="neutral">
                  <span lang="hi">{it.days} दिन</span>
                </Badge>
              )}
              {it.needsConfirm && (
                <Badge tone="warn">
                  <span lang="hi">खुराक पक्की करें</span>
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-700" lang="hi">
              {it.freqHi}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-teal-100 pt-2 text-base font-semibold text-slate-900" lang="hi">
        🗣 {instructionsHi}
      </p>
    </div>
  );
}
