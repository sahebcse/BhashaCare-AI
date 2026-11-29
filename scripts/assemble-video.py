"""Assemble the 5-minute demo video.

1. Pillow: title / chapter interstitial / closing cards (PPT theme).
2. ffmpeg: Ken Burns plates+photos, normalized take segments (freeze tails).
3. moviepy: concat + chapter narration + SRT timings.
4. ffmpeg: loudnorm + AAC + faststart -> videos/BhashaCare-demo.mp4

Run: python scripts/assemble-video.py
"""
import os
import subprocess
import wave

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
V = os.path.join(ROOT, "videos")
ASSETS = os.path.join(V, "assets")
AUDIO = os.path.join(ASSETS, "audio")
TAKES = os.path.join(ASSETS, "takes")
PLATES = os.path.join(ASSETS, "plates")
SEG = os.path.join(ASSETS, "segments")
CARDS = os.path.join(ASSETS, "cards")

W, H, FPS = 1920, 1080, 30
TEAL = (15, 118, 110)
TEAL_DARK = (11, 79, 74)
AMBER = (245, 158, 11)
BG = (250, 250, 248)
INK = (28, 25, 23)

FB = "C:/Windows/Fonts/calibrib.ttf"
FR = "C:/Windows/Fonts/calibri.ttf"


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"{cmd[0]} failed: {r.stderr[-1500:]}")


def wav_dur(path):
    with wave.open(path, "rb") as w:
        return w.getnframes() / w.getframerate()


def card(path, kicker, title, sub=None):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 24, H], fill=TEAL)
    f_k = ImageFont.truetype(FB, 44)
    f_t = ImageFont.truetype(FB, 110)
    f_s = ImageFont.truetype(FR, 48)
    d.text((140, 330), kicker, font=f_k, fill=AMBER)
    d.text((140, 400), title, font=f_t, fill=TEAL_DARK)
    d.rectangle([140, 400 + 160, 340, 400 + 172], fill=AMBER)
    if sub:
        d.text((140, 620), sub, font=f_s, fill=(90, 90, 90))
    img.save(path)


def kenburns(src, dst, dur, zoom=0.07):
    frames = int(dur * FPS)
    run([
        "ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", src,
        "-vf", f"scale=3840:2160,zoompan=z='min(1+{zoom}*on/{frames},1.12)':"
        f"d={frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={W}x{H}:fps={FPS}",
        "-t", str(dur), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium",
        dst,
    ])


def loop_img(src, dst, dur):
    run([
        "ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", src,
        "-t", str(dur), "-r", str(FPS),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", dst,
    ])


def take_seg(src, dst, freeze_tail, ss=None, dur=None):
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src],
        capture_output=True, text=True,
    )
    total = float(probe.stdout.strip()) + freeze_tail
    if dur is not None:
        total = dur
    cmd = ["ffmpeg", "-y", "-loglevel", "error"]
    if ss is not None:
        cmd += ["-ss", str(ss)]
    cmd += ["-i", src]
    vf = f"scale={W}:{H},fps={FPS},tpad=stop_mode=clone:stop_duration={freeze_tail}"
    cmd += ["-vf", vf, "-t", str(total), "-c:v", "libx264", "-pix_fmt", "yuv420p",
            "-preset", "medium", dst]
    run(cmd)
    return total


CHAPTERS = [
    # (id, audio, title-card text, [(kind, src, durcalc)])
    ("ch01", "village.jpg", 26.5),
    ("ch02", "plates/slide2.png", 23.0),
    ("ch03", "plates/slide3.png", 20.5),
    ("ch04", None, None),  # takes
    ("ch05", None, None),  # takes
    ("ch06", "plates/slide6.png", 24.0),
    ("ch07", "plates/slide7.png", 22.0),
    ("ch08", "plates/slide8.png", 24.5),
    ("ch09", "plates/slide9.png", 14.0),
    ("ch10", None, None),  # slide10 + trek
]

INTER_TITLES = {
    "ch01": ("01", "Where this began", "Sandakphu – Phalut, January 2026"),
    "ch02": ("02", "The problem", "Healthcare ends where the road ends"),
    "ch03": ("03", "Three users", "One common language: speech"),
    "ch04": ("04", "The voice loop, live", "Speak. Confirm. Queue."),
    "ch05": ("05", "Features in action", "Tamil view · red flags · voice Rx"),
    "ch06": ("06", "The stack behind the voice", "Next.js + Wispr Flow"),
    "ch07": ("07", "Built for the mountains", "Offline-first, zero typing"),
    "ch08": ("08", "How we will know", "Targets we will measure"),
    "ch09": ("09", "Honest about risk", "Safety before speed"),
    "ch10": ("10", "From one trail to districts", "The ask"),
}


