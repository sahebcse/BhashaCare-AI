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
      .then((f) => {
        const m = f?.stt;
        return (m === "wispr" || m === "sarvam" ? m : "browser") as SttMode;
      })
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
  let cur: "browser" | "server" | "on-device" | null = null;
  const FALLBACK_KINDS = new Set(["service-down", "unsupported", "transcribe-fail", "net-fail", "key-not-set"]);
  const startEngine = (engine: "browser" | "server" | "on-device", serverName?: SttMode) => {
    cur = engine;
    if (engine === "on-device") h.onEngine?.("on-device");
    else if (engine === "browser") h.onEngine?.("browser");
    else h.onEngine?.(serverName ?? "wispr");
    stopInner =
      engine === "on-device"
        ? startListeningLocal(wrapped)
        : engine === "server"
          ? startListeningWispr(wrapped)
          : startListening(wrapped);
  };
  const wrapped: ListenHandlers = {
    ...h,
    onError: (msg, kind) => {
      // Fallback ladder: keyed server → free browser → on-device Whisper.
      // cur tracks the hop, so a second failure keeps moving down; device
      // errors (mic denied/busy) and empty captures pass straight through.
      if (kind && FALLBACK_KINDS.has(kind) && (cur === "server" || cur === "browser")) {
        startEngine(cur === "server" ? "browser" : "on-device");
        return;
      }
      h.onError?.(msg, kind);
    },
  };
  void getActiveStt().then((mode) => {
    if (cancelled) return;
    if (cur !== null) return; // fallback already engaged while flags resolved
    const server = mode === "wispr" || mode === "sarvam";
    startEngine(server ? "server" : "browser", mode);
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
interface SpeechRecognitionErrorEvent extends Event {
  error: string;
}
interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEvent) => void) | null;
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

export type ListenErrorKind =
  | "unsupported"
  | "mic-denied"
  | "mic-busy"
  | "no-speech"
  | "service-down"
  | "key-not-set"
  | "empty-heard"
  | "transcribe-fail"
  | "net-fail";

/** Error strings in the USER'S UI language (never hardcoded Hindi).
 *  `lang` = recognition language; `uiLang` = message language. */
