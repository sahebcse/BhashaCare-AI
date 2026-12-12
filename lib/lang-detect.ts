/**
 * Finale — per-utterance language detection (BranchVoice pattern).
 * Browser STT must be told ONE language before listening, so we read each
 * transcript and re-arm the mic in the detected language next turn.
 * Word lists cover each language in native + Latin script; medical/banking
 * English loanwords ("BP", "sugar", "account") never count as mixing.
 */

const NEUTRAL = new Set([
  "bp", "sugar", "account", "tablet", "goli", "doctor", "hospital", "dawai",
  "dava", "medicine", "report", "test", "fever",
]);

// Latin transliterations match WHOLE WORDS only (\b…\b). Unanchored 2-letter
// fragments ("ki" in walKing, "se" in nauSea, "to" in Trouble) used to make
// plain English outscore Hindi — every English symptom sentence detected
// as Hindi. Devanagari-script ranges stay unanchored: script IS the signal.
const B = (...words: string[]) => `(?:\\b(?:${words.join("|")})\\b)`;
const WORDS: Record<string, RegExp> = {
  hi: new RegExp(
    `[\\u0900-\\u097F]|${B(
      "mujhe", "mujhko", "kya", "hai", "nahi", "nahin", "le", "liya", "bukhar", "bukhaar",
      "dard", "sardi", "khansi", "chakkar", "subah", "shaam", "raat", "goli", "din", "kal",
      "haan", "namo", "namaste", "maaf", "kijiye", "phir", "bolo", "sun", "theek", "bilkul",
      "zaroor", "aur", "ka", "ki", "ke", "mein", "main", "aap", "tum", "ko", "se", "par",
      "tak", "bhi", "agar", "toh", "kyunki", "kaise", "kab", "kahan", "kitna", "mera",
      "meri", "tera", "apna"
    )}`,
    "i"
  ),
  bn: new RegExp(
    `[\\u0980-\\u09FF]|${B(
      "aami", "tumi", "apni", "kemon", "achen", "bhalo", "jor", "matha", "byatha",
      "shordi", "kashi", "osudh", "khabar", "din", "raat", "sokal", "bikel"
    )}`,
    "i"
  ),
  mr: new RegExp(
    `[\\u0900-\\u097F]|${B(
      "mala", "tula", "ahe", "nahi", "tapa", "doke", "dukhata", "aushadh",
      "sakaal", "sandhya", "ratra", "ho", "ka", "kasa"
    )}`,
    "i"
  ),
  te: new RegExp(
    `[\\u0C00-\\u0C7F]|${B(
      "naku", "nenu", "nuvvu", "meeru", "enti", "ela", "undi", "ledu", "jwaram",
      "noppi", "mandhu", "podhunna", "podduna", "ratri", "bagunna", "avunu", "kaadu"
    )}`,
    "i"
  ),
  ta: new RegExp(
    `[\\u0B80-\\u0BFF]|${B(
      "enakku", "neenga", "eppadi", "irukku", "illai", "kaichal", "thala", "vali",
      "irumal", "marundhu", "kaalai", "saappidunga", "seri", "aamaam"
    )}`,
    "i"
  ),
  // Plain-English symptom speech: pronouns, helpers and body/complaint words.
  en: new RegExp(
    B(
      "i", "we", "you", "they", "he", "she", "the", "is", "are", "was", "have", "has",
      "am", "and", "in", "with", "from", "for", "my", "me", "fever", "cough", "cold",
      "headache", "pain", "ache", "aches", "dizzy", "dizziness", "morning", "evening",
      "night", "today", "tomorrow", "days", "since", "week", "please", "repeat",
      "simpler", "next", "back", "yes", "no", "hello", "hi", "feel", "feeling",
      "facing", "suffer", "suffering", "nausea", "vomit", "vomiting", "walk",
      "walking", "trouble", "body", "head", "stomach", "throat", "chest", "breath",
      "breathing", "also", "too", "very", "sick", "ill", "temperature", "flu",
      "want", "need", "book", "appointment", "emergency"
    ),
    "i"
  ),
};

export type DetectedLang = "hi" | "bn" | "mr" | "te" | "ta" | "en";

function stripNeutral(t: string): string {
  return t
    .toLowerCase()
    .split(/[\s,.;!?।]+/)
    .filter((w) => w && !NEUTRAL.has(w))
    .join(" ");
}

/** Score each language; highest wins. Short/ambiguous input keeps `current`. */
export function detectLang(raw: string, current: DetectedLang = "hi"): DetectedLang {
  const t = stripNeutral(raw);
  if (t.length < 2) return current;
  // Native script is decisive — short-circuit before word scoring.
  if (/[\u0980-\u09FF]/.test(raw)) return "bn";
  if (/[\u0C00-\u0C7F]/.test(raw)) return "te";
  if (/[\u0B80-\u0BFF]/.test(raw)) return "ta";
  const scores: Record<DetectedLang, number> = { hi: 0, bn: 0, mr: 0, te: 0, ta: 0, en: 0 };
  for (const [lang, re] of Object.entries(WORDS)) {
    const m = t.match(new RegExp(re.source, "gi"));
    scores[lang as DetectedLang] = m ? m.length : 0;
  }
  // Devanagari-only text: mr and hi share script — mr wins only on mr markers.
  if (/[\u0900-\u097F]/.test(raw) && scores.mr === 0 && scores.bn === 0) {
    return scores.hi > 0 || scores.en > 0 ? (scores.hi >= scores.en ? "hi" : "en") : current;
  }
  let best: DetectedLang = current;
  let bestScore = 0;
  for (const lang of Object.keys(scores) as DetectedLang[]) {
    if (scores[lang] > bestScore) {
      bestScore = scores[lang];
      best = lang;
    } else if (
      scores[lang] === bestScore &&
      bestScore > 0 &&
      lang === current
    ) {
      // Tie: the dropdown (user's explicit contract) wins over fragments.
      best = lang;
    }
  }
  return bestScore === 0 ? current : best;
}
