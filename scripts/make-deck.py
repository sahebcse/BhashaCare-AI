"""Pitch deck PDF for BhashaCare-AI (plan.md Phase 4).
Text-readable, English + transliterated Hindi (Helvetica has no Devanagari).
Generates pitch-deck/BhashaCare.pdf -- must stay <=30 pages / <=10 MB.
"""
from fpdf import FPDF
from fpdf.enums import XPos, YPos
import os

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   "pitch-deck", "BhashaCare.pdf")

ACCENT = (15, 118, 110)  # teal-700


def safe(s: str) -> str:
    return (
        s.replace("\u2014", "-").replace("\u2013", "-")
        .replace("\u2018", "'").replace("\u2019", "'")
        .replace("\u201c", '"').replace("\u201d", '"')
        .replace("\u2022", "-").replace("\u2026", "...")
    )


PAGES = [
    ("BhashaCare - Bolkar Ilaaj",
     ["Voice-first rural telemedicine for India",
      "",
      "Round 2 build | Healthcare access theme",
      "Public repo + working prototype + 3-min demo",
      "",
      "One core flow, end to end: patient SPEAKS symptoms in Hindi/Hinglish,",
      "confirms by voice, joins a doctor queue; the doctor DICTATES the",
      "prescription by voice; the patient LISTENS to dosage audio.",
      "Zero typing. Zero English forms. Zero API keys required."]),
    ("Problem - who hurts, where, how often",
     ["WHO: 600M+ rural Indians, 140M+ elderly citizens, hundreds of millions",
      "of non-English speakers who depend on family members to use any",
      "health app. Overworked rural physicians waste minutes per patient on",
      "paperwork instead of care.",
      "",
      "WHERE: Tier-3 towns, villages, hilly regions with weak bandwidth and",
      "no nearby clinics; homes where prescriptions arrive handwritten in English.",
      "",
      "HOW OFTEN: Every day - routine follow-ups, seasonal illness, maternal",
      "and elderly care. Each delayed consultation risks turning a treatable",
      "condition into an emergency."]),
    ("Users",
     ["1. PATIENT - Meena Devi, 62, Hindi-only, basic phone habits.",
      "   Needs: speak symptoms, hear what to do, never type.",
      "2. DOCTOR - Dr. Sharma, rural physician, 40+ patients/day.",
      "   Needs: structured cases, hands-free Rx writing.",
      "3. HELPER - ASHA worker, community health link.",
      "   Needs: see the queue, follow up on serious cases.",
      "",
      "Speaking - not typing - is the main way every user uses the product."]),
    ("Solution - one voice loop",
     ["1. Patient taps the big mic and speaks freely (Hinglish welcome):",
      '   "kal raat se tez bukhar aur sar dard".',
      "2. App transcribes, structures symptoms, and ASKS ONE follow-up aloud:",
      '   "kya aapko khansi ya saans lene me dikkat hai?"',
      '3. Patient confirms by voice ("haan") - case joins the doctor queue.',
      "4. Doctor opens the case and DICTATES: 'Paracetamol 650 subah-shaam 3 din'.",
      "5. App structures it into an Rx card; patient taps LISTEN and hears",
      "   dosage instructions in Hindi. Daily recovery, no reading needed."]),
    ("How it works - architecture",
     ["Single Next.js 16 service (React 19, TypeScript) + node:sqlite file DB.",
      "One `docker compose up`, one port, boots with NO .env and NO keys.",
      "",
      "Voice IN: browser Web Speech API (hi-IN/en-IN), interim transcripts,",
      "1.5s silence auto-finalize, confidence gate <0.7 re-prompts aloud.",
      "Voice OUT: speech synthesis (hi-IN voice, adjustable rate).",
      "Understanding: local Hinglish parser (symptoms, duration, severity,",
      "dosage) - deterministic, offline. Wispr Flow Voice Interface / LLM plug",
      "in behind env flags; missing keys show 'key not set' and local path runs.",
      "",
      "Safety: red-flag symptoms (chest pain, unconsciousness, bleeding)",
      "trigger an urgent-clinic banner. Dosage is NEVER invented - missing",
      "dose/days are flagged 'khuraak pakki karein' for the doctor."]),
    ("How we know it worked (metrics)",
     ["- Voice completion: 85%+ first-time rural/elderly users finish triage +",
      "  booking by voice with no assistance and no keyboard fallback.",
      "- Prescription comprehension: 90%+ recall dosage correctly at follow-up",
      "  after using audio playback.",
      "- Consultation time saved: doctors cut documentation by 50%+ via",
      "  dictated Rx vs typing.",
      "- Low-bandwidth resilience: text-first payloads complete on sub-3G;",
      "  voice notes fallback is the Round 3 extension.",
      "- Zero-key boot: cold `docker compose up` reaches the main screen with",
      "  an empty environment."]),
    ("Dependencies - cost and availability risks",
     ["Web Speech API (browser) - FREE, no key. Risk: needs Chrome + internet;",
      "  fallback: tap-to-type always present, voice stays primary.",
      "Wispr Flow Voice Interface (optional upgrade, hackathon-aligned) - key",
      "  from Round 2 resources. Risk: key availability; fallback: browser",
      "  path, 'key not set' badge, demo unaffected.",
      "LLM entity extraction (optional) - paid per token. Risk: same as above;",
      "  fallback: local Hinglish regex parser, fully offline, unit-tested.",
      "node:sqlite (Node 22 built-in) - FREE, embedded. Risk: single-file DB;",
      "  fine for prototype, Postgres path documented for scale.",
      "Mapbox/Firebase/IPFS: NOT used - cut to keep the no-key guarantee."]),
    ("Go-to-market",
     ["Beachhead: ASHA workers + PHCs in 2-3 Hindi-belt districts - they already",
      "own patient trust and aggregate demand.",
      "Motion: ASHA-led demo camps (speak-and-see in 60 seconds), PHC queue",
      "integration, NGO partnerships for maternal/elderly care drives.",
      "Pricing: free for patients; per-clinic SaaS for consultation + Rx history;",
      "government/NHM alignment for scale.",
      "Moat: Hinglish medical speech corpus + low-bandwidth-first UX."]),
    ("Main risk and mitigation",
     ["RISK: speech recognition errors across dialects, rural background noise,",
      "or code-mixed medical terms could misread a symptom or dosage - a",
      "clinical safety hazard.",
      "",
      "MITIGATION: (1) confidence gate - weak audio re-prompts, never guesses;",
      "(2) every extracted symptom/Rx is read back and needs explicit voice",
      "confirmation; (3) the doctor reviews and closes every case; (4) the app",
      "never auto-diagnoses - HIGH-severity cases show an urgent-clinic banner."]),
    ("Round 3 plan + ask",
     ["Round 3 (same idea): GPS-tagged SOS voice trigger, offline voice-note",
      "fallback on flaky networks, spoken medicine reminders, slot booking,",
      "encrypted health vault with patient consent toggle.",
      "",
      "What we submit: public GitHub repo (docker compose up, no keys),",
      "3-minute live-voice YouTube demo, this deck, optional live link.",
      "",
      "BhashaCare - quality healthcare as natural as talking to a trusted",
      "family doctor."]),
]


class DeckPDF(FPDF):
    def footer(self):
        self.set_y(-15)
        self.set_font("Helvetica", "", 9)
        self.set_text_color(120, 120, 120)
        self.cell(0, 10, f"BhashaCare-AI | Round 2 build | {self.page_no()}/{{nb}}", align="C")


def build(out_path: str = OUT):
    pdf = DeckPDF(format="A4")
    pdf.alias_nb_pages("{nb}")
    pdf.set_auto_page_break(True, margin=20)
    for title, lines in PAGES:
        pdf.add_page()
        pdf.set_font("Helvetica", "B", 22)
        pdf.set_text_color(*ACCENT)
        pdf.multi_cell(0, 10, safe(title), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(4)
        pdf.set_font("Helvetica", "", 12)
        pdf.set_text_color(30, 30, 30)
        for ln in lines:
            if not ln.strip():
                pdf.ln(7)
                continue
            pdf.multi_cell(0, 7, safe(ln), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    pdf.output(out_path)
    return len(PAGES), os.path.getsize(out_path)


if __name__ == "__main__":
    n, size = build()
    print(f"wrote {OUT} ({size / 1024:.0f}KB, {n} pages)")
    assert size <= 10 * 1024 * 1024, "deck exceeds 10MB!"
