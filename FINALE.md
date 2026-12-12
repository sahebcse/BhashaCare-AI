# BhashaCare — Finale Presentation Pack
*Scaler × Wispr Flow · India Runs on Voice · Finale 13 Dec · EOD brief*

One line: **voice-first rural telemedicine where patients speak, doctors dictate,
and nobody needs to read English** — running locally with zero keys, demoed live
on Sarvam's free plan.

---

## 1. What each role gets — top 10 features + build status

Legend: ✅ Live now · 🟡 Partial (works, finishing in sprint) · ❌ Pending (Round-3 / post-finale)

### Patient (Meena Devi · `patient@demo.in`)
| # | Feature | Status | Notes |
|---|---|---|---|
| 1 | Voice symptom intake (mic → transcript → symptom card) | ✅ | Browser SR → Sarvam (16 kHz mono WAV, Anvaya-identical bytes) → on-device Whisper fallback; **Devanagari-native parser** (Sarvam returns Hindi script); never dead-ends |
| 2 | Spoken follow-up + voice confirm ("haan / nahi") | ✅ | TTS question **in the patient's spoken language** (auto-detected), voice-gated case creation |
| 3 | Case tracking (queued → done) | ✅ | Server-enforced: patients see only their own cases |
| 4 | Audio prescription + shareable pad | ✅ | Browser TTS keyless; **Sarvam bulbul natural voice when keyed**; clinic pad (patient + doctor + symptom bullets + Rx table) with Print-to-PDF + Copy-for-WhatsApp |
| 5 | Translation console (patient side + replay + flip view) | ✅ | Face-to-face exam mode |
| 6 | Care calls (ring in, speak check-ins, red-flag safety line) | ✅ | Deterministic script; "call 108" + family alert on red flags |
| 7 | My Prescriptions shortcut (last case) | ✅ | One tap from home |
| 8 | Medicine reminders + dose clock | ✅ | Tap + voice ack per slot ("le li / nahi li / baad mein"); stock + family alerts follow |
| 9 | Consent vault (grant / revoke / who-viewed audit) | ✅ | Patient-owned; caregivers go dark on revoke |
| 10 | QR clinic entry (zero-install, speak-to-switch language) | ✅ | Waiting-room QR → guided entry |
| + | 6-language UI (en/hi/bn/mr/te/ta), offline dictionaries | ✅ | Every string switches; TTS follows |

### Doctor (Dr. Sharma · `doctor@demo.in`)
| # | Feature | Status | Notes |
|---|---|---|---|
| 1 | Severity-triaged queue + all/mine/unassigned filters | ✅ | Live counts, refresh-proof |
| 2 | Voice-to-prescription dictation | ✅ | Mic or typed; spoken language auto-detected (English stays English); Hinglish dosage parser; medicines auto-split from advice |
| 3 | Structured Rx card (dose / frequency / days) | ✅ | Never invents a dose |
| 4 | Rx validation gate (unknown drug / missing dose → clarify) | ✅ | Wired into `/api/prescribe` (`blocked` flag); per-bullet 4-field confirm required to close |
| 5 | Clinical-note editor (English OPD summary) | ✅ | Saved per case, printable |
| 6 | Case assignment / transfer among doctors + helpers | ✅ | Server-validated roles |
| 7 | Translation console (doctor side + both-way replay) | ✅ | |
| 8 | Family + ASHA board access (adherence, stock, urgent calls) | ✅ | Full-population view |
| 9 | Mark-done + audit trail | ✅ | |
| 10 | Red-flag visibility (HIGH banners, call alerts) | ✅ | GPS-tagged SOS dispatch ❌ (Round 3) |

### Helper / ASHA (ASHA Worker · `asha@demo.in`)
| # | Feature | Status | Notes |
|---|---|---|---|
| 1 | Field board: queue load, 7/30-day adherence, segments | ✅ | With CSV export |
| 2 | Medicine-plan wizard (pharmacy setup by voice) | ✅ | Creates reminders + stock rows |
| 3 | Family composer (caregiver alerts) | ✅ | In-app log now; WhatsApp send key-gated 🟡 |
| 4 | Call monitoring (all patient calls + turns) | ✅ | |
| 5 | Queue + assignment (triage support) | ✅ | |
| 6 | Consent visibility (who granted what) | ✅ | Read-only |
| 7 | Voice filing for patients (proxy intake) | ✅ | Staff may file for anyone |
| 8 | QR clinic entry guidance | ✅ | Static demo clinic; management console ❌ |
| 9 | Low-stock alerts | ✅ | View + badges; auto-indent ❌ |
| 10 | Emergency escalation path | 🟡 | In-app 108 + family alert live; GPS + NGO dispatch ❌ |

