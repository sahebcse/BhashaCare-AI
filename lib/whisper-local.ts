/**
 * Finale — on-device speech recognition (Nirman "local Whisper" pattern,
 * adapted to our stack: in-browser via Transformers.js, no Python, no keys).
 *
 * Why this exists: the browser Web Speech API sends audio to Google's
 * servers. On machines where that endpoint is blocked (ad-blockers,
 * antivirus, Chromium forks without API keys), EVERY browser-based attempt
 * fails with 'network' — exactly like KuralCivic/BranchVoice/VyaparVani
 * would on the same machine. This module removes Google from the path:
 * mic → MediaRecorder (local) → 16 kHz PCM (local) → Whisper (local).
 * Internet is needed ONCE to download the model; afterwards it is cached
 * and works fully offline.
 */

export type WhisperStatus = "idle" | "downloading" | "ready" | "failed";

function modelId(): string {
  if (typeof window !== "undefined") {
    const override = (window as unknown as { __whispModel?: string }).__whispModel;
    if (override) return override;
  }
  try {
    const envId =
      typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_WHISPER_MODEL : undefined;
    if (envId) return envId;
  } catch {
    /* non-Next runtimes */
  }
  // Default: base multilingual model — markedly better Hindi than tiny on
  // short symptom phrases; one-time ~150 MB download, then cached offline.
  // Override with NEXT_PUBLIC_WHISPER_MODEL (e.g. Xenova/whisper-tiny).
  return "Xenova/whisper-base";
}

type Transcriber = (audio: Float32Array, options?: Record<string, unknown>) => Promise<{
  text?: string;
  chunks?: unknown;
  language?: string;
}>;

let pipePromise: Promise<Transcriber> | null = null;
let pipeStatus: WhisperStatus = "idle";
const progressListeners = new Set<(pct: number) => void>();

export function whisperStatus(): WhisperStatus {
  return pipeStatus;
}

export function onWhisperProgress(fn: (pct: number) => void): () => void {
  progressListeners.add(fn);
  return () => {
    progressListeners.delete(fn);
  };
}

/** Download (once, cached) + init. Reports 0..100; safe to call repeatedly. */
export async function preloadWhisperModel(): Promise<boolean> {
  if (pipePromise) {
    try {
      await pipePromise;
      return pipeStatus === "ready";
    } catch {
      return false;
    }
  }
  pipeStatus = "downloading";
  progressListeners.forEach((f) => f(0));
  pipePromise = (async () => {
    const { pipeline } = await import("@huggingface/transformers");
    const pipe = (await pipeline("automatic-speech-recognition", modelId(), {
      progress_callback: (p: { status?: string; progress?: number; file?: string }) => {
        if (typeof p?.progress === "number") {
          progressListeners.forEach((f) => f(Math.round(p.progress as number)));
        }
      },
    })) as unknown as Transcriber;
    pipeStatus = "ready";
    progressListeners.forEach((f) => f(100));
    return pipe;
  })();
  try {
    await pipePromise;
    return true;
  } catch {
    pipePromise = null;
    pipeStatus = "failed";
    return false;
  }
}

/** Linear resample to 16 kHz mono (pure — unit tested). */
export function resample16k(pcm: Float32Array, fromRate: number): Float32Array {
  if (fromRate === 16000 || pcm.length === 0) return pcm;
  const ratio = fromRate / 16000;
  const outLen = Math.max(1, Math.floor(pcm.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(pcm.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = pcm[i0] * (1 - frac) + pcm[i1] * frac;
  }
  return out;
}

const WHISPER_LANGS: Record<string, string> = {
  hindi: "hi",
  english: "en",
  bengali: "bn",
  marathi: "mr",
  telugu: "te",
  tamil: "ta",
  hi: "hi",
  en: "en",
  bn: "bn",
  mr: "mr",
  te: "te",
  ta: "ta",
};

const OUR_LANG_TO_WHISPER: Record<string, string> = {
  hi: "hindi",
  en: "english",
  bn: "bengali",
  mr: "marathi",
  te: "telugu",
  ta: "tamil",
};

/** Map model's language label to our lang codes (unknown → requested). */
export function mapWhisperLang(modelLabel: string | undefined, fallback: string): string {
  if (!modelLabel) return fallback;
  return WHISPER_LANGS[modelLabel.toLowerCase()] ?? fallback;
}

export function whisperLangName(code: string): string {
  return OUR_LANG_TO_WHISPER[code] ?? "hindi";
}

export interface LocalTranscript {
  text: string;
  lang: string;
}

/** Transcribe raw PCM with the on-device model (downloads on first call).
 *  Tries the requested language first, then unconstrained auto-detect:
 *  a wrong forced language is the top cause of empty transcripts. */
export async function transcribePcm(
  pcm16k: Float32Array,
  lang: string
): Promise<LocalTranscript> {
  const ok = await preloadWhisperModel();
  if (!ok || !pipePromise) throw new Error("model-unavailable");
  const pipe = await pipePromise;
  // Attempt 1: constrain to the speaker's language (best accuracy).
  try {
    const out = await pipe(pcm16k, {
      language: whisperLangName(lang),
      task: "transcribe",
    });
    const text = String(out?.text ?? "").trim();
    if (text) return { text, lang: mapWhisperLang(out?.language, lang) };
  } catch {
    /* fall through to auto-detect */
  }
  // Attempt 2: let Whisper detect the language itself.
  const out = await pipe(pcm16k, { task: "transcribe" });
  const text = String(out?.text ?? "").trim();
  if (!text) throw new Error("empty-transcript");
  return { text, lang: mapWhisperLang(out?.language, lang) };
}

/** Decode any browser audio blob to 16 kHz mono Float32 (no ffmpeg in browser:
 *  decodeAudioData + OfflineAudioContext render does the resampling). */
export async function blobToPcm16k(blob: Blob): Promise<Float32Array> {
  const Ctx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const buf = await blob.arrayBuffer();
  const tmp = new Ctx();
  try {
    const audio = await tmp.decodeAudioData(buf.slice(0));
    const mono = audio.numberOfChannels === 1 ? audio.getChannelData(0) : mixDown(audio);
    if (audio.sampleRate === 16000) return Float32Array.from(mono);
    const frames = Math.max(1, Math.floor((mono.length * 16000) / audio.sampleRate));
    const off = new OfflineAudioContext(1, frames, 16000);
    const src = off.createBuffer(1, mono.length, audio.sampleRate);
    src.getChannelData(0).set(mono);
    const node = off.createBufferSource();
    node.buffer = src;
    node.connect(off.destination);
    node.start();
    const rendered = await off.startRendering();
    return rendered.getChannelData(0).slice(0);
  } finally {
    void tmp.close().catch(() => {});
  }
}

function mixDown(audio: AudioBuffer): Float32Array {
  const len = audio.length;
  const out = new Float32Array(len);
  for (let ch = 0; ch < audio.numberOfChannels; ch++) {
    const d = audio.getChannelData(ch);
    for (let i = 0; i < len; i++) out[i] += d[i] / audio.numberOfChannels;
  }
  return out;
}
