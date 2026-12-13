import { NextResponse } from "next/server";
import { z } from "zod";
import { getProviderFlags } from "@/lib/providers";
import { chatComplete, extractJsonObject } from "@/lib/llm";

const translateSchema = z.object({
  texts: z.array(z.string().trim().min(1).max(1000)).min(1).max(10),
  from: z.string().min(1).max(10).default("auto"),
  to: z.enum(["hi", "en", "bn", "mr", "te", "ta"]),
});

const LANG_NAMES: Record<string, string> = {
  hi: "Hindi (Devanagari script)",
  en: "English",
  bn: "Bengali",
  mr: "Marathi",
  te: "Telugu",
  ta: "Tamil",
};

/**
 * POST {texts[], from, to} → {translations[], provider}.
 * Cross-language viewing: e.g. English prescription → Hindi for the
 * patient, or Hindi transcript → English for the record. LLM-backed
 * (medical terms preserved, no explanations); without a key → 503
 * and the UI keeps showing the source text.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = translateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid translate request" }, { status: 400 });
  }
  if (!getProviderFlags().llmConfigured) {
    return NextResponse.json({ error: "no translation engine configured" }, { status: 503 });
  }
  const { texts, from, to } = parsed.data;
  const fromName = from === "auto" ? "the source language" : (LANG_NAMES[from] ?? from);
  try {
    const raw = await chatComplete([
      {
        role: "system",
        content: `Translate each numbered medical line into ${LANG_NAMES[to]}. Keep medicine names and dosages byte-identical in Latin script — never translate or transliterate drug names, only the surrounding instructions. Reply with ONLY a JSON object: {"translations":["...", ...]} in the same order, same count. No explanations.`,
      },
      {
        role: "user",
        content:
          `Source language: ${fromName}.\n` +
          texts.map((t, i) => `${i + 1}. ${t}`).join("\n").slice(0, 3000),
      },
    ]);
    const o = extractJsonObject(raw) as Record<string, unknown>;
    if (!o || !Array.isArray(o.translations)) throw new Error("bad shape");
    const out = (o.translations as unknown[])
      .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
      .map((t) => t.trim());
    if (out.length !== texts.length) throw new Error("count mismatch");
    return NextResponse.json({ translations: out, provider: "llm" });
  } catch {
    return NextResponse.json(
      { error: "translation failed — showing original", provider: "local" },
      { status: 502 }
    );
  }
}
