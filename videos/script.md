# BhashaCare demo video — voiceover script + shot list (5:00, PPT order)

Narration: English, ~150 wpm. Hinglish lines are spelled phonetically for Kokoro.
Total narration ≈ 620 words ≈ 4:10; action beats + holds fill to 5:00.
Output: `videos/BhashaCare-demo.mp4` (1080p) + `.srt` captions.

## Ch1 — Story (0:00–0:32) · VISUAL: village.jpg slow zoom → title card
In January twenty twenty-six, I spent six days on the Sandakphu to Phalut trail,
on the border of India and Nepal. I walked through villages with no doctors and
no clinics, where the mobile network appears for a hundred metres, then vanishes
for a kilometre. When someone falls sick here, there is nowhere to go. City
telemedicine exists, but it speaks only English. BhashaCare is the app I wished
those villages had.

## Ch2 — Problem (0:32–1:00) · VISUAL: slide 2 push-in
Six hundred million rural Indians live far from any hospital. A hundred and forty
million elderly citizens, many living alone. And nearly ninety percent of India
cannot use an English-only health app. City telemedicine assumes typing, English,
and five-G. In these villages, all three assumptions fail, every single day.

## Ch3 — Users (1:00–1:22) · VISUAL: slide 3, persona highlights
BhashaCare serves three types of users, with one common language: speech.
Meena Devi, sixty-two, speaks Hindi and cannot type. Doctor Sharma sees forty
patients a day. And the ASHA worker, the community link between them. Everyone
speaks whatever language they want. Language dependency ends.

## Ch4 — The voice loop (1:22–2:42) · VISUAL: LIVE take A (patient)
Meet Meena. She taps one big microphone and simply speaks.
[beat: transcript appears live] "kal raat se tez bukhar aur sar dard" —
a sharp fever since last night, and a headache.
[beat: pills + follow-up] The app understands, and asks one gentle question:
do you also have a cough? She says "haan" — yes — and her case joins the
doctor's queue. Zero typing. Zero English forms.

## Ch5 — Features (2:42–3:12) · VISUAL: LIVE takes B1+B2 (Tamil view, doctor Rx)
The same case, opened in Tamil — symptoms, follow-up, everything translated,
heard in her own language. You hear it in your language. Safety first: a serious
case raises an urgent red banner and goes straight to a doctor, never an
auto-diagnosis. On the doctor's side, Doctor Sharma opens the queue, assigns the
case to himself, and dictates: [beat] "Paracetamol six-fifty, subah-shaam, teen
din." The prescription structures itself, dose and days captured. He closes the
case. Three minutes of paperwork, done in twenty seconds. And back with Meena,
one tap on Listen, and she hears her dosage read aloud.

## Ch6 — Stack + Wispr (3:12–3:37) · VISUAL: slide 6
Under the hood: one Next.js service, one database, one docker command, zero
keys required. Voice in through the browser, understanding through a local
Hinglish parser, fully offline. And our upgrade path, the sponsor's own
technology: the Wispr Flow Voice Interface — a hundred plus languages, with
the API key kept safely on the server.

## Ch7 — Built for the mountains (3:37–3:57) · VISUAL: slide 7 + village photo
This was designed for the network I walked through. Text-first payloads that
complete on weak signals. Six languages with no cloud needed. One big mic —
if you can talk, you can use it. And a human verifies everything: the patient
confirms by voice, the doctor closes every case. The app never auto-diagnoses.

## Ch8 — Impact (3:57–4:17) · VISUAL: slide 8, metric count-ups
How will we know it worked? Eighty-five percent of first-time rural users
finishing triage by voice alone. Ninety percent recalling their dosage
correctly. Doctors cutting documentation time in half. And a cold start with
zero keys that reaches the main screen. If it works for a sixty-two-year-old
Hindi-only patient on a weak signal, it works anywhere in India.

## Ch9 — Risks (4:17–4:32) · VISUAL: slide 9, fast pass
We are honest about risk. Weak audio re-prompts aloud instead of guessing.
Every symptom is read back for confirmation. High-severity cases get an urgent
clinic banner, not a prescription.

## Ch10 — Ask + close (4:32–5:00) · VISUAL: slide 10 → trek.jpg full → closing card
From one trail to two or three districts: ASHA workers and health centres first,
demo camps next, free for patients. With the right encouragement, this hackathon
project becomes a real startup — care for lakhs of Indians. Quality healthcare,
as natural as talking to a trusted family doctor. BhashaCare. Bolkar ilaaj.

---

## Shot list (record order)
- TAKE-A (patient loop): `/` → mic stub T1 line → confirm "haan" → queued card. ASSERT: case id shown.
- TAKE-B1 (Tamil): open case → switch Tamil → ASSERT: no Latin outside transcript/drug names.
- TAKE-B2 (doctor): `/doctor` → open case → assign Sharma → dictate stub Rx line → Rx card → close. ASSERT: queue count drops.
- TAKE-B3 (listen): case page → Listen button visible + click (visual only).
- Plates: slides 2,3,6,7,8,9,10 PNG @1080p + village.jpg + trek.jpg Ken Burns.
