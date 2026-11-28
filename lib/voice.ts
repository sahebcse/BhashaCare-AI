import { speechLang } from "./i18n";

/**
 * Browser voice wrappers (plan.md §6). Client-only — every export guards
 * `typeof window`. Keyless by design: Web Speech API, hi-IN default.
 * Language codes (hi/en/bn/mr/te/ta) map to BCP-47 voices automatically.
 */

// Minimal Web Speech API ambient types (TS DOM lib omits them).
interface SpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}
interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult;
}
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  }
}

export function isVoiceSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    ("SpeechRecognition" in window || "webkitSpeechRecognition" in window) &&
    "speechSynthesis" in window
  );
}

export interface ListenHandlers {
  lang?: string;
  /** 1.5 s silence auto-finalize so elderly aren't cut off mid-thought. */
  silenceMs?: number;
  onInterim?: (text: string) => void;
  onFinal?: (text: string, confidence: number) => void;
  onError?: (messageHi: string) => void;
}

export function startListening(h: ListenHandlers): () => void {
  if (typeof window === "undefined") {
    h.onError?.("इस ब्राउज़र में आवाज़ समर्थित नहीं है। कृपया Chrome इस्तेमाल करें।");
    return () => {};
  }
  const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Ctor) {
    h.onError?.("इस ब्राउज़र में आवाज़ समर्थित नहीं है। कृपया Chrome इस्तेमाल करें।");
    return () => {};
  }
  const rec = new Ctor();
  rec.lang = speechLang(h.lang ?? "hi");
  rec.continuous = false;
  rec.interimResults = true;
  const silenceMs = h.silenceMs ?? 1500;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  let finalText = "";
  let finalConf = 0;

  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    try {
      rec.stop();
    } catch {
      /* already stopped */
    }
  };

  rec.onresult = (ev: SpeechRecognitionEvent) => {
    let interim = "";
    for (let i = 0; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal) {
        finalText = (finalText + " " + r[0].transcript).trim();
        finalConf = r[0].confidence || 0;
      } else {
        interim += r[0].transcript;
      }
    }
    if (interim) h.onInterim?.(interim);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (!stopped && finalText) {
        stopped = true;
        h.onFinal?.(finalText, finalConf);
        try {
          rec.stop();
        } catch {
          /* noop */
        }
      }
    }, silenceMs);
  };

  rec.onerror = () => {
    if (!stopped) h.onError?.("माफ़ कीजिए, सुन नहीं पाया। कृपया फिर से बोलें।");
  };
  rec.onend = () => {
    if (!stopped && finalText) h.onFinal?.(finalText, finalConf);
  };

  try {
    rec.start();
  } catch {
    h.onError?.("माइक शुरू नहीं हुआ। कृपया अनुमति दें और फिर कोशिश करें।");
  }
  return stop;
}

export function speak(text: string, lang: string = "hi", rate: number = 0.95): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = speechLang(lang);
  u.rate = rate;
  const voices = window.speechSynthesis.getVoices();
  const base = speechLang(lang).split("-")[0];
  const match = voices.find((v) => v.lang.toLowerCase().startsWith(base));
  if (match) u.voice = match;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

/** Voice confirm gate: haan/yes vs nahi/no. Null = unclear → keep listening / tap. */
export function detectConfirm(text: string): "yes" | "no" | null {
  const t = ` ${text.toLowerCase()} `;
  // "pata nahi / मालूम नहीं" = "don't know" — genuinely unclear, not a rejection.
  if (/pata\s*nahi|malum\s*nahi|maloom\s*nahi/.test(t)) return null;
  if (/\b(haan|han|yes|ji\s*haan|sahi|thik|theek|ok)\b/.test(t)) return "yes";
  if (/\b(nahi|nahin|\bna\b|no|galat|dobara)\b/.test(t)) return "no";
  return null;
}
