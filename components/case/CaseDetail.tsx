"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SymptomCard } from "@/components/case/SymptomCard";
import { RxCard } from "@/components/case/RxCard";
import { KeyBadge } from "@/components/case/KeyBadge";
import { ListenButton } from "@/components/voice/ListenButton";
import type { ProviderFlags } from "@/lib/providers";
import type { DoseItem } from "@/lib/parse-hinglish";

interface CaseDetailData {
  id: string;
  patientName: string;
  transcript: string;
  symptoms: { key: string; labelHi: string; labelEn: string }[];
  severity: "LOW" | "MEDIUM" | "HIGH";
  durationDays: number | null;
  followUpQ: string | null;
  status: string;
  lang: string;
  prescription: {
    items: DoseItem[];
    instructionsHi: string;
  } | null;
}

const TONE = { LOW: "good", MEDIUM: "warn", HIGH: "bad" } as const;

/** Client detail body — id arrives as a plain prop (server unwraps params). */
export function CaseDetail({ id }: { id: string }) {
  const [data, setData] = useState<CaseDetailData | null>(null);
  const [flags, setFlags] = useState<ProviderFlags | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/cases/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error("nf");
        return r.json();
      })
      .then((d: CaseDetailData) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setMissing(true);
      });
    fetch("/api/flags")
      .then((r) => (r.ok ? r.json() : null))
      .then((f: ProviderFlags | null) => {
        if (!cancelled && f) setFlags(f);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (missing)
    return (
      <Card>
        <p className="font-bold">Case not found.</p>
        <Link href="/" className="text-teal-800 underline">
          ← Home
        </Link>
      </Card>
    );
  if (!data) return <p className="text-slate-600">Loading…</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-slate-900">
          {data.patientName} · {data.id}
        </h1>
        <div className="flex gap-2">
          <Badge tone={TONE[data.severity]}>{data.severity}</Badge>
          <Badge tone="neutral">{data.status}</Badge>
          {flags && <KeyBadge flags={flags} />}
        </div>
      </div>

      {data.severity === "HIGH" && (
        <div className="rounded-2xl border-2 border-red-500 bg-red-50 p-4" role="alert">
          <p className="font-bold text-red-800" lang="hi">
            ⚠ गंभीर लक्षण — तुरंत नज़दीकी क्लिनिक/अस्पताल जाएं। यह ऐप निदान नहीं करता।
          </p>
        </div>
      )}

      <Card>
        <p className="text-slate-700">{data.transcript}</p>
        <div className="mt-2">
          <SymptomCard
            symptoms={data.symptoms}
            severity={data.severity}
            durationDays={data.durationDays}
            followUpQ={data.followUpQ ?? ""}
          />
        </div>
      </Card>

      {data.prescription ? (
        <div className="flex flex-col gap-3">
          <RxCard
            items={data.prescription.items}
            instructionsHi={data.prescription.instructionsHi}
          />
          <ListenButton text={data.prescription.instructionsHi} lang={data.lang} />
        </div>
      ) : (
        <Card>
          <p className="text-slate-600" lang="hi">
            अभी नुस्खा नहीं बना — डॉक्टर कतार से लिखेंगे।
          </p>
        </Card>
      )}
    </div>
  );
}
