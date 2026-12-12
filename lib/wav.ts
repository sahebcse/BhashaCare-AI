/**
 * Browser-side 16 kHz mono WAV encoder (Anvaya `encodeWav` pattern).
 * Sarvam gets exactly what Anvaya sends it: PCM16 mono @16kHz in a WAV
 * container — no MediaRecorder codec lottery (webm/opus/m4a vary by
 * browser and OS), byte-identical shape every tap on every machine.
 */

/** Downmix multi-channel frames to mono (average). Pure. */
export function toMono(channels: Float32Array[]): Float32Array {
  if (channels.length === 0) return new Float32Array(0);
  if (channels.length === 1) return channels[0];
  const len = channels[0].length;
  const out = new Float32Array(len);
  for (let ch = 0; ch < channels.length; ch++) {
    const d = channels[ch];
    for (let i = 0; i < len; i++) out[i] += d[i] / channels.length;
  }
  return out;
}

/** Box-filter resample to 16 kHz (same averaging Anvaya uses). Pure. */
export function resampleTo16k(pcm: Float32Array, fromRate: number): Float32Array {
  if (pcm.length === 0) return new Float32Array(0);
  if (fromRate === 16000) return pcm;
  const ratio = fromRate / 16000;
  const outLen = Math.max(1, Math.floor(pcm.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(pcm.length, Math.floor((i + 1) * ratio));
    let acc = 0;
    for (let k = start; k < end; k++) acc += pcm[k];
    out[i] = acc / Math.max(1, end - start);
  }
  return out;
}

/** Pack mono 16 kHz float PCM as a 16-bit WAV Blob. Pure. */
export function encodeWav16k(pcm16k: Float32Array): Blob {
  const outLen = pcm16k.length;
  const view = new DataView(new ArrayBuffer(44 + outLen * 2));
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + outLen * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits
  writeStr(36, "data");
  view.setUint32(40, outLen * 2, true);
  for (let i = 0; i < outLen; i++) {
    const v = Math.max(-1, Math.min(1, pcm16k[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([view], { type: "audio/wav" });
}

/** Full path: mono channel-0 frames at any rate → 16 kHz mono WAV Blob.
 *  Mirrors Anvaya: each ScriptProcessor callback contributes channel 0;
 *  concatenated as one mono stream at the context rate, then resampled.
 *  Pure. */
export function monoFramesToWav16k(frames: Float32Array[], sampleRate: number): Blob {
  const total = frames.reduce((n, f) => n + f.length, 0);
  const mono = new Float32Array(total);
  let o = 0;
  for (const f of frames) {
    mono.set(f, o);
    o += f.length;
  }
  return encodeWav16k(resampleTo16k(mono, sampleRate));
}
