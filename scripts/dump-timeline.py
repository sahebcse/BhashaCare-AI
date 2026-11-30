"""Dump v3 segment durations + cumulative timeline."""
import os
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEG = os.path.join(ROOT, "videos", "assets", "segments3")

ORDER = ["s00", "s01-card", "s01a", "s01b", "s02-card", "s02", "s02t",
         "s03-card", "s03a", "s03b", "s03t", "s04-card", "s04", "s04t",
         "s05-card", "s05", "s05t", "s06-card", "s06", "s06t",
         "s07-card", "s07a", "s07b", "s07t", "s99"]

t = 0.0
for name in ORDER:
    p = os.path.join(SEG, f"{name}.mp4")
    if not os.path.exists(p):
        print(f"{name:12} MISSING")
        continue
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "csv=p=0", p], capture_output=True, text=True)
    d = float(r.stdout.strip())
    print(f"{name:12} {t:6.1f} -> {t + d:6.1f}  ({d:.1f}s)")
    t += d
print(f"TOTAL {t:.1f}")
