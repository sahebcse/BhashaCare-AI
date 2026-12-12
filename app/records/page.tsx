"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";
import { REPORT_MIMES } from "@/lib/validators";

interface Report {
  id: string;
  patientId: string;
  caseId: string | null;
  name: string;
  mime: string;
  size: number;
  data?: string;
  createdAt: string;
}

interface CaseEntry {
  id: string;
  createdAt: string;
  status: string;
  transcript: string;
  symptoms: { key: string; labelHi: string; labelEn: string }[];
  severity: string;
  prescription: {
    items: { name: string; dose: string | null; days: number | null }[];
    instructionsHi: string;
    advice: string[];
    doctorName: string | null;
  } | null;
}

const MAX_BYTES = 5 * 1024 * 1024;

/** Patient-owned health records: uploaded past reports (as many as needed)
 *  plus every doctor prescription. Upload = consent — treating staff see
 *  these with the case, no grant flow gates anything here. */
export default function RecordsPage() {
  const { user, ready } = useMockUser();
  const { tr, lang } = useI18n();
  const [cases, setCases] = useState<CaseEntry[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    const res = await fetch("/api/records", { headers: authHeaders() });
    if (res.ok) {
      const j = await res.json();
      setCases(j.cases ?? []);
      setReports(j.reports ?? []);
    }
  };

  useEffect(() => {
    if (ready && user) void load();
  }, [ready, user]);

  if (!ready) return null;
  if (!user || user.role !== "PATIENT")
    return (
      <Card>
        <p className="font-bold">{tr("case.notFound")}</p>
      </Card>
    );

  const dataUrl = (r: Report) => `data:${r.mime};base64,${r.data ?? ""}`;

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        if (!(REPORT_MIMES as readonly string[]).includes(f.type)) continue;
        if (f.size > MAX_BYTES || f.size === 0) {
          setError(`${f.name}: ${tr("rec.tooBig")}`);
          continue;
        }
        const dataUrlText: string = await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result ?? ""));
          fr.onerror = () => reject(new Error("read failed"));
          fr.readAsDataURL(f);
        });
        const b64 = dataUrlText.split(",", 2)[1] ?? "";
        const res = await fetch("/api/reports", {
          method: "POST",
          headers: { ...authHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({
            patientId: user.id,
            caseId: null,
            name: f.name.slice(0, 120),
            mime: f.type,
            size: f.size,
            data: b64,
          }),
        });
        if (!res.ok) setError(`${f.name}: ${tr("rec.uploadFail")}`);
      }
      await load();
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const remove = async (id: string) => {
    const res = await fetch(`/api/reports?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    if (res.ok) void load();
  };

  const kb = (n: number) => `${Math.max(1, Math.round(n / 1024))} KB`;

  return (
    <div className="flex flex-col gap-4" lang={lang}>
      <h1 className="text-2xl font-extrabold text-slate-900">📁 {tr("rec.title")}</h1>

      <Card>
        <h2 className="font-extrabold text-slate-900">📤 {tr("rec.upload")}</h2>
        <p className="mt-1 text-sm text-slate-600">{tr("rec.uploadHint")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void upload(e.target.files)}
          />
          <Button disabled={busy} onClick={() => fileRef.current?.click()}>
            {busy ? tr("common.loading") : tr("rec.pick")}
          </Button>
        </div>
        {error && (
          <p className="mt-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{error}</p>
        )}
      </Card>

      <Card>
        <h2 className="font-extrabold text-slate-900">🗂️ {tr("rec.title")}</h2>
        {reports.length === 0 && (
          <p className="mt-1 text-sm text-slate-500">{tr("rec.empty")}</p>
        )}
        <ul className="mt-2 flex flex-col gap-2">
          {reports.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">
                  {r.mime === "application/pdf" ? "📄" : "🖼️"} {r.name}
                </p>
                <p className="text-xs text-slate-500">
                  {kb(r.size)} · {new Date(r.createdAt).toLocaleDateString()}
                  {r.caseId && (
                    <>
                      {" · "}
                      <Link href={`/case/${r.caseId}`} className="text-teal-800 underline">
                        {r.caseId}
                      </Link>
                    </>
                  )}
                </p>
              </div>
              <div className="flex gap-2">
                {r.data && (
                  <a
                    href={dataUrl(r)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800"
                  >
                    {tr("rec.view")}
                  </a>
                )}
                <Button variant="secondary" onClick={() => void remove(r.id)}>
                  {tr("rec.remove")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <h2 className="font-extrabold text-slate-900">💊 {tr("rec.rx")}</h2>
        {cases.filter((c) => c.prescription).length === 0 && (
          <p className="mt-1 text-sm text-slate-500">{tr("rec.noRx")}</p>
        )}
        <ul className="mt-2 flex flex-col gap-2">
          {cases
            .filter((c) => c.prescription)
            .map((c) => (
              <li key={c.id} className="rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    {new Date(c.createdAt).toLocaleDateString()}
                    {c.prescription?.doctorName && (
                      <span className="font-normal text-slate-600">
                        {" · "}
                        {c.prescription.doctorName}
                      </span>
                    )}
                  </p>
                  <Link href={`/case/${c.id}`} className="text-sm font-bold text-teal-800 underline">
                    {c.id}
                  </Link>
                </div>
                <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm text-slate-700">
                  {c.prescription?.items.map((it, i) => (
                    <li key={i}>
                      {it.name}
                      {it.dose ? ` — ${it.dose}` : ""}
                      {it.days != null ? ` · ${it.days}d` : ""}
                    </li>
                  ))}
                </ul>
                {(c.prescription?.advice ?? []).length > 0 && (
                  <p className="mt-1 text-sm text-slate-600">
                    📋 {(c.prescription?.advice ?? []).join(" · ")}
                  </p>
                )}
              </li>
            ))}
        </ul>
      </Card>
    </div>
  );
}
