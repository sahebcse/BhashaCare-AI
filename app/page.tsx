"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { MicButton } from "@/components/voice/MicButton";
import { MicPicker } from "@/components/voice/MicPicker";
import { ListenButton } from "@/components/voice/ListenButton";
import { TranscriptView } from "@/components/voice/TranscriptView";
import { ConfirmBar } from "@/components/voice/ConfirmBar";
import { SymptomCard } from "@/components/case/SymptomCard";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";
import {
  startListeningAuto as startListening,
  stopSpeaking,
  speak,
  speakSmart,
  diagnoseVoice,
  listenErrorText,
  listMicDevices,
  saveDeviceId,
  selectedDeviceId,
  type ListenHandlers,
  type VoiceDiag,
} from "@/lib/voice";
import { preloadWhisperModel, onWhisperProgress } from "@/lib/whisper-local";
import { followUpText } from "@/lib/i18n";
import { detectLang, type DetectedLang } from "@/lib/lang-detect";
import type { ParseResult } from "@/lib/parse-hinglish";
import { toast } from "@/lib/toast";

type Phase = "idle" | "listening" | "parsing" | "reviewing" | "saving" | "queued";

const LAST_CASE_KEY = "bhasha-last-case";

/** Refresh the mic list (labels appear once permission is granted). */
async function refreshMics(setter: (m: MediaDeviceInfo[]) => void) {
  try {
    setter(await listMicDevices());
  } catch {
    setter([]);
  }
}

/** "meri dawai sunao" → jump to the last prescription (voice shortcut). */
const LISTEN_RX_RE =
  /(dawai|dava|medicine|prescription|nuskha|marundhu|mandhu|oushadh).*(suna|sunao|listen|play|speak|bolo)|suna.*(dawai|dava)/i;

/**
 * Homepage — Sugam-style hero + 4 benefit boxes, then the voice flow.
 * Mock sign-in lives ONLY on /login (plan.md §4/§6).
 */
