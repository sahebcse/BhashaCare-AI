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
import { useMockUser } from "@/components/layout/MockUserBar";
import { canAccessDoctor } from "@/lib/mock-users";
import { startListening, stopSpeaking } from "@/lib/voice";
import { toast } from "@/lib/toast";
import type { DoseItem } from "@/lib/parse-hinglish";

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
}

const TONE = { LOW: "good", MEDIUM: "warn", HIGH: "bad" } as const;

/** Phase 2 — doctor queue + voice-to-prescription (plan.md §7). */
export default function DoctorPage() {
  const { user, ready } = useMockUser();
  const [queue, setQueue] = useState<QueueCase[]>([]);
  const [selected, setSelected] = useState<QueueCase | null>(null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [dictation, setDictation] = useState("");
  const [typed, setTyped] = useState("");
  const [rx, setRx] = useState<{ items: DoseItem[]; instructionsHi: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/cases?status=queued");
    if (res.ok) {
      const data: QueueCase[] = await res.json();
      setQueue(data);
      setSelected((s) => (s ? (data.find((c) => c.id === s.id) ?? null) : null));
    }
  }, []);

  // Initial load: async fetch continuation (not a synchronous render cascade).
  useEffect(() => {
    if (!ready || !canAccessDoctor(user)) return;
    let cancelled = false;
    fetch("/api/cases?status=queued")
      .then((res) => (res.ok ? res.json() : []))
      .then((data: QueueCase[]) => {
        if (cancelled) return;
        setQueue(data);
        setSelected((s) => (s ? (data.find((c) => c.id === s.id) ?? null) : null));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  if (!ready) return <p className="text-slate-600">Loading…</p>;

  if (!canAccessDoctor(user)) {
    return (
      <Card>
        <h1 className="text-xl font-bold text-slate-900">Doctor queue</h1>
        <p className="mt-2 text-slate-600" lang="hi">
          यह पेज डॉक्टर या आशा कार्यकर्ता के लिए है। कृपया ऊपर “Dr. Sharma” या
          “ASHA Worker” चुनें।
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800"
        >
          ← Back to patient screen
        </Link>
      </Card>
    );
  }

  const dictate = () => {
    stopSpeaking();
    setError(null);
    setRx(null);
    setDictation("");
    setInterim("");
    setListening(true);
    stopRef.current = startListening({
      lang: "hi",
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
      const res = await fetch("/api/prescribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId: selected.id, transcript, lang: "hi" }),
      });
      if (!res.ok) throw new Error("prescribe failed");
      const data = await res.json();
      setRx({ items: data.items, instructionsHi: data.instructionsHi });
      toast("नुस्खा सेव हो गया।");
    } catch {
      setError("नुस्खा सेव नहीं हुआ — फिर कोशिश करें।");
    } finally {
      setBusy(false);
    }
  };

  const markDone = async () => {
    if (!selected) return;
    setBusy(true);
    await fetch(`/api/cases/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "done" }),
    });
    setSelected(null);
    setRx(null);
    setDictation("");
    setBusy(false);
    toast("केस बंद हो गया।");
    await load();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-slate-900">
          Queue{" "}
          <Badge tone="neutral">
            {queue.length} waiting
          </Badge>
        </h1>
        <Button variant="ghost" onClick={() => void load()}>
          Refresh
        </Button>
      </div>

      {queue.length === 0 && (
        <Card>
          <p className="text-slate-600" lang="hi">
            कोई केस नहीं है। मरीज़ पेज से बोलकर नया केस बनाएं।
          </p>
        </Card>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        {queue.map((c) => (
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
              <Badge tone={TONE[c.severity]}>{c.severity}</Badge>
              <span className="font-bold text-slate-900">{c.patientName}</span>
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
              followUpQ={selected.followUpQ ?? ""}
            />
          </div>

          <h3 className="mt-4 font-bold text-slate-900" lang="hi">
            नुस्खा बोलें (dictate prescription)
          </h3>
          <div className="mt-2 flex justify-center">
            <MicButton listening={listening} onTap={dictate} disabled={busy} labelHi="नुस्खा बोलें" />
          </div>
          <TranscriptView interim={interim} finalText={dictation} />

          <div className="mt-2 flex gap-2">
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Paracetamol 650 subah shaam 3 din"
              className="min-h-[48px] flex-1 rounded-xl border border-slate-200 px-3"
            />
            <Button
              disabled={!typed.trim() || busy}
              onClick={() => {
                setDictation(typed.trim());
                void saveRx(typed.trim());
              }}
            >
              Go
            </Button>
          </div>

          {busy && <p className="animate-pulse text-center text-teal-800">Working…</p>}
          {error && <p className="mt-2 text-center text-red-700">{error}</p>}

          {rx && (
            <div className="mt-3 flex flex-col gap-3">
              <RxCard items={rx.items} instructionsHi={rx.instructionsHi} />
              <Button onClick={markDone} disabled={busy}>
                <span lang="hi">✓ Done — केस बंद करें</span>
              </Button>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
