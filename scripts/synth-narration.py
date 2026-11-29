"""Synthesize all 10 narration chapters with Kokoro (voice: am_adam, speed 0.93).

Reads chapter texts from videos/script.md markers? No — texts live here to keep
timing explicit. Writes videos/assets/audio/chNN.wav + prints durations.

Run: python scripts/synth-narration.py
"""
import os
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
KOKORO = os.path.join(ROOT, "videos", "assets", "kokoro")
AUDIO = os.path.join(ROOT, "videos", "assets", "audio")

VOICE = "am_adam"
SPEED = 0.85

CHAPTERS = {
    "ch01": (
        "In January twenty twenty-six, I spent six days on the Sandakphu to Phalut trail, "
        "on the border of India and Nepal. I walked through villages with no doctors and "
        "no clinics, where the mobile network appears for a hundred metres, then vanishes "
        "for a kilometre. When someone falls sick here, there is nowhere to go. City "
        "telemedicine exists, but it speaks only English. BhashaCare is the app I wished "
        "those villages had."
    ),
    "ch02": (
        "Six hundred million rural Indians live far from any hospital. A hundred and forty "
        "million elderly citizens, many living alone. And nearly ninety percent of India "
        "cannot use an English-only health app. City telemedicine assumes typing, English, "
        "and five-G. In these villages, all three assumptions fail, every single day."
    ),
    "ch03": (
        "BhashaCare serves three types of users, with one common language: speech. "
        "Meena Devi, sixty-two, speaks Hindi and cannot type. Doctor Sharma sees forty "
        "patients a day. And the ASHA worker, the community link between them. Everyone "
        "speaks whatever language they want. Language dependency ends."
    ),
    "ch04": (
        "Meet Meena. She taps one big microphone and simply speaks. "
        "Kull raat say tez bookhaar aur surr dard hay. A sharp fever since last night, and a headache. "
        "The app understands, and asks one gentle question. Do you also have a cough? "
        "She says haan, yes, and her case joins the doctor's queue. Zero typing. Zero English forms."
    ),
    "ch05": (
        "The same case, opened in Tamil. Symptoms, follow-up, everything translated, "
        "heard in her own language. You hear it in your language. "
        "Safety first. A serious case raises an urgent red banner and goes straight to a doctor. "
        "Never an auto-diagnosis. "
        "On the doctor's side, Doctor Sharma opens the queue, assigns the case to himself, and dictates. "
        "Paracetamol six-fifty, subah-shaam, teen din. "
        "The prescription structures itself, dose and days captured. He closes the case. "
        "Three minutes of paperwork, done in twenty seconds. "
        "And back with Meena, one tap on Listen, and she hears her dosage read aloud."
    ),
    "ch06": (
        "Under the hood: one Next.js service, one database, one docker command, zero keys required. "
        "Voice in through the browser, understanding through a local Hinglish parser, fully offline. "
        "And our upgrade path, the sponsor's own technology. The Wispr Flow Voice Interface. "
        "A hundred plus languages, with the API key kept safely on the server."
    ),
    "ch07": (
        "This was designed for the network I walked through. Text-first payloads that complete on weak signals. "
        "Six languages with no cloud needed. One big mic. If you can talk, you can use it. "
        "And a human verifies everything. The patient confirms by voice, the doctor closes every case. "
        "The app never auto-diagnoses."
    ),
    "ch08": (
        "How will we know it worked? Eighty-five percent of first-time rural users finishing triage by voice alone. "
        "Ninety percent recalling their dosage correctly. Doctors cutting documentation time in half. "
        "And a cold start with zero keys that reaches the main screen. "
        "If it works for a sixty-two-year-old Hindi-only patient on a weak signal, it works anywhere in India."
    ),
    "ch09": (
        "We are honest about risk. Weak audio re-prompts aloud instead of guessing. "
        "Every symptom is read back for confirmation. High-severity cases get an urgent clinic banner, not a prescription."
    ),
    "ch10": (
        "From one trail to two or three districts. ASHA workers and health centres first, demo camps next, free for patients. "
        "With the right encouragement, this hackathon project becomes a real startup. Care for lakhs of Indians. "
        "Quality healthcare, as natural as talking to a trusted family doctor. BhashaCare. Bolkar ilaaj."
    ),
}


def main():
    os.makedirs(AUDIO, exist_ok=True)
    kokoro = Kokoro(os.path.join(KOKORO, "model.onnx"), os.path.join(KOKORO, "voices.bin"))
    total = 0.0
    for name, text in CHAPTERS.items():
        samples, rate = kokoro.create(text, voice=VOICE, speed=SPEED, lang="en-us")
        path = os.path.join(AUDIO, f"{name}.wav")
        sf.write(path, samples, rate)
        dur = len(samples) / rate
        total += dur
        print(f"{name}: {dur:.1f}s")
    print(f"TOTAL narration: {total:.1f}s")


if __name__ == "__main__":
    main()
