# BhashaCare-AI — FULL BUILD PLAN (Phase 0 → 5, Single Go)

> Source of truth: `C:\Users\csc\Documents\workspace\Sugam\wispr-hack.md` (Round 1 Idea/Prompt/Impact) + Round 2 rules (pasted in chat, 25 Nov).
> Scope lock: **Healthcare access theme. ONE voice-first core flow end-to-end. NOT a full product.**
> Core flow: **Patient speaks symptoms (Hindi/Hinglish) → spoken follow-up + voice confirm → doctor queue → doctor dictates prescription by voice → patient listens to dosage audio.**
> Explicitly OUT for Round 2: SOS/GPS dispatch, drone delivery, real-time video consult, chat, maps, IPFS uploads, reminders, resource pooling (all listed as Round 3 in deck).
> Build mode: single Next.js monorepo, **must boot with `docker compose up` and show main screen with NO secret keys**. No working keys committed; `.env.example` only.
> Quality bar: **voice-first, zero-typing path works keyless; responsive mobile-first (ASHA worker phones); Hindi-first UI.**

---

## 0. What we are building (matched to Round 1 + Round 2 brief)

| # | Round 2 requirement | Solution module | Key demoable output |
|---|---------------------|-----------------|---------------------|
| 1 | Main task done by speaking | Patient voice intake (Web Speech API, no keys) | Mic → live transcript → structured symptom card |
| 2 | Voice-first, not form-first | Spoken follow-up + voice confirm ("haan / nahi") | TTS question, voice-gated case creation |
| 3 | Working prototype, one flow E2E | Doctor queue + voice-to-prescription | Dictated Rx → structured card |
| 4 | Non-literate users included | Audio prescription playback (Hindi TTS) | "Listen" button reading dosage aloud |
| 5 | Runs with Docker Compose, no keys | Single-service compose + `node:sqlite` | Cold `compose up` → main screen, key-gated features show "key not set" |
| 6 | Submissions | Public repo + YouTube ≤3 min + PDF deck + optional live link | All four artifacts in Phase 5 |

One DB, one Case graph:
`MockUser → Case → SymptomSet → Prescription → AudioPlayback`
`Case(id, patientId→MockUser, lang, transcript, symptoms JSON, severity, status: new|queued|done, followUpQ, createdAt) → Prescription(id, caseId, items[{name,dose,freq,days}], instructionsHi)`

Third-party deps (all optional, all with local fallback — deck must list cost/availability risk):
- **Voice in (default):** browser `SpeechRecognition` (`hi-IN`/`en-IN`) — free, no key.
- **Voice in (upgrade):** Wispr Flow Voice Interface API behind `STT_PROVIDER=wispr` + `WISPR_API_URL`/`WISPR_API_KEY` — if missing → browser path + "key not set" badge.
- **Voice out:** `speechSynthesis` (`hi-IN`) — free, no key.
- **Structuring:** `lib/parse-hinglish.ts` local parser (default) → optional LLM (`LLM_API_KEY`) for entity extract; missing key → local parser, demo never breaks.

---

## 1. Tech stack (locked — latest stable)

| Layer | Choice | Why / billing note |
|---|---|---|
| App | Next.js 15.x App Router, React 19, TypeScript 5.7, Tailwind CSS v4 | One service, one port, `output: standalone` for Docker |
| DB | `node:sqlite` (Node 22 built-in) + tiny `lib/db.ts` DAL, file on Docker volume | Zero deps, zero native builds, zero-config for judges |
| Auth | **Mock sign-in only** — seeded users, no passwords, no OAuth, no Firebase | Nobody wants signup in a demo; see §4 |
| Validation | Zod on all forms + APIs | Prevents bad demo input |
| State/data | Server Components + Route Handlers | No extra backend process |
| Voice | `lib/voice.ts` wrappers over Web Speech API + `STT_PROVIDER` switch | Keyless default, pluggable upgrade |
| NLU | `lib/parse-hinglish.ts` (symptom/duration/severity/dosage regex, Hinglish) | Works offline; LLM path optional |
| Uploads | None for Round 2 | Cut scope |
| Tests | Vitest + Testing Library (unit) + manual browser checklist per phase | Fast, local |
| Seed | `scripts/seed-demo.ts` (tsx) — 1 doctor, 3 demo cases, 2 sample Rxs | One-command demo data |
| Animations | CSS keyframes + inline SVG (mic pulse, waveform, Raksha-style dividers) | Light, no heavy assets |
| Docker | Multi-stage `Dockerfile` + single-service `docker-compose.yml`, `HEALTHCHECK` on `/api/health` | `docker compose up --build` is the judge command |

