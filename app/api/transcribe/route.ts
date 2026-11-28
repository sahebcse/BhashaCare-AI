import { NextResponse } from "next/server";
import { transcribeWithWispr, WisprError } from "@/lib/wispr";

/**
 * POST multipart {audio: Blob, lang?} → {transcript, confidence, provider:"wispr"}.
 * Keyless → 503 "key not set" (app falls back to browser voice). Never 500s.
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
  try {
    const out = await transcribeWithWispr(buf, file.type, lang);
    return NextResponse.json({ ...out, provider: "wispr" });
  } catch (e) {
    if (e instanceof WisprError) {
      const status = e.code === "not-configured" ? 503 : e.code === "unauthorized" ? 502 : 400;
      return NextResponse.json({ error: e.message, code: e.code }, { status });
    }
    return NextResponse.json({ error: "transcription failed" }, { status: 502 });
  }
}