### Deliberately out (say it before judges ask)
Video consult, slot booking UI, real telephony dial-out, pharmacy medicine-API
cross-check, PWA offline sync. All listed as Round-3 on one slide — scope
discipline, not missing homework.

---

## 2. How the finale is scored — and where we win

### Round 1 · Mentors (100 pts, everybody)
| Criterion | Wt | Our play |
|---|---|---|
| Build depth (logic, data, fallbacks beyond APIs) | 50% | Local Hinglish parser + regex dosage engine; deterministic call script (code owns it, LLM only reads); validation layer; **3-engine STT chain** (Sarvam → browser → on-device Whisper); keyless-first with graceful flags |
| Live reliability (mentors use it off-script) | 20% | `docker compose up` cold boot, auto-seed, no keys; typed fallback on every mic; 146 tests; QA pipeline 26/26; airplane-mode drill in sprint |
| Voice-first flow | 15% | Intake → confirm → queue → dictate → listen, all speakable; voice ack + voice slot-booking (sprint) |
| User fit for voice | 15% | Elderly, semi-literate, Hindi-first patients + overworked rural doctors; ASHA as the field operator |

### Round 2 · Jury, top 15 (100 pts)
| Criterion | Wt | Our play |
|---|---|---|
| Problem + market | 25% | 600M+ rural Indians, 140M+ elderly, ASHA network 1M+; English-form exclusion |
| Competitive edge + adoption | 25% | Moat: keyless-local-first (works on 2G/no-key), 6-lang offline UI, consent vault, deterministic safety rails; adoption via ASHA + clinic QR (zero-install) |
| Technical depth | 25% | Live: multi-engine voice, validated Rx pipeline, call engine, audit trail, role-hardened APIs |
| Risks | 25% | STT mishearing → human-in-loop + read-back confirm, never auto-diagnose; connectivity → offline degrade ladder; key cost → free-tier + local fallback (see §4) |

Special awards in reach: **Best Use of Voice** (on-device + bulbul playback), **Best UX** (elderly-first, 56px targets, milestones).

---

## 3. Sunday 5-hour sprint plan (mentor-feedback-first)

| Hour | Task | Rubric |
|---|---|---|
| 0–1 | ✅ DONE — Rx validation wired (`blocked` + per-bullet confirm) | Depth 50% |
| 1–2 | ✅ DONE — patient reminders + tap/voice dose-ack screen | Depth + Voice-first |
| 2–3 | Sarvam live-key rehearsal (STT + bulbul), fallback drill (keys out, Wi-Fi off) | Reliability 20% |
| 3–4 | Mentor feedback fixes (reserve — do NOT start new features) | Reliability |
| 4–5 | Deck touch-up, demo dry-run ×2, seed reset, hotspot backup | Jury 25%×4 |

Freeze rule: no new tables/APIs after hour 2. Only polish.

---

## 4. Risks & mitigations (jury slide)
- **STT mishears a symptom/dose** → confidence gate, read-back confirm, doctor review gate; never auto-diagnoses, never invents doses.
- **No internet / no keys on stage** → degrade ladder: Sarvam → browser → on-device Whisper → typed fallback. Demo runs fully keyless.
- **Sarvam free-tier limits/keys** → key stays server-side, never in git; `.env.example` only; 503 → clean badge, not crash.
- **Clinical safety** → fixed safety templates, red-flag → "call 108" + family alert, audit trail on every view.
- **Scope** → video/SOS-dispatch/scheduling-backend explicitly Round-3.

---

## 5. Demo script (3 min, live on localhost + Sarvam key)
1. (0:00) Meena speaks Hindi symptoms → transcript + symptom card. Mic fails? → on-device badge, still works.
2. (0:40) Follow-up spoken aloud → "haan" → case queued.
3. (1:10) Sharma's queue → dictate Rx by voice → structured card.
4. (1:50) Meena taps Listen → **bulbul natural voice** dosage in Hindi.
5. (2:20) Flip translation console; Rohan's family board (chart + alert); ASHA board (adherence + CSV).
6. (2:50) Consent revoke → caregiver goes dark. "Your data, your voice."