def main():
    for d in (SEG, CARDS):
        os.makedirs(d, exist_ok=True)

    # ---- cards ----
    card(os.path.join(CARDS, "title.png"), "WISPR x SCALER HACKATHON · ROUND 2",
         "BhashaCare", "Voice-first rural telemedicine  ·  Bolkar ilaaj")
    for cid, (num, title, sub) in INTER_TITLES.items():
        card(os.path.join(CARDS, f"inter-{cid}.png"), f"CHAPTER {num}", title, sub)
    card(os.path.join(CARDS, "closing.png"), "BHASHACARE",
         "Thank you.", "github.com/sahebcse/BhashaCare-AI")
    for f in ["title.png"] + [f"inter-ch{str(i).zfill(2)}.png" for i in range(1, 11)] + ["closing.png"]:
        assert os.path.exists(os.path.join(CARDS, f)), f

    # ---- segments ----
    order: list[str] = []
    timings: dict[str, tuple[float, float]] = {}  # ch -> (audio_start, audio_dur)
    t = 0.0

    # title (no audio)
    loop_img(os.path.join(CARDS, "title.png"), os.path.join(SEG, "seg00-title.mp4"), 5.0)
    order.append(os.path.join(SEG, "seg00-title.mp4"))
    t += 5.0

    aud = {c: wav_dur(os.path.join(AUDIO, f"{c}.wav")) for c in INTER_TITLES}
    print("audio:", {k: round(v, 1) for k, v in aud.items()})

    photos = os.path.join(ROOT, "pitch-deck", "assets")
    for cid, src, dur in CHAPTERS[:3]:
        loop_img(os.path.join(CARDS, f"inter-{cid}.png"), os.path.join(SEG, f"seg-{cid}-card.mp4"), 2.5)
        order.append(os.path.join(SEG, f"seg-{cid}-card.mp4"))
        t += 2.5
        full = os.path.join(photos, src) if cid == "ch01" else os.path.join(ASSETS, src)
        kenburns(full, os.path.join(SEG, f"seg-{cid}.mp4"), dur)
        assert dur >= aud[cid] + 1.0, f"{cid} too short for audio"
        timings[cid] = (t + 0.5, aud[cid])
        order.append(os.path.join(SEG, f"seg-{cid}.mp4"))
        t += dur

    # ch4: take-a frozen
    loop_img(os.path.join(CARDS, "inter-ch04.png"), os.path.join(SEG, "seg-ch04-card.mp4"), 2.5)
    order.append(os.path.join(SEG, "seg-ch04-card.mp4"))
    t += 2.5
    import json as _json
    _probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0",
         os.path.join(TAKES, "take-a.webm")], capture_output=True, text=True)
    _adur = float(_probe.stdout.strip())
    _freeze = max(1.5, aud["ch04"] + 2.5 - _adur)
    d = take_seg(os.path.join(TAKES, "take-a.webm"), os.path.join(SEG, "seg-ch04.mp4"), _freeze)
    assert d >= aud["ch04"] + 1.0
    timings["ch04"] = (t + 0.5, aud["ch04"])
    order.append(os.path.join(SEG, "seg-ch04.mp4"))
    t += d

    # ch5: b1 + b4 + b2 + b3
    loop_img(os.path.join(CARDS, "inter-ch05.png"), os.path.join(SEG, "seg-ch05-card.mp4"), 2.5)
    order.append(os.path.join(SEG, "seg-ch05-card.mp4"))
    t += 2.5
    d5 = 0.0
    for i, (take, tail, extra) in enumerate([
        ("take-b1", 1.5, {}),
        ("take-b4", 1.5, {"ss": 3.0, "dur": 12.0}),
        ("take-b2", 1.5, {}),
        ("take-b3", 0.0, {"ss": 0, "dur": 7.0}),
    ]):
        d5 += take_seg(os.path.join(TAKES, f"{take}.webm"),
                       os.path.join(SEG, f"seg-ch05-{i}.mp4"), tail, **extra)
        order.append(os.path.join(SEG, f"seg-ch05-{i}.mp4"))
    # narration starts 6s in (Tamil switch plays silent first), ends ~7s before
    # segment end over the Listen close-up
    timings["ch05"] = (t + 6.0, aud["ch05"])
    t += d5

    # ch6..ch9 plates
    for cid, src, dur in [c for c in CHAPTERS if c[0] in ("ch06", "ch07", "ch08", "ch09")]:
        loop_img(os.path.join(CARDS, f"inter-{cid}.png"), os.path.join(SEG, f"seg-{cid}-card.mp4"), 2.5)
        order.append(os.path.join(SEG, f"seg-{cid}-card.mp4"))
        t += 2.5
        kenburns(os.path.join(ASSETS, src), os.path.join(SEG, f"seg-{cid}.mp4"), dur)
        assert dur >= aud[cid] + 1.0, f"{cid} too short"
        timings[cid] = (t + 0.5, aud[cid])
        order.append(os.path.join(SEG, f"seg-{cid}.mp4"))
        t += dur

    # ch10: slide10 (12s) + trek (rest)
    loop_img(os.path.join(CARDS, "inter-ch10.png"), os.path.join(SEG, "seg-ch10-card.mp4"), 2.5)
    order.append(os.path.join(SEG, "seg-ch10-card.mp4"))
    t += 2.5
    kenburns(os.path.join(ASSETS, "plates/slide10.png"), os.path.join(SEG, "seg-ch10a.mp4"), 12.0)
    order.append(os.path.join(SEG, "seg-ch10a.mp4"))
    t += 12.0
    trek_dur = aud["ch10"] + 1.5 - 12.0 + 4.0
    kenburns(os.path.join(photos, "trek.jpg"), os.path.join(SEG, "seg-ch10b.mp4"), trek_dur)
    timings["ch10"] = (t - 12.0 + 0.5, aud["ch10"])
    order.append(os.path.join(SEG, "seg-ch10b.mp4"))
    t += trek_dur

    # closing
    loop_img(os.path.join(CARDS, "closing.png"), os.path.join(SEG, "seg99-closing.mp4"), 7.0)
    order.append(os.path.join(SEG, "seg99-closing.mp4"))
    t += 7.0

    # ---- concat (video only) ----
    lst = os.path.join(SEG, "concat.txt")
    with open(lst, "w") as f:
        for s in order:
            f.write(f"file '{s}'\n")
    silent = os.path.join(SEG, "silent.mp4")
    run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
         "-i", lst, "-c", "copy", silent])
    print(f"silent master: {t:.1f}s")

    # ---- mux audio via moviepy ----
    from moviepy import VideoFileClip, AudioFileClip, CompositeAudioClip
    master = VideoFileClip(silent)
    tracks = []
    for cid, (start, dur) in timings.items():
        tracks.append(AudioFileClip(os.path.join(AUDIO, f"{cid}.wav")).with_start(start))
    final = master.with_audio(CompositeAudioClip(tracks))
    prefinal = os.path.join(SEG, "prefinal.mp4")
    final.write_videofile(prefinal, codec="libx264", audio_codec="aac",
                          fps=FPS, preset="medium", logger=None)
    final.close()

    # ---- loudnorm + faststart ----
    out = os.path.join(V, "BhashaCare-demo.mp4")
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", prefinal,
         "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
         "-movflags", "+faststart", out])
    print("wrote", out, f"{os.path.getsize(out) / 1024 / 1024:.1f}MB")

    # ---- SRT (full narration, from synth script) ----
    import importlib.util as _ilu
    _spec = _ilu.spec_from_file_location(
        "syn", os.path.join(HERE, "synth-narration.py"))
    _syn = _ilu.module_from_spec(_spec)
    _spec.loader.exec_module(_syn)
    with open(os.path.join(V, "BhashaCare-demo.srt"), "w", encoding="utf-8") as f:
        for i, cid in enumerate([f"ch{str(n).zfill(2)}" for n in range(1, 11)], 1):
            start, dur = timings[cid]
            f.write(f"{i}\n{_srt(start)} --> {_srt(start + dur)}\n{_syn.CHAPTERS[cid]}\n\n")
    print("srt written")


def _srt(sec):
    h, r = divmod(sec, 3600)
    m, s = divmod(r, 60)
    return f"{int(h):02}:{int(m):02}:{int(s):02},{int((s % 1) * 1000):03}"


if __name__ == "__main__":
    main()
