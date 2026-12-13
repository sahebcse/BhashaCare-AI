"""Designer-grade 16:9 pitch deck for BhashaCare-AI (Wispr x Scaler Round 2).

Generates pitch-deck/BhashaCare.pptx (editable, 16:9) — PDF export is done by
scripts/export-deck-pdf.py via PowerPoint (same folder, same QA size check).

Theme: Himalayan teal + sunrise amber + off-white. Every slide: kicker,
title, amber rule, footer. Photos: trek + trail village (Jan 2026).
Language: English + transliterated Hinglish only (no Devanagari font risk).

Run: python scripts/make-deck-pptx.py
"""
import os
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT, "pitch-deck", "assets")
OUT = os.path.join(ROOT, "pitch-deck", "BhashaCare.pptx")

# ---------- theme ----------
TEAL = RGBColor(0x0F, 0x76, 0x6E)
TEAL_DARK = RGBColor(0x0B, 0x4F, 0x4A)
AMBER = RGBColor(0xF5, 0x9E, 0x0B)
BG = RGBColor(0xFA, 0xFA, 0xF8)
INK = RGBColor(0x1C, 0x19, 0x17)
MUTED = RGBColor(0x78, 0x71, 0x6C)
CARD_BG = RGBColor(0xFF, 0xFF, 0xFF)
CARD_LINE = RGBColor(0xE7, 0xE5, 0xE4)

SW, SH = Inches(13.33), Inches(7.5)
TOTAL = 10


# ---------- helpers ----------
def base_slide(prs, bg=BG):
    slide = prs.slides.add_slide(prs.slide_layouts[6])  # blank
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = bg
    return slide


def footer(slide, n):
    box = slide.shapes.add_textbox(Inches(0.5), Inches(7.0), Inches(12.33), Inches(0.35))
    tf = box.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = f"BhashaCare  ·  Scaler × Wispr Hackathon — Round 2  ·  {n}/{TOTAL}"
    p.font.size = Pt(10)
    p.font.color.rgb = MUTED
    p.font.name = "Calibri"
    p.alignment = PP_ALIGN.RIGHT


def header(slide, kicker, title, left=Inches(0.6), top=Inches(0.35), width=Inches(7.6),
           kicker_size=13):
    box = slide.shapes.add_textbox(left, top, width, Inches(0.4))
    p = box.text_frame.paragraphs[0]
    p.text = kicker
    p.font.size = Pt(kicker_size)
    p.font.bold = True
    p.font.color.rgb = AMBER
    p.font.name = "Calibri"
    box2 = slide.shapes.add_textbox(left, top + Inches(0.42), width, Inches(1.1))
    tf = box2.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = title
    p.font.size = Pt(30)
    p.font.bold = True
    p.font.color.rgb = TEAL_DARK
    p.font.name = "Calibri"
    rule = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, left, top + Inches(1.45), Inches(0.9), Pt(4)
    )
    rule.fill.solid()
    rule.fill.fore_color.rgb = AMBER
    rule.line.fill.background()
    return top + Inches(1.75)


def bullets(slide, left, top, width, height, items, size=17, gap=Pt(8), color=INK):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    for i, (text, bold) in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = text
        p.font.size = Pt(size)
        p.font.bold = bold
        p.font.color.rgb = color
        p.font.name = "Calibri"
        p.space_after = gap
        p.level = 0
    return box


def card(slide, left, top, width, height, title, body, title_size=19, body_size=15):
    shape = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = CARD_BG
    shape.line.color.rgb = CARD_LINE
    shape.line.width = Pt(1.5)
    t = slide.shapes.add_textbox(left + Inches(0.3), top + Inches(0.22),
                                 width - Inches(0.6), height - Inches(0.4))
    tf = t.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = title
    p.font.size = Pt(title_size)
    p.font.bold = True
    p.font.color.rgb = TEAL
    p.font.name = "Calibri"
    p.space_after = Pt(8)
    for line in body:
        q = tf.add_paragraph()
        q.text = line
        q.font.size = Pt(body_size)
        q.font.color.rgb = INK
        q.font.name = "Calibri"
        q.space_after = Pt(4)


