"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { MicButton } from "@/components/voice/MicButton";
import { TranscriptView } from "@/components/voice/TranscriptView";
import { SymptomCard } from "@/components/case/SymptomCard";
import { RxCard } from "@/components/case/RxCard";
import { RxItemEditor, type EditableRxItem } from "@/components/case/RxItemEditor";
import { AssignBar } from "@/components/case/AssignBar";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";
import { canAccessDoctor } from "@/lib/mock-users";
import { startListeningAuto as startListening, stopSpeaking, detectConfirm } from "@/lib/voice";
import { toast } from "@/lib/toast";
import { followUpText } from "@/lib/i18n";
import { followUpKeyFor, type DoseItem } from "@/lib/parse-hinglish";

interface QueueCase {
  id: string;
  patientName: string;
  transcript: string;
  symptoms: { key: string; labelHi: string; labelEn: string }[];
  severity: "LOW" | "MEDIUM" | "HIGH";
  durationDays: number | null;
  followUpQ: string | null;
  status: string;
  createdAt: string;
  assigneeId?: string | null;
  assigneeName?: string | null;
}

type QFilter = "all" | "mine" | "unassigned" | "urgent" | "done";

const TONE = { LOW: "good", MEDIUM: "warn", HIGH: "bad" } as const;

/** Phase 2 (+6 i18n/assign) — doctor queue, voice Rx, assignment. */
export default function DoctorPage() {
  const { user, ready } = useMockUser();
  const { tr, lang } = useI18n();
  const [queue, setQueue] = useState<QueueCase[]>([]);
  const [filter, setFilter] = useState<QFilter>("all");
  // Past patients: completed cases for re-checking feedback + files.
  const [doneCases, setDoneCases] = useState<QueueCase[]>([]);
  const [selected, setSelected] = useState<QueueCase | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [dictation, setDictation] = useState("");
  const [typed, setTyped] = useState("");
  const [rx, setRx] = useState<{
    items: EditableRxItem[];
    advice: string[];
    instructionsHi: string;
    blocked: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoadFailed(false);
    const res = await fetch("/api/cases?status=queued");
    if (res.ok) {
      const data: QueueCase[] = await res.json();
      setQueue(data);
      setSelected((s) => (s ? (data.find((c) => c.id === s.id) ?? null) : null));
    } else {
      setLoadFailed(true);
    }
  }, []);

  const loadDone = useCallback(async () => {
    const res = await fetch("/api/cases?status=done");
    if (res.ok) setDoneCases(await res.json());
  }, []);

  useEffect(() => {
    if (!ready || !canAccessDoctor(user)) return;
    let cancelled = false;
    let retried = false;
    const attempt = () => {
      fetch("/api/cases?status=queued")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("queue fetch failed"))))
        .then((data: QueueCase[]) => {
          if (cancelled) return;
          setQueue(data);
          setLoadFailed(false);
          setSelected((s) => (s ? (data.find((c) => c.id === s.id) ?? null) : null));
        })
        .catch(() => {
          if (cancelled) return;
          if (!retried) {
            // Cold serverless instance or session race: one automatic retry,
            // then surface the error instead of a misleading empty queue.
            retried = true;
            retryRef.current = setTimeout(attempt, 1500);
          } else {
            setLoadFailed(true);
          }
        });
    };
    attempt();
    return () => {
      cancelled = true;
      if (retryRef.current) clearTimeout(retryRef.current);
    };
  }, [ready, user]);

  if (!ready) return <p className="text-slate-600">{tr("common.loading")}</p>;

  if (!canAccessDoctor(user)) {
    return (
      <Card>
        <h1 className="text-xl font-bold text-slate-900">{tr("gate.title")}</h1>
        <p className="mt-2 text-slate-600">{tr("gate.msg")}</p>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800"
        >
          {tr("gate.back")}
        </Link>
      </Card>
    );
  }

  const visible =
    filter === "mine"
      ? queue.filter((c) => c.assigneeId === user?.id)
      : filter === "unassigned"
        ? queue.filter((c) => !c.assigneeId)
        : filter === "urgent"
          ? queue.filter((c) => c.severity === "HIGH")
          : queue;

  const dictate = () => {
    stopRef.current?.();
    stopSpeaking();
    setError(null);
    setRx(null);
    setDictation("");
    setInterim("");
    setListening(true);
    stopRef.current = startListening({
      lang,
      uiLang: lang,
      onInterim: setInterim,
      onFinal: (text) => {
        setListening(false);
        setInterim("");
        setDictation(text);
        void saveRx(text);
      },
      onError: (msg) => {
        setListening(false);
        setError(msg);
      },
    });
  };

  const saveRx = async (transcript: string) => {
    if (!selected) return;
    setBusy(true);
    try {
      // Recognition language = the UI dropdown contract (never the profile):
      // English selected → English transcript, even for a Hindi profile.
      const res = await fetch("/api/prescribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ caseId: selected.id, transcript, lang }),
      });
      if (!res.ok) throw new Error("prescribe failed");
      const data = await res.json();
      setRx({
        items: (data.items as EditableRxItem[]).map((it) => ({ ...it, confirmed: false })),
        advice: Array.isArray(data.advice) ? data.advice : [],
        instructionsHi: data.instructionsHi,
        blocked: data.blocked === true,
      });
      toast(tr(data.blocked === true ? "rx.blocked" : "doctor.rxSaved"));
    } catch {
      setError(tr("doctor.dictateFail"));
    } finally {
      setBusy(false);
    }
  };

  const saveEdits = async () => {
    if (!selected || !rx) return;
    setBusy(true);
    try {
      const res = await fetch("/api/prescribe", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ caseId: selected.id, items: rx.items, advice: rx.advice }),
      });
      if (!res.ok) throw new Error("prescribe failed");
      const data = await res.json();
      setRx({
        items: data.items,
        advice: Array.isArray(data.advice) ? data.advice : rx.advice,
        instructionsHi: data.instructionsHi,
        blocked: data.blocked === true,
      });
      toast(tr("doctor.rxSaved"));
    } catch {
      setError(tr("doctor.dictateFail"));
    } finally {
      setBusy(false);
    }
  };

  const allConfirmed = !!rx && rx.items.length > 0 && rx.items.every((it) => it.confirmed);

  const markDone = async () => {
    if (!selected || !rx) return;
    // Gate: every medicine bullet confirmed (all 4 fields verified by eye).
    if (!allConfirmed) {
      toast(tr("rx.blocked"));
      return;
    }
    setBusy(true);
    await fetch(`/api/cases/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ status: "done" }),
    });
    setSelected(null);
    setRx(null);
    setDictation("");
    setBusy(false);
    toast(tr("doctor.doneToast"));
    await load();
  };

  return (
    <div className="flex flex-col gap-4" lang={lang}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-slate-900">
          {tr("doctor.title")}{" "}
          <Badge tone="neutral">
            {filter === "done" ? doneCases.length : visible.length}{" "}
            {filter === "done" ? tr("status.done") : tr("doctor.waiting")}
          </Badge>
        </h1>
        <div className="flex gap-1" role="tablist" aria-label={tr("assign.label")}>
          {(["all", "mine", "unassigned", "urgent", "done"] as QFilter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFilter(f);
                if (f === "done") {
                  setSelected(null);
                  void loadDone();
                }
              }}
              className={`min-h-[44px] rounded-lg px-3 text-sm font-bold ${
                filter === f ? "bg-teal-700 text-white" : "bg-teal-50 text-teal-800 hover:bg-teal-100"
              }`}
            >
              {f === "done" ? tr("status.done") : tr(`assign.${f}`)}
            </button>
          ))}
          <Button
            variant="ghost"
            onClick={() => void (filter === "done" ? loadDone() : load())}
          >
            {tr("doctor.refresh")}
          </Button>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              const stop = startListening({
                lang,
                uiLang: lang,
                onFinal: (text) => {
                  const t = text.toLowerCase();
                  if (/urgent|gambhir|turant|serious|critical/.test(t)) setFilter("urgent");
                  else if (/unassign|bina|khali|without/.test(t)) setFilter("unassigned");
                  else if (/sab|all|saare/.test(t)) setFilter("all");
                  else if (/mer|my|mine|mera/.test(t)) setFilter("mine");
                },
              });
              setTimeout(stop, 6000);
            }}
            aria-label={tr("home.speakBtn")}
            title={tr("home.speakBtn")}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg bg-teal-50 text-lg text-teal-800 hover:bg-teal-100"
          >
            🎤
          </button>
        </div>
      </div>

      <p className="text-sm text-slate-500">{tr("doctor.openHint")}</p>

      {loadFailed && (
        <Card>
          <p className="text-center text-red-700">{tr("doctor.loadFail")}</p>
          <div className="mt-2 flex justify-center">
            <Button variant="ghost" onClick={() => void load()}>
              {tr("doctor.refresh")}
            </Button>
          </div>
        </Card>
      )}

      {filter === "done" ? (
        <>
          {doneCases.length === 0 && (
            <Card>
              <p className="text-slate-600">{tr("doctor.doneEmpty")}</p>
            </Card>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {doneCases.map((c) => (
              <Link
                key={c.id}
                href={`/case/${c.id}`}
                className="min-h-[56px] rounded-2xl border border-teal-100 bg-white p-4 shadow-sm transition hover:shadow"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={TONE[c.severity]}>{tr(`sev.${c.severity}`)}</Badge>
                  <span className="font-bold text-slate-900">{c.patientName}</span>
                  <Badge tone="good">{tr("status.done")}</Badge>
                </div>
                <p className="mt-1 line-clamp-2 text-sm text-slate-600">{c.transcript}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {new Date(c.createdAt).toLocaleDateString()} · {c.id}
                </p>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <>
      {!loadFailed && visible.length === 0 && (
        <Card>
          <p className="text-slate-600">{tr("doctor.empty")}</p>
        </Card>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {visible.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setSelected(c);
              setRx(null);
              setDictation("");
              setError(null);
            }}
            className={`min-h-[56px] rounded-2xl border p-4 text-left shadow-sm transition hover:shadow ${
              selected?.id === c.id
                ? "border-teal-700 ring-2 ring-teal-600"
                : "border-teal-100 bg-white"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={TONE[c.severity]}>{tr(`sev.${c.severity}`)}</Badge>
              <span className="font-bold text-slate-900">{c.patientName}</span>
              <Badge tone={c.assigneeId ? "neutral" : "warn"}>
                {c.assigneeName ?? tr("assign.unassigned")}
              </Badge>
            </div>
            <p className="mt-1 line-clamp-2 text-sm text-slate-600">{c.transcript}</p>
          </button>
        ))}
      </div>

      {selected && (
        <Card>
          <h2 className="text-lg font-bold text-slate-900">
            {selected.patientName} · {selected.id}
          </h2>
          <p className="mt-1 text-slate-700">{selected.transcript}</p>
          <div className="mt-2">
            <SymptomCard
              symptoms={selected.symptoms}
              severity={selected.severity}
              durationDays={selected.durationDays}
              followUpQ={followUpText(
                followUpKeyFor(
                  selected.symptoms.map((s) => s.key),
                  selected.severity
                ),
                lang,
                selected.followUpQ ?? ""
              )}
            />
          </div>

          <div className="mt-3">
            <AssignBar
              key={`${selected.id}-${selected.assigneeId ?? "none"}`}
              caseId={selected.id}
              assigneeId={selected.assigneeId ?? null}
              assigneeName={selected.assigneeName ?? null}
              onChanged={load}
            />
          </div>

          <h3 className="mt-4 font-bold text-slate-900">{tr("doctor.dictate")}</h3>
          <div className="mt-2 flex justify-center">
            <MicButton
              listening={listening}
              onTap={dictate}
              disabled={busy}
              labelSpeak={tr("doctor.dictateBtn")}
              labelListening={tr("home.listening")}
              unsupportedNote={tr("home.typeFallback")}
            />
          </div>
          <TranscriptView interim={interim} finalText={dictation} />

          <div className="mt-2 flex gap-2">
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={tr("doctor.typePh")}
              className="min-h-[48px] flex-1 rounded-xl border border-slate-200 px-3"
            />
            <Button
              disabled={!typed.trim() || busy}
              onClick={() => {
                setDictation(typed.trim());
                void saveRx(typed.trim());
              }}
            >
              {tr("home.go")}
            </Button>
          </div>

          {busy && <p className="animate-pulse text-center text-teal-800">{tr("doctor.working")}</p>}
          {error && <p className="mt-2 text-center text-red-700">{error}</p>}

          {rx && (
            <div className="mt-3 flex flex-col gap-3">
              {rx.blocked && (
                <div className="rounded-xl border-2 border-amber-500 bg-amber-50 p-3" role="alert">
                  <p className="font-bold text-amber-900">{tr("rx.blocked")}</p>
                  <ul className="mt-1 text-sm text-amber-800">
                    {(rx.items as unknown as { name: string; confirmReason: string | null }[])
                      .filter((it) => it.confirmReason)
                      .map((it, i) => (
                        <li key={i}>
                          {it.name} — {tr(`rx.reason.${it.confirmReason}`)}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              <RxCard items={rx.items} />
              <RxItemEditor
                items={rx.items}
                advice={rx.advice}
                lang={lang}
                saving={busy}
                onItems={(items) => setRx({ ...rx, items })}
                onAdvice={(advice) => setRx({ ...rx, advice })}
                onSave={saveEdits}
              />
              <div className="flex gap-2">
                <div className="flex-1">
                  <Button onClick={markDone} disabled={busy || !allConfirmed}>
                    {allConfirmed ? tr("doctor.markDone") : tr("doctor.confirmClose")}
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    const stop = startListening({
                      lang,
                      uiLang: lang,
                      onFinal: (text) => {
                        if (detectConfirm(text) === "yes") void markDone();
                      },
                    });
                    setTimeout(stop, 6000);
                  }}
                  aria-label={tr("home.speakBtn")}
                  title={tr("doctor.markDone")}
                  className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl bg-teal-50 text-xl text-teal-800 hover:bg-teal-100"
                >
                  🎤
                </button>
              </div>
            </div>
          )}
        </Card>
      )}
        </>
      )}
    </div>
  );
}
