import { describe, it, expect } from "vitest";
import { buildPadText } from "@/lib/pad";

const BASE = {
  patientName: "Meena Devi",
  doctorName: "Dr. Sharma",
  caseId: "case-1",
  date: "2026-11-30",
  lang: "hi",
  transcript: "kal raat se bukhar",
  instructions: "Subah-shaam khane ke baad",
};

describe("prescription pad (compounder pad → shareable document)", () => {
  it("lists patient, doctor, symptoms and the full Rx table", () => {
    const text = buildPadText({
      ...BASE,
      symptoms: [{ key: "fever", labelHi: "बुखार", labelEn: "Fever" }],
      items: [
        { name: "Paracetamol", dose: "650mg", freqHi: "x", freqEn: "Morning and evening", days: 3 },
        { name: "ORS", dose: null, freqHi: "y", days: null },
      ],
    });
    expect(text).toContain("Meena Devi");
    expect(text).toContain("Dr. Sharma");
    expect(text).toContain("- Fever (बुखार)");
    expect(text).toContain("1. Paracetamol 650mg");
    expect(text).toContain("3 days");
    expect(text).toContain("2. ORS");
  });

  it("falls back to the raw transcript and an em-dash doctor", () => {
    const text = buildPadText({ ...BASE, doctorName: null, symptoms: [], items: [] });
    expect(text).toContain("- kal raat se bukhar");
    expect(text).toContain("Doctor: —");
  });

  it("stays plain Unicode text (WhatsApp-safe, no markup)", () => {
    const text = buildPadText({ ...BASE, symptoms: [], items: [] });
    expect(text).not.toMatch(/[*_#<>]/);
    expect(text.length).toBeGreaterThan(50);
  });
});
