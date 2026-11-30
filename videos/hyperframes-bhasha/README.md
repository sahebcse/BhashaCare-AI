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
| 1 | `voice-final.m4a` — your voice, full length | 0 → 180s (locked; see note) |
| 2–7 | `face-ch1…ch6.mp4` — your face per chapter | chapter windows (drag freely) |

Chapter windows: ch1 5.5s · ch2 30s · ch3 55.0s · ch4 77.4s · ch5 102.5s · ch6 113.1s.

## What you can do in Studio

- Drag a face clip left/right to retime it, or to another row
- Drag the **right** handle to trim its end; drag the **left** handle of a
  face clip to front-trim into the source (`data-media-start` updates)
- Render when happy: `npx hyperframes@latest render -o renders/final.mp4 --fps 30`

## Limits (official)

- No splitting clips mid-source, no undo — duplicate the project folder before
  big experiments
- Audio is ONE locked track: if you move a face clip, its voice won't follow
  automatically. Tell me the new timestamps and I'll re-cut the audio in one
  command (`scripts/assemble-final.py` logic, ~2 min)

## Files

- `index.html` — the composition (this is what Studio edits)
- `hyperframes.json`, `package.json`, `meta.json` — scaffold defaults
- `assets/` — local-only video/audio (git-ignored, ~200MB)
- `renders/` — your exports (git-ignored)
