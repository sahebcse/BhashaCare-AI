import { describe, it, expect } from "vitest";
import { getProviderFlags } from "@/lib/providers";
import { buildInstructionsHi, parseHinglish } from "@/lib/parse-hinglish";

describe("providers (plan.md §6 — keyless default, graceful degradation)", () => {
  it("no env → browser + local, nothing configured", () => {
    expect(getProviderFlags({})).toEqual({
      stt: "browser",
      llm: "local",
      calls: "simulated",
      messaging: "local",
      wisprConfigured: false,
      llmConfigured: false,
      telephonyConfigured: false,
      whatsappConfigured: false,
    });
  });

  it("unknown STT_PROVIDER value → safe browser fallback", () => {
    const f = getProviderFlags({ STT_PROVIDER: "something-else" });
    expect(f.stt).toBe("browser");
  });

  it("wispr needs BOTH endpoint and key; either missing → browser", () => {
    expect(
      getProviderFlags({ STT_PROVIDER: "wispr", WISPR_API_KEY: "k" }).stt
    ).toBe("browser");
    expect(
      getProviderFlags({ STT_PROVIDER: "wispr", WISPR_API_URL: "https://x" }).stt
    ).toBe("browser");
    const both = getProviderFlags({
      STT_PROVIDER: "wispr",
      WISPR_API_KEY: "k",
      WISPR_API_URL: "https://x",
    });
    expect(both.stt).toBe("wispr");
    expect(both.wisprConfigured).toBe(true);
  });

  it("auto-upgrades to wispr when keyed; blank otherwise", () => {
    expect(
      getProviderFlags({ WISPR_API_KEY: "k", WISPR_API_URL: "https://x" }).stt
    ).toBe("wispr");
    expect(getProviderFlags({}).stt).toBe("browser");
  });

  it("LLM key → key-backed, blank otherwise", () => {
    expect(getProviderFlags({ LLM_API_KEY: "x" }).llm).toBe("key-backed");
    expect(getProviderFlags({}).llm).toBe("local");
  });

  it("whitespace-only keys count as unset", () => {
    const f = getProviderFlags({ WISPR_API_KEY: "   ", LLM_API_KEY: " " });
    expect(f.wisprConfigured).toBe(false);
    expect(f.llmConfigured).toBe(false);
  });
});

describe("Phase 3 helpers", () => {
  it("empty items → empty instruction string (Listen has nothing to say)", () => {
    expect(buildInstructionsHi([])).toBe("");
  });

  it("HIGH severity always carries redFlags (banner trigger)", () => {
    const r = parseHinglish("seene mein dard aur saans nahi aa rahi");
    expect(r.severity).toBe("HIGH");
    expect(r.redFlags.length).toBeGreaterThan(0);
  });
});