Node: 22 LTS. Package manager: npm.

---

## 2. Folder structure (create exactly this)

```
BhashaCare-AI/  (repo root = C:\Users\csc\Documents\workspace\BhashaCare-AI)
  app/
    page.tsx                        # / patient voice intake (default route = main screen)
    doctor/page.tsx                 # /doctor queue + voice Rx dictation
    case/[id]/page.tsx              # case detail + Listen button
    api/
      health/route.ts               # 200 {ok:true} — Docker HEALTHCHECK + QA gate
      cases/route.ts                # GET list / POST create
      cases/[id]/route.ts           # GET one / PATCH status
      parse/route.ts                # POST {transcript,lang} → symptoms + followUpQ
      prescribe/route.ts            # POST {caseId,transcript} → Rx card
      flags/route.ts                # exposes effective provider flags (browser vs key-backed)
  components/
    voice/MicButton.tsx             # big mic, listening state, waveform
    voice/TranscriptView.tsx        # interim + final transcript
    voice/ConfirmBar.tsx            # voice "haan/na" + tap fallback
    voice/ListenButton.tsx          # TTS playback of dosage
    case/SymptomCard.tsx, RxCard.tsx, KeyBadge.tsx  # "key not set" badge
    ui/* (Button, Card, Badge, Toaster)
    layout/AppShell.tsx, MockUserBar.tsx
  lib/
    db.ts                           # node:sqlite open/migrate/seed hooks
    mock-users.ts                   # seeded demo users (see §4)
    voice.ts                        # recognition + synthesis wrappers, confidence gate
    parse-hinglish.ts               # pure parser (symptoms, duration, severity, dosage)
    providers.ts                    # STT/LLM switch: env present? use it : local fallback
    validators.ts                   # zod schemas
  scripts/
    seed-demo.ts
    qa.sh                           # QA pipeline entry (see §8)
  tests/unit/*.test.ts
  docker-compose.yml (judges start with this exact filename)
  Dockerfile
  .dockerignore
  .env.example
  README.md, SETUP.md (judge runbook), DEMO.md (3-min script)
  pitch-deck/BhashaCare.pdf         # exported deck (source alongside)
```

---

## 3. Data model (final — SQLite DDL in `lib/db.ts`)

```
MockUser(id TEXT PK, name, role: PATIENT|DOCTOR|HELPER, lang: hi|en, createdAt)
Case(id TEXT PK, patientId→MockUser, lang, transcript TEXT, symptoms JSON[{key,labelHi,labelEn}],
     durationDays INT?, severity: LOW|MEDIUM|HIGH, followUpQ TEXT?, status: new|queued|done, createdAt)
Prescription(id TEXT PK, caseId→Case UNIQUE, items JSON[{name,dose,freqHi,freqEn,days}],
     instructionsHi TEXT, instructionsEn TEXT?, needsKey BOOLEAN default 0, createdAt)
```

Rules:
- Case created ONLY after voice confirm (transcript "haan"/"yes"/tap Confirm) — never on partial transcript.
- Confidence < 0.7 → re-prompt aloud ("maaf kijiye, phir se boliye"), never guess dosage.
- `needsKey=1` rows only when a provider-backed enrichment ran; default path stays keyless.

---

## 4. Auth — mocked (mirrors wedding-project pattern, no signup friction)

No passwords, no OAuth, no Firebase. Landing shows **"Continue as…"** cards and a dedicated **`/login`** page (role-grouped one-tap cards + email lookup + `?next=` redirect), mirroring the wedding login UX.

Seeded roster (7 demo users, `lib/mock-users.ts`):
- Patients: Meena Devi (`patient@demo.in`, hi), Ramesh Yadav (`ramesh@demo.in`, hi), Lakshmi Devi (`lakshmi@demo.in`, ta)
- Doctors: Dr. Sharma (`doctor@demo.in`, hi), Dr. Verma (`verma@demo.in`, en)
- Helpers: ASHA Worker (`asha@demo.in`, hi), Ravi Kumar (`ravi@demo.in`, bn)

Implementation: `lib/mock-users.ts` + `MockUserBar` (localStorage `bhasha-user`), `RoleGate` equivalent: `/doctor` requires DOCTOR or HELPER, patient pages open to all (judges land straight in). Switching user = one tap, no reload data loss. Documented in README + SETUP. Real auth listed as Round 3.

---