def step_circle(slide, left, top, num):
    s = slide.shapes.add_shape(
        MSO_SHAPE.OVAL, left, top, Inches(0.55), Inches(0.55)
    )
    s.fill.solid()
    s.fill.fore_color.rgb = TEAL
    s.line.fill.background()
    s.text_frame.paragraphs[0].text = str(num)
    s.text_frame.paragraphs[0].font.size = Pt(20)
    s.text_frame.paragraphs[0].font.bold = True
    s.text_frame.paragraphs[0].font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    s.text_frame.paragraphs[0].font.name = "Calibri"
    s.text_frame.paragraphs[0].alignment = PP_ALIGN.CENTER


def cover_photo(slide, path, left, top, width, height, anchor="center"):
    """Place photo filling the box (center-crop like CSS background-size: cover)."""
    with Image.open(path) as img:
        iw, ih = img.size
    box_ar = width / height
    img_ar = iw / ih
    pic = slide.shapes.add_picture(path, left, top, width, height)
    if img_ar > box_ar:  # too wide -> crop sides
        excess = 1 - box_ar / img_ar
        if anchor == "left":
            pic.crop_left = excess * 0.1
            pic.crop_right = excess * 0.9
        else:
            pic.crop_left = excess / 2
            pic.crop_right = excess / 2
    elif img_ar < box_ar:  # too tall -> crop top/bottom
        excess = 1 - img_ar / box_ar
        pic.crop_top = excess / 2
        pic.crop_bottom = excess / 2
    return pic


def caption(slide, text, left, width):
    box = slide.shapes.add_textbox(left, Inches(6.55), width, Inches(0.4))
    p = box.text_frame.paragraphs[0]
    p.text = text
    p.font.size = Pt(11)
    p.font.italic = True
    p.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    p.font.name = "Calibri"
    p.alignment = PP_ALIGN.CENTER


# ---------- slides ----------
def s1_story(prs):
    slide = base_slide(prs)
    photo_left = Inches(6.9)
    cover_photo(slide, os.path.join(ASSETS, "village.jpg"),
                photo_left, Inches(0), SW - photo_left, SH)
    caption(slide, "A trail village en route to Phalut · Jan 2026",
            photo_left, SW - photo_left - Inches(0.2))
    y = header(slide, "WHERE THIS BEGAN · JAN 2026", "It started\non a mountain.")
    bullets(slide, Inches(0.6), y, Inches(5.7), Inches(4.5), [
        ("6 days on the Sandakphu–Phalut trail, on the India–Nepal border.", False),
        ("Villages with no doctors and no clinics — where the mobile network appears for 100 metres, then vanishes for a kilometre.", False),
        ("When someone falls sick, there is nowhere to go. City telemedicine exists — but it speaks only English.", False),
        ("BhashaCare is the app I wished those villages had.", True),
    ], size=17)
    footer(slide, 1)


def s2_problem(prs):
    slide = base_slide(prs)
    y = header(slide, "THE PROBLEM", "Healthcare ends where the road ends.",
               width=Inches(12))
    stats = [
        ("600M+", "rural Indians living far\nfrom any hospital"),
        ("140M+", "elderly citizens,\nmany living alone"),
        ("~90%", "of India cannot use an\nEnglish-only health app"),
    ]
    for i, (big, small) in enumerate(stats):
        x = Inches(0.6) + i * Inches(4.05)
        shape = slide.shapes.add_shape(
            MSO_SHAPE.ROUNDED_RECTANGLE, x, y, Inches(3.75), Inches(2.6))
        shape.fill.solid()
        shape.fill.fore_color.rgb = TEAL
        shape.line.fill.background()
        t = slide.shapes.add_textbox(x + Inches(0.3), y + Inches(0.3),
                                     Inches(3.15), Inches(2.0))
        tf = t.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.text = big
        p.font.size = Pt(44)
        p.font.bold = True
        p.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        p.font.name = "Calibri"
        q = tf.add_paragraph()
        q.text = small
        q.font.size = Pt(17)
        q.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        q.font.name = "Calibri"
    bullets(slide, Inches(0.6), y + Inches(2.9), Inches(12), Inches(1.0), [
        ("City telemedicine assumes typing, English, and 5G. In these villages, all three assumptions fail — every single day.", True),
    ], size=17, color=TEAL_DARK)
    bullets(slide, Inches(0.6), y + Inches(3.75), Inches(12), Inches(0.6), [
        ("On the trail: one PHC trip costs a day's wage + transport — so a fever waits a week.", False),
    ], size=14)
    footer(slide, 2)


