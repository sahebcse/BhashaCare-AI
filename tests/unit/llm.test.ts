import { describe, it, expect, vi, afterEach } from "vitest";
import {
  chatComplete,
  extractJsonObject,
  understandSymptoms,
  understandPrescription,
  LlmError,
} from "@/lib/llm";

afterEach(() => {
  vi.unstubAllGlobals();
});

const ENV = { LLM_API_KEY: "k" };

function chatReply(text: string, status = 200) {
  return vi.fn(async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status })
  );
}

describe("llm understanding layer (server-only, OpenAI-compatible)", () => {
  it("throws not-configured without a key (never calls network)", async () => {
    const spy = vi.fn();
    vi.stubGlobal("fetch", spy);
    await expect(chatComplete([{ role: "user", content: "hi" }], {})).rejects.toMatchObject({
      code: "not-configured",
    });
    expect(spy).not.toHaveBeenCalled();
  });

  it("posts to base/chat/completions with Bearer + model", async () => {
    const fetchMock = chatReply('{"a":1}');
    vi.stubGlobal("fetch", fetchMock);
    await chatComplete([{ role: "user", content: "hi" }], ENV);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }];
    expect(url).toBe("https://opencode.ai/inference/openai/v1/chat/completions");
    expect(init.headers["Authorization"]).toBe("Bearer k");
    expect(JSON.parse(String(init.body)).model).toBe("deepseek-v4.1-flash-free");
  });

  it("extracts JSON from chatter, rejects non-JSON", () => {
    expect(extractJsonObject('Sure! {"x":1} done')).toEqual({ x: 1 });
    expect(() => extractJsonObject("no braces here")).toThrowError(LlmError);
  });

  it("understands code-mixed symptoms (Hinglish)", async () => {
    vi.stubGlobal(
      "fetch",
      chatReply(
        '{"symptoms":[{"key":"bp"},{"key":"dizziness"}],"durationDays":null,"severity":"LOW","redFlags":false,"followUp":"Kya seene mein dard hai?","language":"hi"}'
      )
    );
    const out = await understandSymptoms("Mera BP high hai aur chakkar aa raha hai", ENV);
    expect(out.symptoms.map((s) => s.key)).toEqual(["bp", "dizziness"]);
    expect(out.followUpQ).toContain("seene");
  });

  it("forces HIGH on red flags regardless of model severity", async () => {
    vi.stubGlobal(
      "fetch",
      chatReply(
        '{"symptoms":[{"key":"chest-pain"}],"durationDays":0,"severity":"LOW","redFlags":true,"followUp":"?","language":"hi"}'
      )
    );
    const out = await understandSymptoms("seene mein dard", ENV);
    expect(out.severity).toBe("HIGH");
  });

  it("understands doctor dictation, never invents dose", async () => {
    vi.stubGlobal(
      "fetch",
      chatReply(
        '{"medicines":[{"name":"Paracetamol","dose":"650mg","freq":"morning-evening","days":3},{"name":"Cough syrup","dose":null,"freq":"night","days":null}],"advice":[]}'
      )
    );
    const items = await understandPrescription("Paracetamol 650 subah shaam 3 din, cough syrup raat ko", ENV);
    expect(items[0]).toMatchObject({ name: "Paracetamol", dose: "650mg", days: 3 });
    expect(items[1].dose).toBeNull();
    expect(items[1].days).toBeNull();
  });

  it("splits medicines from lifestyle advice (user's example)", async () => {
    vi.stubGlobal(
      "fetch",
      chatReply(
        '{"medicines":[{"name":"Paracetamol 650","dose":"650mg","freq":"thrice","days":7}],"advice":["Take good sleep","Go for morning walk"]}'
      )
    );
    const { understandRxSplit } = await import("@/lib/llm");
    const out = await understandRxSplit(
      "ek paracetamol 650 mg three times a day for one week also take good sleep and go for morning walk",
      ENV
    );
    expect(out.medicines).toHaveLength(1);
    expect(out.medicines[0]).toMatchObject({ dose: "650mg", days: 7 });
    expect(out.advice).toEqual(["Take good sleep", "Go for morning walk"]);
  });

  it("401 → upstream (caller falls back to local parser)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 401 })));
    await expect(understandSymptoms("bukhar", ENV)).rejects.toMatchObject({ code: "upstream" });
  });
});
