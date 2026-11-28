"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SymptomCard } from "@/components/case/SymptomCard";
import { RxCard } from "@/components/case/RxCard";
import { KeyBadge } from "@/components/case/KeyBadge";
import { AssignBar } from "@/components/case/AssignBar";
import { ListenButton } from "@/components/voice/ListenButton";
import { useI18n } from "@/components/i18n/LanguageContext";
import { followUpText, rxSentence, type LocalDoseItem } from "@/lib/i18n";
import { followUpKeyFor } from "@/lib/parse-hinglish";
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
  assigneeId?: string | null;
  assigneeName?: string | null;
  prescription: {
    items: DoseItem[];
    instructionsHi: string;
  } | null;
}

const TONE = { LOW: "good", MEDIUM: "warn", HIGH: "bad" } as const;

/** Phase 3 (+6 i18n/assign) — case detail with audio playback, flags, assignment. */
export function CaseDetail({ id }: { id: string }) {
  const { tr, lang } = useI18n();
  const [data, setData] = useState<CaseDetailData | null>(null);
  const [flags, setFlags] = useState<ProviderFlags | null>(null);
  const [missing, setMissing] = useState(false);

  const load = () => {
    fetch(`/api/cases/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error("nf");
        return r.json();
      })
      .then((d: CaseDetailData) => setData(d))
      .catch(() => setMissing(true));
  };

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
        <p className="font-bold">{tr("case.notFound")}</p>
        <Link href="/" className="text-teal-800 underline">
          {tr("case.backHome")}
        </Link>
      </Card>
    );
  if (!data) return <p className="text-slate-600">{tr("case.loading")}</p>;

  const rxItems = (data.prescription?.items ?? []) as LocalDoseItem[];
  const rxText = rxItems.length > 0 ? rxSentence(lang, rxItems) : "";

  return (
    <div className="flex flex-col gap-4" lang={lang}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-slate-900">
          {data.patientName} · {data.id}
        </h1>
        <div className="flex flex-wrap gap-2">
          <Badge tone={TONE[data.severity]}>{tr(`sev.${data.severity}`)}</Badge>
          <Badge tone="neutral">
            {tr("case.status")}: {tr(`status.${data.status}`)}
          </Badge>
          {flags && <KeyBadge flags={flags} />}
        </div>
      </div>

      {data.severity === "HIGH" && (
        <div className="rounded-2xl border-2 border-red-500 bg-red-50 p-4" role="alert">
          <p className="font-bold text-red-800">{tr("case.urgent")}</p>
        </div>
      )}

      <Card>
        <p className="text-slate-700">{data.transcript}</p>
        <div className="mt-2">
          <SymptomCard
            symptoms={data.symptoms}
            severity={data.severity}
            durationDays={data.durationDays}
            followUpQ={followUpText(
              followUpKeyFor(
                data.symptoms.map((s) => s.key),
                data.severity
              ),
              lang,
              data.followUpQ ?? ""
            )}
          />
        </div>
      </Card>

      <AssignBar
        key={`${data.id}-${data.assigneeId ?? "none"}`}
        caseId={data.id}
        assigneeId={data.assigneeId ?? null}
        assigneeName={data.assigneeName ?? null}
        onChanged={load}
      />

      {data.prescription ? (
        <div className="flex flex-col gap-3">
          <RxCard items={rxItems} />
          {rxText && <ListenButton text={rxText} lang={data.lang} />}
        </div>
      ) : (
        <Card>
          <p className="text-slate-600">{tr("doctor.noRx")}</p>
        </Card>
      )}
    </div>
  );
}