def s3_users(prs):
    slide = base_slide(prs)
    y = header(slide, "WHO WE SERVE — 3 TYPES OF USERS",
               "Three users. One common language: speech (language-agnostic).",
               width=Inches(12), kicker_size=16)
    users = [
        ("PATIENT — Meena Devi, 62",
         ["Speaks Hindi, cannot type.",
          "Describes symptoms by voice, hears her dosage — never reads a form.",
          "Speaks whatever language she wants; hears the doctor in her own."]),
        ("DOCTOR — Dr. Sharma",
         ["40+ patients a day.",
          "Dictates prescriptions hands-free instead of typing notes.",
          "Speaks his language; each patient hears him in theirs."]),
        ("HELPER — ASHA worker",
         ["Meena never needs her own phone —",
          "the ASHA worker's device is the clinic.",
          "Helps patients procure medicines; liaises with doctors for extra help",
          "and cross-village medical arrangements.",
          "Follows up with patients and doctors on priority, frequent-review cases.",
          "Everyone speaks their own language — language dependency ends."]),
    ]
    for i, (title, body) in enumerate(users):
        card(slide, Inches(0.6) + i * Inches(4.05), y,
             Inches(3.75), Inches(3.9), title, body, body_size=14)
    footer(slide, 3)


def s4_loop(prs):
    slide = base_slide(prs)
    y = header(slide, "THE SOLUTION", "One voice loop. Zero typing.",
               width=Inches(12))
    steps = [
        ("SPEAK", '"kal raat se tez bukhar\naur sar dard"'),
        ("ANSWER", 'One spoken follow-up:\n"kya aapko khansi hai?"'),
        ("CONFIRM", 'Patient says "haan" —\ncase joins the doctor queue.'),
        ("DICTATE", 'Doctor: "Paracetamol 650,\nsubah-shaam, 3 din".'),
        ("LISTEN", "Patient taps Listen —\nhears dosage in Hindi."),
    ]
    for i, (title, body) in enumerate(steps):
        x = Inches(0.6) + i * Inches(2.45)
        step_circle(slide, x + Inches(0.75), y, i + 1)
        t = slide.shapes.add_textbox(x, y + Inches(0.7), Inches(2.15), Inches(2.6))
        tf = t.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.text = title
        p.font.size = Pt(18)
        p.font.bold = True
        p.font.color.rgb = TEAL
        p.font.name = "Calibri"
        p.alignment = PP_ALIGN.CENTER
        q = tf.add_paragraph()
        q.text = body
        q.font.size = Pt(14)
        q.font.color.rgb = INK
        q.font.name = "Calibri"
        q.alignment = PP_ALIGN.CENTER
        if i < 4:  # connector
            c = slide.shapes.add_shape(
                MSO_SHAPE.RIGHT_ARROW, x + Inches(2.2), y + Inches(0.15),
                Inches(0.35), Inches(0.25))
            c.fill.solid()
            c.fill.fore_color.rgb = AMBER
            c.line.fill.background()
    footer(slide, 4)


def s5_features(prs):
    slide = base_slide(prs)
    y = header(slide, "WHAT IT DOES", "A clinic that fits in a voice.",
               width=Inches(12))
    card(slide, Inches(0.6), y, Inches(5.85), Inches(3.9), "For the patient", [
        "Voice triage in 6 languages (Hindi, Bengali, Tamil, Telugu,",
        "Marathi + English) — trial-tested for the hackathon,",
        "extensible to any number of languages at launch",
        "Spoken follow-up questions — the app talks back",
        "Audio prescription playback — tap Listen, hear the dosage",
        "Red-flag symptoms trigger an urgent-clinic banner",
    ])
    card(slide, Inches(6.85), y, Inches(5.85), Inches(3.9), "For the doctor & system", [
        "Voice-to-Rx: dictate dosage, get a structured prescription card",
        "Doctor queue with case assignment & transfer",
        "Confidence gate — weak audio re-asks, never guesses",
        "Dosage is NEVER invented — gaps flagged for the doctor",
    ])
    # Why not the incumbents: one-line side-by-side (no extra slide).
    strip = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.6), y + Inches(4.0), Inches(12.13), Inches(0.75))
    strip.fill.solid()
    strip.fill.fore_color.rgb = CARD_BG
    strip.line.color.rgb = TEAL
    strip.line.width = Pt(2)
    t = slide.shapes.add_textbox(Inches(0.8), y + Inches(4.08), Inches(11.73), Inches(0.6))
    tf = t.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = ("eSanjeevani: scheduled video + typing + 4G  ·  Practo: English-first, urban  ·  "
              "BhashaCare: speak on 2G, Hindi-first — no typing, no reading")
    p.font.size = Pt(13)
    p.font.bold = True
    p.font.color.rgb = TEAL_DARK
    p.font.name = "Calibri"
    p.alignment = PP_ALIGN.CENTER
    footer(slide, 5)