## 6. Run it (judges + mentors)
```bash
docker compose up --build     # zero keys, auto-seeds, http://localhost:3000
# Mock sign-in: patient@demo.in / doctor@demo.in / asha@demo.in / family@demo.in
```
```bash
docker compose up --build     # zero keys, auto-seeds, http://localhost:3000
# Mock sign-in: patient@demo.in / doctor@demo.in / asha@demo.in / family@demo.in
```
Demo mode with Sarvam free plan: set `SARVAM_API_KEY` in `.env` (see `.env.example`), restart.
LLM understanding is optional: set `LLM_API_KEY` (+ `LLM_BASE_URL`/`LLM_MODEL`
for non-default providers — e.g. a Google AI Studio free key if the default
free tier is quota-capped). Everything works keyless regardless.
Repo: https://github.com/sahebcse/BhashaCare-AI · Deck: `pitch-deck/BhashaCare.pdf`

---

## 7. Judge Q&A — 150 questions (3 roles × 10 features × 5 lenses)

Each feature is interrogated through 5 lenses: **Depth** (how built),
**Reliability** (break it off-script), **Voice-first** (is voice the real path?),
**User-fit** (does this user need it?), **Risk** (what goes wrong + mitigation).
Status: ✅ handled (mechanism given) · 🟡 partial (what exists → sprint fix) ·
❌ not built (how we'd handle it → sprint or Round-3).

### The 5 questions judges always ask (cross-cutting)
1. **"Break it live: mic blocked, Wi-Fi off, no keys."** → Degrade ladder Sarvam → browser → on-device Whisper → typed fallback; `docker compose up` cold boot, auto-seed; every failure is a localized message, never a hang (QA 26/26).
2. **"What stops a misheard symptom/dose from harming someone?"** → Confidence gate + read-back confirm + doctor review + Rx validation (clarify, never invent) + fixed safety templates + red-flag → 108 + family alert.
3. **"Why isn't this a form with a mic icon?"** → Zero-typing path end-to-end: speak → confirm → queue → dictate → listen → ack; tap exists but is never required.
4. **"Why can't they use Practo/eSanjeevani?"** → English forms + typing + reading prescriptions exclude elderly/semi-literate Hindi-first users; ASHA operates the phone when needed.
5. **"What did YOU build vs Sarvam/Google?"** → Providers are interchangeable utilities; ours: Hinglish parser, deterministic call engine, validation layer, consent vault, 6-lang offline UI, role-hardened APIs, audit trail — 146 tests, all local code.

### Patient (Meena Devi)

**P1 · Voice symptom intake**
- Depth: "Where does Hindi understanding live — your code or an API?" → ✅ `lib/parse-hinglish.ts`: 17 symptoms, duration phrases, severity, negation guard; `/api/parse` serves it; Sarvam/LLM only enrich. Offline-capable core.
- Reliability: "No internet, no keys — does the mic do anything?" → ✅ Engines cascade Sarvam → browser → on-device Whisper → typed box. Upload is 16 kHz mono WAV (Anvaya-identical), so Sarvam gets the same bytes on every machine. Keyless QA boots green; service-down auto-falls back with an on-device badge.
- Voice-first: "Can a non-literate elder finish without touching text?" → ✅ Mic → spoken follow-up → voice "haan" confirm creates the case. Typing exists, never required.
- User-fit: "Why wouldn't she just tell the ASHA worker?" → ✅ She can (proxy intake); the point is independence at 2 AM or when ASHA is in another village.
- Risk: "It mishears 'bukhar'?" → ✅ Confidence <0.7 re-prompts aloud; negation ("bukhar nahi") never files; no case without explicit confirm.

**P2 · Spoken follow-up + voice confirm**
- Depth: "What generates the follow-up question?" → ✅ `followUpKeyFor()` maps symptom keys → per-language question from offline dictionaries (`FOLLOWUPS`), spoken via TTS in her language.
- Reliability: "She says nothing / mumbles?" → ✅ 1.5 s VAD silence rule for slow elders; unclear → polite re-prompt, nothing saved.
- Voice-first: "Is tap-confirm faster — why voice?" → ✅ Both exist; voice confirm keeps the zero-typing promise for users who can't read the buttons.
- User-fit: "Do elders understand 'haan/nahi' prompts?" → ✅ Yes — binary confirmation in mother tongue; the alternative (a form) is the exclusion we're removing.
- Risk: "Accidental 'haan' from background chatter?" → ✅ Confirm listens in a bounded window after the question; transcript shown on screen; case editable/deletable path via queue (staff).

**P3 · Case tracking**
- Depth: "How is 'patients see only their own' enforced?" → ✅ Server-side `canSeePatient()` on every case read; other-patient reads return 404 (no existence leak); 401/403/404 contract tested.
- Reliability: "Reload mid-flow / second phone?" → ✅ Mock session in localStorage; cases persist in SQLite; queue survives restarts (WAL + volume).
- Voice-first: "Is tracking voice-accessible?" → 🟡 Status is visual + spoken queued-title on creation; spoken status playback on demand is a sprint stretch (reuse ListenButton on status line).
- User-fit: "Does a patient need tracking at all?" → ✅ Yes — "doctor will see you soon" vs silence is the trust difference in low-trust settings.
- Risk: "Another patient guesses a case URL?" → ✅ ID unguessable (`case-` + random) AND server rejects cross-patient reads with 404.

**P4 · Audio prescription playback**
- Depth: "Whose voice reads the dosage?" → ✅ Keyless: browser TTS in viewer language (`rxSentence()` per-lang templates). Keyed: Sarvam bulbul natural voice per language (`/api/tts`), auto-fallback to browser.
- Reliability: "No key on stage?" → ✅ ListenButton tries `/api/tts`, falls back silently; playback speed control; replayable.
- Voice-first: "Why audio, not a printed card?" → ✅ Non-literate users can't read the card; audio dosage is the adherence intervention, not a gimmick.
- User-fit: "Does she understand medical Hindi?" → ✅ Dosage sentences use spoken phrasing ("subah-shaam khane ke baad"), not written Hindi; per-language templates, English-first leak guarded by tests.
- Risk: "TTS mispronounces a drug name?" → ✅ Latin drug names pass through untranslated; doctor reviews the card before issue; patient can replay + ask ASHA.

**P5 · Translation console**
- Depth: "What translates — dictionary or LLM?" → ✅ Offline clinical dictionaries + per-language Rx sentences today; note shows auto English summary; free-text LLM MT explicitly Round-3 (deck says so).
- Reliability: "Works with zero keys?" → ✅ Fully local dictionaries; note CRUD is plain SQLite; no network path to fail.
- Voice-first: "Both sides replayable?" → ✅ Patient side + doctor side + summary each have Replay in the right voice; flip view for across-desk exams.
- User-fit: "Doctor speaks English, patient Hindi — who uses this?" → ✅ Both: doctor dictates/reads English summary, patient hears her own words + dosage in Hindi; ASHA mediates.
- Risk: "Dictionary mistranslates a symptom?" → ✅ UI shows source transcript + "spoken in" badge; clinical authority stays with the doctor's English note, never the dictionary.

**P6 · Care calls**
- Depth: "Who owns the script — you or an LLM?" → ✅ Code owns it (`lib/call-engine.ts` deterministic steps); LLM (if any) only returns `{intent, medicine, status}`; fixed Hindi/English templates so the agent can never diagnose or change a dose.
- Reliability: "Call drops / patient silent / barge-in?" → ✅ 8 s silence check-in → polite goodbye + retry; corrections overwrite + read back; missed → family alert; 3 misses → escalation.
- Voice-first: "Why calls, not just reminders?" → ✅ Elders on keypad phones can't use apps; a ringing phone that asks "le li?" is the accessible channel (Anvaya pattern).
- User-fit: "Will elders accept robot calls?" → ✅ Fixed familiar script, name+appearance medicine prompts ("safed gol goli"), caregiver dashboard builds family trust; honest "recorded as said" rule.
- Risk: "Red-flag symptom on a call?" → ✅ Fixed regex check on EVERY turn; safety line + "call 108" + instant URGENT family message; call ends. Never counsels.

**P7 · My Prescriptions shortcut**
- Depth: "How does it know the last case?" → ✅ `LAST_CASE_KEY` in localStorage; falls back to consult section when absent.
- Reliability: "No cases yet?" → ✅ Routes to speak flow instead of an empty page.
- Voice-first: "Reachable by voice?" → 🟡 Tap today; voice shortcut ("meri dawai sunao") is a sprint stretch via the confirm-word router.
- User-fit: "Why a shortcut at all?" → ✅ Returning patients want today's dosage in one tap, not navigation.
- Risk: "Opens someone else's prescription?" → ✅ Case read is server-gated to owner/staff/linked; shortcut only stores her own id.

**P8 · Medicine reminders + dose clock**
- Depth: "Where do reminders live?" → ✅ `reminders` + `dose_log` tables; seeded demo plans; staff wizard creates them; 14-day history feeds charts.
- Reliability: "Real scheduled calls at 8 AM?" → 🟡 Schedule evaluated on poll (no cron) in demo; real telephony dial-out behind `TELEPHONY_API_KEY` flag. For the finale demo, simulated calls + retry rules (+15/+30, 3-miss alert).
- Voice-first: "How does she ack by voice?" → ✅ `/reminders` mic per slot → engine intents (taken/missed/snoozed); unclear shows heard text for tap confirm.
- User-fit: "Illiterate + 3 medicines — does a list help?" → ✅ Per-medicine voice check by name + appearance + strip-marking setup; stock countdown ("3 days left · low stock!").
- Risk: "'Taken' means swallowed?" → ✅ Honest rule surfaced in UI copy: recorded *as said*, silence never counts as taken; stock decrement is indicative, validated at clinic.

**P9 · Consent vault**
- Depth: "How is consent stored/enforced?" → ✅ `consent_grants` with revoke timestamps; every case/note/family read checks unrevoked grants; audit trail on views.
- Reliability: "Revoke mid-consultation?" → ✅ Immediate: next read fails closed (404); verified in tests (grant → visible → revoke → hidden).
- Voice-first: "Can she grant by voice?" → 🟡 Tap toggle today; voice grant ("access band karo") maps to the same endpoint — sprint stretch.
- User-fit: "Why would she care?" → ✅ Family-mediated care needs boundaries; "your data, your voice" is the trust story for the jury.
- Risk: "Caregiver downloads everything?" → ✅ Read-only views, no bulk export except the printable doctor report; audit shows who viewed what.

**P10 · QR clinic entry**
- Depth: "What's behind the QR?" → ✅ `/c/[code]` zero-login entry: language auto-detect from speech, guided steps, handoff to patient screen.
- Reliability: "No login — abuse?" → ✅ QR creates no session and files nothing; sign-in still required to create cases; deterministic engine answers only from published config.
- Voice-first: "Speak-to-switch language?" → ✅ Per-utterance `detectLang` re-arms the mic; globe override persists.
- User-fit: "Why QR over an app install?" → ✅ Clinic waiting rooms: no install, no storage, works on borrowed phones; staff prints one code.
- Risk: "QR photographed + shared?" → ❌ Dynamic per-clinic codes + expiry are post-finale; demo code is static — stated openly, management console is Round-3.

### Doctor (Dr. Sharma)

**D1 · Severity-triaged queue**
- Depth: "How is severity computed?" → ✅ Parser red-flags (chest pain/breathing/bleeding) → HIGH; rule-based, never ML-guessed; filters all/mine/unassigned + assignee badges.
- Reliability: "50 queued, slow net?" → ✅ Lightweight list API, skeleton loaders, refresh with retry; SQLite indexed by status.
- Voice-first: "Can he triage by voice?" → 🟡 Tap filters today; voice filter ("urgent dikhao") is a sprint stretch.
- User-fit: "What does a rural doctor need first?" → ✅ Urgent-first ordering + one-tap open; saves the 3–5 min/patient documentation tax.
- Risk: "HIGH case sits unseen?" → ✅ Urgent pills + red-flag call alerts surface outside the queue; assignment ensures ownership.

**D2 · Voice Rx dictation**
- Depth: "Hindi dictation → structured how?" → ✅ Spoken language auto-detected per utterance (English dictation stays English); same Hinglish engine (dose/freq/days regex) + `/api/prescribe` (+AI split when keyed); multi-drug split; interim transcript shown.
- Reliability: "Noisy OPD, mumbled dose?" → ✅ Missing dose → `dose:null` + "confirm dose" flag, never invented; typed correction inline.
- Voice-first: "Faster than typing?" → ✅ Dictate → card < 3 s perceived; the whole point is hands-free during examination.
- User-fit: "Doctors trust voice notes?" → ✅ Card is a draft until review-approve; nothing issues silently.
- Risk: "Wrong drug name transcribed?" → ✅ Known-drug list check flags unknowns for clarification (validation wiring = sprint hour 0–1).

**D3 · Structured Rx card**
- Depth: "Schema?" → ✅ `prescriptions.items[{name, dose, freqHi/freqEn, days, needsConfirm}]`; per-language dosage sentences.
- Reliability: "Partial dictation?" → ✅ Flagged items render with reasons; Done stays locked until every bullet is explicitly confirmed (4 fields verified by eye).
- Voice-first: "Hear it back before issuing?" → ✅ Doctor can replay the card via the same Listen path patients use.
- User-fit: "Why structure, not free text?" → ✅ Structure drives audio playback, adherence charts, and stock math; free text can't.
- Risk: "30-day antibiotics typo?" → ✅ Days bounded (1–30) in validation; out-of-range → clarify, never save.

**D4 · Clinical-note editor**
- Depth: "Where stored?" → ✅ `clinical_notes` per caseId (upsert); read path shared with translation console.
- Reliability: "Two doctors edit at once?" → ✅ Last-write-wins today; audit logs actor + timestamp; conflict UI is post-finale.
- Voice-first: "Dictate the note?" → ✅ Mic button on the note editor dictates straight into the English summary; typed editing always available.
- User-fit: "Why English summary?" → ✅ OPD records + referrals run in English; patient side stays in her language.
- Risk: "Note leaks to wrong patient?" → ✅ Same case-level role gate; caregiver sees only linked.

**D5 · Assignment / transfer**
- Depth: "Who can assign?" → ✅ Doctors/helpers only (403 otherwise); assignee must be doctor/helper (400 otherwise); null unassigns; tested.
- Reliability: "Assign to a deleted user?" → ✅ FK + role check at write time; UI filters staff-only options.
- Voice-first: "Assign by voice?" → ❌ Tap today; post-finale ("Dr. Verma ko do" maps to same endpoint).
- User-fit: "Why transfer?" → ✅ Load balancing across doctors + ASHA follow-up ownership.
- Risk: "Patient assigned to a caregiver?" → ✅ Server rejects (400); UI no longer offers caregivers (fixed in verification).

**D6 · Translation console (doctor side)**
- Depth: "Same component as patient's?" → ✅ One `ConsultConsole`, role-gated edit; staff edit, all viewers read.
- Reliability: "Note missing?" → ✅ Falls back to auto English summary from symptoms; never blank.
- Voice-first: "Replay in English for the doctor?" → ✅ Per-side replay in the right voice; flip for across-desk use.
- User-fit: "Doctor + ASHA + patient around one phone?" → ✅ Exactly the across-desk scenario it was built for.
- Risk: "Edited note contradicts transcript?" → ✅ Original transcript immutable beside the note; audit records editor.

**D7 · Family dashboard access**
- Depth: "Same page as caregivers?" → ✅ Same `/family` endpoint; doctors see all patients (staff branch).
- Reliability: "100 patients?" → ✅ Per-patient aggregation queries indexed by patientId; paginated in sprint if slow.
- Voice-first: "Listen to alerts?" → ✅ Alert rows have replay; report prints.
- User-fit: "Why would a doctor open this?" → ✅ Pre-visit adherence + stock + symptom-chart context in one screen.
- Risk: "Doctor sees unlinked families?" → ✅ Doctors see all by design (provider role); caregivers strictly linked-only.

**D8 · ASHA board access**
- Depth: "Same aggregates?" → ✅ Same `/api/asha`: load, 7/30-day rates, low stock, urgent, segments.
- Reliability: "CSV of 1000 rows?" → ✅ Small-demo CSV client-side today; server export is post-finale.
- Voice-first: "Voice queries over stats?" → ❌ Post-finale; tap filters today.
- User-fit: "Doctor planning camps?" → ✅ Low-stock + at-risk segments drive camp planning + indents.
- Risk: "Stale data misleads planning?" → ✅ Rates computed live from dose_log; timestamps on every card.

**D9 · Mark-done + audit**
- Depth: "What happens on done?" → ✅ Status transition `queued → done`, disappears from queue, stays in history; audit row written.
- Reliability: "Double-tap / race?" → ✅ Idempotent PATCH; second write is a no-op state.
- Voice-first: "Close by voice?" → 🟡 Tap today ("ho gaya" confirm-word = sprint stretch).
- User-fit: "Why must the doctor close?" → ✅ Ownership: only staff transitions status (403 for patients, tested).
- Risk: "Closed by mistake?" → ✅ Staff can re-queue (status PATCH both ways); audit shows who.

**D10 · Red-flag visibility**
- Depth: "How does a HIGH case shout?" → ✅ Urgent pills, HIGH banner on detail, red-flag call alerts + family messages, urgent list on ASHA board.
- Reliability: "Alert lost in noise?" → ✅ Alerts persist in DB (messages table), not just toasts; unread trail on family board.
- Voice-first: "Safety line spoken?" → ✅ Fixed calm templates in patient language on every red-flag turn.
- User-fit: "What does the doctor actually do?" → ✅ Sees severity + transcript + history, prioritizes, calls 108 protocol via ASHA/family.
- Risk: "GPS dispatch?" → ❌ Not built — in-app 108 + family alert is the demo boundary; GPS + NGO ping is Round-3 (stated on the risks slide).

### Helper / ASHA (ASHA Worker)

**A1 · Field analytics**
- Depth: "How are adherence rates computed?" → ✅ Live SQL over `dose_log` (taken/(taken+missed)) for 7/30-day windows; segments steady/at-risk/critical rule-based.
- Reliability: "No dose data yet?" → ✅ Null-safe (— shown, "new" segment); never divides by zero.
- Voice-first: "Ask 'kampala ka report'?" → ❌ Post-finale; tap + CSV today.
- User-fit: "What decision does this drive?" → ✅ Which homes to visit, which medicines are being skipped, camp planning.
- Risk: "Gaming the numbers?" → ✅ Honest-counting rules (silence ≠ taken); self-report limits disclosed on the Impact slide.

**A2 · Medicine-plan wizard**
- Depth: "What does saving create?" → ✅ Reminder rows (medicine/doseLine/times/lang) + 7-day stock seed; idempotent.
- Reliability: "Duplicate plans?" → ✅ INSERT OR IGNORE semantics; active-flag model, no dup rows.
- Voice-first: "Dictate the plan?" → ✅ Pharmacy setup accepts voice dictation with read-back confirm (Dawa-li? pattern).
- User-fit: "ASHA sets up for an elder?" → ✅ Exactly: mobile + language + strip-marking + voice plan in one flow.
- Risk: "Wrong medicine entered?" → ✅ Doctor review at first consult; stock/meds editable; audit on changes.

**A3 · Family composer**
- Depth: "Where do messages go?" → ✅ `messages` outbox (family/staff audience); local log today, WhatsApp/SMS send behind provider flags.
- Reliability: "Send fails?" → ✅ Logged either way; status column distinguishes logged vs sent; no silent drops.
- Voice-first: "Dictate the message?" → ✅ Mic button on the composer dictates into the message box; typed always available.
- User-fit: "Why ASHA-to-family?" → ✅ Camp announcements, missed-dose nudges, stock requests — the coordination layer.
- Risk: "OTP/PII in messages?" → ✅ PII redaction (`lib/pii.ts`) masks OTP/PIN/digit runs before display/storage; tested.

**A4 · Call monitoring**
- Depth: "What does ASHA see?" → ✅ All calls + per-turn transcripts + red-flag badges + outcomes; read-only.
- Reliability: "Long turn lists?" → ✅ Last-50 cap, newest first; capped payloads.
- Voice-first: "Listen to a call?" → 🟡 Transcript today; audio replay needs stored blobs — post-finale (artifacts volume).
- User-fit: "Why monitor?" → ✅ Spot failed check-ins, follow up missed/side-effect cases in person.
- Risk: "Eavesdropping concern?" → ✅ Staff-only role gate; audit on views; families informed at setup.

**A5 · Queue + assignment (triage support)**
- Depth: "Same queue as doctors?" → ✅ Same endpoint, same filters; helpers can assign/transfer but not approve Rx.
- Reliability: "Two helpers grab one case?" → ✅ Assignee badge + remount-synced AssignBar; last write wins, audit shows who.
- Voice-first: "Voice triage?" → ❌ Tap today; post-finale.
- User-fit: "ASHA's triage role?" → ✅ First-pass sorting (mine/unassigned), routing urgent to doctors, owning follow-ups.
- Risk: "Helper closes a case?" → ✅ Allowed (staff) by design for follow-up closure; doctor review precedes Rx.

**A6 · Consent visibility**
- Depth: "What can helpers see?" → ✅ Grant lists for their patients; no grant/revoke powers (patient-only + staff read).
- Reliability: "Revoked mid-view?" → ✅ Next read fails closed; UI refetches on focus.
- Voice-first: "Explain consent by voice?" → 🟡 Spoken explanation exists via TTS on the records page copy — tap-triggered today.
- User-fit: "Why show ASHA?" → ✅ So she knows which families she may follow up with.
- Risk: "Helper shares records?" → ✅ No export powers; audit trail; role matrix tested.

**A7 · Proxy intake filing**
- Depth: "How is proxying authorized?" → ✅ Staff may file for any patientId; patients only for self (403 tested both ways).
- Reliability: "Files for a ghost id?" → ✅ Unknown patient → 400, never orphan rows (FK).
- Voice-first: "ASHA speaks for the elder?" → ✅ Yes — same mic flow, patientId set to the elder; transcript attributed correctly.
- User-fit: "Core ASHA workflow?" → ✅ Camp/h doorstep intake on behalf of non-phone users.
- Risk: "Wrong patient selected?" → ✅ Patient picker + nameHi confirmation line before save; audit records filer.

**A8 · QR clinic guidance**
- Depth: "Static or per-clinic?" → ✅ Static demo code today (`/c/demo-clinic`); per-clinic codes + management console are Round-3.
- Reliability: "QR photocopied?" → ✅ Creates no session, files nothing; sign-in still required — safe to be public.
- Voice-first: "Speak-to-switch at entry?" → ✅ `detectLang` per utterance re-arms the mic; globe override persists.
- User-fit: "Why not an app?" → ✅ Zero-install for borrowed/low-storage phones; one printed code per desk.
- Risk: "Spoofed QR to a fake site?" → ✅ Codes are same-origin paths; staff verify the clinic name on screen; dynamic signed codes Round-3.

**A9 · Low-stock alerts**
- Depth: "How computed?" → ✅ `medicine_stock.daysLeft` decremented per taken dose; ≤5 days → badge + ASHA list.
- Reliability: "Negative stock?" → ✅ Floored at zero (`MAX(0, ...)`) with auto-seed row creation.
- Voice-first: "Spoken stock warnings?" → 🟡 Visual badges today; spoken warning on the call script's stock step exists in engine lines (stock question), TTS readback is a sprint stretch.
- User-fit: "Who acts?" → ✅ ASHA indents / family purchases; alert names patient + medicine + days.
- Risk: "Over-adherence math (taken ≠ swallowed)?" → ✅ Displayed as reported adherence; clinical decisions use clinic readings per the Impact slide.

**A10 · Emergency escalation**
- Depth: "What fires on a red flag?" → ✅ Fixed-regex check every turn → safety line + "call 108" + URGENT family message + red-flag call record + urgent list entry.
- Reliability: "Alert delivery fails?" → ✅ Persisted in DB first, provider send second; retry on poll; never fire-and-forget.
- Voice-first: "Triggered by voice?" → ✅ Spoken red-flag phrases and the SOS button both route here.
- User-fit: "ASHA's role in it?" → ✅ Sees urgent list, visits/calls the household, coordinates clinic/NGO on foot.
- Risk: "GPS + NGO auto-dispatch?" → ❌ Not built — in-app escalation is the demo boundary; auto-dispatch is Round-3 (stated on risks slide; judges reward the honesty).

Sprint impact: P0-1 (Rx gate) and P0-2 (dose-ack screen) already landed — §3 hours 0–2 are banked for mentor feedback and the voice-binding bundle; everything else marked sprint-stretch is optional buffer work.
