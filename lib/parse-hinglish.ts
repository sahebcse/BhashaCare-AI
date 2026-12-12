/**
 * Local Hinglish symptom + prescription parser (plan.md §6).
 * Pure functions, zero deps — works fully offline. LLM path (if ever keyed)
 * only enriches; this is always the fallback and the default.
 */

import { FOLLOWUPS, type FollowUpKey, type FreqKey } from "./i18n";

export interface Symptom {
  key: string;
  labelHi: string;
  labelEn: string;
}

export type Severity = "LOW" | "MEDIUM" | "HIGH";

export interface ParseResult {
  symptoms: Symptom[];
  durationDays: number | null;
  severity: Severity;
  followUpQ: string;
  followUpKey: FollowUpKey;
  redFlags: Symptom[];
}

export interface DoseItem {
  name: string;
  dose: string | null;
  freqKey: string;
  freqHi: string;
  freqEn?: string;
  days: number | null;
  needsConfirm: boolean;
}

const SYMPTOM_PATTERNS: { key: string; labelHi: string; labelEn: string; re: RegExp; negRe?: RegExp }[] = [
  { key: "fever", labelHi: "बुखार", labelEn: "Fever", re: /bukhar|bukhaar|fever|tap\b|बुखार|बुख़ार|ताप/ },
  { key: "cold", labelHi: "सर्दी", labelEn: "Cold", re: /sardi|zukam|nazla|cold|सर्दी|जुकाम|नज़ला|नजला/ },
  { key: "cough", labelHi: "खांसी", labelEn: "Cough", re: /khansi|khasi|cough|खांसी|खाँसी/ },
  { key: "headache", labelHi: "सिर दर्द", labelEn: "Headache", re: /sar(\s+\w+){0,2}\s*dard|sir\s*dard|headache|matha\s*dard|(सिर|सर)(\s+[\u0900-\u097F]+){0,2}\s*दर्द|माथा\s*दर्द/ },
  { key: "bodyache", labelHi: "बदन दर्द", labelEn: "Body ache", re: /badan\s*dard|ang\s*dard|body\s*ache|jism\s*dard|बदन\s*दर्द|अंग\s*दर्द|जिस्म\s*दर्द/ },
  { key: "stomach", labelHi: "पेट दर्द", labelEn: "Stomach pain", re: /pet\s*dard|stomach|pet\s*mein\s*dard|पेट(\s+[\u0900-\u097F]+){0,2}\s*(में\s*)?दर्द/ },
  { key: "dizziness", labelHi: "चक्कर", labelEn: "Dizziness", re: /chakkar|dizziness|चक्कर/ },
  { key: "bp", labelHi: "बीपी", labelEn: "Blood pressure", re: /\bbp\b|blood\s*pressure|बीपी|रक्तचाप/ },
  { key: "sugar", labelHi: "शुगर", labelEn: "Sugar/Diabetes", re: /sugar|diabetes|madhumeh|शुगर|मधुमेह|डायबिटीज़|डायबिटीज/ },
  { key: "vomit", labelHi: "उल्टी", labelEn: "Vomiting", re: /ulti|vomit|ultiyan|उल्टी|उल्टियां/ },
  { key: "loose-motion", labelHi: "दस्त", labelEn: "Loose motion", re: /dast|loose\s*motion|diarrh|दस्त/ },
  { key: "throat", labelHi: "गले में दर्द", labelEn: "Sore throat", re: /gal[ae]\s*(mein\s*)?dard|throat|गले(\s+[\u0900-\u097F]+){0,2}\s*(में\s*)?दर्द/ },
  { key: "breathing", labelHi: "सांस की दिक्कत", labelEn: "Breathing difficulty", re: /saans(\s+\w+){0,3}\s*nahi|saans|breath|sans\s*nahi|सांस([\s\u0900-\u097F]{0,12}?(नहीं|नही))?|साँस/ },
  { key: "chest-pain", labelHi: "सीने में दर्द", labelEn: "Chest pain", re: /seen[ae]\s*(mein\s*)?dard|chest\s*pain|chhati\s*dard|सीने(\s+[\u0900-\u097F]+){0,2}\s*(में\s*)?दर्द|छाती\s*दर्द/ },
  { key: "unconscious", labelHi: "बेहोशी", labelEn: "Unconsciousness", re: /behosh|unconscious|बेहोश|बेहोशी/ },
  { key: "bleeding", labelHi: "खून बहना", labelEn: "Bleeding", re: /khoon|bleeding|rakt|खून|रक्त/ },
  { key: "accident", labelHi: "दुर्घटना", labelEn: "Accident", re: /accident|hadsa|durghatna|दुर्घटना|हादसा/ },
];

