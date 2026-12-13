import { describe, it, expect } from "vitest";
import {
  readAnswer,
  nextStep,
  agentLine,
  safetyLine,
  type CallTurn,
} from "@/lib/call-engine";
import { rxSentence } from "@/lib/i18n";

const SIX = ["hi", "en", "bn", "mr", "te", "ta"] as const;

describe("voice ack synonyms (STT wobble-proof)", () => {
  it("taken: spaced, fused, punctuated and verb forms", () => {
    for (const t of [
      "taken", "take in", "Take In.", "took it", "le li", "leli", "leli!",
      "le-liya", "le liya.", "kha liya", "khaliya", "pee li", "haan", "yes",
    ]) {
      expect(readAnswer(t).status, t).toBe("taken");
    }
  });
  it("missed: misses, skips and forgets", () => {
    for (const t of [
      "miss", "missed!", "skipped", "nahi li", "nahi li.", "bhool gaya",
      "bhool gayi", "chhoot gaya",
    ]) {
      expect(readAnswer(t).status, t).toBe("missed");
    }
  });
  it("later: reminders and delays", () => {
    for (const t of [
      "baad mein", "baadmein", "later", "abhi nahi", "adhe ghante baad",
      "remind me in 30 min",
    ]) {
      expect(readAnswer(t).status, t).toBe("snoozed");
    }
  });
  it("other-language yes words resolve to taken", () => {
    expect(readAnswer("avunu").status).toBe("taken");
    expect(readAnswer("hoy").status).toBe("taken");
    expect(readAnswer("aamam").status).toBe("taken");
    expect(readAnswer("hyaan").status).toBe("taken");
  });
  it("Devanagari (Sarvam native script): ha/na/baad-mein work", () => {
    for (const t of ["हां।", "हां", "हाँ", "ले ली!", "ले ली", "खा लिया।", "हो गया"]) {
      expect(readAnswer(t).status, t).toBe("taken");
    }
    for (const t of ["ना।", "ना", "नहीं ली", "छूट गई", "भूल गया"]) {
      expect(readAnswer(t).status, t).toBe("missed");
    }
    for (const t of ["बाद में", "बाद में।", "रुको", "आधे घंटे बाद"]) {
      expect(readAnswer(t).status, t).toBe("snoozed");
    }
  });
  it("other-language later words resolve to snoozed", () => {
    expect(readAnswer("pore").status).toBe("snoozed");
    expect(readAnswer("nantar").status).toBe("snoozed");
    expect(readAnswer("tarvata").status).toBe("snoozed");
    expect(readAnswer("appuram").status).toBe("snoozed");
  });
  it("punctuation-only and mumbles stay unclear (never auto-saved)", () => {
    for (const t of ["!", "hmm...", "?", "theek"]) {
      expect(readAnswer(t).status, t).toBe("unclear");
    }
  });
});

describe("call script speaks all 6 languages", () => {
  it("every pack has a non-empty greeting with no leftover template vars", () => {
    for (const l of SIX) {
      const g = agentLine("greeting", l);
      expect(g.length, l).toBeGreaterThan(10);
      expect(g, l).not.toMatch(/[{}]/);
    }
  });
  it("medicine / retry / snooze lines exist per language", () => {
    for (const l of SIX) {
      expect(agentLine("medicine", l, { medicine: "X", doseLine: "Y" }), l).toContain("X");
      expect(agentLine("retry", l).length, l).toBeGreaterThan(5);
      expect(agentLine("snoozeAsk", l).length, l).toBeGreaterThan(5);
      expect(agentLine("snoozeOk", l).length, l).toBeGreaterThan(5);
    }
  });
  it("safety line per language, Hindi fallback for unknown", () => {
    for (const l of SIX) expect(safetyLine(l).length, l).toBeGreaterThan(5);
    expect(safetyLine("xx")).toBe(safetyLine("hi"));
  });
});

describe("30-minute follow-up branch", () => {
  const oneAgent: CallTurn[] = [{ speaker: "agent", text: "g" }];
  it("later → offer, yes → book, no → close", () => {
    expect(nextStep(oneAgent, readAnswer("baad mein"), "medicine")).toBe("snoozeAsk");
    expect(nextStep(oneAgent, readAnswer("haan"), "snoozeAsk")).toBe("snoozeOk");
    expect(nextStep(oneAgent, readAnswer("nahi"), "snoozeAsk")).toBe("done");
    expect(nextStep(oneAgent, readAnswer("haan"), "snoozeOk")).toBe("done");
  });
});

describe("Rx audio keeps the drug name in English", () => {
  const items = [
    { name: "Paracetamol", dose: "500mg", freqKey: "morning-evening", freqHi: "x", days: 3 },
  ];
  it("schedule localises, name never translates", () => {
    expect(rxSentence("hi", items)).toContain("Paracetamol");
    expect(rxSentence("hi", items)).toContain("सुबह");
    expect(rxSentence("en", items)).toContain("Paracetamol");
    expect(rxSentence("en", items)).toContain("Morning");
    expect(rxSentence("ta", items)).toContain("Paracetamol");
  });
});
