"""Kokoro male-voice shootout: am_michael vs bm_george vs am_adam (baseline).

Same opening lines, speed 0.92. Prints duration + brightness (spectral centroid)
so the brightest, most alive voice wins on evidence, not vibes.
Run: python scripts/voice-shootout.py
"""
import os
import soundfile as sf
import numpy as np
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
KOKORO = os.path.join(ROOT, "videos", "assets", "kokoro")
OUT = os.path.join(ROOT, "videos", "assets")

TEXT = (
    "In January twenty twenty-six, I spent six days on the Sandakphu to Phalut trail, "
    "on the border of India and Nepal. BhashaCare is the app I wished those villages had. "
    "Six hundred million rural Indians live far from any hospital."
)


def brightness(samples, rate):
    mag = np.abs(np.fft.rfft(samples))
    freqs = np.fft.rfftfreq(len(samples), 1 / rate)
    return float((freqs * mag).sum() / (mag.sum() + 1e-9))


def main():
    kokoro = Kokoro(os.path.join(KOKORO, "model.onnx"), os.path.join(KOKORO, "voices.bin"))
    for voice in ["am_adam", "am_michael", "bm_george"]:
        samples, rate = kokoro.create(TEXT, voice=voice, speed=0.92, lang="en-us")
        path = os.path.join(OUT, f"shootout-{voice}.wav")
        sf.write(path, samples, rate)
        peak = float(np.abs(samples).max())
        rms = float(np.sqrt((samples ** 2).mean()))
        print(f"{voice}: {len(samples)/rate:.1f}s peak={peak:.2f} rms={rms:.3f} "
              f"brightness={brightness(samples, rate):.0f}Hz")


if __name__ == "__main__":
    main()
