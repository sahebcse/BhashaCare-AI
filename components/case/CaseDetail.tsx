"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SymptomCard } from "@/components/case/SymptomCard";
import { RxCard } from "@/components/case/RxCard";
import { KeyBadge } from "@/components/case/KeyBadge";
import { AssignBar } from "@/components/case/AssignBar";
import { ListenButton } from "@/components/voice/ListenButton";
import { ConsultConsole } from "@/components/voice/ConsultConsole";
import { PrescriptionPad } from "@/components/case/PrescriptionPad";
import { useI18n } from "@/components/i18n/LanguageContext";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { canAccessDoctor } from "@/lib/mock-users";
import { followUpText, langLabel, rxSentence, type LocalDoseItem } from "@/lib/i18n";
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
    instructionsEn?: string | null;
    advice?: string[];
    doctorName?: string | null;
  } | null;
  reports: {
    id: string;
    name: string;
    mime: string;
    size: number;
    caseId: string | null;
    data?: string;
    createdAt: string;
  }[];
}

const TONE = { LOW: "good", MEDIUM: "warn", HIGH: "bad" } as const;

/** Phase 3 (+6 i18n/assign) — case detail with audio playback, flags, assignment. */
export function CaseDetail({ id }: { id: string }) {
  const { tr, lang } = useI18n();
  const { user, ready } = useMockUser();
  const [data, setData] = useState<CaseDetailData | null>(null);
  const [flags, setFlags] = useState<ProviderFlags | null>(null);
  const [missing, setMissing] = useState(false);
  const [recap, setRecap] = useState<{ bullets: string[]; provider: string } | null>(null);
  const [translatedAdvice, setTranslatedAdvice] = useState<string[]>([]);
  const [translatedRecap, setTranslatedRecap] = useState<string[]>([]);
  const [showTranslated, setShowTranslated] = useState(false);
  const [translating, setTranslating] = useState(false);
  // Auto-translate tracking: viewer language ≠ case language → fetch once
  // per case+language (ref, not state, so no render loop).
  const autoRef = useRef("");

  // Discussion summary + advice always render in the VIEWER's language:
  // auto-translated via Gemini on load (cached per case+language), source
  // text with the keyless badge when no key is set.
  useEffect(() => {
    if (!data || !recap || lang === data.lang) return;
    const adv = ((data.prescription?.advice ?? []) as unknown[]).filter(
      (a): a is string => typeof a === "string" && a.length > 0
    );
    const texts = [...adv, ...recap.bullets].slice(0, 10);
    if (texts.length === 0) return;
    const key = `${data.id}:${lang}:${texts.length}`;
    if (autoRef.current === key) return;
    autoRef.current = key;
    void fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ texts, from: data.lang, to: lang }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { translations?: string[] } | null) => {
        if (j && Array.isArray(j.translations) && j.translations.length === texts.length) {
          setTranslatedAdvice(j.translations.slice(0, adv.length));
          setTranslatedRecap(j.translations.slice(adv.length));
          setShowTranslated(true);
        }
      })
      .catch(() => {
        /* keep source text */
      });
  }, [data, recap, lang, id]);

  // On-demand cross-language viewing: English Rx → Hindi (or any of the
  // six) for the patient, Hindi transcript → English for the record.
  // Translates advice bullets + recap bullets together (one LLM call);
  // medicine names/doses are preserved by the endpoint. Without a key
  // the endpoint 503s and the UI keeps showing the source text.
  const toggleTranslate = async () => {
    if (showTranslated) {
      setShowTranslated(false);
      return;
    }
    if (translatedAdvice.length > 0 || translatedRecap.length > 0) {
      setShowTranslated(true);
      return;
    }
    const recapBullets = recap?.bullets ?? [];
    const texts = [...adviceList, ...recapBullets].slice(0, 10);
    if (texts.length === 0) return;
    setTranslating(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ texts, from: data?.lang ?? "hi", to: lang }),
      });
      if (res.ok) {
        const j = await res.json();
        if (Array.isArray(j.translations) && j.translations.length === texts.length) {
          setTranslatedAdvice(j.translations.slice(0, adviceList.length));
          setTranslatedRecap(j.translations.slice(adviceList.length));
          setShowTranslated(true);
        }
      }
    } catch {
      /* keep original text */
    } finally {
      setTranslating(false);
    }
  };

  const load = () => {
    fetch(`/api/cases/${id}`, { headers: authHeaders() })
      .then((r) => {
        if (!r.ok) throw new Error("nf");
        return r.json();
      })
      .then((d: CaseDetailData) => setData(d))
      .catch(() => setMissing(true));
  };

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    fetch(`/api/cases/${id}`, { headers: authHeaders() })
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
    fetch(`/api/recap?caseId=${encodeURIComponent(id)}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((rc: { bullets: string[]; provider: string } | null) => {
        if (!cancelled && rc) setRecap(rc);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, ready, user]);

  // Role rule: a case page belongs to its patient + staff. Logged-out
  // visitors sign in first; other patients see "not found" (no existence leak).
  if (!ready) return null;
  if (!user) {
    return (
      <Card>
        <p className="font-bold">{tr("case.login")}</p>
        <Link
          href={`/login?next=${encodeURIComponent(`/case/${id}`)}`}
          className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800"
        >
          {tr("nav.login")}
        </Link>
      </Card>
    );
  }

  if (missing)
    return (
      <Card>
        <p className="font-bold">{tr("case.notFound")}</p>
        <Link href="/" className="text-teal-800 underline">
          {tr("case.backHome")}
        </Link>
      </Card>
    );
  if (!data)
    return (
      <div className="flex flex-col gap-4" aria-busy="true" aria-label={tr("case.loading")}>
        <div className="h-8 w-2/3 animate-pulse rounded-xl bg-teal-100" />
        <div className="rounded-2xl border border-teal-100 bg-white p-4">
          <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="mt-2 h-4 w-5/6 animate-pulse rounded bg-slate-100" />
          <div className="mt-2 h-4 w-2/3 animate-pulse rounded bg-slate-100" />
        </div>
        <div className="rounded-2xl border border-teal-100 bg-white p-4">
          <div className="h-4 w-1/2 animate-pulse rounded bg-slate-100" />
          <div className="mt-2 h-4 w-3/4 animate-pulse rounded bg-slate-100" />
        </div>
        <p className="text-center text-sm text-slate-500">{tr("case.loading")}</p>
      </div>
    );

  const rxItems = (data.prescription?.items ?? []) as LocalDoseItem[];
  const advice = (data.prescription?.advice ?? []) as unknown[];
  const adviceList = advice.filter((a): a is string => typeof a === "string" && a.length > 0);
  // Prescription audio follows the VIEWER's language (drug names stay in
  // English inside rxSentence); text instructions fall back to stored Hi/En.
  const rxText = rxItems.length > 0 ? rxSentence(lang, rxItems) : "";
  const instructions =
    lang === "en" && data.prescription?.instructionsEn
      ? (data.prescription.instructionsEn as string)
      : (data.prescription?.instructionsHi ?? "");
  const adviceSpoken = (
    showTranslated && translatedAdvice.length > 0 ? translatedAdvice : adviceList
  ).join(" ");
  const recapSpoken = (
    showTranslated && translatedRecap.length > 0
      ? translatedRecap
      : (recap?.bullets ?? [])
  ).join(" ");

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
        <div className="mb-2">
          <Badge tone="neutral">
            {tr("case.spokenIn")}: {langLabel(data.lang)}
          </Badge>
        </div>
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

      {canAccessDoctor(user) && (
        <AssignBar
          key={`${data.id}-${data.assigneeId ?? "none"}`}
          caseId={data.id}
          assigneeId={data.assigneeId ?? null}
          assigneeName={data.assigneeName ?? null}
          onChanged={load}
        />
      )}

      {recap && recap.bullets.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-slate-900">📋 {tr("case.recap")}</h2>
            {lang !== data.lang && (adviceList.length > 0 || recap.bullets.length > 0) && (
              <button
                type="button"
                onClick={toggleTranslate}
                disabled={translating}
                className="min-h-[44px] rounded-lg bg-teal-50 px-3 text-sm font-bold text-teal-800 hover:bg-teal-100"
              >
                🌐 {showTranslated ? tr("case.showOriginal") : tr("case.translate")}
              </button>
            )}
          </div>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-slate-700">
            {(showTranslated && translatedRecap.length > 0 ? translatedRecap : recap.bullets).map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>
          {recapSpoken && (
            <div className="mt-2">
              <ListenButton text={recapSpoken} lang={lang} natural />
            </div>
          )}
        </Card>
      )}

      {data.prescription ? (
        <div className="flex flex-col gap-3">
          <RxCard items={rxItems} />
          {adviceList.length > 0 && (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-slate-900">📋 {tr("doctor.adviceTitle")}</h2>
                {lang !== data.lang && (
                  <button
                    type="button"
                    onClick={toggleTranslate}
                    disabled={translating}
                    className="min-h-[44px] rounded-lg bg-teal-50 px-3 text-sm font-bold text-teal-800 hover:bg-teal-100"
                  >
                    🌐 {showTranslated ? tr("case.showOriginal") : tr("case.translate")}
                  </button>
                )}
              </div>
              <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm text-slate-700">
                {(showTranslated && translatedAdvice.length > 0 ? translatedAdvice : adviceList).map(
                  (a, i) => (
                    <li key={i}>{a}</li>
                  )
                )}
              </ul>
              {adviceSpoken && (
                <div className="mt-2">
                  <ListenButton text={adviceSpoken} lang={lang} natural />
                </div>
              )}
            </Card>
          )}
          {rxText && (
            <>
              <ListenButton text={rxText} lang={lang} natural />
              {lang !== data.lang && (
                <p className="text-center text-sm text-slate-500">{tr("case.hearMine")}</p>
              )}
            </>
          )}
          <PrescriptionPad
            caseData={{
              id: data.id,
              patientName: data.patientName,
              transcript: data.transcript,
              symptoms: data.symptoms,
              lang: data.lang,
              doctorName: data.prescription.doctorName ?? data.assigneeName ?? null,
            }}
            items={rxItems}
            instructions={instructions}
            advice={adviceList}
          />
        </div>
      ) : (
        <Card>
          <p className="text-slate-600">{tr("doctor.noRx")}</p>
        </Card>
      )}

      {(data.reports ?? []).length > 0 && (
        <Card>
          <h2 className="font-bold text-slate-900">📁 {tr("rec.title")}</h2>
          <ul className="mt-2 flex flex-col gap-2">
            {(data.reports ?? []).map((r) => (
              <li
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {r.mime === "application/pdf" ? "📄" : "🖼️"} {r.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {Math.max(1, Math.round(r.size / 1024))} KB ·{" "}
                    {new Date(r.createdAt).toLocaleDateString()}
                  </p>
                </div>
                {r.data && (
                  <a
                    href={`data:${r.mime};base64,${r.data}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800"
                  >
                    {tr("rec.view")}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ConsultConsole
        caseId={data.id}
        transcript={data.transcript}
        patientLang={data.lang}
        defaultEn={`${data.symptoms.map((s) => s.labelEn).join(", ") || "Symptoms as spoken"}${
          data.durationDays !== null && data.durationDays !== undefined
            ? `. Duration: ${data.durationDays} day(s).`
            : ""
        } Severity: ${data.severity}.`}
        canEdit={canAccessDoctor(user)}
      />
    </div>
  );
}
