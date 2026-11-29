"""3-minute cut (v3): screen-first, shot lengths <=6s, auto-fit 175-185s.

Segments: title / ch cards (1.5s) / Ken Burns photos / take subclips with
jump-cut beats / freeze tails with slow zoom (never a static frame).
Narration: audio3/* (am_michael @ 0.92).

Run: python scripts/assemble-video3.py
"""
import os
import subprocess
import wave

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
V = os.path.join(ROOT, "videos")
ASSETS = os.path.join(ROOT, "videos", "assets")
AUDIO = os.path.join(ASSETS, "audio3")
TAKES = os.path.join(ASSETS, "takes")
PHOTOS = os.path.join(ROOT, "pitch-deck", "assets")
SEG = os.path.join(ASSETS, "segments3")
CARDS = os.path.join(ASSETS, "cards")

W, H, FPS = 1920, 1080, 30
TEAL = (15, 118, 110)
TEAL_DARK = (11, 79, 74)
AMBER = (245, 158, 11)
BG = (250, 250, 248)
FB = "C:/Windows/Calibri.ttf".replace("Calibri", "calibrib")
FR = "C:/Windows/Fonts/calibri.ttf"

TARGET = 180.0
TMIN, TMAX = 175.0, 185.0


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
    d.text((140, 330), kicker, font=ImageFont.truetype(FB, 44), fill=AMBER)
    d.text((140, 400), title, font=ImageFont.truetype(FB, 96), fill=TEAL_DARK)
    d.rectangle([140, 560, 340, 572], fill=AMBER)
    if sub:
        d.text((140, 620), sub, font=ImageFont.truetype(FR, 48), fill=(90, 90, 90))
    img.save(path)


def still(src, dst, dur):
    run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", src,
         "-t", str(dur), "-r", str(FPS), "-c:v", "libx264", "-pix_fmt", "yuv420p",
         "-preset", "medium", dst])


def kburn(src, dst, dur, zoom=0.08):
    frames = int(dur * FPS)
    run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-i", src,
         "-vf", f"scale=3840:2160,zoompan=z='min(1+{zoom}*on/{frames},{1+zoom})':"
         f"d={frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s={W}x{H}:fps={FPS}",
         "-t", str(dur), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", dst])


def grab(src, dst, ss=None, dur=None):
    """Take (sub)clip, normalized; no freeze (caller pads with slow zoom)."""
    cmd = ["ffmpeg", "-y", "-loglevel", "error"]
    if ss is not None:
        cmd += ["-ss", str(ss)]
    cmd += ["-i", src]
    vf = f"scale={W}:{H},fps={FPS}"
    cmd += ["-vf", vf]
    if dur is not None:
        cmd += ["-t", str(dur)]
    cmd += ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "medium", dst]
    run(cmd)
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", dst],
        capture_output=True, text=True)
    return float(probe.stdout.strip())


def freeze_zoom(src_img, dst, dur):
    """Slow push-in on a still (used for tails — never a frozen frame)."""
    kburn(src_img, dst, dur, zoom=0.04)


def last_frame(src, dst_img):
    run(["ffmpeg", "-y", "-loglevel", "error", "-sseof", "-0.2", "-i", src,
         "-frames:v", "1", dst_img])


INTER = {
    "ch01": ("01", "Where this began", "Sandakphu – Phalut, Jan 2026"),
    "ch02": ("02", "The voice loop, live", "Speak. Confirm. Queue."),
    "ch03": ("03", "Any language. Safe always.", "Tamil view · red-flag banner"),
    "ch04": ("04", "The doctor's turn", "Dictate. Done in seconds."),
    "ch05": ("05", "Hear it back", "Audio prescriptions"),
    "ch06": ("06", "How it works", "One service · zero keys · Wispr"),
    "ch07": ("07", "One tap in. Care for lakhs.", "The ask"),
}


