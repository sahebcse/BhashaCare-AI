"use client";

import { useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { MicButton } from "@/components/voice/MicButton";
import { TranscriptView } from "@/components/voice/TranscriptView";
import { ConfirmBar } from "@/components/voice/ConfirmBar";
import { SymptomCard } from "@/components/case/SymptomCard";
import { useMockUser } from "@/components/layout/MockUserBar";
import { useI18n } from "@/components/i18n/LanguageContext";
import {
  startListening,
  stopSpeaking,
  speak,
  type ListenHandlers,
} from "@/lib/voice";
import { followUpText } from "@/lib/i18n";
import type { ParseResult } from "@/lib/parse-hinglish";
import { toast } from "@/lib/toast";

type Phase = "idle" | "listening" | "parsing" | "reviewing" | "saving" | "queued";

/**
 * Phase 1 (+6 i18n) — patient voice intake. Every string localised; spoken
 * prompts use the selected language; confirm gate unchanged.
 */
export default function Home() {
  const { user, ready } = useMockUser();
  const { tr, lang } = useI18n();
  const [phase, setPhase] = useState<Phase>("idle");
  const [interim, setInterim] = useState("");
  const [finalText, setFinalText] = useState("");
  const [parse, setParse] = useState<ParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [caseId, setCaseId] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const runParse = async (transcript: string) => {
    setPhase("parsing");
    setError(null);
    try {
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript, lang: user?.lang ?? lang }),
      });
      if (!res.ok) throw new Error("parse failed");
      const data: ParseResult = await res.json();
      setParse(data);
      setPhase("reviewing");
      speak(followUpText(data.followUpKey, lang, data.followUpQ), lang);
    } catch {
      setError(tr("home.parseFail"));
      setPhase("idle");
    }
  };

  const handleFinal: ListenHandlers["onFinal"] = (text, confidence) => {
    setInterim("");
    setFinalText(text);
    // Confidence gate (plan.md §3): never guess on weak audio.
    if (confidence > 0 && confidence < 0.7) {
      setPhase("idle");
      setError(tr("home.lowConf"));
      speak(tr("home.lowConf"), lang);
      return;
    }
    void runParse(text);
  };

  const startMic = () => {
    stopSpeaking();
    setError(null);
    setParse(null);
    setFinalText("");
    setInterim("");
    setPhase("listening");
    stopRef.current = startListening({
      lang: user?.lang ?? lang,
      onInterim: setInterim,
      onFinal: handleFinal,
      onError: (msg) => {
        setPhase("idle");
        setError(msg);
      },
    });
  };

  const reset = () => {
    stopRef.current?.();
    stopSpeaking();
    setPhase("idle");
    setInterim("");
    setFinalText("");
    setParse(null);
    setError(null);
    setTyped("");
  };

  const confirmCase = async () => {
    stopRef.current?.();
    stopSpeaking();
    if (!parse) return;
    setPhase("saving");
    try {
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: user?.id ?? "u-meena",
          lang: user?.lang ?? lang,
          transcript: finalText,
          symptoms: parse.symptoms,
          severity: parse.severity,
          durationDays: parse.durationDays ?? undefined,
          followUpQ: parse.followUpQ,
        }),
      });
      if (!res.ok) throw new Error("save failed");
      const data = await res.json();
      setCaseId(data.id);
      setPhase("queued");
      toast(tr("home.savedToast"));
      speak(tr("home.queuedTitle"), lang);
    } catch {
      setError(tr("home.saveFail"));
      setPhase("reviewing");
    }
  };

  if (!ready) return <p className="text-slate-600">{tr("common.loading")}</p>;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl bg-gradient-to-r from-teal-800 to-teal-600 p-6 text-white sm:p-8" lang={lang}>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{tr("home.heroTitle")}</h1>
        <p className="mt-2 text-teal-50">{tr("home.heroSub")}</p>
      </section>

      {!user && (
        <Card>
          <p className="font-semibold text-slate-800">{tr("home.noUser")}</p>
          <p className="text-sm text-slate-500">{tr("home.noUserSub")}</p>
        </Card>
      )}

      {phase === "queued" ? (
        <Card>
          <p className="text-xl font-bold text-teal-900" lang={lang}>
            ✓ {tr("home.queuedTitle")}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Case {caseId} · {tr("home.queued")}
          </p>
          <Button onClick={reset} className="mt-3">
            {tr("home.newCase")}
          </Button>
        </Card>
      ) : (
        <>
          <div className="flex justify-center py-2">
            <MicButton
              listening={phase === "listening"}
              onTap={startMic}
              disabled={!user || phase === "parsing" || phase === "saving"}
              labelSpeak={tr("home.micHint")}
              labelListening={tr("home.listening")}
              unsupportedNote={tr("home.typeFallback")}
            />
          </div>

          <TranscriptView interim={interim} finalText={finalText} />

          {phase === "parsing" && (
            <p className="animate-pulse text-center text-teal-800" lang={lang}>
              {tr("home.parsing")}
            </p>
          )}

          {error && (
            <p className="rounded-xl bg-amber-50 p-3 text-center text-amber-900" lang={lang}>
              {error}
            </p>
          )}

          {parse && (phase === "reviewing" || phase === "saving") && (
            <>
              <SymptomCard
                symptoms={parse.symptoms}
                severity={parse.severity}
                durationDays={parse.durationDays}
                followUpQ={followUpText(parse.followUpKey, lang, parse.followUpQ)}
              />
              <ConfirmBar
                active={phase === "reviewing"}
                onYes={confirmCase}
                onNo={reset}
              />
              {phase === "saving" && (
                <p className="animate-pulse text-center text-teal-800">{tr("home.saving")}</p>
              )}
            </>
          )}

          {/* Tap fallback — always present, never required (plan.md §5) */}
          <Card>
            <label htmlFor="typed" className="text-sm font-semibold text-slate-700">
              {tr("home.typeFallback")}
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="typed"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={tr("home.typePh")}
                className="min-h-[48px] flex-1 rounded-xl border border-slate-200 px-3"
              />
              <Button
                disabled={!typed.trim() || !user}
                onClick={() => {
                  setFinalText(typed.trim());
                  void runParse(typed.trim());
                }}
              >
                {tr("home.go")}
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
