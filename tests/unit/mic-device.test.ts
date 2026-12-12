// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { micConstraints, selectedDeviceId, saveDeviceId } from "@/lib/voice";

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
});
