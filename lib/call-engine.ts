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

const TAKEN_RE = /\b(haan|ha\b|yes|le li|kha li|pi li|taken)\b/i;
const MISSED_RE = /\b(nahi|nahin|no|miss|bhool|bhool gaya|nahi li)\b/i;
const LATER_RE = /\b(baad me|baad mein|later|abhi nahi|ruk|thodi der|adhe ghante|not now)\b/i;
const SIDE_RE = /(chakkar|dizzy|ulti|vomit|dard|pain|ult|side.?effect|ajeeb|ghabra)/i;

export function checkRedFlag(text: string): boolean {
  return RED_FLAG_RE.test(text);
}

/** Map one patient utterance to an intent. Low confidence → "unclear" (re-ask). */
export function readAnswer(text: string): CallAnswer {
  const t = text.trim();
  const redFlag = checkRedFlag(t);
  if (t.length < 2) return { status: "unclear", reason: "", redFlag, confidence: 0 };
  if (LATER_RE.test(t)) return { status: "snoozed", reason: t, redFlag, confidence: 0.85 };
  if (SIDE_RE.test(t)) return { status: "missed", reason: t, redFlag, confidence: 0.8 };
  if (TAKEN_RE.test(t) && !MISSED_RE.test(t))
    return { status: "taken", reason: "", redFlag, confidence: 0.9 };
  if (MISSED_RE.test(t)) return { status: "missed", reason: t, redFlag, confidence: 0.85 };
  return { status: "unclear", reason: t, redFlag, confidence: 0.4 };
}

export type ScriptStep =
  | "greeting"
  | "medicine"
  | "reason"
  | "stock"
  | "readback"
  | "closing";

const LINES: Record<string, Record<ScriptStep, string>> = {
  hi: {
    greeting: "नमस्ते! मैं भाषा-केयर बोल रही हूँ। दवाई का टाइम हो गया है।",
    medicine: "{medicine} — {doseLine} — ले ली क्या? सिर्फ़ हाँ या ना बोलिए।",
    reason: "कोई दिक्कत हुई क्या — चक्कर, उल्टी, दर्द? बताइए।",
    stock: "गोलियाँ कितनी बची हैं? संख्या बोलिए।",
    readback: "समझ गई। {summary} अगली कॉल {next} बजे आएगी।",
    closing: "अपना ख्याल रखिए। नमस्ते!",
  },
  en: {
    greeting: "Hello! This is BhashaCare. It is medicine time.",
    medicine: "{medicine} — {doseLine} — did you take it? Just say yes or no.",
    reason: "Any trouble — dizziness, vomiting, pain? Tell me.",
    stock: "How many tablets are left? Say the number.",
    readback: "Understood. {summary} Next call at {next}.",
    closing: "Take care. Goodbye!",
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

/** Next script step given history length and last answer (no LLM involved). */
export function nextStep(turns: CallTurn[], last: CallAnswer | null): ScriptStep | "done" {
  const agentCount = turns.filter((t) => t.speaker === "agent").length;
  if (last?.redFlag) return "done";
  if (agentCount === 0) return "greeting";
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