const LISTEN_ERRORS: Record<ListenErrorKind, Record<string, string>> = {
  unsupported: {
    en: "Voice input isn't supported in this browser. Please use Chrome — or type below.",
    hi: "इस ब्राउज़र में आवाज़ समर्थित नहीं है। कृपया Chrome इस्तेमाल करें — या नीचे लिखें।",
    bn: "এই ব্রাউজারে ভয়েস সমর্থিত নয়। Chrome ব্যবহার করুন — বা নিচে লিখুন।",
    mr: "या ब्राउझरमध्ये आवाज समर्थित नाही. कृपया Chrome वापरा — किंवा खाली लिहा.",
    te: "ఈ బ్రౌజర్లో వాయిస్ మద్దతు లేదు. Chrome వాడండి — లేదా కింద రాయండి.",
    ta: "இந்த உலாவியில் குரல் ஆதரவு இல்லை. Chrome-ஐப் பயன்படுத்துங்கள் — அல்லது கீழே எழுதுங்கள்.",
  },
  "mic-denied": {
    en: "Microphone is blocked. Tap the mic icon in the browser address bar to allow it, then try again.",
    hi: "माइक बंद है। ब्राउज़र के एड्रेस बार में माइक आइकन दबाकर अनुमति दें, फिर कोशिश करें।",
    bn: "মাইক্রোফোন বন্ধ আছে। ব্রাউজার অ্যাড্রেস বারে মাইক আইকনে চাপ দিয়ে অনুমতি দিন।",
    mr: "मायक बंद आहे. ब्राउझर अॅड्रेस बारमधील मायक आयकन दाबून परवानगी द्या.",
    te: "మైక్ బ్లాక్ అయింది. బ్రౌజర్ అడ్రస్ బార్లో మైక్ ఐకాన్ నొక్కి అనుమతి ఇవ్వండి.",
    ta: "மைக் தடுக்கப்பட்டுள்ளது. உலாவி முகவரிப் பட்டியில் மைக் ஐகானைத் தட்டி அனுமதியுங்கள்.",
  },
  "mic-busy": {
    en: "Microphone is busy in another app. Close that app and try again — or type below.",
    hi: "माइक किसी और ऐप में व्यस्त है। वह ऐप बंद करके फिर कोशिश करें — या नीचे लिखें।",
    bn: "মাইক্রোফোন অন্য অ্যাপে ব্যস্ত। সেই অ্যাপ বন্ধ করে আবার চেষ্টা করুন।",
    mr: "मायक दुसऱ्या अॅपमध्ये व्यस्त आहे. ते अॅप बंद करून पुन्हा प्रयत्न करा.",
    te: "మైక్ మరో యాప్లో బిజీగా ఉంది. ఆ యాప్ మూసి మళ్లీ ప్రయత్నించండి.",
    ta: "மைக் வேறு செயலியில் பிஸியாக உள்ளது. அதை மூடிவிட்டு மீண்டும் முயலுங்கள்.",
  },
  "no-speech": {
    en: "I couldn't hear anything. Speak louder and closer to the mic, check it's the right device, then try again — or type below.",
    hi: "माफ़ कीजिए, कुछ सुनाई नहीं दिया। माइक के पास ज़ोर से बोलें, सही डिवाइस जाँचें, फिर कोशिश करें — या नीचे लिखें।",
    bn: "দুঃখিত, কিছু শোনা যায়নি। মাইকের কাছে জোরে বলুন, সঠিক ডিভাইস কিনা দেখুন।",
    mr: "माफ करा, काही ऐकू आले नाही. मायकजवळ मोठ्याने बोला, योग्य डिव्हाइस तपासा.",
    te: "క్షమించండి, ఏమీ వినబడలేదు. మైక్ దగ్గర గట్టిగా మాట్లాడండి, సరైన డివైస్ చూడండి.",
    ta: "மன்னிக்கவும், எதுவும் கேட்கவில்லை. மைக்கிற்கு அருகில் உரக்கப் பேசுங்கள், சரியான சாதனமா எனப் பாருங்கள்.",
  },
  "service-down": {
    en: "Speech service unreachable (it needs internet). Check your connection — or type below.",
    hi: "स्पीच सेवा नहीं पहुँच रही (इंटरनेट चाहिए)। कनेक्शन जाँचें — या नीचे लिखें।",
    bn: "স্পিচ পরিষেবা পাওয়া যাচ্ছে না (ইন্টারনেট দরকার)। সংযোগ দেখুন — বা নিচে লিখুন।",
    mr: "स्पीच सेवा उपलब्ध नाही (इंटरनेट हवे). कनेक्शन तपासा — किंवा खाली लिहा.",
    te: "స్పీచ్ సేవ అందుబాటులో లేదు (ఇంటర్నెట్ కావాలి). కనెక్షన్ చూడండి — లేదా కింద రాయండి.",
    ta: "பேச்சு சேவை கிடைக்கவில்லை (இணையம் தேவை). இணைப்பைப் பாருங்கள் — அல்லது கீழே எழுதுங்கள்.",
  },
  "key-not-set": {
    en: "Voice key not set — staying in free browser mode.",
    hi: "वॉइस key सेट नहीं है — मुफ़्त ब्राउज़र मोड में ही हैं।",
    bn: "ভয়েস key সেট নেই — বিনামূল্যের ব্রাউজার মোডেই আছি।",
    mr: "व्हॉइस key सेट नाही — मोफत ब्राउझर मोडमध्येच आहोत.",
    te: "వాయిస్ key సెట్ చేయలేదు — ఉచిత బ్రౌజర్ మోడ్లోనే ఉన్నాం.",
    ta: "குரல் key அமைக்கப்படவில்லை — இலவச உலாவி முறையிலேயே இருக்கிறோம்.",
  },
  "empty-heard": {
    en: "Nothing was recorded — please speak, then pause, and try again.",
    hi: "कुछ रिकॉर्ड नहीं हुआ — कृपया बोलें, फिर रुकें, और कोशिश करें।",
    bn: "কিছুই রেকর্ড হয়নি — বলুন, থামুন, আবার চেষ্টা করুন।",
    mr: "काहीही रेकॉर्ड झाले नाही — कृपया बोला, थांबा, पुन्हा प्रयत्न करा.",
    te: "ఏమీ రికార్డ్ కాలేదు — మాట్లాడి, ఆగి, మళ్లీ ప్రయత్నించండి.",
    ta: "எதுவும் பதிவாகவில்லை — பேசி, நிறுத்தி, மீண்டும் முயலுங்கள்.",
  },
  "transcribe-fail": {
    en: "Couldn't understand that — please speak clearly and try again.",
    hi: "समझ नहीं आया — कृपया साफ़ बोलें और फिर कोशिश करें।",
    bn: "বোঝা যায়নি — পরিষ্কার করে বলে আবার চেষ্টা করুন।",
    mr: "समजले नाही — कृपया स्पष्ट बोला आणि पुन्हा प्रयत्न करा.",
    te: "అర్థం కాలేదు — స్పష్టంగా మాట్లాడి మళ్లీ ప్రయత్నించండి.",
    ta: "புரியவில்லை — தெளிவாகப் பேசி மீண்டும் முயலுங்கள்.",
  },
  "net-fail": {
    en: "Network trouble — please check your connection and try again.",
    hi: "नेटवर्क में दिक्कत — कृपया कनेक्शन जाँचें और फिर कोशिश करें।",
    bn: "নেটওয়ার্ক সমস্যা — সংযোগ দেখে আবার চেষ্টা করুন।",
    mr: "नेटवर्क अडचण — कृपया कनेक्शन तपासून पुन्हा प्रयत्न करा.",
    te: "నెట్వర్క్ సమస్య — కనెక్షన్ చూసి మళ్లీ ప్రయత్నించండి.",
    ta: "பிணையச் சிக்கல் — இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள்.",
  },
};

