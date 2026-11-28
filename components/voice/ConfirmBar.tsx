"use client";

import { useEffect } from "react";
import { startListening, stopSpeaking, detectConfirm } from "@/lib/voice";
import { Button } from "@/components/ui/Button";

/**
 * Voice confirm gate (plan.md §3: case created ONLY after confirm).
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
  useEffect(() => {
    if (!active) return;
    const stop = startListening({
      lang: "hi",
      silenceMs: 1200,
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
      <p className="text-center text-lg font-bold" lang="hi">
        क्या यह सही है? “हाँ” बोलें या दबाएं
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          onClick={onYes}
          className="bg-white text-teal-900 hover:bg-teal-50"
        >
          <span lang="hi">हाँ, सही है ✓</span>
        </Button>
        <Button onClick={onNo} variant="secondary">
          <span lang="hi">नहीं, दोबारा ✗</span>
        </Button>
      </div>
    </div>
  );
}
