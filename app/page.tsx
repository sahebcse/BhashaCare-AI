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
import { homeCardsFor, type HomeCardKey } from "@/lib/mock-users";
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
  detectConfirm,
  type ListenHandlers,
  type VoiceDiag,
} from "@/lib/voice";
import { preloadWhisperModel, onWhisperProgress } from "@/lib/whisper-local";
import { followUpText, symptomLabel, type FollowUpKey } from "@/lib/i18n";
import { detectLang, type DetectedLang } from "@/lib/lang-detect";
import {
  parseHinglish,
  nextFollowUp,
  yesBoost,
  type ParseResult,
} from "@/lib/parse-hinglish";
import { toast } from "@/lib/toast";

type Phase = "idle" | "listening" | "parsing" | "answering" | "reviewing" | "confirmed" | "saving" | "queued";

interface ChatTurn {
  role: "patient" | "assistant";
  text: string;
}

/** Multi-turn intake: first utterance + up to 2 follow-up answers. */
const MAX_PATIENT_TURNS = 3;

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
  // Chat intake: every patient utterance + every assistant question, in order.
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  // Follow-up keys already asked (never repeat a question).
  const [askedKeys, setAskedKeys] = useState<FollowUpKey[]>([]);
  // Last question actually asked (saved on the case for the doctor).
  const [lastAskedQ, setLastAskedQ] = useState<string | null>(null);
  // Past-report attachments for this case (PDF/photos, uploaded on confirm).
  const [attachments, setAttachments] = useState<
    { name: string; mime: string; size: number; data: string }[]
  >([]);
  const attachRef = useRef<HTMLInputElement>(null);
  // Confirmed symptom keywords (e.g. boosted "cough khansi" from a bare
  // "yes"): persisted across rounds so later re-parses keep them. Spoken
  // words stay verbatim in `turns`; this is interpretation, not dictation.
  const [boosts, setBoosts] = useState<string[]>([]);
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
      const fresh = turns.length === 0;
      // Voice shortcut first: "meri dawai sunao" skips triage, plays last Rx.
      // Only on a fresh turn — never hijack a follow-up answer.
      if (fresh && LISTEN_RX_RE.test(transcript)) {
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
      // Chat merge: every patient utterance joins one combined transcript so
      // symptoms / duration accumulate across follow-up answers (2-3 rounds).
      const patientTexts = [
        ...turns.filter((t) => t.role === "patient").map((t) => t.text),
        transcript,
      ];
      let combined = [...patientTexts, ...boosts].join(". ");
      if (!fresh) {
        // Bare "haan/yes" names no symptom — but aimed at ask-cough /
        // ask-fever it MEANS that symptom. Boost it in so the parser
        // (local or LLM) learns it deterministically; bare "no" adds
        // nothing. The boost is PERSISTED (boosts state) so it survives
        // every later re-parse of the conversation.
        const answerOnly = parseHinglish(transcript);
        const lastKey = askedKeys.length > 0 ? askedKeys[askedKeys.length - 1] : null;
        const boost = yesBoost(lastKey, answerOnly.symptoms.length > 0, detectConfirm(transcript));
        if (boost) {
          combined += ` ${boost}`;
          setBoosts([...boosts, boost]);
        }
      }
      const res = await fetch("/api/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: combined, lang }),
      });
      if (!res.ok) throw new Error("parse failed");
      const data: ParseResult & { provider?: string } = await res.json();
      setParseProvider(data.provider ?? "local");
      setParse(data);
      // The clinical question speaks the PATIENT's language (detected from
      // what they actually said), not the UI language.
      const spoken = detectLang(combined, lang as DetectedLang);
      const patientTurns = patientTexts.length;
      // Urgent cases: ask at most one follow-up, then straight to review.
      const nextKey =
        data.severity === "HIGH" && !fresh
          ? null
          : nextFollowUp(
              data.symptoms.map((s) => s.key),
              data.severity,
              askedKeys
            );
      if (nextKey && patientTurns < MAX_PATIENT_TURNS) {
        // Conversation continues: show + speak the next question, keep the
        // mic/typed box live for the answer (chat-style, up to 2 rounds).
        const question = followUpText(nextKey, spoken, data.followUpQ);
        setTurns([...turns, { role: "patient", text: transcript }, { role: "assistant", text: question }]);
        setAskedKeys([...askedKeys, nextKey]);
        setLastAskedQ(question);
        setFollowUpSpoken(question);
        setPhase("answering");
        void speakSmart(question, spoken);
      } else {
        // Rounds exhausted (or nothing left to ask): review + confirm.
        const closing = lastAskedQ ?? followUpText(data.followUpKey, spoken, data.followUpQ);
        setTurns([...turns, { role: "patient", text: transcript }]);
        setFollowUpSpoken(closing);
        setPhase("reviewing");
      }
    } catch {
      setError(tr("home.parseFail"));
      setPhase(turns.length === 0 ? "idle" : "answering");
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
    // Follow-up answers keep the chat + merged parse; only a fresh intake
    // (no turns yet) clears them.
    const fresh = turns.length === 0;
    if (fresh) {
      setParse(null);
      setFollowUpSpoken(null);
      setFinalText("");
    }
    setPrePct(null);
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
    setTurns([]);
    setAskedKeys([]);
    setLastAskedQ(null);
    setBoosts([]);
    setAttachments([]);
    setError(null);
    setTyped("");
  };

  /** Jump from follow-up answers straight to review+confirm. */
  const finishAnswering = () => {
    stopRef.current?.();
    stopSpeaking();
    if (!parse) return;
    setFollowUpSpoken(lastAskedQ ?? followUpSpoken);
    setPhase("reviewing");
  };

  /** Attach past-report files to the new case (upload = consent). */
  const pickAttachments = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const okTypes = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
    for (const f of Array.from(files)) {
      if (!okTypes.includes(f.type) || f.size > 5 * 1024 * 1024 || f.size === 0) {
        setError(`${f.name}: ${tr("rec.tooBig")}`);
        continue;
      }
      try {
        const text: string = await new Promise((resolve, reject) => {
          const fr = new FileReader();
          fr.onload = () => resolve(String(fr.result ?? ""));
          fr.onerror = () => reject(new Error("read failed"));
          fr.readAsDataURL(f);
        });
        const b64 = text.split(",", 2)[1] ?? "";
        if (!b64) continue;
        setAttachments((prev) => [...prev, { name: f.name.slice(0, 120), mime: f.type, size: f.size, data: b64 }]);
      } catch {
        setError(`${f.name}: ${tr("rec.uploadFail")}`);
      }
    }
    if (attachRef.current) attachRef.current.value = "";
  };

  /** "Yes, correct" only acknowledges the parse — the case is created
   *  solely by the Submit button below (with reports attached). */
  const acknowledge = () => {
    stopRef.current?.();
    stopSpeaking();
    if (!parse) return;
    setPhase("confirmed");
  };

  const confirmCase = async () => {
    stopRef.current?.();
    stopSpeaking();
    if (!parse) return;
    setPhase("saving");
    try {
      // Stored language = the dropdown contract the transcript was made in.
      // Transcript = ALL patient turns merged (symptoms accumulate in chat).
      const patientTexts = turns.filter((t) => t.role === "patient").map((t) => t.text);
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          patientId: user?.id ?? "u-meena",
          lang,
          transcript: (patientTexts.length > 0 ? patientTexts : [finalText]).join(". "),
          symptoms: parse.symptoms,
          severity: parse.severity,
          durationDays: parse.durationDays ?? undefined,
          followUpQ: lastAskedQ ?? parse.followUpQ,
        }),
      });
      if (!res.ok) throw new Error("save failed");
      const data = await res.json();
      setCaseId(data.id);
      // Attach past reports to the new case (as many as needed).
      let attachFailed = false;
      for (const a of attachments) {
        try {
          const up = await fetch("/api/reports", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...authHeaders() },
            body: JSON.stringify({ patientId: user?.id ?? "u-meena", caseId: data.id, ...a }),
          });
          if (!up.ok) attachFailed = true;
        } catch {
          attachFailed = true;
        }
      }
      setAttachments([]);
      if (attachFailed) setError(tr("rec.uploadFail"));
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

  // Role-sanitized doors: each role sees only its own cards (mock login
  // lives in the navbar — never as a card; doctors never see the mic).
  const CARD_DEFS: Record<
    HomeCardKey,
    { icon: string; bg: string; shadow: string; title: string; desc: string }
  > = {
    speak: {
      icon: "🎤",
      bg: "bg-pink-100 hover:bg-pink-200",
      shadow: "hover:shadow-pink-300",
      title: tr("box.speakTitle"),
      desc: tr("box.speakDesc"),
    },
    listen: {
      icon: "🔊",
      bg: "bg-green-100 hover:bg-green-200",
      shadow: "hover:shadow-green-300",
      title: tr("box.listenTitle"),
      desc: tr("box.listenDesc"),
    },
    queue: {
      icon: "🩺",
      bg: "bg-blue-100 hover:bg-blue-200",
      shadow: "hover:shadow-blue-300",
      title: tr("box.queueTitle"),
      desc: tr("box.queueDesc"),
    },
    asha: {
      icon: "📋",
      bg: "bg-amber-100 hover:bg-amber-200",
      shadow: "hover:shadow-amber-300",
      title: tr("box.ashaTitle"),
      desc: tr("box.ashaDesc"),
    },
    family: {
      icon: "👪",
      bg: "bg-purple-100 hover:bg-purple-200",
      shadow: "hover:shadow-purple-300",
      title: tr("box.familyTitle"),
      desc: tr("box.familyDesc"),
    },
  };
  const boxes = homeCardsFor(user?.role).map((key) => ({ key, ...CARD_DEFS[key] }));

  // Patient-side intake (mic + chat). Staff get the queue door instead —
  // a doctor dictates prescriptions, never symptoms.
  const showIntake = !user || user.role === "PATIENT" || user.role === "CAREGIVER";

  const handleBox = (key: HomeCardKey) => {
    if (key === "speak") {
      if (user) scrollToConsult(true);
      else needLogin("/");
    } else if (key === "listen") {
      openMyPrescription();
    } else if (key === "queue") {
      if (!user) needLogin("/doctor");
      else router.push("/doctor");
    } else if (key === "asha") {
      router.push("/asha");
    } else if (key === "family") {
      router.push("/family");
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
        {!showIntake ? (
          <Card>
            <p className="text-xl font-bold text-teal-900" lang={lang}>
              🩺 {tr("box.queueTitle")}
            </p>
            <p className="mt-1 text-sm text-slate-500">{tr("box.queueDesc")}</p>
            <div className="mt-3">
              <Button onClick={() => router.push("/doctor")}>{tr("box.queueTitle")}</Button>
            </div>
          </Card>
        ) : phase === "queued" ? (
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
                disabled={phase === "parsing" || phase === "saving" || phase === "confirmed"}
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

            {/* Chat intake: every utterance + every follow-up, in order */}
            {turns.length > 0 && (
              <div className="flex flex-col gap-2" aria-live="polite" lang={lang}>
                {turns.map((t, i) =>
                  t.role === "patient" ? (
                    <div
                      key={i}
                      className="max-w-[90%] self-end rounded-2xl rounded-br-md bg-teal-700 px-4 py-2 text-white"
                    >
                      {t.text}
                    </div>
                  ) : (
                    <div
                      key={i}
                      className="max-w-[90%] self-start rounded-2xl rounded-bl-md border border-teal-100 bg-white px-4 py-2 text-slate-800 shadow-sm"
                    >
                      <span aria-hidden>🩺 </span>
                      {t.text}
                    </div>
                  )
                )}
              </div>
            )}

            {phase === "answering" && (
              <div className="flex flex-col gap-2 rounded-2xl bg-teal-50 p-3" lang={lang}>
                {parse && parse.symptoms.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2" aria-live="polite">
                    {parse.symptoms.map((s) => (
                      <span
                        key={s.key}
                        className="rounded-full bg-white px-3 py-1 text-xs font-bold text-teal-900 shadow-sm"
                      >
                        ✓ {symptomLabel(s.key, lang, s.labelHi)}
                      </span>
                    ))}
                  </div>
                )}
                <p className="text-center text-sm font-semibold text-teal-900">
                  🎤 {tr("chat.answerHint")}
                </p>
                <Button variant="secondary" onClick={finishAnswering}>
                  {tr("chat.doneAnswering")}
                </Button>
              </div>
            )}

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

            {parse && (phase === "reviewing" || phase === "saving" || phase === "confirmed") && (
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
                <Card>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-slate-900">📎 {tr("rec.upload")}</h2>
                      <p className="text-xs text-slate-500">{tr("rec.uploadHint")}</p>
                    </div>
                    <Button variant="secondary" onClick={() => attachRef.current?.click()}>
                      {tr("rec.pick")}
                    </Button>
                  </div>
                  <input
                    ref={attachRef}
                    type="file"
                    multiple
                    accept=".pdf,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void pickAttachments(e.target.files)}
                  />
                  {attachments.length > 0 && (
                    <ul className="mt-2 flex flex-col gap-1">
                      {attachments.map((a, i) => (
                        <li
                          key={`${a.name}-${i}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"
                        >
                          <span className="truncate font-semibold text-slate-800">
                            📄 {a.name} · {Math.max(1, Math.round(a.size / 1024))} KB
                          </span>
                          <button
                            type="button"
                            onClick={() => setAttachments(attachments.filter((_, j) => j !== i))}
                            className="min-h-[44px] rounded-lg px-3 text-sm font-bold text-red-700 hover:bg-red-50"
                          >
                            {tr("rec.remove")}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <ConfirmBar
                  active={phase === "reviewing"}
                  onYes={acknowledge}
                  onNo={reset}
                />
                {phase === "confirmed" && (
                  <div className="flex flex-col gap-2 rounded-2xl bg-teal-800 p-4 text-white" lang={lang}>
                    <p className="text-center text-sm text-teal-50">{tr("home.confirmedHint")}</p>
                    <Button
                      onClick={() => void confirmCase()}
                      className="min-h-[56px] text-lg"
                      style={{ backgroundColor: "#ffffff", color: "#0f766e" }}
                    >
                      {tr("home.submitCase")}
                    </Button>
                    <Button variant="secondary" onClick={reset}>
                      {tr("home.newCase")}
                    </Button>
                  </div>
                )}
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
