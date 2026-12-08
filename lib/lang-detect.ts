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

const WORDS: Record<string, RegExp> = {
  hi: /[\u0900-\u097F]|(mujhe|mujhko|kya|hai|nahi|nahin|le|li|liya|bukhar|dard|sardi|khansi|chakkar|subah|shaam|raat|goli|deen|din|kal|haan|namo|namaste|maaf|kijiye|phir|bolo|sun|theek|bilkul|zaroor|aur|ka|ki|ke|mein|main|aap|tum|ko|se|par|tak|bhi|agar|toh|kyunki|kaise|kab|kahan|kitna|mera|meri|tera|apna)/i,
  bn: /[\u0980-\u09FF]|(aami|tumi|apni|kemon|achen|bhalo|jor|matha|byatha|shordi|kashi|osudh|khabar|din|raat|sokal|bikel)/i,
  mr: /[\u0900-\u097F]|(mala|tula|ahe|nahi|tapa|doke|dukhata|aushadh|sakaal|sandhya|ratra|ho|ka|kasa)/i,
  te: /[\u0C00-\u0C7F]|(naku|nenu|nuvvu|meeru|enti|ela|undi|ledu|jwaram|noppi|mandhu|podhunna|podduna|ratri|bagunna|avunu|kaadu)/i,
  ta: /[\u0B80-\u0BFF]|(enakku|neenga|eppadi|irukku|illai|kaichal|thala|vali|irumal|marundhu|kaalai|saappidunga|seri|aamaam)/i,
  en: /(i |we |you |they |the |is |are |want|need|have|has|fever|cough|cold|headache|pain|dizzy|morning|evening|night|today|tomorrow|please|repeat|simpler|next|back|yes|no|book|appointment|emergency)/i,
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
    }
  }
  return bestScore === 0 ? current : best;
}
