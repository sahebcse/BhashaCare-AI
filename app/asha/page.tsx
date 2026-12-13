"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";
import { canAccessAsha } from "@/lib/mock-users";
import { startListeningAuto as startListening, stopSpeaking } from "@/lib/voice";

interface Stats {
  queue: number;
  done: number;
  windows: { span: number; taken: number; missed: number; rate: number | null }[];
  lowStock: { patientName: string; medicine: string; daysLeft: number }[];
  urgent: { id: string; patientName: string; createdAt: string }[];
  alerts: { body: string; createdAt: string }[];
  segments: { id: string; name: string; taken: number; missed: number; rate: number | null; segment: string }[];
}

interface PatientCase {
  id: string;
  patientId: string;
  patientName: string;
  status: string;
  createdAt: string;
}

/** Finale — ASHA field board: load, adherence, low stock, urgent calls,
 *  patient segments + CSV, medicine-plan wizard, family composer,
 *  per-patient cases (Rx + reports live on each case page). */
export default function AshaPage() {
  const { user, ready } = useMockUser();
  const { tr, lang } = useI18n();
  const [stats, setStats] = useState<Stats | null>(null);
  const [med, setMed] = useState("");
  const [pat, setPat] = useState("u-meena");
  const [msg, setMsg] = useState("");
  const [msgPat, setMsgPat] = useState("u-meena");
  const [msgListening, setMsgListening] = useState(false);
  // Per-patient case index: prescriptions + reports open from each case page.
  const [patientCases, setPatientCases] = useState<PatientCase[]>([]);

  const load = useCallback(async () => {
    const res = await fetch("/api/asha", { headers: authHeaders() });
    if (res.ok) setStats(await res.json());
    const cs = await fetch("/api/cases", { headers: authHeaders() });
    if (cs.ok) setPatientCases(await cs.json());
  }, []);

  useEffect(() => {
    if (ready && user && canAccessAsha(user)) void load();
  }, [ready, user, load]);

  if (!ready) return null;
  if (!user || !canAccessAsha(user))
    return (
      <Card>
        <p className="font-bold">{tr("case.notFound")}</p>
        <Link href="/" className="text-teal-800 underline">
          {tr("case.backHome")}
        </Link>
      </Card>
    );

  const savePlan = async () => {
    if (!med.trim()) return;
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ patientId: pat, medicine: med.trim(), doseLine: "", times: ["08:00", "20:00"] }),
    });
    if (res.ok) {
      setMed("");
      void load();
    }
  };

  const sendMsg = async () => {
    if (!msg.trim()) return;
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ patientId: msgPat, audience: "family", body: msg.trim() }),
    });
    if (res.ok) {
      setMsg("");
      void load();
    }
  };

  const exportCsv = () => {
    if (!stats) return;
    const rows = ["patient,taken,missed,rate,segment"];
    for (const s of stats.segments)
      rows.push(`${s.name},${s.taken},${s.missed},${s.rate ?? ""},${s.segment}`);
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "adherence.csv";
    a.click();
  };

  const w7 = stats?.windows.find((w) => w.span === 7);
  const w30 = stats?.windows.find((w) => w.span === 30);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold text-slate-900">🧺 {tr("asha.title")}</h1>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Card>
          <p className="text-3xl font-extrabold text-teal-800">{stats?.queue ?? "…"}</p>
          <p className="text-sm text-slate-500">{tr("asha.queue")}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-teal-800">{stats?.done ?? "…"}</p>
          <p className="text-sm text-slate-500">{tr("asha.done")}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-teal-800">
            {w7?.rate === null || w7?.rate === undefined ? "—" : `${w7.rate}%`}
          </p>
          <p className="text-sm text-slate-500">{tr("asha.adherence7")}</p>
        </Card>
        <Card>
          <p className="text-3xl font-extrabold text-teal-800">
            {w30?.rate === null || w30?.rate === undefined ? "—" : `${w30.rate}%`}
          </p>
          <p className="text-sm text-slate-500">{tr("asha.adherence30")}</p>
        </Card>
      </div>
      <Card>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-extrabold">👥 {tr("asha.segments")}</h2>
          <Button onClick={exportCsv} variant="secondary">
            ⬇️ {tr("asha.export")}
          </Button>
        </div>
        <ul className="flex flex-col gap-1">
          {stats?.segments.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{s.name}</span>
              <span className="text-slate-500">
                ✓{s.taken} ✗{s.missed}
              </span>
              <Badge
                tone={s.segment === "steady" ? "good" : s.segment === "new" ? "neutral" : "bad"}
              >
                {s.segment}
                {s.rate !== null ? ` · ${s.rate}%` : ""}
              </Badge>
            </li>
          )) ?? <p className="text-sm text-slate-500">{tr("common.loading")}</p>}
        </ul>
      </Card>
      <Card>
        <h2 className="font-extrabold">🧑‍⚕️ {tr("asha.patients")}</h2>
        <p className="mt-1 text-sm text-slate-600">{tr("asha.patientsHint")}</p>
        <ul className="mt-2 flex flex-col gap-2">
          {Object.values(
            patientCases.reduce<Record<string, PatientCase[]>>((acc, c) => {
              (acc[c.patientId] = acc[c.patientId] ?? []).push(c);
              return acc;
            }, {})
          ).map((cases) => (
            <li key={cases[0].patientId} className="rounded-xl bg-slate-50 p-3">
              <p className="text-sm font-bold text-slate-900">{cases[0].patientName}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {cases.map((c) => (
                  <Link
                    key={c.id}
                    href={`/case/${c.id}`}
                    className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-teal-800 shadow-sm hover:bg-teal-50"
                  >
                    {c.id} · {tr(`status.${c.status}`)}
                  </Link>
                ))}
              </div>
            </li>
          ))}
          {patientCases.length === 0 && (
            <li className="text-sm text-slate-500">{tr("common.loading")}</li>
          )}
        </ul>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="font-extrabold">📦 {tr("asha.lowStock")}</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {stats?.lowStock.map((s, i) => (
              <li key={i}>
                <span className="font-semibold">{s.medicine}</span> · {s.patientName} ·{" "}
                <Badge tone="bad">
                  {s.daysLeft} {tr("family.stockLeft")}
                </Badge>
              </li>
            )) ?? null}
            {stats && stats.lowStock.length === 0 && (
              <li className="text-slate-500">—</li>
            )}
          </ul>
          <h2 className="mt-4 font-extrabold">🚨 {tr("asha.urgent")}</h2>
          <ul className="mt-2 flex flex-col gap-1 text-sm">
            {stats?.urgent.map((u) => (
              <li key={u.id}>
                <span className="font-semibold">{u.patientName}</span> ·{" "}
                {new Date(u.createdAt).toLocaleString()}
              </li>
            )) ?? null}
            {stats && stats.urgent.length === 0 && <li className="text-slate-500">—</li>}
          </ul>
        </Card>
        <Card>
          <h2 className="font-extrabold">💊 {tr("asha.setup")}</h2>
          <div className="mt-2 flex flex-col gap-2">
            <select
              value={pat}
              onChange={(e) => setPat(e.target.value)}
              className="min-h-[48px] rounded-xl border border-slate-300 px-3"
              aria-label={tr("asha.patientPh")}
            >
              <option value="u-meena">Meena Devi</option>
              <option value="u-ramesh">Ramesh Yadav</option>
              <option value="u-lakshmi">Lakshmi Devi</option>
            </select>
            <input
              value={med}
              onChange={(e) => setMed(e.target.value)}
              placeholder={tr("asha.medicinePh")}
              className="min-h-[48px] rounded-xl border border-slate-300 px-3"
            />
            <Button onClick={savePlan} disabled={!med.trim()}>
              {tr("asha.addRem")}
            </Button>
          </div>
          <h2 className="mt-4 font-extrabold">✉️ {tr("asha.sendMsg")}</h2>
          <div className="mt-2 flex flex-col gap-2">
            <select
              value={msgPat}
              onChange={(e) => setMsgPat(e.target.value)}
              className="min-h-[48px] rounded-xl border border-slate-300 px-3"
              aria-label={tr("asha.patientPh")}
            >
              <option value="u-meena">Meena Devi</option>
              <option value="u-ramesh">Ramesh Yadav</option>
              <option value="u-lakshmi">Lakshmi Devi</option>
            </select>
            <div className="flex gap-2">
              <input
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                placeholder={tr("asha.msgPh")}
                className="min-h-[48px] flex-1 rounded-xl border border-slate-300 px-3"
              />
              <button
                type="button"
                onClick={() => {
                  if (msgListening) return;
                  stopSpeaking();
                  setMsgListening(true);
                  const stop = startListening({
                    lang,
                    uiLang: lang,
                    onFinal: (t) => {
                      setMsg(t);
                      setMsgListening(false);
                    },
                    onError: () => setMsgListening(false),
                  });
                  setTimeout(() => {
                    stop();
                    setMsgListening(false);
                  }, 10000);
                }}
                aria-label={tr("home.speakBtn")}
                className={`flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-xl text-white ${
                  msgListening ? "animate-pulse bg-red-600" : "bg-teal-700 hover:bg-teal-800"
                }`}
              >
                🎤
              </button>
            </div>
            <Button onClick={sendMsg} disabled={!msg.trim()} variant="secondary">
              {tr("asha.sendMsg")}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
