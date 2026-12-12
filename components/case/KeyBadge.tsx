"use client";

import { Badge } from "@/components/ui/Badge";
import { useI18n } from "@/components/i18n/LanguageContext";
import type { ProviderFlags } from "@/lib/providers";

/** Keyless operation is a feature — badge says so (plan.md §6). */
export function KeyBadge({ flags }: { flags: ProviderFlags }) {
  const { tr } = useI18n();
  const offline = flags.stt === "browser" && flags.llm === "local";
  if (offline) {
    return <Badge tone="good">{tr("case.offline")}</Badge>;
  }
  if (flags.stt === "wispr") {
    return <Badge tone="good">Wispr Flow · voice-to-text</Badge>;
  }
  if (flags.stt === "sarvam") {
    return <Badge tone="good">Sarvam AI · voice</Badge>;
  }
  return (
    <Badge tone="neutral">
      stt:{flags.stt} · llm:{flags.llm}
    </Badge>
  );
}
