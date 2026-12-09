"use client";

import { useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useI18n } from "@/components/i18n/LanguageContext";
import { useMockUser } from "@/components/layout/MockUserBar";
import { startListeningAuto as startListening } from "@/lib/voice";
import { detectLang, type DetectedLang } from "@/lib/lang-detect";
import { LANGS, speechLang } from "@/lib/i18n";

/**
 * Finale — zero-install clinic entry (BranchVoice QR pattern).
 * Demo code: /c/demo-clinic. The visitor speaks anything; we detect the
 * spoken language per utterance and carry it into the patient screen.
 */
export default function ClinicEntry() {
  const { tr, lang, setLang } = useI18n();
  const { user } = useMockUser();
  const [heard, setHeard] = useState("");
  const [detected, setDetected] = useState<DetectedLang | null>(null);
  const [listening, setListening] = useState(false);

  const listen = () => {
    if (listening) return;
    setListening(true);
    const stop = startListening({
      lang: "hi",
      uiLang: lang,
      onFinal: (t) => {
        setListening(false);
        setHeard(t);
        const d = detectLang(t, "hi");
        setDetected(d);
        setLang(d === "en" ? "en" : (d as "hi" | "bn" | "mr" | "te" | "ta"));
      },
      onError: () => setListening(false),
    });
    setTimeout(() => {
      stop();
      setListening(false);
    }, 9000);
  };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold text-slate-900">🏥 {tr("qr.title")}</h1>
      <Card>
        <p className="font-bold">BhashaCare · Demo Clinic</p>
        <p className="mt-1 text-sm text-slate-600">{tr("qr.scanHint")}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {LANGS.map((l) => (
            <Button
              key={l.code}
              variant="secondary"
              onClick={() => setLang(l.code as "en" | "hi" | "bn" | "mr" | "te" | "ta")}
            >
              {l.label}
            </Button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={listen}
            aria-label={tr("home.speakBtn")}
            className={`flex min-h-[56px] min-w-[56px] items-center justify-center rounded-full text-2xl text-white ${
              listening ? "animate-pulse bg-red-600" : "bg-teal-700 hover:bg-teal-800"
            }`}
          >
            🎤
          </button>
          <div className="flex-1">
            {heard && <p className="text-sm text-slate-700">“{heard}”</p>}
            {detected && (
              <p className="text-sm font-bold text-teal-700">
                {LANGS.find((l) => l.code === detected)?.label ?? detected} ·{" "}
                {speechLang(detected)}
              </p>
            )}
          </div>
        </div>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800"
        >
          {tr("qr.openPatient")}
          {user ? ` · ${user.name.split(" ")[0]}` : ""}
        </Link>
      </Card>
    </div>
  );
}