export function listenErrorText(uiLang: string | undefined, kind: ListenErrorKind): string {
  const pack = LISTEN_ERRORS[kind];
  const l = (uiLang ?? "hi").split("-")[0];
  return pack[l] ?? pack.en;
}

export interface ListenHandlers {
  /** Recognition language (profile language — what the user will SPEAK). */
  lang?: string;
  /** Message language (UI language — what the user READS). Defaults to lang. */
  uiLang?: string;
  /** Microphone deviceId. Defaults to the user's saved choice, else system. */
  deviceId?: string | null;
  /** 1.5 s silence auto-finalize so elderly aren't cut off mid-thought. */
  silenceMs?: number;
  onInterim?: (text: string) => void;
  onFinal?: (text: string, confidence: number) => void;
  onError?: (message: string, kind?: ListenErrorKind | "aborted") => void;
  /** Which engine actually handled this session (for the on-device badge). */
  onEngine?: (engine: "browser" | "wispr" | "sarvam" | "on-device") => void;
}

const MIC_DEVICE_KEY = "bhasha-mic-device";

/** The user's chosen microphone (persisted), or null = system default. */
export function selectedDeviceId(): string | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(MIC_DEVICE_KEY);
  } catch {
    return null;
  }
}

export function saveDeviceId(id: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (id) window.localStorage.setItem(MIC_DEVICE_KEY, id);
    else window.localStorage.removeItem(MIC_DEVICE_KEY);
  } catch {
    /* private mode */
  }
}

