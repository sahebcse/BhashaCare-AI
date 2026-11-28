import { describe, it, expect, vi, afterEach } from "vitest";
import { transcribeWithWispr, WisprError } from "@/lib/wispr";
import { POST as transcribe } from "@/app/api/transcribe/route";

const ENV = { WISPR_API_URL: "https://wispr.test/v1/transcribe", WISPR_API_KEY: "k" };
const BUF = Buffer.from([1, 2, 3]);

function mockFetchOnce(json: unknown, status = 200) {
  global.fetch = vi.fn(async () =>
    status === 200
      ? ({ ok: true, status, json: async () => json } as Response)
      : ({ ok: false, status, json: async () => json } as Response)
  ) as unknown as typeof fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("wispr adapter (server-side, key stays off the client)", () => {
  it("missing URL or key → not-configured (never calls network)", async () => {
    const spy = vi.fn();
    global.fetch = spy as unknown as typeof fetch;
    await expect(transcribeWithWispr(BUF, "audio/webm", "hi-IN", {})).rejects.toMatchObject({
      code: "not-configured",
    });
    await expect(
      transcribeWithWispr(BUF, "audio/webm", "hi-IN", { WISPR_API_KEY: "k" })
    ).rejects.toMatchObject({ code: "not-configured" });
    expect(spy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("empty / oversize audio → bad-audio before network", async () => {
    const spy = vi.fn();
    global.fetch = spy as unknown as typeof fetch;
    await expect(transcribeWithWispr(Buffer.alloc(0), "audio/webm", "hi-IN", ENV)).rejects.toMatchObject({
      code: "bad-audio",
    });
    await expect(
      transcribeWithWispr(Buffer.alloc(11 * 1024 * 1024), "audio/webm", "hi-IN", ENV)
    ).rejects.toMatchObject({ code: "bad-audio" });
    expect(spy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it.each([
    [{ text: "bukhar hai" }, "bukhar hai"],
    [{ transcript: "khansi hai" }, "khansi hai"],
    [{ results: [{ transcript: "sardi hai" }] }, "sardi hai"],
    [{ results: [{ text: "dard hai" }] }, "dard hai"],
    [{ data: { transcript: "chakkar" } }, "chakkar"],
  ])("reads transcript shape %j", async (body, expected) => {
    mockFetchOnce(body);
    const out = await transcribeWithWispr(BUF, "audio/webm", "hi-IN", ENV);
    expect(out.transcript).toBe(expected);
    vi.unstubAllGlobals();
  });

  it("clamps confidence; defaults 0.85", async () => {
    mockFetchOnce({ text: "x", confidence: 0.4 });
    expect((await transcribeWithWispr(BUF, "audio/webm", "hi-IN", ENV)).confidence).toBe(0.4);
    mockFetchOnce({ text: "x", confidence: 9 });
    expect((await transcribeWithWispr(BUF, "audio/webm", "hi-IN", ENV)).confidence).toBe(0.85);
    vi.unstubAllGlobals();
  });

  it("401 → unauthorized; other 5xx → upstream", async () => {
    mockFetchOnce({ error: "nope" }, 401);
    await expect(transcribeWithWispr(BUF, "audio/webm", "hi-IN", ENV)).rejects.toMatchObject({
      code: "unauthorized",
    });
    mockFetchOnce({ error: "boom" }, 500);
    await expect(transcribeWithWispr(BUF, "audio/webm", "hi-IN", ENV)).rejects.toMatchObject({
      code: "upstream",
    });
    vi.unstubAllGlobals();
  });

  it("WisprError carries a machine-readable code", () => {
    expect(new WisprError("bad-audio", "x").code).toBe("bad-audio");
  });
});

describe("POST /api/transcribe", () => {
  const audio = (s: number) =>
    new Request("http://x/api/transcribe", {
      method: "POST",
      body: (() => {
        const f = new FormData();
        f.append("audio", new Blob([new Uint8Array(s)], { type: "audio/webm" }), "a.webm");
        f.append("lang", "hi-IN");
        return f;
      })(),
    });

  it("no key configured → 503 key-not-set (never 500)", async () => {
    const OLD_URL = process.env.WISPR_API_URL;
    const OLD_KEY = process.env.WISPR_API_KEY;
    delete process.env.WISPR_API_URL;
    delete process.env.WISPR_API_KEY;
    const res = await transcribe(audio(10));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe("not-configured");
    if (OLD_URL !== undefined) process.env.WISPR_API_URL = OLD_URL;
    if (OLD_KEY !== undefined) process.env.WISPR_API_KEY = OLD_KEY;
  });

  it("missing/empty audio → 400", async () => {
    const empty = new Request("http://x/api/transcribe", {
      method: "POST",
      body: (() => {
        const f = new FormData();
        f.append("audio", new Blob([]), "a.webm");
        return f;
      })(),
    });
    expect((await transcribe(empty)).status).toBe(400);
    const noForm = new Request("http://x/api/transcribe", { method: "POST", body: "x" });
    expect((await transcribe(noForm)).status).toBe(400);
  });
});