AMBER_TINT = RGBColor(0xFE, 0xF3, 0xC7)


def s6_how(prs):
    slide = base_slide(prs)
    y = header(slide, "HOW IT WORKS", "The stack behind the voice.",
               width=Inches(12))
    # LEFT 50%: the tech stack as four mini-cards
    stack = [
        ("App + API", ["Next.js 16 · React 19 · TypeScript —",
                       "patient, doctor and API routes in one service."]),
        ("Voice in", ["Browser speech recognition (hi-IN / en-IN) ·",
                      "interim transcripts · 1.5 s silence rule."]),
        ("Voice out + brain", ["Hindi speech synthesis, adjustable rate ·",
                               "local Hinglish parser — deterministic, offline."]),
        ("Data + deploy", ["Embedded node:sqlite · one `docker compose up` ·",
                           "boots with no .env and no keys."]),
    ]
    for i, (title, body) in enumerate(stack):
        card(slide, Inches(0.6) + (i % 2) * Inches(2.95), y + (i // 2) * Inches(2.0),
             Inches(2.8), Inches(1.8), title, body, title_size=16, body_size=12.5)
    # RIGHT 50%: sponsor panel — Wispr Flow Voice Interface in detail
    px, pw = Inches(6.85), Inches(5.85)
    panel = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, px, y, pw, Inches(3.9))
    panel.fill.solid()
    panel.fill.fore_color.rgb = AMBER_TINT
    panel.line.color.rgb = AMBER
    panel.line.width = Pt(2)
    # logo on a white card
    logo_card = slide.shapes.add_shape(
        MSO_SHAPE.ROUNDED_RECTANGLE, px + Inches(0.3), y + Inches(0.25),
        pw - Inches(0.6), Inches(0.95))
    logo_card.fill.solid()
    logo_card.fill.fore_color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    logo_card.line.fill.background()
    logo_w = Inches(3.6)  # logo art is ~4:1; height follows proportionally
    slide.shapes.add_picture(os.path.join(ASSETS, "wispr-logo.png"),
                             px + (pw - logo_w) / 2, y + Inches(0.3),
                             width=logo_w)
    t = slide.shapes.add_textbox(px + Inches(0.3), y + Inches(1.35),
                                 pw - Inches(0.6), Inches(2.4))
    tf = t.text_frame
    tf.word_wrap = True
    head = tf.paragraphs[0]
    head.text = "Wispr Flow Voice Interface — our voice upgrade"
    head.font.size = Pt(16)
    head.font.bold = True
    head.font.color.rgb = TEAL_DARK
    head.font.name = "Calibri"
    head.space_after = Pt(6)
    for line in [
        "Sponsor-grade STT: 100+ languages, filler-word cleanup, code-mix ready.",
        "REST transcription runs server-side — the API key never reaches the browser.",
        "Auto-selected via /api/flags; the browser path is the instant fallback.",
        "POST /api/transcribe → {transcript, confidence} → symptom parser.",
    ]:
        q = tf.add_paragraph()
        q.text = "•  " + line
        q.font.size = Pt(13.5)
        q.font.color.rgb = INK
        q.font.name = "Calibri"
        q.space_after = Pt(4)
    # Engineering proof, not claims: measured in this repo's QA gate.
    proof = slide.shapes.add_textbox(Inches(0.6), y + Inches(3.9), Inches(12.13), Inches(0.85))
    proof.text_frame.word_wrap = True
    p = proof.text_frame.paragraphs[0]
    p.text = "Request path: mic → /api/parse → queue → dictate → /api/prescribe → Listen — keyless default, keyed upgrade."
    p.font.size = Pt(12)
    p.font.bold = True
    p.font.color.rgb = TEAL_DARK
    p.font.name = "Calibri"
    q = proof.text_frame.add_paragraph()
    q.text = "Proof: parse-hinglish line coverage ≥90% (QA gate) · 220+ tests green · tsc clean · cold boot with zero keys."
    q.font.size = Pt(11)
    q.font.color.rgb = MUTED
    q.font.name = "Calibri"
    footer(slide, 6)


