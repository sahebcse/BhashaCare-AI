# Finale deck — BhashaCare-AI (Scaler × Wispr, Round 2)

11 slides, 16:9, editable. Same theme as `../BhashaCare.pptx`
(Himalayan teal + sunrise amber, Calibri). Slide 1 merges the origin
story + all 4 Sandakphu photos (text left, 2x2 grid right); slides 2-10
are problem/stats → ask (same content as the base deck).

## Files

- `BhashaCare-finale.pptx` — the deck (5.7MB, under the 10MB QA cap)
- `BhashaCare-finale.pdf` — submission artifact (LibreOffice headless export)

## Rebuild

```bash
../video-venv/bin/python scripts/make-finale-deck.py   # regenerates the .pptx
soffice --headless --convert-to pdf --outdir pitch-deck/finale-deck \
  pitch-deck/finale-deck/BhashaCare-finale.pptx          # regenerates the .pdf
```

New-slide source: `scripts/make-finale-deck.py :: s2_origin`.
Photos: `pitch-deck/assets/{walk,trek,village,people}.jpg`.
