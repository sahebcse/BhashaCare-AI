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
| 1 | Voice symptom intake (mic → transcript → symptom card) | ✅ | Browser SR → Sarvam (keyed) → on-device Whisper fallback; never dead-ends |
| 2 | Spoken follow-up + voice confirm ("haan / nahi") | ✅ | TTS question, voice-gated case creation |
| 3 | Case tracking (queued → done) | ✅ | Server-enforced: patients see only their own cases |
| 4 | Audio prescription playback in own language | ✅ | Browser TTS keyless; **Sarvam bulbul natural voice when keyed** (new) |
| 5 | Translation console (patient side + replay + flip view) | ✅ | Face-to-face exam mode |
| 6 | Care calls (ring in, speak check-ins, red-flag safety line) | ✅ | Deterministic script; "call 108" + family alert on red flags |
| 7 | My Prescriptions shortcut (last case) | ✅ | One tap from home |
| 8 | Medicine reminders + dose clock | 🟡 | API + 14-day history live; **tap-to-ack "le li" screen = sprint task** |
| 9 | Consent vault (grant / revoke / who-viewed audit) | ✅ | Patient-owned; caregivers go dark on revoke |
| 10 | QR clinic entry (zero-install, speak-to-switch language) | ✅ | Waiting-room QR → guided entry |
| + | 6-language UI (en/hi/bn/mr/te/ta), offline dictionaries | ✅ | Every string switches; TTS follows |

### Doctor (Dr. Sharma · `doctor@demo.in`)
| # | Feature | Status | Notes |
|---|---|---|---|
| 1 | Severity-triaged queue + all/mine/unassigned filters | ✅ | Live counts, refresh-proof |
| 2 | Voice-to-prescription dictation | ✅ | Mic or typed; Hinglish dosage parser |
| 3 | Structured Rx card (dose / frequency / days) | ✅ | Never invents a dose |
| 4 | Rx validation gate (unknown drug / missing dose → clarify) | 🟡 | lib + 14 tests live; **wiring into `/api/prescribe` = sprint task** |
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
| 0–1 | Wire Rx validation into `/api/prescribe` (blocked flag, clarify loop) | Depth 50% |
| 1–2 | Patient reminders + tap/voice dose-ack screen; voice slot-booking | Depth + Voice-first |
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
Demo mode with Sarvam free plan: set `SARVAM_API_KEY` in `.env` (see `.env.example`), restart.
Repo: https://github.com/sahebcse/BhashaCare-AI · Deck: `pitch-deck/BhashaCare.pdf`