def s7_mountains(prs):
    slide = base_slide(prs)
    y = header(slide, "BUILT FOR THE MOUNTAINS", "Designed for the network I walked through.",
               width=Inches(12))
    feats = [
        ("Patchy-network first", ["Text-first payloads that complete", "on sub-3G; voice-note fallback", "on the Round 3 roadmap."]),
        ("Offline by default", ["6 languages trial-tested, local parser —", "no API key, no cloud needed.", "Extensible to any language at launch."]),
        ("Zero typing", ["One big mic, spoken confirmations,", "audio playback. If you can talk,", "you can use it."]),
        ("Human-verified", ["Patient confirms by voice, doctor", "closes every case. The app never", "auto-diagnoses."]),
    ]
    for i, (title, body) in enumerate(feats):
        card(slide, Inches(0.6) + (i % 2) * Inches(6.15), y + (i // 2) * Inches(1.9),
             Inches(5.85), Inches(1.7), title, body, title_size=18, body_size=14)
    # STT wobble is tested, not hoped: 40+ utterance matrix, Hindi + 5 more.
    wob = slide.shapes.add_textbox(Inches(0.6), y + Inches(3.8), Inches(12.13), Inches(0.8))
    wob.text_frame.word_wrap = True
    p = wob.text_frame.paragraphs[0]
    p.text = "STT wobble-tested: “leli!”, “take in”, “kha liya” all resolve to Taken — 40+ utterance matrix, Hindi + 5 more languages."
    p.font.size = Pt(12.5)
    p.font.bold = True
    p.font.color.rgb = TEAL_DARK
    p.font.name = "Calibri"
    q = wob.text_frame.add_paragraph()
    q.text = "Every viewer hears the same case in their own language — drug names untouched."
    q.font.size = Pt(12)
    q.font.color.rgb = MUTED
    q.font.name = "Calibri"
    footer(slide, 7)


def s8_impact(prs):
    slide = base_slide(prs)
    y = header(slide, "IMPACT", "How we will know it worked.", width=Inches(12))
    metrics = [
        ("85%+", "first-time rural users finish\ntriage by voice, no assistance"),
        ("90%+", "recall their dosage correctly\nafter audio playback"),
        ("50%+", "less doctor documentation time\n(dictate vs type)"),
        ("100%", "zero-key boot — cold compose\nreaches the main screen"),
    ]
    for i, (big, small) in enumerate(metrics):
        x = Inches(0.6) + i * Inches(3.05)
        shape = slide.shapes.add_shape(
            MSO_SHAPE.ROUNDED_RECTANGLE, x, y, Inches(2.85), Inches(2.6))
        shape.fill.solid()
        shape.fill.fore_color.rgb = CARD_BG
        shape.line.color.rgb = TEAL
        shape.line.width = Pt(2.5)
        t = slide.shapes.add_textbox(x + Inches(0.2), y + Inches(0.3),
                                     Inches(2.45), Inches(2.0))
        tf = t.text_frame
        tf.word_wrap = True
        p = tf.paragraphs[0]
        p.text = big
        p.font.size = Pt(40)
        p.font.bold = True
        p.font.color.rgb = TEAL
        p.font.name = "Calibri"
        p.alignment = PP_ALIGN.CENTER
        q = tf.add_paragraph()
        q.text = small
        q.font.size = Pt(15)
        q.font.color.rgb = INK
        q.font.name = "Calibri"
        q.alignment = PP_ALIGN.CENTER
    bullets(slide, Inches(0.6), y + Inches(2.9), Inches(12), Inches(1.5), [
        ("If it works for a 62-year-old Hindi-only patient on a 2G signal, it works anywhere in India.", True),
    ], size=19, color=TEAL_DARK)
    footer(slide, 8)


def s9_risks(prs):
    slide = base_slide(prs)
    y = header(slide, "HONEST ABOUT RISK", "Dependencies, costs, and mitigations.",
               width=Inches(12))
    card(slide, Inches(0.6), y, Inches(5.85), Inches(3.6), "What we depend on", [
        "Browser speech recognition — FREE, no key (needs Chrome + signal)",
        "Wispr Flow Voice Interface — optional upgrade, hackathon-aligned",
        "Sarvam STT ≈ ₹0.49/min · TTS ≈ ₹2/1K chars → ~₹2–3 per voice consult",
        "Gemini-flash ≈ $0.30/1M in — paise per consult; pilot burn < ₹10K/mo",
        "Embedded database — FREE, single file; Postgres path for scale",
        "LLM extraction — optional; local parser is the offline default",
    ], body_size=13)
    card(slide, Inches(6.85), y, Inches(5.85), Inches(3.6), "How we stay safe", [
        "Confidence gate — weak audio re-prompts aloud, never guesses",
        "Every symptom & Rx is read back for explicit voice confirmation",
        "The doctor reviews and closes every case — no auto-diagnosis",
        "HIGH-severity cases show an urgent-clinic banner, not a prescription",
        "Consent vault + audit trail on every record view (DPDP-ready)",
    ], body_size=13)
    # What we genuinely don't know — the pilot's job to answer.
    unk = slide.shapes.add_textbox(Inches(0.6), y + Inches(3.7), Inches(12.13), Inches(0.85))
    unk.text_frame.word_wrap = True
    p = unk.text_frame.paragraphs[0]
    p.text = "What we don't know yet: dialect accuracy beyond Khadi Hindi · ASHA pull vs push — the pilot answers both. Spend capped: keyless by default, keyed features per-clinic caps + kill-switch."
    p.font.size = Pt(12.5)
    p.font.bold = True
    p.font.color.rgb = TEAL_DARK
    p.font.name = "Calibri"
    footer(slide, 9)


def s10_ask(prs):
    slide = base_slide(prs)
    photo_left = Inches(7.5)
    cover_photo(slide, os.path.join(ASSETS, "trek.jpg"),
                photo_left, Inches(0), SW - photo_left, SH, anchor="left")
    caption(slide, "Sandakphu ridge, Jan 2026 — where this began",
            photo_left, SW - photo_left - Inches(0.2))
    y = header(slide, "GO-TO-MARKET + THE ASK", "From one trail\nto 2–3 districts.")
    bullets(slide, Inches(0.6), y, Inches(6.3), Inches(4.7), [
        ("Beachhead: ASHA workers + PHCs — they own patient trust.", False),
        ("Pilot: 20 ASHAs × 50 patients = 1,000 users, 1 district, 60 days.", False),
        ("SOM: ~32,000 PHCs nationally (RHS 2022-23); beachhead 500 hill PHCs × ₹2,000/mo (illustrative) ≈ ₹1.2 Cr/yr.", False),
        ("Free for patients; per-clinic SaaS; NHM alignment for scale.", False),
        ("Moat-in-building: every consult grows our Hinglish corpus; low-bandwidth UX clinics can't copy-paste.", False),
        ("Round 3: SOS voice trigger, offline voice notes, reminders.", False),
        ("Quality healthcare, as natural as talking to a trusted family doctor.", True),
    ], size=15)
    footer(slide, 10)


def build(out_path: str = OUT):
    prs = Presentation()
    prs.slide_width = SW
    prs.slide_height = SH
    for fn in (s1_story, s2_problem, s3_users, s4_loop, s5_features,
               s6_how, s7_mountains, s8_impact, s9_risks, s10_ask):
        fn(prs)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    prs.save(out_path)
    size = os.path.getsize(out_path)
    print(f"wrote {out_path} ({size / 1024:.0f}KB, {TOTAL} slides)")
    assert size <= 10 * 1024 * 1024, "deck exceeds 10MB!"
    return TOTAL, size


if __name__ == "__main__":
    build()
