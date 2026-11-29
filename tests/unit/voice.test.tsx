// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  isVoiceSupported,
  startListening,
  speak,
  stopSpeaking,
} from "@/lib/voice";

class MockRec {
  static instances: MockRec[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  onresult: ((ev: unknown) => void) | null = null;
  onerror: (() => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  constructor() {
    MockRec.instances.push(this);
  }
  start() {
    this.started = true;
  }
  stop() {
    this.onend?.();
  }
  emit(transcript: string, isFinal: boolean, confidence = 0.9) {
    this.onresult?.({ results: [{ isFinal, 0: { transcript, confidence } }] });
  }
}

const utterances: { text: string; lang: string; rate: number }[] = [];

class MockUtterance {
  text: string;
  lang = "";
  rate = 1;
  voice: unknown = null;
  constructor(text: string) {
    this.text = text;
  }
}

function mockApis() {
  Object.defineProperty(window, "SpeechRecognition", {
    value: MockRec,
    configurable: true,
  });
  Object.defineProperty(window, "SpeechSynthesisUtterance", {
    value: MockUtterance,
    configurable: true,
  });
  Object.defineProperty(window, "speechSynthesis", {
    value: {
      speak: vi.fn((u: { text: string; lang: string; rate: number }) =>
        utterances.push({ text: u.text, lang: u.lang, rate: u.rate })
      ),
      cancel: vi.fn(),
      getVoices: () => [],
    },
    configurable: true,
  });
}

describe("voice.ts browser wrappers (mocked Web Speech)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    MockRec.instances = [];
    utterances.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    const w = window as unknown as Record<string, unknown>;
    delete w.SpeechRecognition;
    delete w.webkitSpeechRecognition;
    delete w.SpeechSynthesisUtterance;
  });

  it("unsupported without APIs → onError + noop stop", () => {
    expect(isVoiceSupported()).toBe(false);
    const onError = vi.fn();
    const stop = startListening({ onError });
    expect(onError).toHaveBeenCalled();
    expect(() => stop()).not.toThrow();
  });

  it("supported once mocks exist", () => {
    mockApis();
    expect(isVoiceSupported()).toBe(true);
  });

  it("interim results stream, final fires after silence", () => {
    mockApis();
    const interim: string[] = [];
    const finals: [string, number][] = [];
    const stop = startListening({
      lang: "hi",
      silenceMs: 1500,
      onInterim: (t) => interim.push(t),
      onFinal: (t, c) => finals.push([t, c]),
    });
    const rec = MockRec.instances[0];
    expect(rec.lang).toBe("hi-IN");
    rec.emit("bukhar", false);
    expect(interim).toEqual(["bukhar"]);
    expect(finals).toEqual([]);
    rec.emit("bukhar hai", true, 0.85);
    vi.advanceTimersByTime(1600);
    expect(finals).toEqual([["bukhar hai", 0.85]]);
    expect(() => stop()).not.toThrow();
  });

  it("onend racing the silence timer fires onFinal exactly once", () => {
    mockApis();
    const finals: string[] = [];
    startListening({
      silenceMs: 1500,
      onFinal: (t) => finals.push(t),
    });
    const rec = MockRec.instances[0];
    rec.emit("bukhar hai", true, 0.85);
    rec.onend?.(); // recognition ends 300ms after final, timer needs 1500ms
    vi.advanceTimersByTime(2000);
    expect(finals).toEqual(["bukhar hai"]);
  });

  it("stop() before silence suppresses onFinal", () => {
    mockApis();
    const finals: string[] = [];
    const stop = startListening({
      silenceMs: 1500,
      onFinal: (t) => finals.push(t),
    });
    MockRec.instances[0].emit("ruk ja", true);
    stop();
    vi.advanceTimersByTime(2000);
    expect(finals).toEqual([]);
  });

  it("speak posts hi-IN utterance; stopSpeaking cancels", () => {
    mockApis();
    speak("namaste", "hi", 0.95);
    expect(utterances).toHaveLength(1);
    expect(utterances[0].lang).toBe("hi-IN");
    stopSpeaking();
    // speak() preempts with cancel() first, stopSpeaking() cancels again
    expect(
      (window.speechSynthesis.cancel as unknown as { mock: { calls: unknown[] } }).mock.calls
    ).toHaveLength(2);
  });
});