const RED_FLAGS = new Set(["breathing", "chest-pain", "unconscious", "bleeding", "accident"]);

const HINDI_NUMBERS: Record<string, number> = {
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, paanchh: 5,
  cheh: 6, chhah: 6, saat: 7, sath: 7, aath: 8, nau: 9, das: 10,
  एक: 1, दो: 2, तीन: 3, तिन: 3, चार: 4, पाँच: 5, पांच: 5,
  छह: 6, छै: 6, सात: 7, आठ: 8, नौ: 9, दस: 10,
};

const DEV_DIGITS: Record<string, string> = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};

function normalize(t: string): string {
  let s = t.toLowerCase();
  for (const [dev, arab] of Object.entries(DEV_DIGITS)) s = s.split(dev).join(arab);
  // Sentence ends (। . ! ? ;) survive as " . " clause boundaries so a later
  // sentence's "nahi" can never negate an earlier sentence's symptom
  // ("bukhar hai. nahi" must keep fever). Everything else → space.
  s = s.replace(/[।.!?;]+/g, " . ").replace(/[,;:()"]/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

export function extractDurationDays(text: string): number | null {
  const t = normalize(text);
  if (/kal\s*raat\s*se|kal\s*se|कल\s*रात\s*से|कल\s*से/.test(t)) return 1;
  if (/\bkal\b|कल/.test(t)) return 1;
  if (/\byesterday\b/.test(t)) return 1;
  if (/hafte\s*bhar|ek\s*hafta|pichhle\s*hafte|हफ़्ते\s*भर|हफ्ते\s*भर|एक\s*हफ़्ता|एक\s*हफ्ता|पिछले\s*हफ़्ते|पिछले\s*हफ्ते/.test(t)) return 7;
  if (/aaj\s*(subah\s*)?se|आज\s*(सुबह\s*)?से/.test(t)) return 0;
  const digit = t.match(/(\d+)\s*(din|दिन)/);
  if (digit) return parseInt(digit[1], 10);
  const dayEn = t.match(/(\d+)\s*days?/);
  if (dayEn) return parseInt(dayEn[1], 10);
  for (const [word, n] of Object.entries(HINDI_NUMBERS)) {
    if (new RegExp(`(?:^|\\s)${word}\\s*(?:din|दिन)`).test(t)) return n;
  }
  return null;
}

export function followUpKeyFor(symptomKeys: string[], severity: Severity): FollowUpKey {
  const keys = new Set(symptomKeys);
  if (severity === "HIGH" || [...keys].some((k) => RED_FLAGS.has(k))) return "urgent";
  if (keys.has("fever") && !keys.has("cough")) return "ask-cough";
  if (keys.has("cough") && !keys.has("fever")) return "ask-fever";
  if (symptomKeys.length === 0) return "reprompt";
  return "ask-more";
}

/**
 * Multi-turn chat ladder (patient intake conversation): picks the next
 * follow-up question that hasn't been asked yet. Returns null when the
 * conversation should move to review+confirm (all useful questions asked,
 * or the computed question repeats). "urgent"/"reprompt" are asked at most
 * once — repeating them never adds information.
 */
export function nextFollowUp(
  symptomKeys: string[],
  severity: Severity,
  asked: FollowUpKey[]
): FollowUpKey | null {
  const key = followUpKeyFor(symptomKeys, severity);
  if (!asked.includes(key)) return key;
  // Computed question already asked: one generic sweep, then stop.
  if (!asked.includes("ask-more")) return "ask-more";
  return null;
}

/**
 * Bare "yes" answers carry no symptom keywords ("haan", "yes"), so a plain
 * re-parse would learn nothing. When the last question named a symptom
 * (ask-cough / ask-fever), a bare yes means THAT symptom — boost the
 * combined transcript with its bilingual keywords so the parser (local or
 * LLM) picks it up deterministically. Bare "no" adds nothing → null.
 * Returns the boost words, or null when no boost applies.
 */
const YES_BOOST: Partial<Record<FollowUpKey, string>> = {
  "ask-cough": "cough khansi",
  "ask-fever": "fever bukhar",
};

export function yesBoost(
  lastKey: FollowUpKey | null,
  answerHasSymptoms: boolean,
  confirm: "yes" | "no" | null
): string | null {
  if (answerHasSymptoms || confirm !== "yes" || !lastKey) return null;
  return YES_BOOST[lastKey] ?? null;
}

/** Labels for a symptom key (LLM path reuses the same clinical vocabulary). */
export function symptomLabels(key: string): { labelHi: string; labelEn: string } | null {
  const p = SYMPTOM_PATTERNS.find((x) => x.key === key);
  return p ? { labelHi: p.labelHi, labelEn: p.labelEn } : null;
}

const NEG = /(?:\bnahi\b|\bnahin\b|नहीं|नही)/;
const NEG_BEFORE = /(?:\bkoi\b|कोई)/;

export function parseHinglish(transcript: string): ParseResult {
  const t = normalize(transcript);
  const symptoms: Symptom[] = [];
  for (const p of SYMPTOM_PATTERNS) {
    // Non-global exec → first match index for the negation window check.
    const m = new RegExp(p.re.source, "i").exec(t);
    if (!m || m.index === undefined) continue;
    // QA-02: negation guard — "bukhar nahi hai" / "koi khansi nahi" / "no fever"
    // must not register as a present symptom. But a negation INSIDE the match
    // itself (e.g. "saans nahi aa rahi" = cannot breathe) is affirmative.
    if (NEG.test(m[0])) {
      symptoms.push({ key: p.key, labelHi: p.labelHi, labelEn: p.labelEn });
      continue;
    }
    const before = t.slice(Math.max(0, m.index - 14), m.index);
    // Only the SAME clause counts — stop at aur/comma/sentence-end so a
    // later clause's "nahi" (e.g. "...dard. nahi", "...dard aur nahi")
    // can't negate this symptom.
    const afterRaw = t.slice(m.index + m[0].length, m.index + m[0].length + 30);
    const after = afterRaw.split(/\baur\b|और|,|\./)[0];
    const negated =
      NEG.test(after) ||
      ((NEG_BEFORE.test(before) || NEG_BEFORE.test(after)) && NEG.test(after)) ||
      /\bno\s*$/.test(before);
    if (!negated) symptoms.push({ key: p.key, labelHi: p.labelHi, labelEn: p.labelEn });
  }
  const redFlags = symptoms.filter((s) => RED_FLAGS.has(s.key));
  const durationDays = extractDurationDays(transcript);
  const keys = new Set(symptoms.map((s) => s.key));

  let severity: Severity = "LOW";
  if (redFlags.length > 0) severity = "HIGH";
  else if (
    (keys.has("fever") && (keys.has("headache") || keys.has("bodyache"))) ||
    (durationDays !== null && durationDays > 3) ||
    symptoms.length >= 3
  )
    severity = "MEDIUM";

  const followUpKey = followUpKeyFor(
    symptoms.map((s) => s.key),
    severity
  );
  const followUpQ = FOLLOWUPS[followUpKey].hi;

  return { symptoms, durationDays, severity, followUpQ, followUpKey, redFlags };
}

const KNOWN_MEDS = [
  "paracetamol", "dolo", "cetirizine", "cetzine", "azithromycin", "azee",
  "amoxicillin", "ibuprofen", "brufen", "omeprazole", "omez", "metformin",
  "glycomet", "aspirin", "disprin", "ORS", "ors", "vitamin",
];

const FREQ_PATTERNS: { re: RegExp; key: FreqKey; hi: string; en: string }[] = [
  { re: /subah[\s-]*shaam|morning[\s-]*evening|सुबह[\s-]*शाम/, key: "morning-evening", hi: "सुबह-शाम खाने के बाद", en: "Morning and evening after food" },
  { re: /din\s*mein\s*teen\s*baar|three\s*times|teen\s*baar|दिन\s*में\s*तीन\s*बार/, key: "thrice", hi: "दिन में तीन बार खाने के बाद", en: "Three times a day after food" },
  { re: /raat\s*ko|night|soote\s*samay|रात\s*को|सोते\s*समय/, key: "night", hi: "रात को सोते समय", en: "At night before sleep" },
  { re: /subah|morning|सुबह/, key: "morning", hi: "सुबह खाने के बाद", en: "In the morning after food" },
  { re: /shaam|evening|शाम/, key: "evening", hi: "शाम को खाने के बाद", en: "In the evening after food" },
  { re: /khane\s*ke\s*baad|after\s*food|after\s*meal|खाने\s*के\s*बाद/, key: "after-food", hi: "खाने के बाद", en: "After food" },
];

/** Hindi playback sentence from structured items (Phase 3 Listen reuses this). */
export function buildInstructionsHi(items: DoseItem[]): string {
  return items
    .map((it) => {
      const dose = it.dose ? ` ${it.dose}` : "";
      const days = it.days ? `, ${it.days} दिन तक` : ", कितने दिन — डॉक्टर बताएं";
      return `${it.name}${dose} — ${it.freqHi}${days}।`;
    })
    .join(" ");
}

/** Doctor-side: dictated prescription → structured items. Never invents dose/days. */
export function parsePrescription(transcript: string): DoseItem[] {
  const chunks = transcript
    .split(/aur|और|,/i)
    .map((c) => c.trim())
    .filter(Boolean);
  return chunks.map((chunk) => {
    const t = normalize(chunk);
    // Days first ("3 din" / "3 दिन"), then dose from the remainder — spoken
    // dose often has no unit ("Paracetamol 650"), so a bare number counts as mg.
    const daysMatch = t.match(/(\d+)\s*(din|दिन)/);
    const days = daysMatch ? parseInt(daysMatch[1], 10) : null;
    const rest = daysMatch ? t.replace(daysMatch[0], " ") : t;
    // QA-01: tablet-count vs dose — "1 goli" / "2 tablet" is a COUNT, never milligrams.
    const isCount = /(\d+)\s*(goli|goliyan|tablet|tablets|cap|sule|गोली|गोलियां|गोलियाँ|टैबलेट|कैप्सूल)\b/.test(t);
    const doseMatch = rest.match(/(\d+)\s*(mg)?/);
    let dose = doseMatch ? `${doseMatch[1]}mg` : null;
    if (isCount && !/\bmg\b/.test(t)) dose = null;
    let freqKey: FreqKey = "as-directed";
    let freqHi = "डॉक्टर के बताए अनुसार";
    let freqEn: string | undefined;
    for (const f of FREQ_PATTERNS) {
      if (f.re.test(t)) {
        freqKey = f.key;
        freqHi = f.hi;
        freqEn = f.en;
        break;
      }
    }
    let name = "दवा";
    const known = KNOWN_MEDS.find((m) => t.includes(m));
    if (known) {
      name = chunk.slice(0, t.indexOf(known) + known.length).trim() || known;
      name = name.charAt(0).toUpperCase() + name.slice(1);
    } else {
      const words = chunk.split(/\s+/).filter((w) => !/^\d/.test(w));
      name = words.slice(0, 2).join(" ") || "दवा";
    }
    const needsConfirm = dose === null || days === null;
    return {
      name,
      dose,
      freqKey,
      freqHi,
      freqEn,
      days,
      needsConfirm,
    };
  });
}