## 5. UI/UX bar (non-negotiable, every phase)

- Responsive 360px → 1440px, no horizontal scroll, touch targets ≥56px on mic path (elderly users). Test at 360×800, 768×1024, 1440×900.
- Theme: clean clinical white + deep teal + warm orange accents; Devanagari-first type scale; mic button always visible above fold.
- Motion: mic pulse ring, live waveform bars, count-up on queue, shimmer on parse. `prefers-reduced-motion` respected.
- A11y: every voice step has tap fallback + transcript visible; focus rings; contrast AA; TTS rate control.
- Performance: no external fonts blocking; `next/image` unused (SVG only); skeleton loaders on parse.

---

## 6. Voice wiring (exact)

**`lib/voice.ts`:**
- `startListening({lang, onInterim, onFinal})` — `SpeechRecognition`, `continuous=false`, `interimResults=true`; 1.5 s silence auto-finalize so elderly aren't cut off; `onerror` → friendly Hindi retry prompt.
- `speak(text, lang)` — `speechSynthesis`, prefer `hi-IN` voice, rate 0.95.
- `confirmByVoice()` — listens for haan/yes vs nahi/no; timeout 8 s → tap fallback appears (never blocks).

**`lib/parse-hinglish.ts` (pure, fully unit-tested):**
- Symptoms: bukhar/fever, sardi/cold, khansi/cough, sar dard/headache, pet dard, chakkar/dizziness, BP, sugar, saans/breathing, ulti/vomit, dast/loose motion.
- Duration: "kal raat se / 3 din se / hafte bhar" → days int.
- Severity: red flags (chest pain, unconscious, bleeding, accident, saans nahi) → HIGH + SOS-style banner (routes to "call nearest clinic" note — full SOS is Round 3).
- Dosage (doctor side): "Paracetamol 650 subah shaam 3 din" → `{name, dose, freqHi, days}`.

**`lib/providers.ts`:** reads `STT_PROVIDER`, `WISPR_API_URL`, `WISPR_API_KEY`, `LLM_API_KEY`; `/api/flags` exposes `{stt:'browser'|'wispr', llm:'local'|'key-backed'}`; UI `KeyBadge` shows "key not set — using offline mode" whenever keyless (this is a *feature* for judges).

---

## 7. PHASES — build in order, no skipping, sign-off each before next

> Global commands: `npm run dev`, `npm run db:seed`, `npx vitest run`, `npm run qa`.
> Browser tests = Chrome (mic allowed), 3 viewports, console clean.

### PHASE 0 — Scaffold + Mock auth + Shell + Seed + Docker skeleton (foundation)

Build:
- Next.js 15 + TS + Tailwind v4 + Zod + Vitest; `output: standalone`.
- `lib/db.ts` (§3 DDL), `lib/mock-users.ts` (§4), `MockUserBar`, `AppShell` (nav, role badge, mobile layout), toasters.
- `scripts/seed-demo.ts` (7 users + 3 cases + 2 Rxs, idempotent; auto-seeds on boot so fresh Docker volumes work with zero manual steps).
- `docker-compose.yml` + `Dockerfile` + `/api/health` + `.env.example` (all optional keys blank) + README skeleton.
- Unit: mock-user switch, validators reject empty transcript, seed idempotent (run twice → same counts).

Browser tests:
1. 360/768/1440 — shell no overflow, user cards tappable.
2. Continue as each seed user → correct landing; `/doctor` as patient → friendly gate message.
3. Reload → user persists (localStorage).

Sign-off (100%):
- [ ] `npm i && npm run db:seed && npm run dev` boots clean from fresh clone
- [ ] 3 mock users switch with one tap, no password, persists on reload
- [ ] `docker compose up --build` shows main screen (even before later phases exist, shell renders)
- [ ] Unit tests pass, viewports pass, zero console errors

### PHASE 1 — Patient voice intake (the heart of the demo)

Build:
- `/` patient page: `MicButton` → `TranscriptView` (interim+final) → `POST /api/parse` → `SymptomCard` + spoken `followUpQ` → `ConfirmBar` (voice haan/na + tap) → `POST /api/cases` → "queued" state.
- `lib/voice.ts` + `lib/parse-hinglish.ts` + `/api/parse` + `/api/cases`.
- Seed: 5 Hinglish transcripts incl. `kal raat se tez bukhar aur sar dard`.

Unit (≥14 cases): each symptom keyword (Hindi+English), duration phrases → days, HIGH red-flags, LOW/MEDIUM grading, dosage untouched here, empty transcript rejected, re-parse idempotent.

