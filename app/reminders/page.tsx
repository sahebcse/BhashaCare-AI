"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";
import {
  startListeningAuto as startListening,
  stopSpeaking,
} from "@/lib/voice";
import { readAnswer } from "@/lib/call-engine";

interface Reminder {
  id: string;
  medicine: string;
  doseLine: string;
  times: string[];
  stockDays: number | null;
}

type AckState = Record<string, "taken" | "missed" | "snoozed">;

/** P0-2 — patient dose clock: today's slots with tap + voice ack.
 *  Writes dose_log via the reminders API; stock + family alerts follow. */
export default function RemindersPage() {
  const { user, ready } = useMockUser();
  const { tr, lang } = useI18n();
  const [items, setItems] = useState<Reminder[]>([]);
  const [acked, setAcked] = useState<AckState>({});
  const [listeningFor, setListeningFor] = useState<string | null>(null);
  // Heard text is per-card: one card's mic must never paint the others.
  const [heard, setHeard] = useState<Record<string, string>>({});
  // Voice pre-selects a button (highlighted); Confirm commits it. Nothing
  // is ever saved from voice alone — no yes/no re-ask loop.
  const [pending, setPending] = useState<Record<string, "taken" | "missed" | "snoozed">>({});
  const stopRef = useRef<(() => void) | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/reminders", { headers: authHeaders() });
    if (res.ok) setItems(await res.json());
  }, []);

  useEffect(() => {
    if (ready && user?.role === "PATIENT") void load();
    return () => stopRef.current?.();
  }, [ready, user, load]);

  useEffect(() => () => stopRef.current?.(), []);

  if (!ready) return null;
  if (!user || user.role !== "PATIENT")
    return (
      <Card>
        <p className="font-bold">{tr("case.notFound")}</p>
      </Card>
    );

  const ack = async (id: string, slot: string, status: "taken" | "missed" | "snoozed", note = "") => {
    const res = await fetch(`/api/reminders/${id}`, {
      method: "PATCH",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ status, slot, note }),
    });
    if (res.ok) {
      const key = `${id}:${slot}`;
      setAcked((a) => ({ ...a, [key]: status }));
      setPending((p) => {
        if (!(key in p)) return p;
        const next = { ...p };
        delete next[key];
        return next;
      });
      setHeard((h) => {
        if (!(key in h)) return h;
        const next = { ...h };
        delete next[key];
        return next;
      });
    }
  };

  const micAck = (id: string, slot: string) => {
    if (listeningFor) {
      stopRef.current?.();
      setListeningFor(null);
      return;
    }
    stopSpeaking();
    setHeard((h) => {
      const next = { ...h };
      delete next[`${id}:${slot}`];
      return next;
    });
    setListeningFor(`${id}:${slot}`);
    stopRef.current = startListening({
      lang,
      uiLang: lang,
      onFinal: (text) => {
        setListeningFor(null);
        const key = `${id}:${slot}`;
        setHeard((h) => ({ ...h, [key]: text }));
        const ans = readAnswer(text);
        if (ans.status === "unclear") {
          // Heard but not understood: show the text, leave all buttons
          // unselected — the user taps (no re-ask loop).
          setPending((p) => {
            if (!(key in p)) return p;
            const next = { ...p };
            delete next[key];
            return next;
          });
          return;
        }
        setPending((p) => ({ ...p, [key]: ans.status as "taken" | "missed" | "snoozed" }));
      },
      onError: () => setListeningFor(null),
    });
  };

  const rows = items.flatMap((r) => r.times.map((slot) => ({ ...r, slot })));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold text-slate-900">💊 {tr("rem.title")}</h1>
      {rows.length === 0 && (
        <Card>
          <p className="text-slate-600">{tr("rem.empty")}</p>
        </Card>
      )}
      {rows.map((r) => {
        const key = `${r.id}:${r.slot}`;
        const done = acked[key];
        const pend = pending[key];
        const heardText = heard[key];
        const active = listeningFor === key;
        return (
          <Card key={key}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-lg font-extrabold text-slate-900">{r.medicine}</p>
                <p className="text-sm text-slate-500">
                  {r.doseLine} · {r.slot}
                  {r.stockDays !== null && (
                    <Badge tone={r.stockDays <= 5 ? "bad" : "good"}>
                      {" "}{r.stockDays} {tr("family.stockLeft")}
                    </Badge>
                  )}
                </p>
              </div>
              {done && (
                <Badge tone={done === "taken" ? "good" : "warn"}>
                  {tr(done === "snoozed" ? "dose.snooze" : `dose.${done}`)}
                </Badge>
              )}
            </div>
            {!done && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  onClick={() => void ack(r.id, r.slot, "taken")}
                  className={pend === "taken" ? "ring-2 ring-teal-900 ring-offset-2" : ""}
                >
                  {tr("dose.taken")}
                </Button>
                <Button
                  onClick={() => void ack(r.id, r.slot, "missed")}
                  variant="secondary"
                  className={pend === "missed" ? "ring-2 ring-orange-700 ring-offset-2" : ""}
                >
                  {tr("dose.missed")}
                </Button>
                <Button
                  onClick={() => void ack(r.id, r.slot, "snoozed")}
                  variant="secondary"
                  className={pend === "snoozed" ? "ring-2 ring-orange-700 ring-offset-2" : ""}
                >
                  {tr("dose.snooze")}
                </Button>
                <button
                  type="button"
                  onClick={() => micAck(r.id, r.slot)}
                  aria-label={tr("home.speakBtn")}
                  className={`flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full text-xl text-white ${
                    active ? "animate-pulse bg-red-600" : "bg-teal-700 hover:bg-teal-800"
                  }`}
                >
                  🎤
                </button>
              </div>
            )}
            {active && <p className="mt-2 text-sm font-bold text-slate-600">{tr("home.listening")}</p>}
            {heardText && listeningFor === null && !done && (
              <p className="mt-2 text-sm italic text-slate-500">“{heardText}”</p>
            )}
            {pend && !done && (
              <div className="mt-2">
                <Button onClick={() => void ack(r.id, r.slot, pend)}>
                  {tr("dose.confirm")}
                </Button>
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
