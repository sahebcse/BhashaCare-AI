"use client";

import { useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { MicButton } from "@/components/voice/MicButton";
import { TranscriptView } from "@/components/voice/TranscriptView";
import { ConfirmBar } from "@/components/voice/ConfirmBar";
import { SymptomCard } from "@/components/case/SymptomCard";
import { useMockUser } from "@/components/layout/MockUserBar";
import { startListening, stopSpeaking, speak, type ListenHandlers } from "@/lib/voice";
import { toast } from "@/lib/toast";
import type { ParseResult } from "@/lib/parse-hinglish";

type Phase = "idle" | "listening" | "parsing" | "reviewing" | "saving" | "queued";

const LOW_CONF_RETRY = "माफ़ कीजिए, ठीक से सुन नहीं पाया। कृपया फिर से बोलें।";

/**
 * Phase 1 — patient voice intake (plan.md §7).
 * Zero-typing path: mic → transcript → spoken follow-up → voice confirm → queued.
 */
export default function Home() {
  const { user, ready } = useMockUser();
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
        body: JSON.stringify({ transcript, lang: user?.lang ?? "hi" }),
      });
      if (!res.ok) throw new Error("parse failed");
      const data: ParseResult = await res.json();
      setParse(data);
      setPhase("reviewing");
      speak(data.followUpQ, user?.lang ?? "hi");
    } catch {
      setError("कुछ गड़बड़ हुई — फिर कोशिश करें।");
      setPhase("idle");
    }
  };

  const handleFinal: ListenHandlers["onFinal"] = (text, confidence) => {
    setInterim("");
    setFinalText(text);
    // Confidence gate (plan.md §3): never guess on weak audio.
    if (confidence > 0 && confidence < 0.7) {
      setPhase("idle");
      setError(LOW_CONF_RETRY);
      speak(LOW_CONF_RETRY, user?.lang ?? "hi");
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
      lang: user?.lang ?? "hi",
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
          lang: user?.lang ?? "hi",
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
      toast("आपकी बात दर्ज हो गई — डॉक्टर जल्द देखेंगे।");
      speak("आपकी बात दर्ज हो गई। डॉक्टर जल्द देखेंगे।", user?.lang ?? "hi");
    } catch {
      setError("केस सेव नहीं हुआ — फिर कोशिश करें।");
      setPhase("reviewing");
    }
  };

  if (!ready) return <p className="text-slate-600">Loading…</p>;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl bg-gradient-to-r from-teal-800 to-teal-600 p-6 text-white">
        <h1 className="text-2xl font-extrabold sm:text-3xl" lang="hi">
          बोलकर इलाज पाएं
        </h1>
        <p className="mt-1 text-teal-50">
          Tap the mic, speak your symptoms — no typing needed.
        </p>
      </section>

      {!user && (
        <Card>
          <p className="font-semibold text-slate-800" lang="hi">
            पहले ऊपर से अपना नाम चुनें (मीना / डॉक्टर / आशा) 👆
          </p>
          <p className="text-sm text-slate-500">
            Pick who you are above to begin — mock sign-in, no password.
          </p>
        </Card>
      )}

      {phase === "queued" ? (
        <Card>
          <p className="text-xl font-bold text-teal-900" lang="hi">
            ✓ आपकी बात दर्ज हो गई! डॉक्टर जल्द देखेंगे।
          </p>
          <p className="mt-1 text-sm text-slate-500">Case {caseId} · status: queued</p>
          <Button onClick={reset} className="mt-3">
            <span lang="hi">नई तकलीफ बताएं</span>
          </Button>
        </Card>
      ) : (
        <>
          <div className="flex justify-center py-2">
            <MicButton
              listening={phase === "listening"}
              onTap={startMic}
              disabled={!user || phase === "parsing" || phase === "saving"}
            />
          </div>

          <TranscriptView interim={interim} finalText={finalText} />

          {phase === "parsing" && (
            <p className="animate-pulse text-center text-teal-800" lang="hi">
              समझ रहे हैं…
            </p>
          )}

          {error && (
            <p className="rounded-xl bg-amber-50 p-3 text-center text-amber-900" lang="hi">
              {error}
            </p>
          )}

          {parse && (phase === "reviewing" || phase === "saving") && (
            <>
              <SymptomCard
                symptoms={parse.symptoms}
                severity={parse.severity}
                durationDays={parse.durationDays}
                followUpQ={parse.followUpQ}
              />
              <ConfirmBar
                active={phase === "reviewing"}
                onYes={confirmCase}
                onNo={reset}
              />
              {phase === "saving" && (
                <p className="animate-pulse text-center text-teal-800">Saving…</p>
              )}
            </>
          )}

          {/* Tap fallback — always present, never required (plan.md §5) */}
          <Card>
            <label htmlFor="typed" className="text-sm font-semibold text-slate-700">
              Can&apos;t speak right now? Type instead:
            </label>
            <div className="mt-2 flex gap-2">
              <input
                id="typed"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="bukhar, khansi…"
                className="min-h-[48px] flex-1 rounded-xl border border-slate-200 px-3"
              />
              <Button
                disabled={!typed.trim() || !user}
                onClick={() => {
                  setFinalText(typed.trim());
                  void runParse(typed.trim());
                }}
              >
                Go
              </Button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
