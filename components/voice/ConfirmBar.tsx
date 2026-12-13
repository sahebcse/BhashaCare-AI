"use client";

import { useEffect } from "react";
import { startListeningAuto as startListening, stopSpeaking, detectConfirm } from "@/lib/voice";
import { useI18n } from "@/components/i18n/LanguageContext";
import { Button } from "@/components/ui/Button";

/**
 * Voice confirm gate (plan.md §3: "yes" only acknowledges the parse —
 * the doctor case is created solely by the Submit button).
 * Listens 8 s for haan/na; tap buttons always available (never blocks).
 */
export function ConfirmBar({
  active,
  onYes,
  onNo,
}: {
  active: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  const { tr, lang } = useI18n();
  useEffect(() => {
    if (!active) return;
    // Confirm words (haan/yes/na/no) heard in the dropdown language —
    // "yes" under an English dropdown must not go through hi-IN.
    const stop = startListening({
      lang,
      uiLang: lang,
      onFinal: (text) => {
        const c = detectConfirm(text);
        if (c === "yes") {
          stopSpeaking();
          onYes();
        } else if (c === "no") {
          onNo();
        }
      },
    });
    const kill = setTimeout(stop, 8000);
    return () => {
      clearTimeout(kill);
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  if (!active) return null;
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-teal-800 p-4 text-white">
      <p className="text-center text-lg font-bold">{tr("home.reviewQ")}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={onYes}
          className="bg-white hover:bg-teal-50"
          // Inline style beats the variant's text-white regardless of the
          // generated CSS order (white-on-white made the label invisible).
          style={{ backgroundColor: "#ffffff", color: "#0f766e" }}
        >
          {tr("home.yes")}
        </Button>
        <Button onClick={onNo} variant="secondary">
          {tr("home.no")}
        </Button>
      </div>
    </div>
  );
}
