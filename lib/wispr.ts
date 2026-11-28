/**
 * Wispr Flow Voice Interface adapter (server-only — never import from client code).
 *
 * How to connect YOUR Wispr credentials (2 minutes):
 *  1. Copy the Voice Interface REST endpoint + API key from the hackathon's
 *     Round 2 resources (or your Wispr dashboard).
 *  2. Set WISPR_API_URL and WISPR_API_KEY in `.env` (see `.env.example`).
 *  3. Restart. `/api/flags` flips to {stt:"wispr"} and the mic button records
 *     audio and transcribes server-side. Without both vars the app stays on
 *     the free browser path and shows "key not set" — nothing breaks.
 *
 * The adapter posts multipart audio and accepts the common transcript shapes
 * ({text} | {transcript} | {results[0].transcript} | {data.transcript}), so
 * minor endpoint variations keep working. Tweak ENDPOINT_DOCS below if Wispr
 * publishes a different field name.
 */

export class WisprError extends Error {
  readonly code: "not-configured" | "unauthorized" | "bad-audio" | "upstream";
  constructor(code: WisprError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export interface WisprTranscript {
  transcript: string;
  confidence: number;
  language?: string;
}

function pickText(json: unknown): string | null {
  if (!json || typeof json !== "object") return null;
  const o = json as Record<string, unknown>;
  if (typeof o.text === "string" && o.text.trim()) return o.text;
  if (typeof o.transcript === "string" && o.transcript.trim()) return o.transcript;
  const results = o.results as unknown;
  if (Array.isArray(results) && results.length > 0) {
    const first = results[0] as Record<string, unknown>;
    if (first && typeof first.transcript === "string" && first.transcript.trim())
      return first.transcript;
    if (first && typeof first.text === "string" && first.text.trim()) return first.text;
  }
  const data = o.data as Record<string, unknown> | undefined;
  if (data && typeof data.transcript === "string" && data.transcript.trim())
    return data.transcript;
  return null;
}

export async function transcribeWithWispr(
  audio: Buffer,
  mimeType: string,
  lang: string,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): Promise<WisprTranscript> {
  const url = env.WISPR_API_URL?.trim();
  const key = env.WISPR_API_KEY?.trim();
  if (!url || !key) {
    throw new WisprError("not-configured", "WISPR_API_URL / WISPR_API_KEY not set");
  }
  if (audio.length === 0) throw new WisprError("bad-audio", "empty audio");
  if (audio.length > 10 * 1024 * 1024) throw new WisprError("bad-audio", "audio over 10MB");

  const form = new FormData();
  form.append("audio", new Blob([new Uint8Array(audio)], { type: mimeType || "audio/webm" }), "speech.webm");
  form.append("language", lang);
  form.append("model", "default");

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });
  } catch (e) {
    throw new WisprError("upstream", `could not reach Wispr: ${String(e).slice(0, 120)}`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new WisprError("unauthorized", "Wispr rejected the API key (401/403)");
  }
  if (!res.ok) {
    throw new WisprError("upstream", `Wispr error ${res.status}`);
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    throw new WisprError("upstream", "Wispr returned non-JSON");
  }
  const transcript = pickText(json);
  if (!transcript) throw new WisprError("upstream", "no transcript in Wispr response");
  const conf = (json as { confidence?: unknown }).confidence;
  return {
    transcript: transcript.trim(),
    confidence: typeof conf === "number" && conf >= 0 && conf <= 1 ? conf : 0.85,
    language: lang,
  };
}
