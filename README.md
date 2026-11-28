# BhashaCare-AI — बोलकर इलाज (voice-first rural care)

Round 2 build (Healthcare access): patients **speak** symptoms in Hindi/Hinglish,
confirm by voice, join a doctor queue; doctors **dictate** prescriptions by voice;
patients **listen** to dosage audio. No typing, no English forms, **no keys needed**.

## Run (judges)

```bash
docker compose up --build
# → http://localhost:3000 (main screen, works with zero env/keys)
```

Local dev:

```bash
npm i
npm run db:seed
npm run dev
```

Mock sign-in (no passwords): **Meena Devi** (Patient) · **Dr. Sharma** (Doctor) ·
**ASHA Worker** (Helper) — one tap on the home screen. `/doctor` needs Doctor/Helper.

## Voice flow

`/` mic → live transcript → `POST /api/parse` → spoken follow-up → voice
“haan/na” confirm → `POST /api/cases` → `/doctor` queue → dictate Rx →
`POST /api/prescribe` → `/case/[id]` → **Listen** (Hindi TTS).

Key-gated upgrades (all optional): `STT_PROVIDER=sarvam` + `SARVAM_API_KEY`,
`LLM_API_KEY`. Unset → offline mode with “key not set” badge. See `.env.example`.

## Docs

- `SETUP.md` — fresh-machine runbook · `DEMO.md` — 3-min video script
- `plan.md` — full build plan (Phases 0–5) · `pitch-deck/` — submission PDF
- Demo video: _link added at submission_ · Live link: _optional_
- Quality gates: `npm test` (Vitest) · `npm run lint` · `npx tsc --noEmit` ·
  `npm run build` · `npm run qa` (full pipeline: hygiene, API, seed, Docker)

## API

| Method | Route | Body |
|---|---|---|
| GET | `/api/health` | — |
| GET/POST | `/api/cases` | `?status=` / create-case |
| GET/PATCH | `/api/cases/[id]` | / `{status}` |
| POST | `/api/parse` | `{transcript, lang}` |
| POST | `/api/prescribe` | `{caseId, transcript}` |
| GET | `/api/flags` | — |
