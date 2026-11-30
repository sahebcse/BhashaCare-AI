"""Generate the two voiceover helper files for the 3-min video.

1. videos/voiceover-timestamps.md — exact time range + lines per section.
2. videos/voiceover-script.md — full script, one paragraph per section.

Source of truth: videos/BhashaCare-demo-3min.srt (final assembly timings).
Run: python scripts/make-voiceover-docs.py
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
V = os.path.join(ROOT, "videos")

TITLES = {
    1: "Chapter 1 — Where this began (story over trek photos)",
    2: "Chapter 2 — The voice loop, live (patient screen recording)",
    3: "Chapter 3 — Any language. Safe always. (Tamil view + red-flag banner)",
    4: "Chapter 4 — The doctor's turn (queue, assign, dictate, close)",
    5: "Chapter 5 — Hear it back (Listen button)",
    6: "Chapter 6 — How it works (flags JSON + offline badge)",
    7: "Chapter 7 — One tap in. Care for lakhs. (login + trek + closing)",
}


def parse_srt(path):
    with open(path, encoding="utf-8") as f:
        text = f.read().strip()
    entries = []
    for block in re.split(r"\n\s*\n", text):
        lines = block.strip().split("\n")
        num = int(lines[0])
        times = lines[1]
        script = " ".join(lines[2:])
        start, end = times.split(" --> ")

        def sec(t):
            h, m, rest = t.split(":")
            s = float(rest.replace(",", "."))
            return int(h) * 3600 + int(m) * 60 + s

        entries.append((num, times, sec(start), sec(end), script))
    return entries


def fmt(sec):
    return f"{int(sec // 60)}:{int(sec % 60):02d}"


def main():
    entries = parse_srt(os.path.join(V, "BhashaCare-demo-3min.srt"))
    assert len(entries) == 7, f"expected 7 chapters, got {len(entries)}"

    with open(os.path.join(V, "voiceover-timestamps.md"), "w", encoding="utf-8") as f:
        f.write("# Voiceover — timestamp map (BhashaCare-demo-3min.mp4, 2:55 total)\n\n")
        f.write("Read each block inside its time window. Leave the silences alone —\n")
        f.write("they sit over title cards and action beats.\n\n")
        total_words = 0
        for num, times, s, e, script in entries:
            words = len(script.split())
            total_words += words
            f.write(f"## {TITLES[num]}\n")
            f.write(f"**{fmt(s)} → {fmt(e)}** ({e - s:.0f}s, ~{words} words)\n\n")
            f.write(f"> {script}\n\n")
        f.write(f"---\nTotal: ~{total_words} words.\n")

    with open(os.path.join(V, "voiceover-script.md"), "w", encoding="utf-8") as f:
        f.write("# Voiceover — full script by section (read straight through)\n\n")
        for num, times, s, e, script in entries:
            f.write(f"## Section {num} — {TITLES[num].split(' — ', 1)[1]}\n\n")
            f.write(f"{script}\n\n")

    print("wrote voiceover-timestamps.md + voiceover-script.md")


if __name__ == "__main__":
    main()
