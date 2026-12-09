# BhashaCare-AI — बोलकर इलाज (voice-first rural care)

> **Judges: no setup needed.** Open the app, tap 🎤, speak — the full
> patient → doctor → prescription loop works with **zero keys, zero signup**.
> Mock sign-in at `/login` is one tap. Real-mic script: `VOICE-TEST.md`.

Round 2 build (Healthcare access): patients **speak** symptoms in Hindi/Hinglish,
confirm by voice, join a doctor queue; doctors **dictate** prescriptions by voice;
patients **listen** to dosage audio. No typing, **no keys needed**.
Default UI language is English; 5 more Indian languages one tap away.

## Run (judges)

```bash
docker compose up --build
# → http://localhost:3000 (main screen, works with zero env/keys)
```

Local dev:

```bash
npm i
npm run db:seed   # 9 users + 3 cases + 2 Rxs + reminders/stock/notes (idempotent; also auto-seeds on boot)
npm run dev       # http://localhost:3000
```

Mock sign-in (no passwords) at `/login` — one tap, `?next=` redirect:
Patients Meena Devi / Ramesh Yadav / Lakshmi Devi ·
Doctors Dr. Sharma / Dr. Verma · Helpers ASHA Worker / Ravi Kumar ·
Caregivers Rohan Sharma (Meena's son) / Divya Iyer (Lakshmi's daughter).

## Finale roles & routes

- 📞 `/calls` — simulated care calls (patient rings in, speaks; deterministic
  engine replies line-by-line; red flags → safety line + family alert).
- 👪 `/family` — caregiver dashboard: meds + stock, 14-day chart, alerts,
  printable doctor report (linked patients only, via consent vault).
- 🧺 `/asha` — helper board: queue load, 7/30-day adherence, low stock,
  urgent calls, segments + CSV, medicine-plan wizard, family composer.
- 🔐 `/records` — patient consent vault: grant/revoke record access + audit trail.
- 🪞 Case detail now embeds the **translation console**: patient side +
  English clinical summary, both replayable, flip view, staff-editable note.
- 🏥 `/c/demo-clinic` — zero-install clinic QR entry with speak-to-switch language.

## Languages (6, offline)

Header switcher (default English): English · हिंदी · বাংলা · मराठी · తెలుగు · தமிழ்.
Every UI string, symptom label, spoken follow-up, Rx card and audio playback
follows the selected language (`lib/i18n.ts` hardcoded dictionaries — no keys,
no network). Voice recognition + TTS use the matching `*-IN` voice.
Structured content (symptoms, Rx, follow-ups, dosage audio) re-renders in the
viewer's language — a Hindi case is heard in Tamil with zero re-typing
("spoken in" badge marks the original). Free-text MT via LLM key is Round 3.

## Voice flow

`/` mic → live transcript → `POST /api/parse` → spoken follow-up → voice
“haan/na” confirm → `POST /api/cases` → `/doctor` queue → dictate Rx →
`POST /api/prescribe` → `/case/[id]` → **Listen** (Hindi TTS).

Key-gated upgrades (all optional): `STT_PROVIDER=wispr` + `WISPR_API_URL`/`WISPR_API_KEY`,
`LLM_API_KEY`. Unset → offline mode with "key not set" badge. See `.env.example`.

On-device backup (no keys, no Google): if the browser speech service is
unreachable, the mic auto-switches to a local Whisper model (one-time
download, cached, then fully offline). Pre-download it from the
"Mic trouble?" check on the home page, or set
`NEXT_PUBLIC_WHISPER_MODEL=Xenova/whisper-base` for better Hindi.

## Connect Wispr Flow (audio → text)

The mic uses the free browser recognizer by default. To switch it to Wispr's
Voice Interface API (100+ languages, filler-word cleanup):

1. Copy the Voice Interface **REST endpoint** + **API key** from the hackathon's
   Round 2 resources (or your Wispr dashboard).
2. Add to `.env` (never commit it):
   ```
   STT_PROVIDER=wispr
   WISPR_API_URL=<paste endpoint>
   WISPR_API_KEY=<paste key>
   ```
3. Restart (`docker compose up --build` or `npm run dev`). The case page badge
   flips from offline to **“Wispr Flow · voice-to-text”**, and the mic records
   audio and transcribes server-side (your key never reaches the browser).

Without both vars the app stays on the browser path — nothing breaks.
Verify without a mic: `POST /api/transcribe` with an audio file → JSON
`{transcript, confidence, provider:"wispr"}` (expect 503 until keys are set).

## Assign cases

Doctors and helpers reassign work from the queue card or case page
(`AssignBar`): pick any doctor/helper, or unassign. Queue filters:
all / mine / unassigned. Only doctors and helpers can be assignees
(patients and unknown ids → 400).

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
| GET/PATCH | `/api/cases/[id]` | / `{status, assigneeId}` (assignee must be doctor/helper, null unassigns) |
| GET | `/api/users` | mock roster (id, role, lang, email) |
| POST | `/api/parse` | `{transcript, lang}` |
| POST | `/api/transcribe` | multipart `{audio, lang?}` → `{transcript, confidence}` (503 without Wispr key) |
| POST | `/api/prescribe` | `{caseId, transcript}` |
| GET | `/api/flags` | — |
