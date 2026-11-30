# Hyperframes project — BhashaCare final cut (manual editing)

Studio project for hand-placing the 6 face clippings over the 3-min demo.
Everything heavy (`assets/*.mp4`, `renders/`) stays on this machine — only the
composition files are committed.

## Open Studio

```bash
cd videos/hyperframes-bhasha
npx hyperframes@latest preview
# → http://localhost:3002 — drag clips on the timeline
```

## Timeline map

| Track | Content | Placed at |
|---|---|---|
| 0 | `base-3min.mp4` — full demo, muted | 0 → 180s (don't move) |
| 2–7 | `face-ch1…ch6.mp4` — your face per chapter | chapter windows (drag freely) |
| 8–13 | `audio/ch1…ch6.m4a` — your voice per chapter | same windows as its face box |

Chapter windows: ch1 5.5s · ch2 30s · ch3 55s · ch4 77.4s (check Studio — you moved it) ·
ch5 102.5s · ch6 131.25s (moved) · ch7 148.3s → 171.8 (closing message, appended).

## What you can do in Studio

- Drag a face clip left/right to retime it, or to another row
- **Drag its matching voice row (8–13) along with it** — face + voice travel
  as a pair (ch1 = tracks 2+8, ch2 = 3+9, … ch6 = 7+13)
- Drag the **right** handle to trim its end; drag the **left** handle of a
  face clip to front-trim into the source (`data-media-start` updates)
- Render when happy: `npx hyperframes@latest render -o renders/final.mp4 --fps 30`

## Limits (official)

- No splitting clips mid-source, no undo — duplicate the project folder before
  big experiments
- Each chapter's voice is its own file on its own track, so moving a pair
  keeps sync. If you change a chapter's length, trim the mate to match.

## Files

- `index.html` — the composition (this is what Studio edits)
- `hyperframes.json`, `package.json`, `meta.json` — scaffold defaults
- `assets/` — local-only video/audio (git-ignored, ~200MB)
- `renders/` — your exports (git-ignored)
