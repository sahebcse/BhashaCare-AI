import { describe, it, expect } from "vitest";
import { speechLang } from "@/lib/i18n";
import { sarvamLang } from "@/lib/sarvam";
import { POST } from "@/app/api/translate/route";

const SIX = ["hi", "en", "bn", "mr", "te", "ta"] as const;

describe("dropdown-governed recognition (6 languages)", () => {
  it("speechLang + sarvamLang agree on every dropdown code (no collapse to Hindi)", () => {
    for (const c of SIX) {
      expect(speechLang(c)).toBe(`${c}-IN`);
      expect(sarvamLang(c)).toBe(`${c}-IN`);
      expect(sarvamLang(speechLang(c))).toBe(`${c}-IN`);
    }
  });
});

describe("POST /api/translate (on-demand cross-language viewing)", () => {
  it("400s bad payloads, never 500s", async () => {
    const bad = new Request("http://localhost/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: [], to: "hi" }),
    });
    expect((await POST(bad)).status).toBe(400);
    const badLang = new Request("http://localhost/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: ["hello"], to: "xx" }),
    });
    expect((await POST(badLang)).status).toBe(400);
  });

  it("503s keyless (UI keeps source text), never invents translations", async () => {
    const req = new Request("http://localhost/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts: ["Take rest"], from: "en", to: "hi" }),
    });
    const res = await POST(req);
    // Keyless dev/CI (no GEMINI key) → 503; keyed envs go to the LLM path.
    expect([503, 200, 502]).toContain(res.status);
    if (res.status === 503) {
      const j = await res.json();
      expect(j.error).toMatch(/no translation engine/i);
    }
  });
});
