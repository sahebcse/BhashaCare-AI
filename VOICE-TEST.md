# VOICE-TEST — real-mic test script (all 3 roles, ~10 minutes)

Use Chrome on a laptop/phone, mic allowed, quiet room. The automated E2E
covers taps and typing; this script covers what only a human voice can:
recognition, Hinglish code-mix, "haan/na" confirmation, and audio playback.

Log in at `/login` (one tap, no password). Switch back to **English**
(top-right 🌐) if a previous session left another language on.

## Role 1 — Patient (Meena Devi · patient@demo.in)

**T1 — classic fever (Hinglish code-mix).** Tap 🎤, say clearly:
> "kal raat se tez bukhar aur sar dard hai"

- Expect: transcript appears live; symptom pills **Fever + Headache**;
  severity **medium**; duration **1 day**; app ASKS aloud + on screen:
  "Do you also have a cough or trouble breathing?"
- Say **"haan"** → case queued ("Your words are recorded", case id shown).
- ✅ Pass = pills + follow-up + queue confirmation, no typing.

**T2 — pure Hindi + rejection path.** New problem, tap 🎤, say:
> "teen din se khansi aur sardi hai"

- Expect: **Cough + Cold** pills. When asked the follow-up, say **"na"**
  (or tap "No, retry") → returns to mic so you can restate.
- ✅ Pass = "na" is understood as rejection, not queued.

**T3 — red-flag safety.** New problem, say:
> "seene mein dard hai aur saans nahi aa rahi"

- Expect: **HIGH** severity + red urgent-clinic banner on the case page.
- Say "haan" to queue it (a doctor will still review — the app never
  auto-diagnoses).
- ✅ Pass = urgent banner appears, no dosage is invented.

## Role 2 — Doctor (Dr. Sharma · doctor@demo.in)

Open `/doctor` → tap the T3 (or T1) case card.

**T4 — voice prescription (Hindi dosage).** Tap 🎤 Dictate Rx, say:
> "Paracetamol 650 subah shaam 3 din"

- Expect: structured Rx card — **Paracetamol, 650mg, 3 days**,
  morning/evening instruction; spoken sentence shown.
- Tap **Done — close case** → queue count drops by one.
- ✅ Pass = card matches what you said, dose/days never invented
  (say "Paracetamol" with no dose → card flags "khuraak pakki karein").

**T5 — English dictation.** Open another case, say:
> "Cetirizine 10 at night for 5 days"

- Expect: **Cetirizine 10, night, 5 days**. ✅ Pass = English works too.

## Role 3 — Helper (ASHA Worker · asha@demo.in)

**T6 — queue + assignment.** Open `/doctor` as ASHA.

- Expect: same queue visible; open the remaining case; reassign it to
  **Dr. Verma** via the Assign dropdown.
- ✅ Pass = assignment sticks after Refresh; "Mine" filter shows it
  for Verma's login.

## Role 4 — Cross-language check (the "language-agnostic" demo)

**T7 — speak Hindi, hear Tamil.** As Meena, queue a case in Hindi (T1).
Switch 🌐 to **தமிழ்**, open the case page.

- Expect: symptom pills, follow-up, Rx card all render in Tamil;
  transcript shows a "Spoken in: हिंदी" badge; **Listen** speaks the
  dosage in **Tamil** ("You hear it in your language" note shown).
- ✅ Pass = zero re-typing, zero translation apps — the structure
  translates via dictionary, offline.

## Scoring

| # | Must pass for submission |
|---|---|
| T1, T4, T7 | YES — the core loop + language-agnostic story |
| T2, T3, T5, T6 | YES — safety, English path, helper role |

If the mic hears nothing: Chrome site settings → allow mic, or use the
"Can't speak right now? Type instead" fallback (same pipeline, same parser).
