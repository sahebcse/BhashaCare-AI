"""Finale deck for BhashaCare-AI (Wispr x Scaler Round 2).

10 slides: slide 1 merges the origin story + all 4 Sandakphu photos
(text left, 2x2 photo grid right), then the 9 slides from
scripts/make-deck-pptx.py (problem/stats is slide 2).

Theme, helpers and slides 2-10 are reused from make-deck-pptx.py so the
look stays identical. Output: pitch-deck/finale-deck/BhashaCare-finale.pptx
(editable, 16:9). PDF via LibreOffice headless (see README in finale-deck/).

Run: ../video-venv/bin/python scripts/make-finale-deck.py
"""
import importlib.util
import os
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FINALE = os.path.join(ROOT, "pitch-deck", "finale-deck")
OUT = os.path.join(FINALE, "BhashaCare-finale.pptx")

_spec = importlib.util.spec_from_file_location(
    "deck", os.path.join(HERE, "make-deck-pptx.py"))
deck = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(deck)

deck.TOTAL = 10  # footer() reads this global
WHITE = RGBColor(0xFF, 0xFF, 0xFF)


def s1_merged(prs):
    """Origin story + 4 photos on one slide: text left, 2x2 grid right."""
    slide = deck.base_slide(prs)
    y = deck.header(slide, "WHERE THIS BEGAN · JAN 2026",
                    "It started\non a mountain.",
                    width=Inches(5.4))
    deck.bullets(slide, Inches(0.6), y, Inches(5.2), Inches(4.5), [
        ("6 days on the Sandakphu–Phalut trail, on the India–Nepal border.", False),
        ("Villages with no doctors and no clinics — where the mobile network appears for 100 metres, then vanishes for a kilometre.", False),
        ("City telemedicine exists, but it speaks only English. BhashaCare speaks their language.", True),
    ], size=16)
    # right: dark photo stage with 2x2 grid
    px, pw = Inches(6.55), Inches(6.18)
    py, ph = Inches(0.35), Inches(6.4)
    stage = slide.shapes.add_shape(
        deck.MSO_SHAPE.ROUNDED_RECTANGLE, px, py, pw, ph)
    stage.fill.solid()
    stage.fill.fore_color.rgb = deck.TEAL_DARK
    stage.line.fill.background()
    photos = [
        ("walk.jpg", "The walk in"),
        ("trek.jpg", "Jan 2026 — I was there"),
        ("village.jpg", "No doctors, no clinics"),
        ("people.jpg", "Nowhere to go when sick"),
    ]
    pad = Inches(0.25)
    cap_h = Inches(0.42)
    cw = (pw - 2 * pad - Inches(0.2)) / 2
    ch = (ph - 2 * pad - Inches(0.2)) / 2 - cap_h
    for i, (fname, cap) in enumerate(photos):
        cx = px + pad + (i % 2) * (cw + Inches(0.2))
        cy = py + pad + (i // 2) * (ch + cap_h + Inches(0.2))
        deck.cover_photo(slide, os.path.join(deck.ASSETS, fname), cx, cy, cw, ch)
        box = slide.shapes.add_textbox(cx, cy + ch + Inches(0.03), cw, cap_h)
        p = box.text_frame.paragraphs[0]
        p.text = cap
        p.font.size = Pt(10.5)
        p.font.italic = True
        p.font.color.rgb = WHITE
        p.font.name = "Calibri"
        p.alignment = PP_ALIGN.CENTER
    deck.footer(slide, 1)


def build(out_path=OUT):
    prs = deck.Presentation()
    prs.slide_width = deck.SW
    prs.slide_height = deck.SH
    fns = [s1_merged, deck.s2_problem, deck.s3_users, deck.s4_loop,
           deck.s5_features, deck.s6_how, deck.s7_mountains,
           deck.s8_impact, deck.s9_risks, deck.s10_ask]
    for fn in fns:
        fn(prs)
    # renumber footers sequentially (helpers hardcode old numbers)
    for idx, slide in enumerate(prs.slides, start=1):
        for shape in slide.shapes:
            if shape.has_text_frame:
                for para in shape.text_frame.paragraphs:
                    if "Scaler × Wispr Hackathon — Round 2  ·" in para.text:
                        para.text = (f"BhashaCare  ·  Scaler × Wispr Hackathon "
                                     f"— Round 2  ·  {idx}/{deck.TOTAL}")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    prs.save(out_path)
    size = os.path.getsize(out_path)
    print(f"wrote {out_path} ({size / 1024:.0f}KB, {len(prs.slides)} slides)")
    assert size <= 10 * 1024 * 1024, "deck exceeds 10MB!"
    return len(prs.slides), size


if __name__ == "__main__":
    build()
