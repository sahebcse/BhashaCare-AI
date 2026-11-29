"""Kokoro narration synth test — picks the video voice.

Writes videos/assets/voice-test.wav for two candidate voices.
Run: python scripts/kokoro-test.py
"""
import os
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(os.path.dirname(HERE), "videos", "assets", "kokoro")
OUT = os.path.join(os.path.dirname(HERE), "videos", "assets")

TEXT = (
    "In January twenty twenty-six, I spent six days on the Sandakphu to Phalut trail, "
    "on the border of India and Nepal. Villages with no doctors, and a network that "
    "appears for a hundred metres, then vanishes for a kilometre. When someone falls "
    "sick, there is nowhere to go. BhashaCare is the app I wished those villages had."
)


def main():
    kokoro = Kokoro(
        os.path.join(ASSETS, "model.onnx"),
        os.path.join(ASSETS, "voices.bin"),
    )
    for voice in ["af_heart", "am_adam"]:
        samples, rate = kokoro.create(TEXT, voice=voice, speed=1.0, lang="en-us")
        path = os.path.join(OUT, f"voice-test-{voice}.wav")
        sf.write(path, samples, rate)
        print(f"wrote {path} ({len(samples) / rate:.1f}s)")


if __name__ == "__main__":
    main()
