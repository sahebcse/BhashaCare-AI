import { describe, it, expect } from "vitest";
import { parseHinglish, extractDurationDays, parsePrescription } from "@/lib/parse-hinglish";
import { detectLang } from "@/lib/lang-detect";
import { resample16k, mapWhisperLang, whisperLangName } from "@/lib/whisper-local";
import { maskSecrets, hasBareCode } from "@/lib/pii";
import { listenErrorText } from "@/lib/voice";
import {
  readAnswer,
  checkRedFlag,
  nextStep,
  agentLine,
  type CallTurn,
} from "@/lib/call-engine";
import { validateRxDraft } from "@/lib/rx-validate";

describe("on-device whisper utils (keyless local STT)", () => {
  it("resamples 48k→16k linearly (pure, no audio APIs)", () => {
    const src = new Float32Array([0, 0.5, 1, 0.5, 0, -0.5]);
    const out = resample16k(src, 48000);
    expect(out.length).toBe(2);
    expect(out[0]).toBeCloseTo(0, 5);
    expect(out[1]).toBeCloseTo(0.5, 5);
    const same = resample16k(src, 16000);
    expect(same).toBe(src);
    expect(resample16k(new Float32Array(0), 44100).length).toBe(0);
  });
  it("maps whisper language labels both ways; unknown falls back", () => {
    expect(mapWhisperLang("hindi", "en")).toBe("hi");
    expect(mapWhisperLang("HI", "en")).toBe("hi");
    expect(mapWhisperLang("klingon", "ta")).toBe("ta");
    expect(mapWhisperLang(undefined, "bn")).toBe("bn");
    expect(whisperLangName("ta")).toBe("tamil");
    expect(whisperLangName("xx")).toBe("hindi");
  });
});

describe("voice errors speak the UI language (never hardcoded Hindi)", () => {
  it("no-speech localises en/hi; unknown lang falls back to English", () => {
    expect(listenErrorText("en", "no-speech")).toContain("couldn't hear");
    expect(listenErrorText("hi", "no-speech")).toContain("सुन");
    expect(listenErrorText("xx", "no-speech")).toContain("couldn't hear");
  });
  it("diagnoseVoice degrades gracefully with no browser APIs (jsdom)", async () => {
    const { diagnoseVoice } = await import("@/lib/voice");
    const d = await diagnoseVoice("en");
    expect(d.map((x) => x.key)).toEqual(["secure", "recognizer", "microphone", "service"]);
    expect(d.every((x) => x.pass === false)).toBe(true);
  });
  it("every kind has all 6 languages", () => {
    const kinds = [
      "unsupported", "mic-denied", "mic-busy", "no-speech", "service-down",
      "key-not-set", "empty-heard", "transcribe-fail", "net-fail",
    ] as const;
    for (const k of kinds) {
      for (const l of ["en", "hi", "bn", "mr", "te", "ta"]) {
        expect(listenErrorText(l, k).length).toBeGreaterThan(10);
      }
    }
  });
});

describe("parseHinglish Devanagari (Sarvam native-script output)", () => {
  it("parses the exact reported sentence: fever + stomach pain", () => {
    const r = parseHinglish("बहुत तेज़ बुख़ार है और पेट भी दर्द कर रहा है।");
    const keys = r.symptoms.map((s) => s.key);
    expect(keys).toContain("fever");
    expect(keys).toContain("stomach");
    expect(r.followUpKey).not.toBe("reprompt");
  });

  it("honours Devanagari negation: no symptom when denied", () => {
    expect(parseHinglish("बुखार नहीं है, सिर्फ खांसी है").symptoms.map((s) => s.key)).toEqual(["cough"]);
    expect(parseHinglish("मुझे कोई बुखार नहीं है").symptoms).toEqual([]);
  });

  it("treats 'saans nahi' as affirmative breathing difficulty (HIGH)", () => {
    const r = parseHinglish("सांस नहीं आ रही है");
    expect(r.symptoms.map((s) => s.key)).toContain("breathing");
    expect(r.severity).toBe("HIGH");
  });

  it("reads Devanagari durations and Hindi numerals", () => {
    expect(extractDurationDays("तीन दिन से खांसी है")).toBe(3);
    expect(extractDurationDays("कल रात से तेज बुखार है")).toBe(1);
    expect(extractDurationDays("2 दिन से बुखार")).toBe(2);
  });

  it("parses Devanagari doctor dictation", () => {
    const items = parsePrescription("Paracetamol 650 सुबह शाम 3 दिन");
    expect(items[0].dose).toBe("650mg");
    expect(items[0].days).toBe(3);
    expect(items[0].freqKey).toBe("morning-evening");
  });
});

