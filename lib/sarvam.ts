/**
 * Sarvam AI adapter (server-only — never import from client code).
 * Powers the finale demo on Sarvam's free plan: saaras STT (built for
 * Indian languages/accents) + bulbul TTS (natural voices per language).
 *
 * Setup (2 minutes):
 *  1. Get a free key at https://dashboard.sarvam.ai
 *  2. Set SARVAM_API_KEY in `.env` (see `.env.example`).
 *  3. Restart. `/api/flags` flips to {stt:"sarvam"} and both the mic
 *     (server transcription) and natural voice playback light up.
 *     Without the key the app stays fully keyless and shows "key not set".
 */

export class SarvamError extends Error {
  readonly code: "not-configured" | "unauthorized" | "bad-audio" | "bad-text" | "upstream";
  constructor(code: SarvamError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export interface SarvamTranscript {
  transcript: string;
  confidence: number;
  language?: string;
}

const STT_URL = "https://api.sarvam.ai/speech-to-text";
const TTS_URL = "https://api.sarvam.ai/text-to-speech";

/** Our lang codes → Sarvam language codes. */
export function sarvamLang(code: string): string {
  const base = code.split("-")[0].toLowerCase();
  const map: Record<string, string> = {
    hi: "hi-IN",
    en: "en-IN",
    bn: "bn-IN",
    mr: "mr-IN",
    te: "te-IN",
    ta: "ta-IN",
  };
  return map[base] ?? "hi-IN";
}

/** Natural bulbul voice per language (falls back to Meera). */
export function sarvamSpeaker(code: string): string {
  const base = code.split("-")[0].toLowerCase();
  const map: Record<string, string> = {
    hi: "meera",
    en: "arthur",
    bn: "maitreyi",
    mr: "kavya",
    te: "pavithra",
    ta: "anushka",
  };
  return map[base] ?? "meera";
}

function keyOf(env: Record<string, string | undefined>): string {
  const key = env.SARVAM_API_KEY?.trim();
  if (!key) throw new SarvamError("not-configured", "SARVAM_API_KEY not set");
  return key;
}

export async function transcribeWithSarvam(
  audio: Buffer,
  mimeType: string,
  lang: string,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): Promise<SarvamTranscript> {
  const key = keyOf(env);
  if (audio.length === 0) throw new SarvamError("bad-audio", "empty audio");
  if (audio.length > 10 * 1024 * 1024) throw new SarvamError("bad-audio", "audio over 10MB");

  const form = new FormData();
  form.append(
    "file",
    new Blob([new Uint8Array(audio)], { type: mimeType || "audio/webm" }),
    "speech.webm"
  );
  form.append("model", "saaras:v3");
  form.append("language_code", sarvamLang(lang));

  let res: Response;
  try {
    res = await fetch(STT_URL, {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: form,
    });
  } catch (e) {
    throw new SarvamError("upstream", `could not reach Sarvam: ${String(e).slice(0, 120)}`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new SarvamError("unauthorized", "Sarvam rejected the API key (401/403)");
  }
  if (!res.ok) throw new SarvamError("upstream", `Sarvam STT error ${res.status}`);
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    throw new SarvamError("upstream", "Sarvam returned non-JSON");
  }
  const o = json as Record<string, unknown>;
  const transcript =
    typeof o.transcript === "string" && o.transcript.trim() ? o.transcript.trim() : null;
  if (!transcript) throw new SarvamError("upstream", "no transcript in Sarvam response");
  const conf = o.confidence;
  return {
    transcript,
    confidence: typeof conf === "number" && conf >= 0 && conf <= 1 ? conf : 0.85,
    language: typeof o.language_code === "string" ? o.language_code : lang,
  };
}

export interface SarvamAudio {
  audioBase64: string;
  mime: string;
}

export async function synthesizeWithSarvam(
  text: string,
  lang: string,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>
): Promise<SarvamAudio> {
  const key = keyOf(env);
  const clean = text.trim().slice(0, 2000);
  if (!clean) throw new SarvamError("bad-text", "empty text");
  let res: Response;
  try {
    res = await fetch(TTS_URL, {
      method: "POST",
      headers: { "api-subscription-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        text: clean,
        target_language_code: sarvamLang(lang),
        speaker: sarvamSpeaker(lang),
        model: "bulbul:v2",
      }),
    });
  } catch (e) {
    throw new SarvamError("upstream", `could not reach Sarvam: ${String(e).slice(0, 120)}`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new SarvamError("unauthorized", "Sarvam rejected the API key (401/403)");
  }
  if (!res.ok) throw new SarvamError("upstream", `Sarvam TTS error ${res.status}`);
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    throw new SarvamError("upstream", "Sarvam returned non-JSON");
  }
  const o = json as Record<string, unknown>;
  const audios = o.audios as unknown;
  const first = Array.isArray(audios) && audios.length > 0 ? String(audios[0]) : "";
  if (!first) throw new SarvamError("upstream", "no audio in Sarvam response");
  return { audioBase64: first, mime: "audio/wav" };
}
