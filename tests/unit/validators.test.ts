import { describe, it, expect } from "vitest";
import {
  parseRequestSchema,
  createCaseSchema,
  prescribeRequestSchema,
  updateCaseSchema,
} from "@/lib/validators";

describe("validators (plan.md §1 — Zod on all forms + APIs)", () => {
  it("rejects empty transcript for parse", () => {
    expect(() =>
      parseRequestSchema.parse({ transcript: "   ", lang: "hi" })
    ).toThrow();
  });

  it("accepts a valid parse request with default lang", () => {
    const out = parseRequestSchema.parse({ transcript: "bukhar hai" });
    expect(out.lang).toBe("hi");
  });

  it("rejects empty transcript for case creation", () => {
    expect(() =>
      createCaseSchema.parse({ patientId: "u-meena", transcript: "" })
    ).toThrow();
  });

  it("rejects unknown severity / status", () => {
    expect(() =>
      createCaseSchema.parse({
        patientId: "u-meena",
        transcript: "x",
        severity: "CRITICAL",
      })
    ).toThrow();
    expect(() => updateCaseSchema.parse({ status: "archived" })).toThrow();
  });

  it("rejects empty prescription dictation", () => {
    expect(() =>
      prescribeRequestSchema.parse({ caseId: "c1", transcript: "  " })
    ).toThrow();
  });

  it("accepts valid case + prescribe payloads", () => {
    const c = createCaseSchema.parse({
      patientId: "u-meena",
      transcript: "bukhar",
      symptoms: [],
      severity: "LOW",
    });
    expect(c.patientId).toBe("u-meena");
    expect(c.symptoms).toEqual([]);
    expect(
      prescribeRequestSchema.parse({ caseId: "c1", transcript: "Paracetamol 650" })
        .caseId
    ).toBe("c1");
  });
});