describe("lang-detect (BranchVoice pattern)", () => {
  it("Devanagari Hindi wins over English loanwords", () => {
    expect(detectLang("मुझे BP high है और चक्कर आ रहा है", "en")).toBe("hi");
  });
  it("roman Hinglish with Hindi markers → hi", () => {
    expect(detectLang("mujhe bukhar hai kal se", "en")).toBe("hi");
  });
  it("native scripts short-circuit", () => {
    expect(detectLang("எனக்கு காய்ச்சல்", "hi")).toBe("ta");
    expect(detectLang("আমার জ্বর", "hi")).toBe("bn");
    expect(detectLang("నాకు జ్వరం", "hi")).toBe("te");
  });
  it("plain English → en; too-short keeps current", () => {
    expect(detectLang("I want to open a savings account", "hi")).toBe("en");
    expect(detectLang("h", "ta")).toBe("ta");
  });
  it("English symptom sentences are not hijacked by fragments (ki/se/to)", () => {
    // Regression: "walKing"/"nauSea"/"Trouble" matched hi fragments and the
    // follow-up question + TTS came back in Hindi under an English dropdown.
    expect(
      detectLang("Hi, I am facing nausea, vomiting, and trouble in walking.", "en")
    ).toBe("en");
    expect(detectLang("My main problem is headache since three days", "en")).toBe("en");
    expect(detectLang("yes", "en")).toBe("en");
  });
  it("ambiguous input keeps the dropdown contract (tie → current)", () => {
    // "main" (hi) vs "my" (en): 1-1 tie → whoever the dropdown names wins.
    expect(detectLang("my main problem", "en")).toBe("en");
    expect(detectLang("my main problem", "hi")).toBe("hi");
  });
});

describe("pii redaction", () => {
  it("masks OTP context + long digit runs", () => {
    const { text, masked } = maskSecrets("my OTP is 482913 please");
    expect(masked).toBe(true);
    expect(text).not.toContain("482913");
    const phone = maskSecrets("call me on 98765 43210 tomorrow");
    expect(phone.masked).toBe(true);
    expect(phone.text).toContain("hidden 10 digits");
  });
  it("plain dosage text untouched", () => {
    const { text, masked } = maskSecrets("Paracetamol 650 subah shaam 3 din");
    expect(masked).toBe(false);
    expect(text).toContain("650");
  });
  it("hasBareCode flags unmasked codes", () => {
    expect(hasBareCode("OTP 482")).toBe(true);
    expect(hasBareCode("take 2 tablets")).toBe(false);
  });
});

describe("call engine (code owns the script)", () => {
  it("reads taken / missed / snooze intents", () => {
    expect(readAnswer("haan le li").status).toBe("taken");
    expect(readAnswer("nahi li, bhool gaya").status).toBe("missed");
    expect(readAnswer("baad mein karungi").status).toBe("snoozed");
    expect(readAnswer("hmm...").status).toBe("unclear");
  });
  it("side effects map to missed-with-reason, never taken", () => {
    const a = readAnswer("chakkar aata hai isse");
    expect(a.status).toBe("missed");
    expect(a.reason.length).toBeGreaterThan(0);
    expect(readAnswer("nahi nahi, metformin nahi li").status).toBe("missed");
  });
  it("red flags fire on every answer", () => {
    expect(checkRedFlag("seene mein dard hai")).toBe(true);
    expect(checkRedFlag("saans nahi aa rahi")).toBe(true);
    const a = readAnswer("haan le li par seene mein dard hai");
    expect(a.redFlag).toBe(true);
  });
  it("script advances greeting → medicine → reason → stock → readback → done", () => {
    const turns: CallTurn[] = [];
    expect(nextStep(turns, null)).toBe("greeting");
    turns.push({ speaker: "agent", text: agentLine("greeting", "hi") });
    expect(nextStep(turns, null)).toBe("medicine");
    turns.push({ speaker: "agent", text: "m" });
    expect(nextStep(turns, readAnswer("haan le li"))).toBe("reason");
    turns.push({ speaker: "agent", text: "r" });
    expect(nextStep(turns, readAnswer("theek"))).not.toBe("done");
    expect(agentLine("greeting", "xx")).toContain("दवाई");
  });
  it("red flag ends the script immediately", () => {
    const turns: CallTurn[] = [{ speaker: "agent", text: "x" }];
    expect(nextStep(turns, readAnswer("saans nahi aa rahi"))).toBe("done");
  });
});

describe("rx validation (code decides, never invents)", () => {
  it("complete known drug passes", () => {
    const { items, blocked } = validateRxDraft([
      { name: "Paracetamol 650", dose: "650mg", freqHi: "x", days: 3 },
    ]);
    expect(blocked).toBe(false);
    expect(items[0].needsConfirm).toBe(false);
  });
  it("unknown drug / missing dose / missing days block with reasons", () => {
    const { items, blocked } = validateRxDraft([
      { name: "Mysterycure", dose: "650mg", freqHi: "x", days: 3 },
      { name: "Dolo", dose: null, freqHi: "x", days: 3 },
      { name: "Crocin", dose: "500mg", freqHi: "x", days: null },
    ]);
    expect(blocked).toBe(true);
    expect(items.map((i) => i.confirmReason)).toEqual([
      "unknown-drug",
      "missing-dose",
      "missing-days",
    ]);
  });
});
