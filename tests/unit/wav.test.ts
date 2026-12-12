import { describe, it, expect } from "vitest";
import { toMono, resampleTo16k, encodeWav16k, monoFramesToWav16k } from "@/lib/wav";

function readWav(blob: Blob): Promise<{ text: DataView; samples: number[] }> {
  return blob.arrayBuffer().then((ab) => {
    const v = new DataView(ab);
    const n = (ab.byteLength - 44) / 2;
    const samples: number[] = [];
    for (let i = 0; i < n; i++) samples.push(v.getInt16(44 + i * 2, true) / 0x7fff);
    return { text: v, samples };
  });
}

describe("wav encoder (Anvaya-identical 16k mono WAV)", () => {
  it("writes a valid RIFF header with correct sizes", async () => {
    const blob = encodeWav16k(new Float32Array([0, 0.5, -0.5, 1]));
    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + 4 * 2);
    const { text } = await readWav(blob);
    const str = (o: number, n: number) =>
      Array.from({ length: n }, (_, i) => String.fromCharCode(text.getUint8(o + i))).join("");
    expect(str(0, 4)).toBe("RIFF");
    expect(str(8, 4)).toBe("WAVE");
    expect(str(12, 4)).toBe("fmt ");
    expect(text.getUint32(24, true)).toBe(16000);
    expect(text.getUint16(22, true)).toBe(1); // mono
    expect(text.getUint16(34, true)).toBe(16); // 16-bit
    expect(str(36, 4)).toBe("data");
    expect(text.getUint32(40, true)).toBe(8);
  });

  it("round-trips sample values (clipped to [-1, 1])", async () => {
    const { samples } = await readWav(encodeWav16k(new Float32Array([0, 0.5, -1, 0.25])));
    expect(samples[0]).toBeCloseTo(0, 4);
    expect(samples[1]).toBeCloseTo(0.5, 2);
    expect(samples[2]).toBeCloseTo(-1, 2);
    expect(samples[3]).toBeCloseTo(0.25, 2);
    const { samples: clip } = await readWav(encodeWav16k(new Float32Array([2, -2])));
    expect(Math.abs(clip[0])).toBeLessThanOrEqual(1.001);
    expect(Math.abs(clip[1])).toBeLessThanOrEqual(1.001);
  });

  it("handles empty input without crashing", async () => {
    const blob = encodeWav16k(new Float32Array(0));
    expect(blob.size).toBe(44);
    expect(monoFramesToWav16k([], 48000).size).toBe(44);
  });

  it("concatenates frames and resamples 48k → 16k", async () => {
    // 6 samples @48k = 2 samples @16k
    const blob = monoFramesToWav16k(
      [new Float32Array([0, 0, 0]), new Float32Array([1, 1, 1])],
      48000
    );
    expect(blob.size).toBe(44 + 2 * 2);
    const { samples } = await readWav(blob);
    expect(samples[0]).toBeCloseTo(0, 4);
    expect(samples[1]).toBeCloseTo(1, 4);
  });

  it("toMono averages channels", () => {
    const out = toMono([new Float32Array([1, 1]), new Float32Array([3, 3])]);
    expect(Array.from(out)).toEqual([2, 2]);
    expect(toMono([]).length).toBe(0);
    const single = new Float32Array([5]);
    expect(toMono([single])).toBe(single);
  });

  it("resample16k keeps 16k input identical", async () => {
    const { resampleTo16k } = await import("@/lib/wav");
    const src = new Float32Array([0.1, 0.2]);
    expect(resampleTo16k(src, 16000)).toBe(src);
    expect(resampleTo16k(new Float32Array(0), 44100).length).toBe(0);
  });
});
