"""One-time prep for the BhashaCare pitch deck photos.

1. Converts IMG_6500.DNG (RAW) -> pitch-deck/assets/trek.jpg (progressive JPG).
2. Rotates 20260315_152744.jpg 180 deg (phone orientation glitch: houses/trees
   are upside down) -> pitch-deck/assets/village.jpg.
3. Prints dimensions + a downscaled preview path for visual verification.

Run: python scripts/prep-deck-photos.py
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, "pitch-deck", "assets")

DNG = r"C:\Users\csc\Downloads\saheb_pics\saheb_pics\IMG_6500.DNG"
VILLAGE = r"C:\Users\csc\Downloads\20260315_152744.jpg"

MAX_SIDE = 2400  # plenty for full-slide 16:9, keeps deck light


def save_jpg(img: Image.Image, path: str):
    img = img.convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    img.save(path, "JPEG", quality=88, optimize=True, progressive=True)
    print(f"wrote {path} ({img.size[0]}x{img.size[1]})")


def main():
    os.makedirs(ASSETS, exist_ok=True)

    # 1. DNG via rawpy
    import rawpy

    with rawpy.imread(DNG) as raw:
        rgb = raw.postprocess(use_camera_wb=True, bright=1.0)
    print(f"DNG decoded: {rgb.shape[1]}x{rgb.shape[0]}")
    save_jpg(Image.fromarray(rgb), os.path.join(ASSETS, "trek.jpg"))

    # 2. Village photo: fix 180-degree orientation glitch
    village = Image.open(VILLAGE)
    print(f"village source: {village.size}")
    save_jpg(village.transpose(Image.ROTATE_180), os.path.join(ASSETS, "village.jpg"))


if __name__ == "__main__":
    main()
