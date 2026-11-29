"""Export pitch-deck/BhashaCare.pptx -> pitch-deck/BhashaCare.pdf via PowerPoint.

Requires PowerPoint installed (present on the build machine). Judges never run
this — the committed PDF is the submission artifact.

Run: python scripts/export-deck-pdf.py
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PPTX = os.path.join(ROOT, "pitch-deck", "BhashaCare.pptx")
PDF = os.path.join(ROOT, "pitch-deck", "BhashaCare.pdf")


def main():
    import win32com.client

    ppt = win32com.client.Dispatch("PowerPoint.Application")
    try:
        pres = ppt.Presentations.Open(PPTX, WithWindow=False)
        try:
            pres.SaveAs(PDF, 32)  # ppSaveAsPDF
        finally:
            pres.Close()
    finally:
        ppt.Quit()
    size = os.path.getsize(PDF)
    print(f"wrote {PDF} ({size / 1024:.0f}KB)")
    assert size <= 10 * 1024 * 1024, "deck exceeds 10MB!"


if __name__ == "__main__":
    main()
