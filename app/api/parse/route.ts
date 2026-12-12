import { NextResponse } from "next/server";
import { parseRequestSchema } from "@/lib/validators";
import {
  parseHinglish,
  followUpKeyFor,
  symptomLabels,
  type ParseResult,
} from "@/lib/parse-hinglish";
import { understandSymptoms } from "@/lib/llm";
import { getProviderFlags } from "@/lib/providers";

/**
 * POST {transcript, lang} → symptoms + severity + follow-up question.
 * LLM understanding when keyed (deepseek free tier by default), validated
 * against the local clinical vocabulary; local Hinglish parser is always
 * the fallback AND the keyless default. Never 500s on bad input.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = parseRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "transcript must not be empty" }, { status: 400 });
  }
  const transcript = parsed.data.transcript;
  if (getProviderFlags().llmConfigured) {
    try {
      const u = await understandSymptoms(transcript);
      // Union, not override: the local engine is the validated clinical
      // vocabulary, so anything IT hears (e.g. a boosted "cough khansi"
      // from a bare-"yes" follow-up answer) is kept even when the small
      // keyed model drops it. Precision is guarded — both sides map to the
      // same closed vocabulary and the local negation guard ("no X")
      // already filtered denials.
      const local = parseHinglish(transcript);
      const keys = [
        ...new Set([...u.symptoms.map((s) => s.key), ...local.symptoms.map((s) => s.key)]),
      ];
      const symptoms = keys.flatMap((key) => {
        const labels = symptomLabels(key);
        return labels ? [{ key, ...labels }] : [];
      });
      if (symptoms.length > 0) {
        const rank = { LOW: 0, MEDIUM: 1, HIGH: 2 } as const;
        const severity = rank[u.severity] >= rank[local.severity] ? u.severity : local.severity;
        const followUpKey = followUpKeyFor(keys, severity);
        const redFlags = symptoms.filter((s) =>
          ["breathing", "chest-pain", "unconscious", "bleeding", "accident"].includes(s.key)
        );
        const result: ParseResult = {
          symptoms,
          durationDays: u.durationDays ?? local.durationDays,
          severity,
          followUpQ: u.followUpQ || local.followUpQ,
          followUpKey,
          redFlags,
        };
        return NextResponse.json({ ...result, provider: "llm" });
      }
      // LLM found nothing usable → local engine decides.
    } catch {
      /* fall through to local parser */
    }
  }
  const result = parseHinglish(transcript);
  return NextResponse.json({ ...result, provider: "local" });
}