Browser:
1. Speak/record sample → transcript → symptom card + Hindi question spoken aloud.
2. Say "haan" → case queued; say "nahi" → back to mic, nothing saved.
3. Confidence-fail simulation (mumble) → polite re-prompt, no case created.
4. Mobile 360px: mic ≥56px, transcript readable, no overflow.

Sign-off:
- [ ] Zero-typing path works E2E in Chrome with mic
- [ ] Tap fallback always present but never required
- [ ] No case saved without explicit confirm
- [ ] Tests + viewports + console clean

### PHASE 2 — Doctor queue + voice-to-prescription

Build:
- `/doctor`: queue list (`GET /api/cases?status=queued`) with severity pills → case open → MicButton (doctor mode) → `POST /api/prescribe` → `RxCard` (items + Hindi instructions) → Mark done (`PATCH /api/cases/[id]`).
- Doctor dictation parsed by same Hinglish engine (medicine names passthrough + dose/freq/days structuring).

Unit (≥10): "Paracetamol 650 subah shaam 3 din" → structured; multi-drug split; missing dose → `dose:null` + "confirm dose" flag (never invent); done-transition guards.

Browser:
1. Doctor opens queued case → dictates Rx → card appears with Hindi instructions.
2. Incomplete dictation → flagged field, not silently filled.
3. Mark done → disappears from queue, appears in case detail.

Sign-off:
- [ ] Dictate → structured Rx < 3 s perceived (skeleton + streaming transcript)
- [ ] Never invents dosage; flags gaps
- [ ] Queue counts exact vs seed
- [ ] Tests + viewports + console clean

### PHASE 3 — Case detail + audio playback + flags

Build:
- `/case/[id]`: summary + `RxCard` + `ListenButton` (Hindi TTS dosage) + `KeyBadge` states.
- `/api/flags` + provider switch UI (shows current mode; toggling to key-backed without key → clean "key not set" notice).
- HIGH-severity banner ("urgent — clinic jaayein") without claiming full SOS.

Unit (≥6): TTS text builder (dose→Hindi sentence), flag resolution (no env → browser/local), HIGH banner triggers.

Browser:
1. Patient taps Listen → Hindi audio plays dosage at clear rate.
2. Remove `.env` entirely → app still boots, badges show offline mode.
3. HIGH case shows urgent banner, no crash.

Sign-off:
- [ ] Audio playback intelligible, replayable, rate control works
- [ ] No-key boot verified (delete `.env`, restart, main screen renders)
- [ ] Tests + viewports + console clean

### PHASE 4 — Docker hardening + SETUP + DEMO + deck (ship)

Build:
- Production Dockerfile tuning (non-root, layer cache, standalone trace), `HEALTHCHECK`, compose volume for sqlite, cold-start < 30 s.
- `SETUP.md` (fresh-clone runbook: prereqs, `docker compose up --build`, mock users table, keys-optional table, troubleshooting, reset), `README.md` (problem → solution → voice flow → deps/cost-risk → setup link → demo link slots), `DEMO.md` 3-min script.
- `pitch-deck/BhashaCare.pdf` (problem/solution, market, deps + cost/availability risks, GTM, Round 3 plan; text-readable).
- Full `npx vitest run` green + full browser pass (all pages × 3 viewports).

Sign-off (project DONE):
- [ ] Fresh machine: `docker compose down -v && docker compose up --build` → main screen, full voice loop, NO keys
- [ ] With keys (if provided): provider paths verified; removing keys degrades gracefully
- [ ] 3-min demo runs verbatim: speak → confirm → queue → dictate → listen
- [ ] README + SETUP.md + DEMO.md complete; repo public; video unlisted/public ≤3 min; PDF ≤30 pp / 10 MB

### PHASE 5 — QA pipeline (verifies every expectation in this file)

Build `scripts/qa.sh` + `npm run qa` — must be green before submit. It asserts:
1. **Repo hygiene:** `.env` absent (or gitignored), `.env.example` lists every `process.env.*` used in code (grep check), no `API_KEY=sk-` patterns in git history (`git log -p | grep`).
2. **Docker cold boot:** `docker compose down -v && docker compose up --build -d`, poll `/api/health` ≤60 s → 200, main screen `/` → 200, `/doctor` → 200.
3. **No-key behavior:** with empty env, `/api/flags` → `{stt:'browser', llm:'local'}`; `/api/parse` on seed transcript returns symptoms (no 500).
4. **Data:** seed idempotent (counts stable across two runs); validators reject empty transcript / empty Rx (400s, not 500s).
5. **Tests:** `npx vitest run` exit 0; coverage of `parse-hinglish` ≥90% lines.
6. **Contract:** every route in §2 table responds (health/cases/parse/prescribe/flags); `KeyBadge` renders when keyless.
7. **Artifacts:** `pitch-deck/BhashaCare.pdf` exists ≤10 MB; README contains `docker compose up`, mock-users table, demo link placeholder; YouTube URL present in submission checklist (manual tick + `DEMO.md` match).