/** Usable input devices. Labels need a granted mic permission — call after
 *  any successful getUserMedia, otherwise labels come back empty. */
export async function listMicDevices(): Promise<MediaDeviceInfo[]> {
  if (typeof window === "undefined" || !navigator.mediaDevices?.enumerateDevices) return [];
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === "audioinput");
  } catch {
    return [];
  }
}

/**
 * Open the chosen (or default) microphone, surviving stale saved devices:
 * an unplugged mic raises OverconstrainedError/NotFoundError, in which case
 * the saved choice is cleared and the system default is used instead.
 */
export async function openMicStream(deviceId?: string | null): Promise<MediaStream> {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("unsupported");
  }
  const id = deviceId ?? selectedDeviceId();
  if (!id) return navigator.mediaDevices.getUserMedia(micConstraints(null));
  try {
    return await navigator.mediaDevices.getUserMedia(micConstraints(id));
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    if (name === "OverconstrainedError" || name === "NotFoundError") {
      saveDeviceId(null);
      return navigator.mediaDevices.getUserMedia(micConstraints(null));
    }
    throw e;
  }
}

/** getUserMedia constraints honouring an explicit or saved device choice. */
export function micConstraints(deviceId?: string | null): MediaStreamConstraints {
  const id = deviceId ?? selectedDeviceId();
  return id
    ? { audio: { deviceId: { exact: id }, echoCancellation: true, noiseSuppression: true } }
    : { audio: true };
}

export function startListening(h: ListenHandlers): () => void {
  const ui = h.uiLang ?? h.lang ?? "hi";
  if (typeof window === "undefined") {
    h.onError?.(listenErrorText(ui, "unsupported"), "unsupported");
    return () => {};
  }
  const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Ctor) {
    h.onError?.(listenErrorText(ui, "unsupported"), "unsupported");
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

  // Typed errors (not a single generic message): 'aborted' fires on
  // programmatic stop() — just go idle, don't scare the user.
  rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
    if (stopped) return;
    const kind = ev?.error;
    if (kind === "aborted") return;
    if (kind === "not-allowed" || kind === "service-not-allowed") {
      h.onError?.(listenErrorText(ui, "mic-denied"), "mic-denied");
    } else if (kind === "audio-capture") {
      h.onError?.(listenErrorText(ui, "mic-busy"), "mic-busy");
    } else if (kind === "network") {
      h.onError?.(listenErrorText(ui, "service-down"), "service-down");
    } else {
      // 'no-speech', 'language-not-supported', 'bad-grammar', unknown —
      // the mic heard nothing usable; say so plainly in the UI language.
      h.onError?.(listenErrorText(ui, "no-speech"), "no-speech");
    }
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
    h.onError?.(listenErrorText(ui, "mic-denied"), "mic-denied");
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
  try {
    (window as unknown as { __bhashaAudio?: HTMLAudioElement }).__bhashaAudio?.pause();
  } catch {
    /* no server audio playing */
  }
}

/**
 * Natural voice playback via Sarvam bulbul (server key required).
 * Returns true when server audio played; false → caller falls back to
 * browser speechSynthesis. The Audio element is tracked so stopSpeaking()
 * silences both engines.
 */
export async function speakNatural(text: string, lang: string = "hi"): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang }),
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { audioBase64?: string; mime?: string };
    if (!data?.audioBase64) return false;
    stopSpeaking();
    const blob = await (await fetch(`data:${data.mime ?? "audio/wav"};base64,${data.audioBase64}`)).blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    (window as unknown as { __bhashaAudio?: HTMLAudioElement }).__bhashaAudio = audio;
    await new Promise<void>((resolve) => {
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      audio.play().catch(() => resolve());
    });
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}

let serverTtsCache: boolean | null = null;

