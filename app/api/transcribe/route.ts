import { NextResponse } from "next/server";
import { transcribeWithWispr, WisprError } from "@/lib/wispr";
import { transcribeWithSarvam, SarvamError } from "@/lib/sarvam";
import { getProviderFlags } from "@/lib/providers";

/**
 * POST multipart {audio: Blob, lang?} → {transcript, confidence, provider}.
 * Routes to the configured engine (Sarvam → Wispr → 503 "key not set").
 * Keyless → 503 and the app falls back to browser / on-device voice.
 * Never 500s.
 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "expected multipart audio" }, { status: 400 });
  }
  const file = form.get("audio");
  const lang = (form.get("lang") as string) || "hi-IN";
  if (!(file instanceof Blob) || file.size === 0) {
    return NextResponse.json({ error: "missing audio blob" }, { status: 400 });
  }
  const buf = Buffer.from(await file.arrayBuffer());
  const flags = getProviderFlags();
  try {
    if (flags.stt === "sarvam") {
      const out = await transcribeWithSarvam(buf, file.type, lang);
      return NextResponse.json({ ...out, provider: "sarvam" });
    }
    if (flags.stt === "wispr") {
      const out = await transcribeWithWispr(buf, file.type, lang);
      return NextResponse.json({ ...out, provider: "wispr" });
    }
    return NextResponse.json(
      { error: "voice key not set — using browser / on-device mode", code: "not-configured" },
      { status: 503 }
    );
  } catch (e) {
    if (e instanceof SarvamError || e instanceof WisprError) {
      const status = e.code === "not-configured" ? 503 : e.code === "unauthorized" ? 502 : 400;
      // Server log (code + mime + size only, never audio): pinpoints bad-key
      // vs bad-audio vs upstream without touching PII.
      console.error(`[stt:${flags.stt}] ${e.code}: ${e.message} (${file.type || "unknown-type"}, ${buf.length}b)`);
      return NextResponse.json({ error: e.message, code: e.code }, { status });
    }
    console.error(`[stt:${flags.stt}] unexpected transcription failure`);
    return NextResponse.json({ error: "transcription failed" }, { status: 502 });
  }
}