def main():
    for d in (SEG, CARDS):
        os.makedirs(d, exist_ok=True)
    card(os.path.join(CARDS, "t3-title.png"), "WISPR x SCALER HACKATHON · ROUND 2",
         "BhashaCare", "Voice-first rural telemedicine  ·  Bolkar ilaaj")
    for cid, (num, title, sub) in INTER.items():
        card(os.path.join(CARDS, f"t3-{cid}.png"), f"CHAPTER {num}", title, sub)
    card(os.path.join(CARDS, "t3-closing.png"), "BHASHACARE",
         "Thank you.", "github.com/sahebcse/BhashaCare-AI")

    aud = {f"ch{str(i).zfill(2)}": wav_dur(os.path.join(AUDIO, f"ch{str(i).zfill(2)}.wav"))
           for i in range(1, 8)}
    print("audio:", {k: round(v, 1) for k, v in aud.items()})

    segs: list[str] = []   # (path, dur)
    timings: dict[str, tuple[float, float]] = {}
    t = 0.0

    def add(path, dur, cid=None, aoff=0.5):
        nonlocal t
        segs.append((path, dur))
        if cid:
            timings[cid] = (t + aoff, aud[cid])
        t += dur
        return t

    def card_seg(name, dur=1.5):
        p = os.path.join(SEG, f"{name}.mp4")
        still(os.path.join(CARDS, f"t3-{name}.png"), p, dur)
        return p

    # title
    still(os.path.join(CARDS, "t3-title.png"), os.path.join(SEG, "s00.mp4"), 3.0)
    segs.append((os.path.join(SEG, "s00.mp4"), 3.0))
    t += 3.0

    # ch01: card + village KB + trek KB
    add(card_seg("ch01"), 1.5)
    kburn(os.path.join(PHOTOS, "village.jpg"), os.path.join(SEG, "s01a.mp4"), 12.0)
    add(os.path.join(SEG, "s01a.mp4"), 12.0)
    kburn(os.path.join(PHOTOS, "trek.jpg"), os.path.join(SEG, "s01b.mp4"), 11.5)
    add(os.path.join(SEG, "s01b.mp4"), 11.5, "ch01")
    # ch01 audio starts at village start: shift timing back
    timings["ch01"] = (timings["ch01"][0] - 11.5, aud["ch01"])

    # ch02: card + take-a straight (continuous action) + slow-zoom tail
    add(card_seg("ch02"), 1.5)
    d = grab(os.path.join(TAKES, "take-a.webm"), os.path.join(SEG, "s02.mp4"))
    add(os.path.join(SEG, "s02.mp4"), d, "ch02")
    lf = os.path.join(SEG, "s02f.png")
    last_frame(os.path.join(SEG, "s02.mp4"), lf)
    tail = max(0.5, aud["ch02"] + 1.5 - d)
    freeze_zoom(lf, os.path.join(SEG, "s02t.mp4"), tail)
    add(os.path.join(SEG, "s02t.mp4"), tail)

    # ch03: card + b1 + b4(trim) — jump cut between takes
    add(card_seg("ch03"), 1.5)
    d1 = grab(os.path.join(TAKES, "take-b1.webm"), os.path.join(SEG, "s03a.mp4"))
    add(os.path.join(SEG, "s03a.mp4"), d1)
    d2 = grab(os.path.join(TAKES, "take-b4.webm"), os.path.join(SEG, "s03b.mp4"),
              ss=2.0, dur=12.0)
    add(os.path.join(SEG, "s03b.mp4"), d2, "ch03", aoff=-(d1) + 0.5)
    # audio starts at b1 start: shift back by d2? no — narration order Tamil then red flag matches b1,b4 order; start at b1:
    timings["ch03"] = (t - d1 - d2 + 0.5, aud["ch03"])
    lf = os.path.join(SEG, "s03f.png")
    last_frame(os.path.join(SEG, "s03b.mp4"), lf)
    tail = max(0.5, aud["ch03"] + 1.5 - (d1 + d2))
    freeze_zoom(lf, os.path.join(SEG, "s03t.mp4"), tail)
    add(os.path.join(SEG, "s03t.mp4"), tail)

    # ch04: card + b2 straight + slow-zoom tail
    add(card_seg("ch04"), 1.5)
    d = grab(os.path.join(TAKES, "take-b2.webm"), os.path.join(SEG, "s04.mp4"))
    add(os.path.join(SEG, "s04.mp4"), d, "ch04")
    lf = os.path.join(SEG, "s04f.png")
    last_frame(os.path.join(SEG, "s04.mp4"), lf)
    tail = max(0.5, aud["ch04"] + 1.5 - d)
    freeze_zoom(lf, os.path.join(SEG, "s04t.mp4"), tail)
    add(os.path.join(SEG, "s04t.mp4"), tail)

    # ch05: card + b3
    add(card_seg("ch05"), 1.5)
    d = grab(os.path.join(TAKES, "take-b3.webm"), os.path.join(SEG, "s05.mp4"))
    add(os.path.join(SEG, "s05.mp4"), d, "ch05")
    lf = os.path.join(SEG, "s05f.png")
    last_frame(os.path.join(SEG, "s05.mp4"), lf)
    tail = max(0.5, aud["ch05"] + 1.5 - d)
    freeze_zoom(lf, os.path.join(SEG, "s05t.mp4"), tail)
    add(os.path.join(SEG, "s05t.mp4"), tail)

    # ch06: card + c1 + slow-zoom tail
    add(card_seg("ch06"), 1.5)
    d = grab(os.path.join(TAKES, "take-c1.webm"), os.path.join(SEG, "s06.mp4"))
    add(os.path.join(SEG, "s06.mp4"), d, "ch06")
    lf = os.path.join(SEG, "s06f.png")
    last_frame(os.path.join(SEG, "s06.mp4"), lf)
    tail = max(0.5, aud["ch06"] + 1.5 - d)
    freeze_zoom(lf, os.path.join(SEG, "s06t.mp4"), tail)
    add(os.path.join(SEG, "s06t.mp4"), tail)

    # ch07: card + take-d + trek KB + closing
    add(card_seg("ch07"), 1.5)
    d = grab(os.path.join(TAKES, "take-d.webm"), os.path.join(SEG, "s07a.mp4"))
    add(os.path.join(SEG, "s07a.mp4"), d, "ch07")
    kburn(os.path.join(PHOTOS, "trek.jpg"), os.path.join(SEG, "s07b.mp4"), 9.0)
    add(os.path.join(SEG, "s07b.mp4"), 9.0)
    lf = os.path.join(SEG, "s07f.png")
    last_frame(os.path.join(SEG, "s07b.mp4"), lf)
    tail = max(0.5, aud["ch07"] + 1.5 - (d + 9.0))
    freeze_zoom(lf, os.path.join(SEG, "s07t.mp4"), tail)
    add(os.path.join(SEG, "s07t.mp4"), tail)
    still(os.path.join(CARDS, "t3-closing.png"), os.path.join(SEG, "s99.mp4"), 6.0)
    add(os.path.join(SEG, "s99.mp4"), 6.0)

    print(f"pre-pad total: {t:.1f}s")
    # auto-pad slow photo segments to land in window
    if t < TMIN:
        extra = min(10.0, TMIN - t)
        kburn(os.path.join(PHOTOS, "village.jpg"), os.path.join(SEG, "s01a.mp4"), 12.0 + extra)
        # rebuild order entry durations
        for i, (p, dd) in enumerate(segs):
            if p.endswith("s01a.mp4"):
                segs[i] = (p, 12.0 + extra)
                break
        t += extra
        print(f"padded village hold +{extra:.1f}s -> {t:.1f}s")
    assert TMIN <= t <= TMAX + 5, f"total {t:.1f}s out of range"

    # concat
    lst = os.path.join(SEG, "concat3.txt")
    with open(lst, "w") as f:
        for p, _ in segs:
            f.write(f"file '{p}'\n")
    silent = os.path.join(SEG, "silent3.mp4")
    run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
         "-i", lst, "-c", "copy", silent])

    # mux narration
    from moviepy import VideoFileClip, AudioFileClip, CompositeAudioClip
    master = VideoFileClip(silent)
    tracks = [AudioFileClip(os.path.join(AUDIO, f"{c}.wav")).with_start(s)
              for c, (s, _) in timings.items()]
    final = master.with_audio(CompositeAudioClip(tracks))
    prefinal = os.path.join(SEG, "prefinal3.mp4")
    final.write_videofile(prefinal, codec="libx264", audio_codec="aac",
                          fps=FPS, preset="medium", logger=None)
    final.close()

    out = os.path.join(V, "BhashaCare-demo-3min.mp4")
    run(["ffmpeg", "-y", "-loglevel", "error", "-i", prefinal,
         "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
         "-movflags", "+faststart", out])
    print("wrote", out, f"{os.path.getsize(out) / 1024 / 1024:.1f}MB")

    with open(os.path.join(V, "BhashaCare-demo-3min.srt"), "w", encoding="utf-8") as f:
        import importlib.util as _ilu
        _spec = _ilu.spec_from_file_location("s3", os.path.join(HERE, "script-v3.py"))
        _s3 = _ilu.module_from_spec(_spec)
        _spec.loader.exec_module(_s3)
        for i, cid in enumerate([f"ch{str(n).zfill(2)}" for n in range(1, 8)], 1):
            s, _ = timings[cid]
            f.write(f"{i}\n{_srt(s)} --> {_srt(s + aud[cid])}\n{_s3.CHAPTERS_V3[cid]}\n\n")
    print("srt written")


def _srt(sec):
    h, r = divmod(sec, 3600)
    m, s = divmod(r, 60)
    return f"{int(h):02}:{int(m):02}:{int(s):02},{int((s % 1) * 1000):03}"


if __name__ == "__main__":
    main()
