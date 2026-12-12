import { describe, it, expect, vi, afterEach } from "vitest";
import {
  transcribeWithSarvam,
  synthesizeWithSarvam,
  sarvamLang,
  sarvamSpeaker,
  SarvamError,
} from "@/lib/sarvam";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sarvam adapter (finale demo, free plan)", () => {
  it("maps our lang codes + picks a voice per language", () => {
    expect(sarvamLang("hi")).toBe("hi-IN");
    expect(sarvamLang("ta")).toBe("ta-IN");
    expect(sarvamLang("xx")).toBe("hi-IN");
    expect(sarvamSpeaker("hi")).toBe("meera");
    expect(sarvamSpeaker("ta")).not.toBe("meera");
  });

  it("throws not-configured without a key (never calls network)", async () => {
    const spy = vi.fn();
    vi.stubGlobal("fetch", spy);
    await expect(transcribeWithSarvam(Buffer.from([1, 2, 3]), "audio/webm", "hi", {})).rejects.toMatchObject({
      code: "not-configured",
    });
    await expect(synthesizeWithSarvam("namaste", "hi", {})).rejects.toMatchObject({
      code: "not-configured",
    });
    expect(spy).not.toHaveBeenCalled();
  });

  it("rejects empty audio / empty text client-side", async () => {
    await expect(
      transcribeWithSarvam(Buffer.alloc(0), "audio/webm", "hi", { SARVAM_API_KEY: "k" })
    ).rejects.toMatchObject({ code: "bad-audio" });
    await expect(
      synthesizeWithSarvam("  ", "hi", { SARVAM_API_KEY: "k" })
    ).rejects.toMatchObject({ code: "bad-text" });
  });

  it("transcribes via saaras with subscription-key header", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ transcript: "bukhar hai", language_code: "hi-IN" }), {
        status: 200,
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    const out = await transcribeWithSarvam(Buffer.from([1, 2, 3]), "audio/webm", "hi", {
      SARVAM_API_KEY: "k",
    });
    expect(out.transcript).toBe("bukhar hai");
    const [, opts] = fetchMock.mock.calls[0] as unknown as [
      string,
      { headers: Record<string, string> },
    ];
    expect(opts.headers["api-subscription-key"]).toBe("k");
  });

  it("maps 401 → unauthorized, empty transcript → upstream", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 401 })));
    await expect(
      transcribeWithSarvam(Buffer.from([1]), "audio/webm", "hi", { SARVAM_API_KEY: "bad" })
    ).rejects.toMatchObject({ code: "unauthorized" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ transcript: " " }), { status: 200 }))
    );
    await expect(
      transcribeWithSarvam(Buffer.from([1]), "audio/webm", "hi", { SARVAM_API_KEY: "k" })
    ).rejects.toMatchObject({ code: "upstream" });
  });

  it("synthesizes bulbul audio per language", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ audios: ["QUJD"] }), { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);
    const out = await synthesizeWithSarvam("ek goli", "ta", { SARVAM_API_KEY: "k" });
    expect(out.audioBase64).toBe("QUJD");
    const [, opts] = fetchMock.mock.calls[0] as unknown as [string, { body: string }];
    const body = JSON.parse(opts.body) as Record<string, string>;
    expect(body.target_language_code).toBe("ta-IN");
    expect(body.speaker).toBe(sarvamSpeaker("ta"));
  });
});
