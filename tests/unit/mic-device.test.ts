// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import {
  micConstraints,
  selectedDeviceId,
  saveDeviceId,
  openMicStream,
  listMicDevices,
} from "@/lib/voice";

describe("mic device choice (multi-mic machines)", () => {
  it("defaults to system, pins an exact deviceId when chosen", () => {
    saveDeviceId(null);
    expect(selectedDeviceId()).toBeNull();
    expect(micConstraints(null)).toEqual({ audio: true });
    saveDeviceId("abc123");
    expect(selectedDeviceId()).toBe("abc123");
    expect(micConstraints()).toEqual({
      audio: { deviceId: { exact: "abc123" }, echoCancellation: true, noiseSuppression: true },
    });
    expect(micConstraints("other")).toEqual({
      audio: { deviceId: { exact: "other" }, echoCancellation: true, noiseSuppression: true },
    });
    saveDeviceId(null);
    expect(selectedDeviceId()).toBeNull();
  });

  it("clears a stale saved mic and falls back to default", async () => {
    saveDeviceId("unplugged-mic");
    const err = Object.assign(new Error("gone"), { name: "OverconstrainedError" });
    const okStream = { getTracks: () => [] } as unknown as MediaStream;
    const gum = vi
      .fn()
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(okStream);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: gum } });
    const s = await openMicStream();
    expect(s).toBe(okStream);
    expect(selectedDeviceId()).toBeNull(); // stale choice cleared
    expect(gum).toHaveBeenCalledTimes(2);
    saveDeviceId(null);
    vi.unstubAllGlobals();
  });

  it("lists audio inputs only", async () => {
    vi.stubGlobal("navigator", {
      mediaDevices: {
        enumerateDevices: async () => [
          { kind: "audioinput", label: "Mic", deviceId: "a" },
          { kind: "videoinput", label: "Cam", deviceId: "v" },
          { kind: "audiooutput", label: "Spk", deviceId: "s" },
        ],
      },
    });
    const list = await listMicDevices();
    expect(list.map((d) => d.kind)).toEqual(["audioinput"]);
    vi.unstubAllGlobals();
  });
});
