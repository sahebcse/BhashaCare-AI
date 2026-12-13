"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";
import { startListeningAuto as startListening, speak, stopSpeaking, speakNatural } from "@/lib/voice";
import { speechLang } from "@/lib/i18n";

interface CallRow {
  id: string;
  patientId: string;
  kind: string;
  status: string;
  turns: { speaker: string; text: string }[];
  redFlag: number;
  createdAt: string;
  lang?: string;
}

/** Speak agent audio in the line's own language: Sarvam natural voice when
 *  keyed, browser voice otherwise. Never speaks empty/punctuation-only
 *  strings (that chimed as a stray "!" on some voices). */
async function speakLine(text: string, sayLang: string): Promise<void> {
  const t = (text ?? "").trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return;
  const ok = await speakNatural(t, sayLang);
  if (!ok) speak(t, speechLang(sayLang));
}

/** Finale — simulated care calls. Patient rings / accepts and speaks;
 *  the server engine replies line-by-line (spoken aloud). Staff see all. */
export default function CallsPage() {
  const { user, ready } = useMockUser();
  const { tr, lang } = useI18n();
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [open, setOpen] = useState<CallRow | null>(null);
  const [typed, setTyped] = useState("");
  const [interim, setInterim] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [micError, setMicError] = useState("");
  const stopRef = useRef<(() => void) | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/calls", { headers: authHeaders() });
    if (res.ok) setCalls(await res.json());
  }, []);

  useEffect(() => {
    if (ready && user) void load();
  }, [ready, user, load]);

  useEffect(() => () => stopRef.current?.(), []);

  if (!ready) return null;
  if (!user)
    return (
      <Card>
        <p className="font-bold">{tr("case.login")}</p>
      </Card>
    );

  const ring = async () => {
    setBusy(true);
    const res = await fetch("/api/calls", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ patientId: user.id, kind: "inbound" }),
    });
    setBusy(false);
    if (res.ok) {
      const c: CallRow = await res.json();
      setCalls((cs) => [c, ...cs]);
      setOpen(c);
      void speakLine(c.turns[0]?.text ?? "", c.lang ?? lang);
    }
  };

  const sendTurn = async (text: string) => {
    if (!open || !text.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/calls/${open.id}`, {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ speaker: "patient", text }),
    });
    setBusy(false);
    setTyped("");
    setInterim("");
    if (!res.ok) return;
    const { agentText, step, status, lang: sayLang } = await res.json();
    setOpen((o) =>
      o
        ? {
            ...o,
            status,
            turns: [...o.turns, { speaker: "patient", text }, { speaker: "agent", text: agentText }],
          }
        : o
    );
    void speakLine(agentText, sayLang ?? lang);
    if (step === "done" || status === "done") {
      stopRef.current?.();
      setListening(false);
    }
    void load();
  };

  const mic = () => {
    if (listening) {
      stopRef.current?.();
      setListening(false);
      return;
    }
    setMicError("");
    stopRef.current?.();
    setListening(true);
    stopRef.current = startListening({
      lang,
      uiLang: lang,
      onInterim: setInterim,
      onFinal: (t) => {
        setListening(false);
        setMicError("");
        void sendTurn(t);
      },
      onError: (msg) => {
        setListening(false);
        setMicError(msg);
      },
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-slate-900">📞 {tr("calls.title")}</h1>
        <Button onClick={ring} disabled={busy}>
          {tr("calls.ring")}
        </Button>
      </div>
      {open ? (
        <Card>
          <div className="mb-2 flex items-center justify-between gap-2">
            <Badge tone={open.redFlag ? "bad" : "neutral"}>
              {open.status} · {open.id}
            </Badge>
            <button
              type="button"
              onClick={() => {
                stopRef.current?.();
                stopSpeaking();
                setOpen(null);
              }}
              className="text-sm font-bold text-teal-800 underline"
            >
              {tr("common.back")}
            </button>
          </div>
          {open.redFlag ? (
            <p role="alert" className="rounded-xl bg-red-50 p-3 font-bold text-red-800">
              {tr("calls.redAlert")}
            </p>
          ) : null}
          <div className="flex max-h-72 flex-col gap-2 overflow-y-auto py-2" aria-live="polite">
            {open.turns.map((t, i) => (
              <p
                key={i}
                className={`max-w-[85%] rounded-xl px-3 py-2 text-sm ${
                  t.speaker === "agent"
                    ? "self-start bg-teal-50 text-teal-900"
                    : "self-end bg-slate-800 text-white"
                }`}
              >
                {t.text}
              </p>
            ))}
          </div>
          {open.status !== "done" ? (
            <>
              <p className="mt-2 text-sm font-bold text-slate-600">
                {listening ? tr("home.listening") : tr("calls.active")}
              </p>
              {interim && <p className="text-sm italic text-slate-500">{interim}</p>}
              {micError && (
                <p className="rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-900" lang={lang}>
                  {micError}
                </p>
              )}
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={mic}
                  aria-label={tr("home.speakBtn")}
                  className={`flex min-h-[56px] min-w-[56px] items-center justify-center rounded-full text-2xl text-white ${
                    listening ? "animate-pulse bg-red-600" : "bg-teal-700 hover:bg-teal-800"
                  }`}
                >
                  🎤
                </button>
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={tr("calls.speakPh")}
                  className="min-h-[56px] flex-1 rounded-xl border border-slate-300 px-3"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void sendTurn(typed);
                  }}
                />
                <Button onClick={() => void sendTurn(typed)} disabled={busy || !typed.trim()}>
                  {tr("calls.send")}
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-2 font-bold text-teal-700">{tr("calls.endCall")}</p>
          )}
        </Card>
      ) : (
        <div className="flex flex-col gap-2">
          {calls.length === 0 && (
            <Card>
              <p className="text-slate-600">{tr("calls.noCalls")}</p>
            </Card>
          )}
          {calls.slice(0, 10).map((c) => (
            <button key={c.id} type="button" onClick={() => setOpen(c)} className="text-left">
              <Card>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {c.kind} · {new Date(c.createdAt).toLocaleString()}
                  </span>
                  <Badge tone={c.redFlag ? "bad" : c.status === "done" ? "good" : "warn"}>
                    {c.status}
                  </Badge>
                </div>
                <p className="mt-1 truncate text-sm text-slate-500">
                  {c.turns[c.turns.length - 1]?.text ?? ""}
                </p>
              </Card>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
