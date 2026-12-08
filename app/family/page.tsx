"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";
import { canAccessFamily } from "@/lib/mock-users";
import { speak, stopSpeaking } from "@/lib/voice";
import { speechLang } from "@/lib/i18n";

interface FamilyEntry {
  patient: { id: string; name: string; nameHi: string; lang: string };
  reminders: { id: string; medicine: string; doseLine: string; times: string[]; stockDays: number | null }[];
  stock: { medicine: string; daysLeft: number }[];
  history: Record<string, { taken: number; missed: number }>;
  calls: { id: string; kind: string; status: string; redFlag: number; createdAt: string }[];
  alerts: { body: string; createdAt: string }[];
}

/** Finale — family dashboard (Anvaya pattern): linked patients, meds +
 *  stock, 14-day chart, alerts, printable doctor report. */
export default function FamilyPage() {
  const { user, ready } = useMockUser();
  const { tr, lang } = useI18n();
  const [data, setData] = useState<FamilyEntry[]>([]);

  useEffect(() => {
    if (!ready || !user || !canAccessFamily(user)) return;
    fetch("/api/family", { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then(setData)
      .catch(() => {});
  }, [ready, user]);

  if (!ready) return null;
  if (!user || !canAccessFamily(user))
    return (
      <Card>
        <p className="font-bold">{tr("case.notFound")}</p>
        <Link href="/" className="text-teal-800 underline">
          {tr("case.backHome")}
        </Link>
      </Card>
    );

  const printReport = (e: FamilyEntry) => {
    const w = window.open("", "_blank");
    if (!w) return;
    const rows = e.reminders
      .map((r) => `<li>${r.medicine} — ${(r.times as string[]).join(", ")} (stock: ${r.stockDays ?? "?"} days)</li>`)
      .join("");
    const days = Object.keys(e.history).sort().slice(-14);
    const chart = days
      .map((d) => `<div>${d}: taken ${e.history[d].taken}, missed ${e.history[d].missed}</div>`)
      .join("");
    w.document.write(
      `<html><head><title>Doctor report — ${e.patient.name}</title></head><body style="font-family:sans-serif">` +
        `<h1>Doctor report — ${e.patient.name}</h1>` +
        `<h2>Medicines</h2><ul>${rows}</ul>` +
        `<h2>Last 14 days</h2>${chart}` +
        `<h2>Alerts</h2><ul>${e.alerts.map((a) => `<li>${a.body}</li>`).join("")}</ul>` +
        `<script>window.print()</script></body></html>`
    );
    w.document.close();
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold text-slate-900">👪 {tr("family.title")}</h1>
      {data.length === 0 && (
        <Card>
          <p className="text-slate-600">{tr("family.noPatients")}</p>
        </Card>
      )}
      {data.map((e) => (
        <Card key={e.patient.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold">
              {e.patient.name}{" "}
              <span className="text-sm font-normal text-slate-500">({e.patient.nameHi})</span>
            </h2>
            <Button onClick={() => printReport(e)} variant="secondary">
              🖨️ {tr("family.report")}
            </Button>
          </div>
          <h3 className="mt-3 font-bold text-slate-700">💊 {tr("family.meds")}</h3>
          <ul className="mt-1 flex flex-col gap-1">
            {e.reminders.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{r.medicine}</span>
                <span className="text-slate-500">{(r.times as string[]).join(" · ")}</span>
                <Badge tone={(r.stockDays ?? 99) <= 5 ? "bad" : "good"}>
                  {r.stockDays ?? "?"} {tr("family.stockLeft")}
                  {(r.stockDays ?? 99) <= 5 ? ` · ${tr("family.lowStock")}` : ""}
                </Badge>
              </li>
            ))}
          </ul>
          <h3 className="mt-3 font-bold text-slate-700">📊 {tr("family.chart14")}</h3>
          <div className="mt-1 flex items-end gap-1" aria-hidden>
            {Object.keys(e.history)
              .sort()
              .slice(-14)
              .map((d) => {
                const h = e.history[d];
                const total = h.taken + h.missed || 1;
                return (
                  <div key={d} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded bg-teal-600"
                      style={{ height: `${8 + Math.round((44 * h.taken) / total)}px` }}
                      title={`${d}: ${tr("family.taken")} ${h.taken}, ${tr("family.missedDose")} ${h.missed}`}
                    />
                    {h.missed > 0 && <div className="h-2 w-full rounded bg-red-400" />}
                  </div>
                );
              })}
          </div>
          {e.alerts.length > 0 && (
            <>
              <h3 className="mt-3 font-bold text-slate-700">🔔 {tr("family.alerts")}</h3>
              <ul className="mt-1 flex flex-col gap-1">
                {e.alerts.map((a, i) => (
                  <li key={i} className="flex items-start justify-between gap-2 text-sm">
                    <span className="text-slate-700">{a.body}</span>
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeaking();
                        speak(a.body, speechLang(lang));
                      }}
                      className="shrink-0 rounded-lg bg-teal-700 px-2 py-1 text-xs font-bold text-white"
                      aria-label={tr("console.replay")}
                    >
                      🔊
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      ))}
    </div>
  );
}