/** Is the natural server voice available? Cached per page load. */
export async function serverTtsAvailable(): Promise<boolean> {
  if (serverTtsCache !== null) return serverTtsCache;
  try {
    const res = await fetch("/api/flags");
    const flags = res.ok ? await res.json() : null;
    serverTtsCache = flags?.sarvamConfigured === true;
  } catch {
    serverTtsCache = false;
  }
  return serverTtsCache;
}

/**
 * Speak in the RESPONSE's language, not the UI's: picks a native browser
 * voice matching the text's script, and when none is installed prefers the
 * natural server voice (Sarvam bulbul) over a wrong-language robot voice.
 * Falls back to plain browser speech so it never goes silent.
 */
export async function speakSmart(text: string, lang: string, rate = 0.95): Promise<void> {
  if (typeof window === "undefined") return;
  const { detectLang } = await import("./lang-detect");
  const spoken = detectLang(text, "en");
  const base = speechLang(spoken === "en" ? "en" : spoken).split("-")[0];
  const voices =
    typeof window.speechSynthesis !== "undefined" ? window.speechSynthesis.getVoices() : [];
  const match = voices.find((v) => v.lang.toLowerCase().startsWith(base));
  if (match) {
    stopSpeaking();
    speak(text, spoken, rate);
    return;
  }
  if (await serverTtsAvailable()) {
    const ok = await speakNatural(text, spoken);
    if (ok) return;
  }
  stopSpeaking();
  speak(text, spoken, rate);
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
  const ui = h.uiLang ?? h.lang ?? "hi";
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    h.onError?.(listenErrorText(ui, "unsupported"), "unsupported");
    return () => {};
  }
  let stopped = false;
  let stream: MediaStream | null = null;
  let rec: MediaRecorder | null = null;
  let analyser: AnalyserNode | null = null;
  let raf = 0;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let heard = false;
  const chunks: BlobPart[] = [];
  const silenceMs = h.silenceMs ?? 1500;
  // Give up after this long with zero speech (tap-and-walk-away safety).
  const GIVE_UP_MS = 12000;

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
      h.onError?.(listenErrorText(ui, "empty-heard"), "empty-heard");
      return;
    }
    const raw = new Blob(chunks, { type: rec?.mimeType || "audio/webm" });
    // Anvaya parity: re-encode to 16 kHz mono WAV in-browser so Sarvam
    // receives identical bytes on every machine (no opus-container variance).
    let blob = raw;
    try {
      const { blobToPcm16k } = await import("./whisper-local");
      const pcm = await blobToPcm16k(raw);
      if (pcm.length > 0) {
        const { encodeWav16k } = await import("./wav");
        blob = encodeWav16k(pcm);
      }
    } catch {
      /* fall back to the raw container */
    }
    const form = new FormData();
    form.append("audio", blob, "speech.wav");
    // Dropdown contract, all six languages: Sarvam gets bn-IN/mr-IN/te-IN/
    // ta-IN exactly as selected — never collapsed to Hindi.
    form.append("lang", speechLang(h.lang ?? "hi"));
    try {
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.transcript) {
        h.onError?.(
          listenErrorText(ui, res.status === 503 ? "key-not-set" : "transcribe-fail"),
          res.status === 503 ? "key-not-set" : "transcribe-fail"
        );
        return;
      }
      h.onFinal?.(String(data.transcript), typeof data.confidence === "number" ? data.confidence : 0.85);
    } catch {
      h.onError?.(listenErrorText(ui, "net-fail"), "net-fail");
    }
  };

  const armSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => void finish(), silenceMs);
  };

  openMicStream(h.deviceId ?? undefined)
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
        // No analyser: can't VAD, so record a bounded clip instead of
        // cutting off after 1.5 s of assumed silence.
        setTimeout(() => void finish(), GIVE_UP_MS);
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
        // Only the countdown starts AFTER first speech: tapping the mic and
        // thinking for a moment must not kill the session with an empty clip.
        if (energy / buf.length > 0.002) {
          heard = true;
          armSilence();
        }
        raf = requestAnimationFrame(tick);
      };
      // Give-up timer: silence from the very first second ends the session
      // as "nothing recorded" instead of hanging forever.
      setTimeout(() => {
        if (!heard) void finish();
      }, GIVE_UP_MS);
      tick();
    })
    .catch(() => {
      h.onError?.(listenErrorText(ui, "mic-denied"), "mic-denied");
    });

  return () => {
    if (!stopped) void finish();
    stopped = true;
  };
}