Sign-off:
- [ ] `npm run qa` green on clean checkout
- [ ] Every checkbox in Phases 0–4 re-verified (regression)
- [ ] Submission checklist complete: public repo ✓, video ✓, PDF ✓, (optional live link ✓/skipped)

---

### PHASE 6 — Mock login page + 6-language i18n + case assignment (post-MVP extension)

Build:
- Homepage (Sugam-style): hero + **4 benefit boxes** (Speak Symptoms → mic flow, My Prescriptions → last case audio, Doctor Queue, Mock Login → `/login`). Mock sign-in lives ONLY on `/login` — the header shows a login link, never user cards. Boxes route logged-out users to `/login?next=/`.
- `/login`: role-grouped one-tap cards for 7 onboarded users (2 doctors, 2 helpers, 3 patients) + email lookup; `?next=` redirect; mirrors wedding login UX without passwords.
- `lib/i18n.ts`: hardcoded 6-language dictionaries (en/hi/bn/mr/te/ta — offline, zero keys) + `LanguageProvider`/`LanguageSwitcher` (localStorage `bhasha-lang`) + clinical labels (17 symptoms, 6 follow-ups, 7 freq patterns, per-language Rx sentences). All UI chrome, symptom pills, follow-ups, Rx cards and TTS use the selected language.
- **Wispr Flow Voice Interface (audio → text):** set `STT_PROVIDER=wispr` + `WISPR_API_URL` + `WISPR_API_KEY` (from hackathon Round 2 resources). `lib/wispr.ts` posts multipart audio server-side (key never reaches the browser); `POST /api/transcribe` returns `{transcript, confidence}` (503 `not-configured` without keys, never 500); mic auto-switches via `/api/flags` (`startListeningAuto`). Without keys the free browser path runs unchanged.
- `lib/parse-hinglish.ts`: emits `followUpKey` + `freqKey` (storage schema unchanged — keys re-derived client-side via `followUpKeyFor`); voice layer maps lang → BCP-47 (`hi-IN`…`ta-IN`).
- Assignment: `cases.assigneeId` (auto-migrated), `GET/PATCH /api/cases/[id]` joins + validates (DOCTOR|HELPER only, null unassigns), `GET /api/users` roster, `AssignBar` on queue cards + case detail, queue filters (all/mine/unassigned).
- Unit (≥14 new): i18n dictionary completeness (all 6 langs share the EN key set), fallback rules, BCP-47 map, symptom/follow-up/freq labels per lang, rxSentence per lang, assign/transfer/unassign, invalid assignee (patient/unknown → 400), status-400 contract.

Browser:
1. `/login` shows 7 users in 3 groups; one tap signs in; unknown email shows error.
2. Switch language → every string changes (home/doctor/case/login), TTS speaks the new language.
3. Doctor assigns case to Dr. Verma → badge updates; transfer to helper; unassign.

Sign-off:
- [ ] 74+ tests green, tsc + lint clean, prod build clean
- [ ] Full voice loop passes in Tamil/Bengali UI (tap fallback path)
- [ ] `npm run qa` green incl. coverage gate

---

## 8. Build order (one go, stop only on red)

0 → 1 → 2 → 3 → 4 → 5 → 6. Do not start next phase until current sign-off boxes ticked + `vitest` green + browser viewports clean. If a phase fails, fix in place (no forward patching).

## 9. Risks + fallbacks

- Mic denied / non-Chrome → tap-to-type fallback present, voice remains primary path; note in README.
- Web Speech needs internet → documented; local parser still offline; provider upgrade path in deck.
- Accents/noise → confidence gate + re-prompt; dosage never guessed.
- Docker slow on judges → standalone image, slim base, volume-cached sqlite; live link optional bonus only.
- Time (<3 days solo) → scope frozen at §0 table; anything extra goes to "Round 3" slide, not code.

---

*Next: build Phase 0 exactly per §7, then proceed sequentially. Voice path must stay keyless-working every phase — no key-gated styling carried forward.*
