"""Final cut: user's face+voice over the 3-min demo.

- Cuts voiceover-recording.mp4 into chapter clippings (user timestamps).
- Overlays each clipping as a small box, bottom-right, ONLY inside its demo
  chapter window (demo SRT timings). Deltas left empty (box hides, silence).
- Drops all Kokoro audio; user's voice is the only audio.
- Chapter 7 has no recording (1:33->1:33) -> silent closing, no box.
- Output: videos/BhashaCare-demo-final.mp4 (1080p30, loudnormed, faststart).

User clips (into voiceover-recording.mp4) | Demo windows (SRT):
  ch1  0-22  (22s)  -> start   5.500
  ch2 22-44  (22s)  -> start  30.000
  ch3 44-57  (13s)  -> start  55.037
  ch4 57-70  (13s)  -> start  77.437
  ch5 70-76  ( 6s)  -> start 102.470
  ch6 76-93  (17s)  -> start 113.129
  ch7 93-93  ( 0s)  -> nothing (silent closing)

Run: python scripts/assemble-final.py
"""
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
V = os.path.join(ROOT, "videos")
SEG = os.path.join(V, "assets", "finalsegs")

BASE = os.path.join(V, "BhashaCare-demo-3min.mp4")
FACE = os.path.join(V, "voiceover-recording.mp4")
OUT = os.path.join(V, "BhashaCare-demo-final-v2.mp4")

# (chapter, face_start, face_dur, demo_start)
PLAN = [
    ("ch1", 0, 22, 5.500),
    ("ch2", 22, 22, 30.000),
    ("ch3", 44, 13, 55.037),
    ("ch4", 57, 13, 77.437),
    ("ch5", 70, 6, 102.470),
    ("ch6", 76, 17, 113.129),
]


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"{cmd[0]} failed: {r.stderr[-1500:]}")


def main():
    os.makedirs(SEG, exist_ok=True)

    # 1. cut clippings (video + audio)
    clips = []
    for cid, ss, dur, _ in PLAN:
        p = os.path.join(SEG, f"face-{cid}.mp4")
        run(["ffmpeg", "-y", "-loglevel", "error",
             "-ss", str(ss), "-t", str(dur), "-i", FACE,
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium",
             "-c:a", "aac", "-b:a", "128k", p])
        clips.append(p)
        print("cut", p)

    # 2. overlay chain: small bordered box, bottom-right, only in-window
    ov_w, ov_h, mx, my = 480, 270, 40, 40
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", BASE]
    for c in clips:
        cmd += ["-i", c]
    fc = "[0:v]null[base]"
    last = "base"
    for i, (cid, _ss, dur, start) in enumerate(PLAN):
        v_in = f"[{i + 1}:v]"
        ov = f"ov{i}"
        # setpts: shift the clipping so its frames arrive DURING its window.
        # (Without this, overlay consumes secondary frames from t=0 and the
        # stream is exhausted before enable turns on — the V1 frozen-face bug.)
        fc += (f";{v_in}setpts=PTS+{start}/TB,scale={ov_w}:{ov_h},drawbox=x=0:y=0:w={ov_w}:h={ov_h}:"
               f"c=white:t=5[{ov}]")
        end = start + dur
        # eof_action=pass: once the clipping ends, the main passes through
        # untouched (default 'repeat' freezes the last face frame on screen).
        fc += (f";[{last}][{ov}]overlay=W-w-{mx}:H-h-{my}"
               f":enable='between(t,{start},{end})':eof_action=pass[m{i}]")
        last = f"m{i}"
    # 3. audio: user's voice only, delayed to demo windows
    for i, (cid, _ss, dur, start) in enumerate(PLAN):
        fc += f";[{i + 1}:a]adelay={int(start * 1000)}|{int(start * 1000)}[a{i}]"
    amix = "".join(f"[a{i}]" for i in range(len(PLAN)))
    fc += (f";{amix}amix=inputs={len(PLAN)}:duration=longest:dropout_transition=0,"
           f"apad,atrim=0:180[aout]")
    cmd += ["-filter_complex", fc, "-map", f"[{last}]", "-map", "[aout]",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium",
            "-c:a", "aac", "-b:a", "160k",
            "-movflags", "+faststart", os.path.join(SEG, "pre-final.mp4")]
    run(cmd)

    # 4. loudnorm the voice + final mux
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", os.path.join(SEG, "pre-final.mp4"),
         "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", OUT])
    import shutil
    size = os.path.getsize(OUT) / 1024 / 1024
    print(f"wrote {OUT} ({size:.1f}MB)")
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", OUT],
        capture_output=True, text=True)
    print("duration:", round(float(probe.stdout.strip()), 1), "s")


if __name__ == "__main__":
    main()