export interface VoiceDiag {
  key: "secure" | "recognizer" | "microphone" | "service";
  pass: boolean;
  detail: ListenErrorKind | "ok";
}

/**
 * 10-second self-diagnosis for "mic not working" loops. Each step is
 * independent and fail-safe (jsdom/old browsers just report failures).
 * The service probe runs a real 4 s recognition: silence is FINE here —
 * we only care whether the service answers or errors, and with what kind.
 */
export function diagnoseVoice(lang = "hi"): Promise<VoiceDiag[]> {
  const out: VoiceDiag[] = [];
  if (typeof window === "undefined") {
    return Promise.resolve([
      { key: "secure", pass: false, detail: "unsupported" },
      { key: "recognizer", pass: false, detail: "unsupported" },
      { key: "microphone", pass: false, detail: "unsupported" },
      { key: "service", pass: false, detail: "unsupported" },
    ]);
  }
  out.push({
    key: "secure",
    pass: window.isSecureContext !== false,
    detail: window.isSecureContext !== false ? "ok" : "unsupported",
  });
  const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Ctor) {
    out.push(
      { key: "recognizer", pass: false, detail: "unsupported" },
      { key: "microphone", pass: false, detail: "unsupported" },
      { key: "service", pass: false, detail: "unsupported" }
    );
    return Promise.resolve(out);
  }
  out.push({ key: "recognizer", pass: true, detail: "ok" });

  const micP: Promise<VoiceDiag> =
    !navigator.mediaDevices?.getUserMedia
      ? Promise.resolve({ key: "microphone", pass: false, detail: "unsupported" })
      : navigator.mediaDevices
          .getUserMedia(micConstraints())
          .then((s) => {
            s.getTracks().forEach((t) => t.stop());
            return { key: "microphone", pass: true, detail: "ok" } as VoiceDiag;
          })
          .catch(() => ({ key: "microphone", pass: false, detail: "mic-denied" }) as VoiceDiag);

  // Service probe: short recognition that we stop ourselves. Any final
  // transcript OR clean end = service alive. onerror kind = the diagnosis.
  const svcP = new Promise<VoiceDiag>((resolve) => {
    let done = false;
    const finish = (d: VoiceDiag) => {
      if (!done) {
        done = true;
        resolve(d);
      }
    };
    try {
      const rec = new Ctor();
      rec.lang = speechLang(lang);
      rec.continuous = false;
      rec.interimResults = false;
      const timer = setTimeout(() => {
        try {
          rec.stop();
        } catch {
          /* noop */
        }
        // Clean stop with no error = service answered (silence is fine).
        setTimeout(() => finish({ key: "service", pass: true, detail: "ok" }), 600);
      }, 4000);
      rec.onresult = () => {
        clearTimeout(timer);
        try {
          rec.stop();
        } catch {
          /* noop */
        }
        finish({ key: "service", pass: true, detail: "ok" });
      };
      rec.onerror = (ev: SpeechRecognitionErrorEvent) => {
        clearTimeout(timer);
        const kind = ev?.error;
        if (kind === "aborted" || kind === "no-speech") {
          // Service responded (it heard silence) — that IS reachable.
          finish({ key: "service", pass: true, detail: "ok" });
        } else if (kind === "not-allowed" || kind === "service-not-allowed") {
          finish({ key: "service", pass: false, detail: "mic-denied" });
        } else if (kind === "audio-capture") {
          finish({ key: "service", pass: false, detail: "mic-busy" });
        } else {
          finish({ key: "service", pass: false, detail: "service-down" });
        }
      };
      rec.onend = () => {
        clearTimeout(timer);
        finish({ key: "service", pass: true, detail: "ok" });
      };
      rec.start();
    } catch {
      finish({ key: "service", pass: false, detail: "mic-denied" });
    }
  });

  return Promise.all([micP, svcP]).then(([mic, svc]) => [...out, mic, svc]);
}

