import { speechLang } from "./i18n";
import type { SttMode } from "./providers";

let cachedStt: SttMode | null = null;
let flagsInflight: Promise<SttMode> | null = null;

/** Which STT engine should the mic use? Server decides (env-driven), cached per load. */
export function getActiveStt(): Promise<SttMode> {
  if (cachedStt) return Promise.resolve(cachedStt);
  if (!flagsInflight) {
    flagsInflight = fetch("/api/flags")
      .then((r) => (r.ok ? r.json() : null))
      .then((f) => (f?.stt === "wispr" ? "wispr" : "browser") as SttMode)
      .catch(() => "browser" as SttMode)
      .then((m) => {
        cachedStt = m;
        return m;
      });
  }
  return flagsInflight;
}

/** Drop-in replacement for startListening that honours the server provider flag.
 *  Wispr path records mic audio (same 1.5 s silence rule) and transcribes
 *  server-side; everything else (browser path) is unchanged. */
export function startListeningAuto(h: ListenHandlers): () => void {
  let cancelled = false;
  let stopInner: (() => void) | null = null;
  void getActiveStt().then((mode) => {
    if (cancelled) return;
    stopInner = mode === "wispr" ? startListeningWispr(h) : startListening(h);
  });
  return () => {
    cancelled = true;
    stopInner?.();
  };
}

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
    // Recognition can end before the silence timer fires (early cutoff):
    // claim the single onFinal here so the timer cannot fire it twice.
    if (!stopped && finalText) {
      stopped = true;
      h.onFinal?.(finalText, finalConf);
    }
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

/**
 * Wispr path: record mic audio with the same 1.5 s silence rule, then
 * transcribe server-side via /api/transcribe (key stays on the server).
 * Same ListenHandlers contract as startListening — callers just swap the fn.
 */
export function startListeningWispr(h: ListenHandlers): () => void {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    h.onError?.("इस ब्राउज़र में रिकॉर्डिंग समर्थित नहीं है।");
    return () => {};
  }
  let stopped = false;
  let stream: MediaStream | null = null;
  let rec: MediaRecorder | null = null;
  let analyser: AnalyserNode | null = null;
  let raf = 0;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  const chunks: BlobPart[] = [];
  const silenceMs = h.silenceMs ?? 1500;

  const cleanup = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    cancelAnimationFrame(raf);
    try {
      rec?.stop();
    } catch {
      /* already stopped */
    }
    stream?.getTracks().forEach((t) => t.stop());
  };

  const finish = async () => {
    if (stopped) return;
    stopped = true;
    cleanup();
    if (chunks.length === 0) {
      h.onError?.("कुछ सुनाई नहीं दिया — कृपया फिर से बोलें।");
      return;
    }
    const blob = new Blob(chunks, { type: rec?.mimeType || "audio/webm" });
    const form = new FormData();
    form.append("audio", blob, "speech.webm");
    form.append("lang", h.lang === "en" ? "en-IN" : "hi-IN");
    try {
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.transcript) {
        h.onError?.(
          res.status === 503
            ? "Wispr key सेट नहीं है — ब्राउज़र मोड इस्तेमाल हो रहा है।"
            : "समझ नहीं आया — कृपया फिर से बोलें।"
        );
        return;
      }
      h.onFinal?.(String(data.transcript), typeof data.confidence === "number" ? data.confidence : 0.85);
    } catch {
      h.onError?.("नेटवर्क में दिक्कत — कृपया फिर से बोलें।");
    }
  };

  const armSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => void finish(), silenceMs);
  };

  navigator.mediaDevices
    .getUserMedia({ audio: true })
    .then((s) => {
      if (stopped) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      const mime = ["audio/webm", "audio/mp4"].find((m) =>
        typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)
      );
      rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data);
          h.onInterim?.("…");
        }
      };
      rec.start(250);
      // Energy-based VAD mirrors the browser path's silence rule.
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) {
        armSilence();
        return;
      }
      const ctx = new Ctx();
      const src = ctx.createMediaStreamSource(s);
      analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (stopped) {
          void ctx.close().catch(() => {});
          return;
        }
        analyser!.getByteTimeDomainData(buf);
        let energy = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          energy += v * v;
        }
        if (energy / buf.length > 0.002) armSilence();
        raf = requestAnimationFrame(tick);
      };
      armSilence();
      tick();
    })
    .catch(() => {
      h.onError?.("माइक की अनुमति नहीं मिली।");
    });

  return () => {
    if (!stopped) void finish();
    stopped = true;
  };
}
