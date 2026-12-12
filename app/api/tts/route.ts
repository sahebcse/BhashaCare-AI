import { NextResponse } from "next/server";
import { synthesizeWithSarvam, SarvamError } from "@/lib/sarvam";
import { getProviderFlags } from "@/lib/providers";

/**
 * POST {text, lang?} → {audio (base64 wav), mime, provider:"sarvam"}.
 * Natural bulbul voice per language for dosage playback ("Hear it back").
 * Keyless → 503 and the UI falls back to browser speechSynthesis. Never 500s.
 */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const { text, lang } = (body ?? {}) as { text?: unknown; lang?: unknown };
  if (typeof text !== "string" || !text.trim()) {
    return NextResponse.json({ error: "text required" }, { status: 400 });
  }
  if (!getProviderFlags().sarvamConfigured) {
    return NextResponse.json(
      { error: "voice key not set — using browser voice", code: "not-configured" },
      { status: 503 }
    );
  }
  try {
    const out = await synthesizeWithSarvam(text, typeof lang === "string" ? lang : "hi");
    return NextResponse.json({ ...out, provider: "sarvam" });
  } catch (e) {
    if (e instanceof SarvamError) {
      const status = e.code === "not-configured" ? 503 : e.code === "unauthorized" ? 502 : 400;
      return NextResponse.json({ error: e.message, code: e.code }, { status });
    }
    return NextResponse.json({ error: "synthesis failed" }, { status: 502 });
  }
}