/**
 * On-device listening (Nirman "local Whisper" pattern, in-browser).
 * Same contract as the other engines: MediaRecorder capture with the same
 * 1.5 s energy-VAD silence rule, then local transcription — no Google, no
 * keys, works offline after the one-time model download.
 */
export function startListeningLocal(h: ListenHandlers): () => void {
  const ui = h.uiLang ?? h.lang ?? "hi";
  const lang = h.lang ?? "hi";
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    h.onError?.(listenErrorText(ui, "unsupported"), "unsupported");
    return () => {};
  }
  let stopped = false;
  let stream: MediaStream | null = null;
  let rec: MediaRecorder | null = null;
  let analyser: AnalyserNode | null = null;
  let raf = 0;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let heard = false;
  const chunks: BlobPart[] = [];
  const silenceMs = h.silenceMs ?? 1500;
  // Give up after this long with zero speech (tap-and-walk-away safety).
  const GIVE_UP_MS = 12000;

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
      h.onError?.(listenErrorText(ui, "empty-heard"), "empty-heard");
      return;
    }
    h.onInterim?.("…");
    try {
      const { blobToPcm16k, transcribePcm } = await import("./whisper-local");
      const blob = new Blob(chunks, { type: rec?.mimeType || "audio/webm" });
      const pcm = await blobToPcm16k(blob);
      if (pcm.length === 0) {
        h.onError?.(listenErrorText(ui, "empty-heard"), "empty-heard");
        return;
      }
      const { text } = await transcribePcm(pcm, lang);
      h.onFinal?.(text, 0.8);
    } catch {
      h.onError?.(listenErrorText(ui, "transcribe-fail"), "transcribe-fail");
    }
  };

  const armSilence = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => void finish(), silenceMs);
  };

  openMicStream(h.deviceId ?? undefined)
    .then((s) => {
      if (stopped) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      const mime = ["audio/webm", "audio/mp4"].find(
        (m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)
      );
      rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunks.push(e.data);
          h.onInterim?.("…");
        }
      };
      rec.start(250);
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) {
        // No analyser: can't VAD, so record a bounded clip instead of
        // cutting off after 1.5 s of assumed silence.
        setTimeout(() => void finish(), GIVE_UP_MS);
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
        // Only the countdown starts AFTER first speech: tapping the mic and
        // thinking for a moment must not kill the session with an empty clip.
        if (energy / buf.length > 0.002) {
          heard = true;
          armSilence();
        }
        raf = requestAnimationFrame(tick);
      };
      // Give-up timer: silence from the very first second ends the session
      // as "nothing recorded" instead of hanging forever.
      setTimeout(() => {
        if (!heard) void finish();
      }, GIVE_UP_MS);
      tick();
    })
    .catch(() => {
      h.onError?.(listenErrorText(ui, "mic-denied"), "mic-denied");
    });

  return () => {
    if (!stopped) void finish();
    stopped = true;
  };
}
/**
 * Anvaya-style capture: raw PCM via ScriptProcessor, VAD-gated, encoded to
 * 16 kHz mono WAV in-browser. Sarvam receives exactly what Anvaya sends it
 * (turn.wav, audio/wav) — no MediaRecorder codec lottery across machines.
 */
