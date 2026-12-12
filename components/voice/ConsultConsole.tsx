"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useI18n } from "@/components/i18n/LanguageContext";
import { authHeaders } from "@/lib/mock-auth";
import { speak, stopSpeaking, startListeningAuto as startListening } from "@/lib/voice";
import { speechLang } from "@/lib/i18n";

interface Note {
  caseId: string;
  summaryEn: string;
  summaryLang: string;
  severity: string;
}

/** Finale — across-the-desk translation console (Vani Setu pattern).
 *  Patient side (own language) + doctor side (English summary), both
 *  replayable aloud, flippable for face-to-face exams. Staff can edit and
 *  save the clinical note; everyone with case access can read it. */
export function ConsultConsole({
  caseId,
  transcript,
  patientLang,
  defaultEn,
  canEdit,
}: {
  caseId: string;
  transcript: string;
  patientLang: string;
  defaultEn: string;
  canEdit: boolean;
}) {
  const { tr } = useI18n();
  const [flipped, setFlipped] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [draftEn, setDraftEn] = useState("");
  const [draftLang, setDraftLang] = useState("");
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const [dictating, setDictating] = useState(false);

  useEffect(() => {
    let off = false;
    fetch(`/api/notes?caseId=${encodeURIComponent(caseId)}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((n: Note | null) => {
        if (off || !n) return;
        setNote(n);
        setDraftEn(n.summaryEn);
        setDraftLang(n.summaryLang);
      })
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [caseId]);

  const summaryEn = note?.summaryEn || defaultEn;
  const summaryLang = note?.summaryLang || transcript;

  const save = async () => {
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ caseId, summaryEn: draftEn, summaryLang: draftLang }),
    });
    if (res.ok) {
      const n: Note = await res.json();
      setNote(n);
      setSaved(true);
      setEditing(false);
      setTimeout(() => setSaved(false), 2500);
    }
  };

  const sides = flipped
    ? [
        { key: "doctor", title: tr("console.doctorSide"), text: summaryEn, lang: "en" },
        { key: "patient", title: tr("console.patientSide"), text: summaryLang, lang: patientLang },
      ]
    : [
        { key: "patient", title: tr("console.patientSide"), text: summaryLang, lang: patientLang },
        { key: "doctor", title: tr("console.doctorSide"), text: summaryEn, lang: "en" },
      ];

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-slate-900">🪞 {tr("console.title")}</h2>
        <Button onClick={() => setFlipped((f) => !f)} variant="secondary">
          🔄 {tr("console.flip")}
        </Button>
      </div>
      <div className="flex flex-col gap-3">
        {sides.map((s) => (
          <div key={s.key} className="rounded-xl border border-teal-100 bg-teal-50/50 p-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <Badge tone="neutral">{s.title}</Badge>
              <button
                type="button"
                onClick={() => {
                  stopSpeaking();
                  speak(s.text, speechLang(s.lang));
                }}
                className="min-h-[44px] rounded-lg bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800"
                aria-label={tr("console.replay")}
              >
                🔊 {tr("console.replay")}
              </button>
            </div>
            <p className="text-slate-800" lang={s.lang}>
              {s.text}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-xl bg-slate-50 p-3">
        <p className="text-sm font-bold text-slate-700">{tr("console.summaryEn")}</p>
        <p className="text-sm text-slate-600" lang="en">
          {summaryEn}
        </p>
      </div>
      {canEdit && (
        <div className="mt-3">
          {!editing ? (
            <Button
              onClick={() => {
                setDraftEn(summaryEn);
                setDraftLang(note?.summaryLang ?? "");
                setEditing(true);
              }}
              variant="secondary"
            >
              ✏️ {tr("console.summaryEn")}
            </Button>
          ) : (
            <div className="flex flex-col gap-2">
              <label className="text-sm font-bold text-slate-700">
                {tr("console.summaryEn")}
                <textarea
                  value={draftEn}
                  onChange={(e) => setDraftEn(e.target.value)}
                  rows={3}
                  lang="en"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-slate-800"
                />
              </label>
              <div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    if (dictating) return;
                    setDictating(true);
                    // Dictates into the ENGLISH summary field, so recognition is
                    // fixed to en-IN by design (not the dropdown). The
                    // patient-language textarea has no mic — typed/translated.
                    const stop = startListening({
                      lang: "en",
                      uiLang: "en",
                      onFinal: (t) => {
                        setDraftEn((d) => (d ? `${d} ${t}` : t));
                        setDictating(false);
                      },
                      onError: () => setDictating(false),
                    });
                    setTimeout(() => {
                      stop();
                      setDictating(false);
                    }, 12000);
                  }}
                >
                  🎤 {dictating ? tr("home.listening") : tr("doctor.dictate")}
                </Button>
              </div>
              <label className="text-sm font-bold text-slate-700">
                {tr("console.summaryLang")}
                <textarea
                  value={draftLang}
                  onChange={(e) => setDraftLang(e.target.value)}
                  rows={2}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-slate-800"
                />
              </label>
              <div className="flex gap-2">
                <Button onClick={save}>💾 {tr("console.saveNote")}</Button>
                <Button onClick={() => setEditing(false)} variant="secondary">
                  {tr("common.back")}
                </Button>
              </div>
              {saved && <p className="text-sm font-bold text-teal-700">{tr("console.noteSaved")}</p>}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
