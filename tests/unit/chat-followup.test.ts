import { describe, it, expect, vi, afterEach } from "vitest";
import {
  parseHinglish,
  nextFollowUp,
  yesBoost,
} from "@/lib/parse-hinglish";

describe("multi-turn chat intake (2-3 follow-up rounds)", () => {
  it("asks each follow-up at most once, then stops", () => {
    // fever, no cough → ask-cough first.
    expect(nextFollowUp(["fever"], "LOW", [])).toBe("ask-cough");
    // Already asked → generic sweep once …
    expect(nextFollowUp(["fever"], "LOW", ["ask-cough"])).toBe("ask-more");
    // … then review (null = show ConfirmBar).
    expect(nextFollowUp(["fever"], "LOW", ["ask-cough", "ask-more"])).toBe(null);
  });

  it("urgent and reprompt are one-shot (never looped)", () => {
    expect(nextFollowUp(["breathing"], "HIGH", [])).toBe("urgent");
    expect(nextFollowUp(["breathing"], "HIGH", ["urgent"])).toBe("ask-more");
    expect(nextFollowUp([], "LOW", [])).toBe("reprompt");
    expect(nextFollowUp([], "LOW", ["reprompt"])).toBe("ask-more");
  });

  it("bare yes boosts the asked symptom; bare no adds nothing", () => {
    expect(yesBoost("ask-cough", false, "yes")).toBe("cough khansi");
    expect(yesBoost("ask-fever", false, "yes")).toBe("fever bukhar");
    expect(yesBoost("ask-cough", false, "no")).toBeNull();
    expect(yesBoost("ask-more", false, "yes")).toBeNull();
    // Answer already names symptoms → no boost needed.
    expect(yesBoost("ask-cough", true, "yes")).toBeNull();
    expect(yesBoost(null, false, "yes")).toBeNull();
  });

  it("merged transcript accumulates symptoms across rounds", () => {
    // Round 1: fever only.
    const r1 = parseHinglish("mujhe bukhar hai");
    expect(r1.symptoms.map((s) => s.key)).toContain("fever");
    // Round 2 answer "haan" to ask-cough → boost → combined parse gains cough.
    const combined = "mujhe bukhar hai. haan. cough khansi";
    const r2 = parseHinglish(combined);
    const keys = new Set(r2.symptoms.map((s) => s.key));
    expect(keys.has("fever")).toBe(true);
    expect(keys.has("cough")).toBe(true);
    // Next question is no longer ask-cough (already covered).
    expect(nextFollowUp([...keys], r2.severity, ["ask-cough"])).not.toBe("ask-cough");
  });

  it("bare no keeps symptoms unchanged, conversation still ends", () => {
    const r = parseHinglish("mujhe bukhar hai. nahi");
    expect(r.symptoms.map((s) => s.key)).toContain("fever");
    expect(r.symptoms.map((s) => s.key)).not.toContain("cough");
  });

  it("duration said in a later round is captured", () => {
    const r = parseHinglish("mujhe bukhar hai. teen din se");
    expect(r.durationDays).toBe(3);
  });

  it("server unions LLM + local so a dropped boosted symptom survives", async () => {
    process.env.LLM_API_KEY = "k";
    const { POST } = await import("@/app/api/parse/route");
    // Keyed model hears fever only; local engine hears the boosted cough too.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content:
                    '{"symptoms":[{"key":"fever"}],"durationDays":null,"severity":"LOW","redFlags":false,"followUp":"Do you have a cough?","language":"en"}',
                },
              },
            ],
          }),
          { status: 200 }
        )
      )
    );
    try {
      const res = await POST(
        new Request("http://localhost/api/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: "I have fever. yes cough khansi", lang: "en" }),
        })
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      const keys = new Set(data.symptoms.map((s: { key: string }) => s.key));
      expect(keys.has("fever")).toBe(true);
      expect(keys.has("cough")).toBe(true);
      expect(data.provider).toBe("llm");
    } finally {
      vi.unstubAllGlobals();
      delete process.env.LLM_API_KEY;
    }
  });
});