export function startListeningWav(
  h: Pick<ListenHandlers, "uiLang" | "deviceId">,
  onBlob: (wav: Blob, ms: number) => void,
  onError: (kind: ListenErrorKind) => void
): () => void {
  // Messages are built by the caller from the kind; this helper stays silent.
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    onError("unsupported");
    return () => {};
  }
  let stopped = false;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let raf = 0;
  const chunks: Float32Array[] = [];
  const analyserBuf = new Float32Array(2048);
  let heard = false;
  let startedAt = 0;
  const SILENCE_MS = 1500;
  const GIVE_UP_MS = 12000;

  const cleanup = () => {
    if (timer) clearTimeout(timer);
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close().catch(() => {});
  };
  const finish = async () => {
    if (stopped) return;
    stopped = true;
    const rate = ctx?.sampleRate ?? 48000;
    cleanup();
    if (chunks.length === 0 || !heard) {
      onError("empty-heard");
      return;
    }
    try {
      const { monoFramesToWav16k } = await import("./wav");
      onBlob(monoFramesToWav16k(chunks, rate), Date.now() - startedAt);
    } catch {
      onError("transcribe-fail");
    }
  };

  openMicStream(h.deviceId ?? undefined)
    .then(async (s) => {
      if (stopped) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      startedAt = Date.now();
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        // No WebAudio: bounded plain recording instead of an early cutoff.
        setTimeout(() => finish(), GIVE_UP_MS);
        return;
      }
      ctx = new Ctor();
      const src = ctx.createMediaStreamSource(s);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);
      // ScriptProcessor is deprecated but universal (Anvaya ships it in
      // production); 4096-sample mono frames match their pipeline.
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      src.connect(proc);
      proc.connect(ctx.destination);
      proc.onaudioprocess = (e) => {
        if (stopped) return;
        chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
        // Never play the mic back out (feedback/echo guard).
        e.outputBuffer.getChannelData(0).fill(0);
      };
      const floor = 0.008;
      const tick = () => {
        if (stopped) return;
        analyser.getFloatTimeDomainData(analyserBuf);
        let sum = 0;
        for (let i = 0; i < analyserBuf.length; i++) sum += analyserBuf[i] * analyserBuf[i];
        const rms = Math.sqrt(sum / analyserBuf.length);
        // Speech opens the segment; 1.5 s of quiet after speech ends it.
        // Silence before the first word never ends anything.
        if (rms > Math.max(floor * 3, 0.015)) {
          heard = true;
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => finish(), SILENCE_MS);
        }
        raf = requestAnimationFrame(tick);
      };
      // Give up on pure silence instead of hanging forever.
      setTimeout(() => {
        if (!heard) finish();
      }, GIVE_UP_MS);
      tick();
    })
    .catch(() => onError("mic-denied"));

  return () => {
    if (!stopped) finish();
    stopped = true;
  };
}

/**
 * Live mic level meter (0..1) while the browser recognizer runs.
 * Lets the user SEE audio arriving — a flat line means the wrong input
 * device or a dead mic, which is the #1 cause of repeated "can't hear"
 * errors. Runs getUserMedia in parallel; the recognizer is untouched.
 */
export function monitorMicLevel(
  onLevel: (level: number) => void,
  onFail?: () => void,
  deviceId?: string | null
): () => void {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    onFail?.();
    return () => {};
  }
  let stopped = false;
  let raf = 0;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  openMicStream(deviceId)
    .then((s) => {
      if (stopped) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream = s;
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        onFail?.();
        return;
      }
      ctx = new Ctor();
      const src = ctx.createMediaStreamSource(s);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (stopped) {
          void ctx?.close().catch(() => {});
          return;
        }
        analyser.getByteTimeDomainData(buf);
        let energy = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          energy += v * v;
        }
        onLevel(Math.min(1, Math.sqrt(energy / buf.length) * 4));
        raf = requestAnimationFrame(tick);
      };
      tick();
    })
    .catch(() => onFail?.());
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close().catch(() => {});
  };
}
