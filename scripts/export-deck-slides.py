"""Export pitch-deck slides 2,3,6,7,8,9,10 as 1920x1080 PNG plates.

Run: python scripts/export-deck-slides.py
"""
import os
import win32com.client

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PPTX = os.path.join(ROOT, "pitch-deck", "BhashaCare.pptx")
OUT = os.path.join(ROOT, "videos", "assets", "plates")
WANT = [2, 3, 6, 7, 8, 9, 10]


def main():
    os.makedirs(OUT, exist_ok=True)
    ppt = win32com.client.Dispatch("PowerPoint.Application")
    try:
        pres = ppt.Presentations.Open(PPTX, WithWindow=False)
        try:
            for n in WANT:
                path = os.path.join(OUT, f"slide{n}.png")
                pres.Slides(n - 1).Export(path, "PNG", 1920, 1080)
                print("wrote", path)
        finally:
            pres.Close()
    finally:
        ppt.Quit()


if __name__ == "__main__":
    main()
