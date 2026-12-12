# BhashaCare-AI — Fresh-PC Setup & Handover Guide

Voice-first rural telemedicine (Hindi/Hinglish + 5 more languages): patients **speak**,
doctors **dictate**, ASHA workers and families follow along. Single Next.js 16 +
`node:sqlite` monolith — no external database, no build farm.

> Start here on any new laptop. If you only need the 2-minute judge run, jump to
> §6. For the one-go demo script, see §7.

---

## 1. What has been built

### Patient side (voice-first, zero typing required)
- **3-turn chat intake** (`/`): speak or type symptoms → follow-up question → answer →
  second follow-up → review → confirm. Transcript merges across turns; bare
  *"haan/yes"* is mapped to the asked symptom; per-utterance language detection
  keeps replies and TTS in the patient's spoken language, not the UI language.
- **STT chain**: free browser speech → Sarvam `saaras` (6 languages, keyed) →
  on-device Whisper fallback. Mic chooser (persisted), live level meter, 10-second
  self-diagnosis, typed fallback everywhere.
- **Natural TTS**: browser voices, or Sarvam `bulbul` per-language voice when keyed
  (`speakSmart` picks the reply's language, never a wrong-language robot voice).
- **Records** (`/records`, patient-only): upload past reports (PDF/photos, 5 MB each,
  unlimited), view/download/delete them, plus full doctor-prescription history.
  Upload = consent — no grant paperwork.
- **Reminders** (`/reminders`): dose clock with tap + voice acknowledgement, stock
  tracking, family alerts. **Calls** (`/calls`): simulated care-call engine with
  red-flag path.

### Doctor side
- **Queue** (`/doctor`): filter (all/mine/unassigned/urgent), assign/transfer,
  dictate Rx by voice or typing with **LLM medicines-vs-advice split**, per-bullet
  **4-field editor** (name/dose/schedule/days, each with its own mic + confirm
  toggle), gated Done (locked until every bullet is confirmed), server re-validation.
- **Never invents**: unknown drug / missing dose flags the bullet (`blocked`) instead
  of guessing.
- **Case view** (`/case/[id]`): transcript, symptoms, severity, discussion-recap
  bullets (LLM), attached **past reports**, printable/shareable **prescription pad**
  (print CSS + Copy-for-WhatsApp text + doctor signature), on-demand
  **translation** of advice/recap into any of the 6 UI languages, clinical notes +
  translation console, message log, assign bar.

### ASHA / family
- **ASHA board** (`/asha`, helpers + doctors): field analytics (queue load, 7/30-day
  adherence, low stock, red-flag calls), alerts feed, message composer to families.
- **Family board** (`/family`, caregivers + staff): linked patients, meds + stock,
  14-day chart, calls, alerts, printable doctor report. Consent-grant backed.

### Platform
- **Role-sanitized home + nav**: each role sees only its own doors (patient →
  intake/prescriptions/records/calls; doctor → queue; helper → queue + ASHA;
  caregiver → family). Page/API guards unchanged — deep links keep working.
- **Mock auth** (no passwords, 9 demo users — see §8), consent vault with revoke +
  audit trail, 6-language UI (en/hi/bn/mr/te/ta, English default).
- **Hardcoded Meena end-to-end case** (seeded, invisible as "demo"): live queued
  case `case-m04` (unassigned, CBC report attached) for the live dictation moment,
  closed `case-m03` with a detailed 3-medicine Rx + advice, 2 real PDF reports,
  1 ASHA field note.
- **QA gate** (`npm run qa`): tsc clean, 210 vitest green, production build + boot,
  keyless behavior, seed idempotency, parse coverage ≥90%, deck PDF present.

---

## 2. Prerequisites (other PC)

| Need | Version / note |
|---|---|
| Node.js | **22+** (uses built-in `node:sqlite`; check with `node --version`) |
| npm | ships with Node |
| Git | any recent |
| Browser | Chrome/Edge/Brave (mic needs localhost permission) |
| Docker | optional — only for the `docker compose` judge path |
| Keys | optional — app fully demos keyless (see §4) |

---

## 3. Set up on the new laptop

```bash
git clone <repo-url> BhashaCare-AI
cd BhashaCare-AI
npm ci            # clean install from the lockfile
```

Copy your `.env` from the old laptop into the **project root** (same relative spot —
see §5), then:

```bash
npm run dev       # → http://localhost:3000
```

First boot auto-seeds everything (users, queue, Meena's case + reports + Rx).
No seed script needed (`npm run db:seed` is only for local resets).

---

## 4. Tokens / keys

Every variable is **optional**. Missing key ⇒ free fallback + a "key not set" badge
— never a crash. All live in `.env` (see `.env.example` for the full template).

| Variable | Where to take it | Enables | Without it |
|---|---|---|---|
| `SARVAM_API_KEY` | https://dashboard.sarvam.ai (free plan) | `saaras` STT in 6 languages + `bulbul` natural TTS | browser speech + browser voices |
| `LLM_API_KEY` (+ `LLM_BASE_URL`, `LLM_MODEL`) | Any OpenAI-compatible endpoint. Known-good free: Google AI Studio → `https://generativelanguage.googleapis.com/v1beta/openai/` + `gemini-3.5-flash-lite` | NLU symptom parsing, Rx/advice split, recap bullets, translation | local Hinglish parser (still fully usable) |
| `STT_PROVIDER` | literal: `browser` (default) / `sarvam` / `wispr` | forces an STT engine; blank = auto-upgrade when keys exist | — |
| `WISPR_API_KEY` + `WISPR_API_URL` | Wispr dashboard / hackathon Round-2 resources (**both** required) | Wispr Flow STT | browser path |
| `TELEPHONY_API_KEY` | telephony provider (Round-3) | real reminder calls | simulated in-browser calls |
| `WHATSAPP_API_KEY` | WhatsApp/SMS provider (Round-3) | real caregiver alerts | local message log |
| `SQLITE_PATH` | a file path | custom DB location (default `./data/bhasha.db`; compose sets `/app/data/bhasha.db`) | — |
| `PORT` | a port | web port (default `3000`) | — |

After adding/changing keys: **restart the dev server** (it reads `.env` at boot).

---

## 5. Copying `.env` to the other laptop

The file lives at the **project root**:

- Old laptop: `BhashaCare-AI\.env`
- New laptop: paste as `BhashaCare-AI\.env` (same relative location — next to
  `package.json`, `docker-compose.yml`, `.env.example`)

Copy it by USB drive / shared folder / secure chat — never email it in the open,
and **never commit it** (`git check-ignore .env` must print `.env`; `npm run qa`
fails if a key ever lands in git history).

Verify on the new machine — open `http://localhost:3000/api/flags`:

```json
{"stt":"sarvam","llm":"key-backed","sarvamConfigured":true,"llmConfigured":true,...}
```

`stt:"sarvam"` + `llm:"key-backed"` = keys live. `browser`/`local` = keyless mode.

---

## 6. Run it

| Mode | Command | Notes |
|---|---|---|
| Dev (daily use) | `npm run dev` | hot reload, http://localhost:3000 |
| Production (judge-like) | `npm run build` then `npm run start` | same port; uses `.env` |
| Docker (judge boot) | `docker compose up --build` | keyless OK; pass keys via shell env or `.env` (compose forwards `STT_PROVIDER/WISPR_*/LLM_API_KEY`) |

Before a judging run: `npm run qa` (stashes `.env` first — QA asserts the checkout
itself carries no keys — then restore it). Expect `QA GREEN`.

---

## 7. One-go demo script (judge flow, ~3 min)

1. **Meena (patient)** — Mock login → Meena Devi → Records: 2 PDFs + Rx history.
   Home → Speak Symptoms → answer 2 follow-ups → confirm → case queued.
2. **Sharma (doctor)** — login → Doctor Queue → `case-m04` (Unassigned) → assign
   to self → read transcript + open CBC report → Dictate Rx → confirm each bullet
   → Save → Done → case closed. Open the case: pad, recap, reports, translate.
3. **ASHA Worker (helper)** — ASHA board: queue load, adherence, Meena's field-note
   alert → send a family message.
4. **Rohan (caregiver)** — Family board: Meena's meds, stock, 14-day chart.
5. Back to **Meena → Records**: the new prescription is already in her history.

Login is mock (user list on `/login`, no passwords).

---

## 8. Demo accounts

| Who | Sign in as | Role |
|---|---|---|
| Meena Devi | `patient@demo.in` | PATIENT (hi) |
| Ramesh Yadav | `ramesh@demo.in` | PATIENT (hi) |
| Lakshmi Devi | `lakshmi@demo.in` | PATIENT (ta) |
| Dr. Sharma | `doctor@demo.in` | DOCTOR (hi) |
| Dr. Verma | `verma@demo.in` | DOCTOR (en) |
| ASHA Worker | `asha@demo.in` | HELPER (hi) |
| Ravi Kumar | `ravi@demo.in` | HELPER (bn) |
| Rohan Sharma | `family@demo.in` | CAREGIVER (hi) |
| Divya Iyer | `divya@demo.in` | CAREGIVER (ta) |

---

## 9. Troubleshooting

- **Port in use** (`EADDRINUSE :3000`): kill the old `node` process or set `PORT=3999`.
- **Blank/stale page after `git pull`**: hard refresh (`Ctrl+Shift+R`) for the new bundle.
- **Mic blocked**: click the mic icon in the address bar → allow; typed fallback always works.
- **Sarvam 429/quota errors**: by design the app falls back to browser voice (watch the
  dev terminal `[stt:sarvam]` lines). Transcription language always = UI dropdown.
- **`.env` edited but nothing changed**: restart `npm run dev` (env loads at boot).
- **`npm run qa` refuses**: it boots its own server on `:3999` — free that port first;
  and move `.env` out before running QA, restore after.
- **Node < 22**: `node:sqlite` won't load — upgrade Node, delete `node_modules`, `npm ci`.

---

## 10. Portability proof (done 12 Dec 2026)

This exact flow was validated end-to-end from a clean clone (no dev machine state):
`git clone` → `npm ci` (473 pkgs) → `tsc` clean → 210/210 vitest green →
`npm run build` clean → keyed production boot on a fresh DB →
`/api/flags` = `sarvam` + `key-backed`, 5 seeded cases, 2 PDF reports,
`case-m04` queued/unassigned/Rx-free, home 200. `docker compose config` parses.
Note: with `output: "standalone"`, `npm run start` serves fine but prints a
warning suggesting `node .next/standalone/server.js` — either works.