export default function Home() {
  const { user, ready } = useMockUser();
  const { tr, lang } = useI18n();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("idle");
  const [interim, setInterim] = useState("");
  const [finalText, setFinalText] = useState("");
  const [parse, setParse] = useState<ParseResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [caseId, setCaseId] = useState<string | null>(null);
  const [diag, setDiag] = useState<VoiceDiag[] | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);
  const [micList, setMicList] = useState<MediaDeviceInfo[]>([]);
  const [micId, setMicId] = useState<string | null>(null);
  const [followUpSpoken, setFollowUpSpoken] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  // Saved mic choice + device list (labels need a granted permission).
  useEffect(() => {
    setMicId(selectedDeviceId());
    void refreshMics(setMicList);
  }, []);
  const [engine, setEngine] = useState<string | null>(null);
  const [parseProvider, setParseProvider] = useState<string | null>(null);
  const [prePct, setPrePct] = useState<number | null>(null);
  const [preDone, setPreDone] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const consultRef = useRef<HTMLDivElement>(null);
  const progOffRef = useRef<(() => void) | null>(null);

  const needLogin = (dest?: string) => {
    router.push(`/login?next=${encodeURIComponent(dest ?? "/")}`);
  };

  const scrollToConsult = (autostart: boolean) => {
    consultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (autostart) setTimeout(startMic, 450);
  };

  const runParse = async (transcript: string) => {
    setPhase("parsing");
    setError(null);
    try {
      // Voice shortcut first: "meri dawai sunao" skips triage, plays last Rx.
      if (LISTEN_RX_RE.test(transcript)) {
        let last: string | null = null;
        try {
          last = window.localStorage.getItem(LAST_CASE_KEY);
        } catch {
          /* ignore */
        }
        if (last) {
          router.push(`/case/${last}`);
          return;
        }
        setPhase("idle");
        setError(tr("home.noRx"));
        speak(tr("home.noRx"), lang);
        return;
      }
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript, lang }),
      });
      if (!res.ok) throw new Error("parse failed");
      const data: ParseResult & { provider?: string } = await res.json();
      setParseProvider(data.provider ?? "local");
      setParse(data);
      setPhase("reviewing");
      // The clinical question speaks the PATIENT's language (detected from
      // what they actually said), not the UI language.
      const spoken = detectLang(transcript, lang as DetectedLang);
      const question = followUpText(data.followUpKey, spoken, data.followUpQ);
      setFollowUpSpoken(question);
      void speakSmart(question, spoken);
    } catch {
      setError(tr("home.parseFail"));
      setPhase("idle");
    }
  };

  const handleFinal: ListenHandlers["onFinal"] = (text, confidence) => {
    progOffRef.current?.();
    setInterim("");
    setFinalText(text);
    // Confidence gate (plan.md §3): never guess on weak audio.
    if (confidence > 0 && confidence < 0.7) {
      setPhase("idle");
      setError(tr("home.lowConf"));
      speak(tr("home.lowConf"), lang);
      return;
    }
    void runParse(text);
  };

  const startMic = () => {
    if (!user) {
      needLogin("/");
      return;
    }
    // Meet-style chooser: several inputs + no saved pick → ask which
    // microphone to use before listening (device choice persists).
    // Recognition language = the UI dropdown, always. (Profile language
    // previously leaked in and Sarvam transliterated English speech
    // into Devanagari.) The dropdown is the user's explicit contract.
    if (!selectedDeviceId()) {
      void listMicDevices().then((devs) => {
        if (devs.length > 1) setPickerOpen(true);
        else beginListening();
      });
      return;
    }
    beginListening();
  };

  const beginListening = () => {
    // Guard: never run two recognizers — the second start() throws and the
    // first dies with 'aborted', which used to surface as a mystery error.
    // Recognition language = the UI dropdown, always. The profile language
    // never leaks in here: with English selected, English goes to STT —
    // never transliterated Hindi.
    stopRef.current?.();
    stopSpeaking();
    setError(null);
    setParse(null);
    setPrePct(null);
    setFollowUpSpoken(null);
    setFinalText("");
    setInterim("");
    setPhase("listening");
    stopRef.current = startListening({
      lang,
      uiLang: lang,
      onInterim: setInterim,
      onFinal: handleFinal,
      onEngine: (e) => {
        setEngine(e);
        if (e === "on-device") {
          progOffRef.current?.();
          progOffRef.current = onWhisperProgress((p) => setPrePct(p));
        }
      },
      onError: (msg) => {
        progOffRef.current?.();
        setPhase("idle");
        setError(msg);
      },
    });
  };

  const reset = () => {
    stopRef.current?.();
    stopSpeaking();
    setPhase("idle");
    setInterim("");
    setFinalText("");
    setParse(null);
    setFollowUpSpoken(null);
    setError(null);
    setTyped("");
  };

  const confirmCase = async () => {
    stopRef.current?.();
    stopSpeaking();
    if (!parse) return;
    setPhase("saving");
    try {
      // Stored language = the dropdown contract the transcript was made in.
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          patientId: user?.id ?? "u-meena",
          lang,
          transcript: finalText,
          symptoms: parse.symptoms,
          severity: parse.severity,
          durationDays: parse.durationDays ?? undefined,
          followUpQ: parse.followUpQ,
        }),
      });
      if (!res.ok) throw new Error("save failed");
      const data = await res.json();
      setCaseId(data.id);
      try {
        window.localStorage.setItem(LAST_CASE_KEY, data.id);
      } catch {
        /* ignore */
      }
      setPhase("queued");
      toast(tr("home.savedToast"));
      speak(tr("home.queuedTitle"), lang);
    } catch {
      setError(tr("home.saveFail"));
      setPhase("reviewing");
    }
  };

  const openMyPrescription = () => {
    if (!user) {
      needLogin("/");
      return;
    }
    try {
      const last = window.localStorage.getItem(LAST_CASE_KEY);
      if (last) {
        router.push(`/case/${last}`);
        return;
      }
    } catch {
      /* ignore */
    }
    scrollToConsult(true);
  };

  const boxes = [
    {
      key: "speak",
      icon: "🎤",
      bg: "bg-pink-100 hover:bg-pink-200",
      shadow: "hover:shadow-pink-300",
      title: tr("box.speakTitle"),
      desc: tr("box.speakDesc"),
    },
    {
      key: "listen",
      icon: "🔊",
      bg: "bg-green-100 hover:bg-green-200",
      shadow: "hover:shadow-green-300",
      title: tr("box.listenTitle"),
      desc: tr("box.listenDesc"),
    },
    {
      key: "doctors",
      icon: "🩺",
      bg: "bg-blue-100 hover:bg-blue-200",
      shadow: "hover:shadow-blue-300",
      title: tr("box.doctorsTitle"),
      desc: tr("box.doctorsDesc"),
    },
    {
      key: "login",
      icon: "👥",
      bg: "bg-orange-100 hover:bg-orange-200",
      shadow: "hover:shadow-orange-300",
      title: tr("box.loginTitle"),
      desc: tr("box.loginDesc"),
    },
  ];

  const handleBox = (key: string) => {
    if (key === "speak") {
      if (user) scrollToConsult(true);
      else needLogin("/");
    } else if (key === "listen") {
      openMyPrescription();
    } else if (key === "doctors") {
      // Role rule: the queue belongs to doctors/helpers. Patients get a
      // spoken-loud explanation instead of a denial page.
      if (!user) {
        needLogin("/doctor");
      } else if (user.role === "PATIENT") {
        toast(tr("gate.msg"));
      } else {
        router.push("/doctor");
      }
    } else {
      router.push("/login");
    }
  };

  if (!ready) return <p className="text-slate-600">{tr("common.loading")}</p>;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-2xl bg-gradient-to-r from-teal-800 to-teal-600 p-6 text-white sm:p-8" lang={lang}>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{tr("home.heroTitle")}</h1>
        <p className="mt-2 text-teal-50">{tr("home.heroSub")}</p>
        {!user && (
          <Link
            href="/login"
            className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-orange-500 px-5 py-3 font-semibold text-white hover:bg-orange-600"
          >
            {tr("nav.login")}
          </Link>
        )}
      </section>

      <div className="my-2">
        <h2 className="w-full text-center text-xl font-bold text-slate-900 sm:text-2xl">
          {tr("home.whatToday")}
        </h2>
        <div className="my-4 grid gap-4 sm:grid-cols-2">
          {boxes.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => handleBox(b.key)}
              className={`flex items-center justify-between rounded-2xl px-4 py-4 text-left shadow-sm transition hover:shadow-lg ${b.bg} ${b.shadow}`}
            >
              <span className="ml-2 flex flex-col items-start">
                <span className="text-lg font-bold text-slate-900 sm:text-xl">{b.title}</span>
                <span className="mt-1 text-sm font-semibold text-slate-700">{b.desc}</span>
              </span>
              <span aria-hidden className="shrink-0 text-6xl">
                {b.icon}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div ref={consultRef} className="scroll-mt-24" id="consult">
        {phase === "queued" ? (
          <Card>
            <p className="text-xl font-bold text-teal-900" lang={lang}>
              ✓ {tr("home.queuedTitle")}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Case {caseId} · {tr("home.queued")}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={reset}>{tr("home.newCase")}</Button>
              {caseId && (
                <Button variant="secondary" onClick={() => router.push(`/case/${caseId}`)}>
                  {tr("box.listenTitle")}
                </Button>
              )}
            </div>
            {caseId && (
              <div className="mt-3">
                <ListenButton text={`${tr("home.queuedTitle")} ${caseId}`} lang={lang} />
              </div>
            )}
          </Card>
        ) : (
          <>
            <div className="flex justify-center py-2">
              <MicButton
                listening={phase === "listening"}
                onTap={startMic}
                disabled={phase === "parsing" || phase === "saving"}
                labelSpeak={tr("home.micHint")}
                labelListening={tr("home.listening")}
                unsupportedNote={tr("home.typeFallback")}
              />
            </div>
            <MicPicker
              open={pickerOpen}
              onPick={() => {
                setPickerOpen(false);
                setMicId(selectedDeviceId());
                void refreshMics(setMicList);
                beginListening();
              }}
              onClose={() => setPickerOpen(false)}
            />

            <TranscriptView interim={interim} finalText={finalText} />

            {phase === "parsing" && (
              <p className="animate-pulse text-center text-teal-800" lang={lang}>
                {tr("home.parsing")}
              </p>
            )}

            {error && (
              <p className="rounded-xl bg-amber-50 p-3 text-center text-amber-900" lang={lang}>
                {error}
              </p>
            )}

            {parse && (phase === "reviewing" || phase === "saving") && (
              <>
                <div className="flex flex-wrap gap-2">
                  {engine && (
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                      🎙️{" "}
                      {engine === "on-device"
                        ? tr("home.ondevice")
                        : engine === "sarvam"
                          ? "Sarvam AI"
                          : engine === "wispr"
                            ? "Wispr Flow"
                            : tr("home.browserVoice")}
                    </span>
                  )}
                  {parseProvider && (
                    <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                      🧠 {parseProvider === "llm" ? tr("home.aiParse") : tr("home.localParse")}
                    </span>
                  )}
                </div>
                <SymptomCard
                  symptoms={parse.symptoms}
                  severity={parse.severity}
                  durationDays={parse.durationDays}
                  followUpQ={followUpSpoken ?? followUpText(parse.followUpKey, lang, parse.followUpQ)}
                />
                <ConfirmBar
                  active={phase === "reviewing"}
                  onYes={confirmCase}
                  onNo={reset}
                />
                {phase === "saving" && (
                  <p className="animate-pulse text-center text-teal-800">{tr("home.saving")}</p>
                )}
              </>
            )}

              {phase === "listening" && (
                <p className="text-center text-sm text-slate-500" lang={lang}>
                  {engine === "on-device"
                    ? prePct !== null && prePct < 100
                      ? `${tr("diag.preloading")} ${prePct}%`
                      : `📴 ${tr("home.ondevice")} · ${tr("home.parsing")}`
                    : engine === "sarvam"
                      ? `🎙️ Sarvam AI · ${tr("home.listening")}`
                      : engine === "wispr"
                        ? `🎙️ Wispr Flow · ${tr("home.listening")}`
                        : engine === "browser"
                          ? `🎙️ ${tr("home.browserVoice")} · ${tr("home.listening")}`
                          : tr("home.listening")}
                </p>
              )}
              {phase !== "listening" && engine !== null && (
                <p className="text-center text-xs text-slate-500" lang={lang}>
                  {engine === "on-device"
                    ? `📴 ${tr("home.ondevice")}`
                    : engine === "sarvam"
                      ? "🎙️ Sarvam AI"
                      : engine === "wispr"
                        ? "🎙️ Wispr Flow"
                        : `🎙️ ${tr("home.browserVoice")}`}
                </p>
              )}

            {/* Tap fallback — always present, never required (plan.md §5) */}
            <Card>
              <label htmlFor="typed" className="text-sm font-semibold text-slate-700">
                {tr("home.typeFallback")}
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="typed"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={tr("home.typePh")}
                  className="min-h-[48px] flex-1 rounded-xl border border-slate-200 px-3"
                />
                <Button
                  disabled={!typed.trim()}
                  onClick={() => {
                    if (!user) {
                      needLogin("/");
                      return;
                    }
                    setFinalText(typed.trim());
                    void runParse(typed.trim());
                  }}
                >
                  {tr("home.go")}
                </Button>
              </div>
            </Card>

            {/* Mic self-diagnosis: pinpoints blocked mic vs dead service */}
            <details className="rounded-2xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer text-sm font-bold text-teal-800">
                🔧 {tr("diag.title")}
              </summary>
              <div className="mt-2 flex flex-col gap-2">
                <Button
                  variant="secondary"
                  disabled={diagBusy}
                  onClick={() => {
                    setDiagBusy(true);
                    setDiag(null);
                    void diagnoseVoice(user?.lang ?? lang).then((d) => {
                      setDiag(d);
                      setDiagBusy(false);
                    });
                  }}
                >
                  {diagBusy ? tr("diag.checking") : tr("diag.run")}
                </Button>
                {diag && (
                  <ul className="flex flex-col gap-1 text-sm" aria-live="polite">
                    {diag.map((d) => (
                      <li key={d.key} className={d.pass ? "text-teal-800" : "text-red-800"}>
                        <span aria-hidden>{d.pass ? "✓ " : "✗ "}</span>
                        <span className="font-semibold">{tr(`diag.${d.key}`)}</span>
                        {!d.pass && d.detail !== "ok" && (
                          <span> — {listenErrorText(lang, d.detail)}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {diag?.some((d) => d.key === "service" && !d.pass && d.detail === "service-down") && (
                  <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900" lang={lang}>
                    {tr("diag.hintBlocker")}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    disabled={prePct !== null && !preDone}
                    onClick={() => {
                      setPrePct(0);
                      setPreDone(false);
                      const off = onWhisperProgress((p) => setPrePct(p));
                      void preloadWhisperModel().then((ok) => {
                        off();
                        setPreDone(ok);
                        if (!ok) setPrePct(null);
                      });
                    }}
                  >
                    {preDone
                      ? tr("diag.preloaded")
                      : prePct !== null
                        ? `${tr("diag.preloading")} ${prePct}%`
                        : tr("diag.preload")}
                  </Button>
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="mic-device" className="text-sm font-bold text-slate-700">
                    🎙️ {tr("diag.micDevice")}
                  </label>
                  <div className="flex gap-2">
                    <select
                      id="mic-device"
                      value={micId ?? ""}
                      onChange={(e) => {
                        const v = e.target.value || null;
                        saveDeviceId(v);
                        setMicId(v);
                        void refreshMics(setMicList);
                      }}
                      className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    >
                      <option value="">{tr("diag.micDefault")}</option>
                      {micList.map((m, i) => (
                        <option key={m.deviceId || i} value={m.deviceId}>
                          {m.label || `${tr("diag.micDevice")} ${i + 1}`}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="secondary"
                      onClick={() => void refreshMics(setMicList)}
                    >
                      {tr("common.refresh")}
                    </Button>
                  </div>
                  <p className="text-xs text-slate-500">{tr("diag.micChrome")}</p>
                </div>
              </div>
            </details>
          </>
        )}
      </div>
    </div>
  );
}
