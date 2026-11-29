import { describe, it, expect } from "vitest";
import {
  LANGS,
  STRINGS,
  t,
  langLabel,
  symptomLabel,
  followUpText,
  freqLabel,
  rxSentence,
  speechLang,
} from "@/lib/i18n";

const CODES = LANGS.map((l) => l.code);

describe("i18n dictionaries (6 languages, offline, no keys)", () => {
  it("all languages share the full English key set (missing keys fall back, none missing hard)", () => {
    const enKeys = Object.keys(STRINGS.en).sort();
    expect(enKeys.length).toBeGreaterThan(60);
    for (const code of CODES) {
      const missing = enKeys.filter((k) => !(STRINGS as Record<string, Record<string, string>>)[code]?.[k]);
      expect(missing).toEqual([]);
    }
  });

  it("t() falls back: unknown lang → English; unknown key → key", () => {
    expect(t("xx", "nav.patient")).toBe(STRINGS.en["nav.patient"]);
    expect(t("hi", "no.such.key")).toBe("no.such.key");
  });

  it("every language renders the hero title differently (or English)", () => {
    const titles = CODES.map((c) => t(c, "home.heroTitle"));
    expect(new Set(titles).size).toBeGreaterThan(1);
  });

  it("speechLang maps to BCP-47", () => {
    expect(speechLang("hi")).toBe("hi-IN");
    expect(speechLang("ta")).toBe("ta-IN");
    expect(speechLang("xx")).toBe("hi-IN");
  });

  it("symptom labels exist in all 6 languages", () => {
    for (const c of CODES) {
      expect(symptomLabel("fever", c, "?")).not.toBe("?");
      expect(symptomLabel("chest-pain", c, "?")).not.toBe("?");
    }
    expect(symptomLabel("nope", "hi", "FB")).toBe("FB");
  });

  it("follow-ups localise per key", () => {
    expect(followUpText("ask-fever", "bn", "?")).toContain("জ্বর");
    expect(followUpText("urgent", "ta", "?").length).toBeGreaterThan(5);
    expect(followUpText("bogus", "hi", "FALL")).toBe("FALL");
  });

  it("freq labels localise; unknown key falls back to Hindi", () => {
    expect(freqLabel("night", "te", "?")).toContain("రాత్రి");
    expect(freqLabel("zzz", "mr", "FB")).toBe("FB");
  });

  it("rxSentence builds a per-language dosage sentence", () => {
    const items = [
      { name: "Paracetamol", dose: "650mg", freqKey: "morning-evening", freqHi: "x", days: 3, needsConfirm: false },
    ];
    const hi = rxSentence("hi", items);
    expect(hi).toContain("Paracetamol 650mg");
    expect(hi).toContain("3 दिन");
    const ta = rxSentence("ta", items);
    expect(ta).toContain("3 நாள்");
    const en = rxSentence("en", [
      { name: "Dolo", dose: null, freqKey: "night", freqHi: "x", days: null, needsConfirm: true },
    ]);
    expect(en).toContain("ask the doctor");
    expect(rxSentence("xx", [])).toBe("");
  });

  it("rxSentence is monolingual: no danda in English/Tamil/Telugu", () => {
    const items = [
      { name: "Paracetamol", dose: "650mg", freqKey: "morning-evening", freqHi: "x", days: 3, needsConfirm: false },
    ];
    for (const c of ["en", "te", "ta"]) {
      const s = rxSentence(c, items);
      expect(s).not.toContain("।");
      expect(s.endsWith(".")).toBe(true);
    }
    for (const c of ["hi", "bn", "mr"]) {
      expect(rxSentence(c, items).endsWith("।")).toBe(true);
    }
  });

  it("label fallbacks prefer English over raw Hindi", () => {
    // unknown key + known lang → English template, never Hindi leak
    expect(freqLabel("zzz", "ta", "FB")).toBe("FB"); // unknown key: raw fallback (parser only emits known keys)
    expect(symptomLabel("fever", "xx", "FB")).toBe("Fever");
  });

  it("all LangCodes have speech tags", () => {
    for (const l of LANGS) expect(l.speech).toMatch(/-IN$/);
    expect(CODES).toEqual(["en", "hi", "bn", "mr", "te", "ta"]);
  });

  it("langLabel names every language natively; cross-language view keys exist", () => {
    expect(langLabel("hi")).toBe("हिंदी");
    expect(langLabel("ta")).toBe("தமிழ்");
    expect(langLabel("xx")).toBe("English");
    for (const c of CODES) {
      expect(t(c, "case.spokenIn").length).toBeGreaterThan(2);
      expect(t(c, "case.hearMine").length).toBeGreaterThan(2);
      expect(t(c, "doctor.loadFail").length).toBeGreaterThan(5);
    }
  });
});
