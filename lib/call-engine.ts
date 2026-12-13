/**
 * Finale — deterministic call engine (Anvaya pattern).
 * Code owns the script; any LLM only reads answers into strict intents.
 * Every spoken line is a fixed template in the patient's language, so the
 * agent can never diagnose, change a dose, or dismiss a symptom. A fixed
 * red-flag check runs on EVERY answer regardless of understanding.
 */

export type AdherenceStatus = "taken" | "missed" | "snoozed" | "unclear";

export interface CallAnswer {
  status: AdherenceStatus;
  reason: string;
  redFlag: boolean;
  confidence: number;
}

export interface CallTurn {
  speaker: "agent" | "patient";
  text: string;
}

const RED_FLAG_RE =
  /seen[ae].*(dard|pain)|chest.*pain|saans|breath|behosh|unconscious|khoon|bleeding|accident|hadsa|108|emergency|chakkar.*(tez|bahut)|faint|suicide|mar /i;

/** Normalise STT wobble: lowercase, drop punctuation (incl. !?.। and
 *  hyphens, so "le-liya!" → "le liya"), collapse spaces. */
function canon(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,!?;:|(){}\[\]"'“”‘’।\-–—_\/\\*+=~^$#@%&]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Match on whole words AND on the de-spaced form, so "leli", "le li"
 *  and "le-liya!" all canonicalise to the same synonyms. Short keys
 *  (na, ho, ha) only match whole words; longer ones may appear inside
 *  the de-spaced utterance ("baadmeinkarungi"). */
function heard(words: Set<string>, nospace: string, keys: string[]): boolean {
  for (const k of keys) {
    if (k.length < 4 ? words.has(k) : words.has(k) || nospace.includes(k)) return true;
  }
  return false;
}

// Whole-word keys are matched exactly; ≥4-char keys also match inside the
// de-spaced utterance. All entries are stored de-spaced (no spaces).
// Every language ships BOTH roman (browser STT) and native-script
// (Sarvam STT) forms — Sarvam returns Devanagari for Hindi, so roman-only
// keys silently miss "हां"/"ना" and trap the caller in re-ask loops.
const TAKEN_KEYS = [
  "haan", "han", "ha", "yes", "yeah", "yep", "ok", "okay",
  "taken", "took", "take", "eaten", "ate", "done",
  "khali", "khaya", "khaliya", "peeli", "peeliya", "leli", "leliya", "hogaya",
  "hyan", "hyaan", "kheyechi", "hoy", "ho", "ghetli", "ghetla",
  "avunu", "veskunna", "veskunnanu", "aamam", "aamaam", "sapten",
  "हाँ", "हां", "हा", "जी", "ले", "ली", "लीं", "लिया", "खा", "खाया", "खालिया",
  "पी", "पीली", "हो", "गया", "होगया",
  "হ্যাঁ", "খেয়েছি", "होय", "घेतली", "घेतला", "అవును", "ஆம்", "ஆமாம்",
];
const MISSED_KEYS = [
  "nahi", "nahin", "na", "no", "nope", "miss", "missed", "skipped", "skip",
  "bhool", "bhoolgaya", "chhootgaya", "nahili",
  "khaini", "visarlo", "visarle", "ledu", "kadu", "tinaledu",
  "illai", "illa", "vendaam", "sapdala",
  "नहीं", "नही", "ना", "छूट", "छूटी", "भूल", "भूली",
  "না", "नाही", "नको", "विसरलो", "లేదు", "இல்லை", "வேண்டாம்",
];
const LATER_KEYS = [
  "baadme", "baadmein", "later", "abhinahi", "ruk", "rukja", "thodider",
  "adheghante", "30min", "halfhour", "remind", "remindme", "snooze", "notnow",
  "yaaddilana", "pore", "nantar", "tarvata", "malli", "appuram", "piragu",
  "बाद", "रुक", "रुको", "थोड़ी", "आधे", "घंटे",
  "পরে", "नंतर", "తర్వాత", "మళ్లీ", "அப்புறம்", "பிறகு",
];
const SIDE_RE = /(chakkar|dizzy|ulti|vomit|dard|pain|ult|side.?effect|ajeeb|ghabra)/i;

export function checkRedFlag(text: string): boolean {
  return RED_FLAG_RE.test(text);
}

/** Map one patient utterance to an intent. Low confidence → "unclear" (re-ask). */
export function readAnswer(text: string): CallAnswer {
  const c = canon(text);
  const redFlag = checkRedFlag(c);
  if (c.length < 2) return { status: "unclear", reason: "", redFlag, confidence: 0 };
  const words = new Set(c.split(" "));
  const ns = c.replace(/ /g, "");
  if (heard(words, ns, LATER_KEYS)) return { status: "snoozed", reason: text.trim(), redFlag, confidence: 0.85 };
  if (SIDE_RE.test(c)) return { status: "missed", reason: text.trim(), redFlag, confidence: 0.8 };
  const taken = heard(words, ns, TAKEN_KEYS);
  const missed = heard(words, ns, MISSED_KEYS);
  if (taken && !missed) return { status: "taken", reason: "", redFlag, confidence: 0.9 };
  if (missed) return { status: "missed", reason: text.trim(), redFlag, confidence: 0.85 };
  return { status: "unclear", reason: text.trim(), redFlag, confidence: 0.4 };
}

export type ScriptStep =
  | "greeting"
  | "medicine"
  | "reason"
  | "stock"
  | "readback"
  | "closing"
  | "retry"
  | "snoozeAsk"
  | "snoozeOk";

const LINES: Record<string, Record<ScriptStep, string>> = {
  hi: {
    greeting: "नमस्ते! मैं भाषा-केयर बोल रही हूँ। दवाई का टाइम हो गया है।",
    medicine: "{medicine} — {doseLine} — ले ली क्या? सिर्फ़ हाँ या ना बोलिए।",
    reason: "कोई दिक्कत हुई क्या — चक्कर, उल्टी, दर्द? बताइए।",
    stock: "गोलियाँ कितनी बची हैं? संख्या बोलिए।",
    readback: "समझ गई। {summary} अगली कॉल {next} बजे आएगी।",
    closing: "अपना ख्याल रखिए। नमस्ते!",
    retry: "माफ़ कीजिए, सुन नहीं पाई। सिर्फ़ हाँ या ना बोलिए।",
    snoozeAsk: "ठीक है। 30 मिनट बाद फिर कॉल करूँ?",
    snoozeOk: "पक्का! 30 मिनट बाद फिर कॉल करूँगी। अपना ख्याल रखिए।",
  },
  en: {
    greeting: "Hello! This is BhashaCare. It is medicine time.",
    medicine: "{medicine} — {doseLine} — did you take it? Just say yes or no.",
    reason: "Any trouble — dizziness, vomiting, pain? Tell me.",
    stock: "How many tablets are left? Say the number.",
    readback: "Understood. {summary} Next call at {next}.",
    closing: "Take care. Goodbye!",
    retry: "Sorry, I did not catch that. Just say yes or no.",
    snoozeAsk: "Okay. Shall I call again in 30 minutes?",
    snoozeOk: "Done! I will call again in 30 minutes. Take care.",
  },
  bn: {
    greeting: "নমস্কার! আমি ভাষা-কেয়ার বলছি। ওষুধ খাওয়ার সময় হয়েছে।",
    medicine: "{medicine} — {doseLine} — খেয়েছেন কি? শুধু হ্যাঁ বা না বলুন।",
    reason: "কোনো অসুবিধা হয়েছে কি — মাথা ঘোরা, বমি, ব্যথা? বলুন।",
    stock: "আর কটা ট্যাবলেট বাকি আছে? সংখ্যাটা বলুন।",
    readback: "বুঝেছি। {summary} পরের কল {next}-টায় আসবে।",
    closing: "নিজের খেয়াল রাখবেন। নমস্কার!",
    retry: "দুঃখিত, শুনতে পাইনি। শুধু হ্যাঁ বা না বলুন।",
    snoozeAsk: "ঠিক আছে। 30 মিনিট পর আবার কল করব?",
    snoozeOk: "পাকা! 30 মিনিট পর আবার কল করব। খেয়াল রাখবেন।",
  },
  mr: {
    greeting: "नमस्कार! मी भाषा-केअर बोलत आहे. औषधाची वेळ झाली आहे.",
    medicine: "{medicine} — {doseLine} — घेतले का? फक्त होय किंवा नाही बोला.",
    reason: "काही त्रास झाला का — चक्कर, उल्टी, दुखणे? सांगा.",
    stock: "किती गोळ्या उरल्या आहेत? संख्या बोला.",
    readback: "समजले. {summary} पुढचा कॉल {next} वाजता येईल.",
    closing: "स्वतःची काळजी घ्या. नमस्कार!",
    retry: "माफ करा, ऐकू आले नाही. फक्त होय किंवा नाही बोला.",
    snoozeAsk: "ठीक आहे. 30 मिनिटांनी पुन्हा कॉल करू का?",
    snoozeOk: "नक्की! 30 मिनिटांनी पुन्हा कॉल करेन. काळजी घ्या.",
  },
  te: {
    greeting: "నమస్కారం! నేను భాషా-కేర్ మాట్లాడుతున్నాను. మందు వేసుకునే సమయం అయింది.",
    medicine: "{medicine} — {doseLine} — వేసుకున్నారా? అవును లేదా కాదు అని మాత్రమే చెప్పండి.",
    reason: "ఏమైనా ఇబ్బంది అయిందా — తల తిరగడం, వాంతులు, నొప్పి? చెప్పండి.",
    stock: "ఇంకా ఎన్ని మాత్రలు మిగిలాయి? సంఖ్య చెప్పండి.",
    readback: "అర్థమైంది. {summary} తర్వాతి కాల్ {next} గంటలకు వస్తుంది.",
    closing: "జాగ్రత్తగా ఉండండి. నమస్కారం!",
    retry: "క్షమించండి, వినబడలేదు. అవును లేదా కాదు అని మాత్రమే చెప్పండి.",
    snoozeAsk: "సరే. 30 నిమిషాల తర్వాత మళ్లీ కాల్ చేయనా?",
    snoozeOk: "పక్కా! 30 నిమిషాల తర్వాత మళ్లీ కాల్ చేస్తాను. జాగ్రత్త.",
  },
  ta: {
    greeting: "வணக்கம்! நான் பாஷா-கேர் பேசுகிறேன். மருந்து சாப்பிடும் நேரம்.",
    medicine: "{medicine} — {doseLine} — சாப்பிட்டீர்களா? ஆம் அல்லது இல்லை என்று மட்டும் சொல்லுங்கள்.",
    reason: "ஏதாவது தொந்தரவு — தலைச்சுற்றல், வாந்தி, வலி? சொல்லுங்கள்.",
    stock: "இன்னும் எத்தனை மாத்திரைகள் உள்ளன? எண்ணிக்கையைச் சொல்லுங்கள்.",
    readback: "புரிந்தது. {summary} அடுத்த அழைப்பு {next} மணிக்கு வரும்.",
    closing: "பத்திரமாக இருங்கள். வணக்கம்!",
    retry: "மன்னிக்கவும், கேட்கவில்லை. ஆம் அல்லது இல்லை என்று மட்டும் சொல்லுங்கள்.",
    snoozeAsk: "சரி. 30 நிமிடங்களில் மீண்டும் அழைக்கவா?",
    snoozeOk: "நிச்சயம்! 30 நிமிடங்களில் மீண்டும் அழைக்கிறேன். பத்திரம்.",
  },
};

export function agentLine(
  step: ScriptStep,
  lang: string,
  vars: Record<string, string> = {}
): string {
  const pack = LINES[lang] ?? LINES.hi;
  let line = pack[step];
  for (const [k, v] of Object.entries(vars)) line = line.replace(`{${k}}`, v);
  return line;
}

/** Next script step given history length, last answer and the last agent
 *  step (no LLM involved). `lastStep` is optional — old two-arg callers
 *  keep the exact legacy flow. */
export function nextStep(
  turns: CallTurn[],
  last: CallAnswer | null,
  lastStep?: ScriptStep | string
): ScriptStep | "done" {
  const agentCount = turns.filter((t) => t.speaker === "agent").length;
  if (last?.redFlag) return "done";
  if (agentCount === 0) return "greeting";
  // 30-minute follow-up branch: "later" → offer → book on yes.
  // Checked before the agentCount early-outs so the offer comes
  // immediately, even on the very first answer.
  if (lastStep === "snoozeAsk") return last?.status === "taken" ? "snoozeOk" : "done";
  if (lastStep === "snoozeOk") return "done";
  if (last?.status === "snoozed" && agentCount <= 3) return "snoozeAsk";
  if (agentCount === 1) return "medicine";
  if (!last) return "medicine";
  if (last.status === "unclear" && agentCount < 3) return "medicine";
  if (last.status === "missed" && last.reason) return "reason";
  if (agentCount === 2) return "reason";
  if (agentCount === 3) return "stock";
  if (agentCount === 4) return "readback";
  return "done";
}

export const SAFETY_LINE_HI =
  "आपकी बात समझ गई। घबराइए मत — तुरंत 108 पर कॉल कीजिए और परिवार को बता दिया गया है।";
export const SAFETY_LINE_EN =
  "Understood. Stay calm — call 108 right away. Your family has been alerted.";

const SAFETY_LINES: Record<string, string> = {
  hi: SAFETY_LINE_HI,
  en: SAFETY_LINE_EN,
  bn: "বুঝেছি। ঘাবড়াবেন না — এখনই 108-এ কল করুন, পরিবারকে জানিয়ে দেওয়া হয়েছে।",
  mr: "समजले. घाबरू नका — लगेच 108 वर कॉल करा, कुटुंबाला कळवले आहे.",
  te: "అర్థమైంది. భయపడకండి — వెంటనే 108 కు కాల్ చేయండి, కుటుంబానికి తెలియజేశాము.",
  ta: "புரிந்தது. பயப்பட வேண்டாம் — உடனே 108-ஐ அழையுங்கள், குடும்பத்திற்கு தெரிவித்துவிட்டோம்.",
};

/** Red-flag safety line in the caller's language (Hindi fallback). */
export function safetyLine(lang: string): string {
  return SAFETY_LINES[lang] ?? SAFETY_LINE_HI;
}
