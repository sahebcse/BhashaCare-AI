import { describe, it, expect } from "vitest";
import { buildPdfReport, meenaReports } from "@/lib/seed-pdf";

describe("seed PDF builder (Meena's hardcoded past reports)", () => {
  it("emits a structurally valid single-page PDF", () => {
    const b64 = buildPdfReport("CBC BLOOD TEST REPORT", ["Hemoglobin: 11.2 g/dL"]);
    const raw = Buffer.from(b64, "base64").toString("latin1");
    expect(raw.startsWith("%PDF-1.4")).toBe(true);
    expect(raw).toContain("(CBC BLOOD TEST REPORT)");
    expect(raw).toContain("(Hemoglobin: 11.2 g/dL)");
    expect(raw.trimEnd().endsWith("%%EOF")).toBe(true);
    // xref offsets point at real object headers.
    const offsets = [...raw.matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => parseInt(m[1], 10));
    expect(offsets.length).toBe(5);
    for (const off of offsets) {
      expect(raw.slice(off, off + 8)).toMatch(/^[1-5] 0 obj/);
    }
  });

  it("escapes parens so content never breaks the stream", () => {
    const raw = Buffer.from(buildPdfReport("T (x)", ["a)b\\c"]), "base64").toString("latin1");
    expect(raw).toContain("(T \\(x\\))");
    expect(raw).toContain("(a\\)b\\\\c)");
  });

  it("Meena's two reports are small valid PDFs", () => {
    const reps = meenaReports();
    expect(reps.length).toBe(2);
    for (const r of reps) {
      expect(r.name.endsWith(".pdf")).toBe(true);
      expect(r.size).toBeGreaterThan(500);
      expect(r.size).toBeLessThan(102400);
      const raw = Buffer.from(r.data, "base64").toString("latin1");
      expect(raw.startsWith("%PDF")).toBe(true);
      expect(raw).toContain("Meena Devi");
    }
  });
});
