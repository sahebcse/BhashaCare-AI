/**
 * LLM understanding layer (server-only — never import from client code).
 * Default model is a free OpenAI-compatible endpoint (OpenCode inference);
 * any OpenAI chat-completions URL works via env. The local Hinglish parser
 * stays the default and the fallback — LLM only *enriches* understanding
 * of code-mixed / multi-language speech, never gates the demo.
 *
 *   LLM_API_KEY     Bearer token (oc_* for inference, sk-* for OpenAI, …)
 *   LLM_BASE_URL    default https://opencode.ai/inference/openai/v1
 *   LLM_MODEL       default deepseek-v4.1-flash-free (free tier, must match
 *                     the base URL's provider — e.g. gemini-3.5-flash-lite for
 *                     Google AI Studio's OpenAI-compatible endpoint)
 */

export class LlmError extends Error {
  readonly code: "not-configured" | "bad-payload" | "upstream";
  constructor(code: LlmError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export interface LlmEnv {
  LLM_API_KEY?: string;
  LLM_BASE_URL?: string;
  LLM_MODEL?: string;
}

const DEFAULT_BASE_URL = "https://opencode.ai/inference/openai/v1";
const DEFAULT_MODEL = "deepseek-v4.1-flash-free";
const TIMEOUT_MS = 20000;

function cfg(env: LlmEnv): { key: string; base: string; model: string } {
  const key = env.LLM_API_KEY?.trim();
  if (!key) throw new LlmError("not-configured", "LLM_API_KEY not set");
  const base = (env.LLM_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const model = env.LLM_MODEL?.trim() || DEFAULT_MODEL;
  return { key, base, model };
}

export interface ChatMessage {
  role: "system" | "user";
  content: string;
}

/** Minimal OpenAI-compatible chat call with timeout. Returns raw text. */
export async function chatComplete(
  messages: ChatMessage[],
  env: LlmEnv = process.env as LlmEnv
): Promise<string> {
  const { key, base, model } = cfg(env);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, temperature: 0, max_tokens: 600 }),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new LlmError("upstream", `could not reach LLM: ${String(e).slice(0, 120)}`);
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) {
    throw new LlmError("upstream", "LLM rejected the API key (401/403)");
  }
  if (!res.ok) throw new LlmError("upstream", `LLM error ${res.status}`);
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    throw new LlmError("upstream", "LLM returned non-JSON");
  }
  const text = (json as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]
    ?.message?.content;
  if (typeof text !== "string" || !text.trim()) {
    throw new LlmError("upstream", "empty LLM reply");
  }
  return text;
}

/** Extract the first {...} JSON object from model chatter. */
export function extractJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new LlmError("bad-payload", "no JSON in LLM reply");
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new LlmError("bad-payload", "LLM JSON unparseable");
  }
}

const SYMPTOM_SYSTEM = `You are a clinical triage assistant for rural India. Patients speak Hindi, Hinglish, Bengali, Marathi, Telugu, Tamil or English, often code-mixed ("Mera BP high hai aur chakkar aa raha hai"). Read the transcript and reply with ONLY a JSON object, no other text:
{"symptoms":[{"key":"<one of: fever|cold|cough|headache|bodyache|stomach|dizziness|bp|sugar|vomit|loose-motion|throat|breathing|chest-pain|unconscious|bleeding|accident>"}],"durationDays":<integer or null>,"severity":"LOW"|"MEDIUM"|"HIGH","redFlags":<true if chest-pain|breathing|unconscious|bleeding|accident present>,"followUp":"<one gentle clarifying question in the patient's language>","language":"<hi|en|bn|mr|te|ta>"}
Severity HIGH only for red-flags. Duration in days (kal raat se = 1, teen din = 3, hafte bhar = 7, aaj se = 0), null if unknown.`;

export interface LlmSymptoms {
  symptoms: { key: string }[];
  durationDays: number | null;
  severity: "LOW" | "MEDIUM" | "HIGH";
  followUpQ: string;
  lang: string;
}

/** Patient side: what did they say, in any language → structured triage. */
export async function understandSymptoms(
  transcript: string,
  env: LlmEnv = process.env as LlmEnv
): Promise<LlmSymptoms> {
  const raw = await chatComplete(
    [
      { role: "system", content: SYMPTOM_SYSTEM },
      { role: "user", content: transcript.slice(0, 1000) },
    ],
    env
  );
  const o = extractJsonObject(raw) as Record<string, unknown>;
  if (!o || typeof o !== "object" || !Array.isArray(o.symptoms)) {
    throw new LlmError("bad-payload", "symptom shape wrong");
  }
  const sev = o.severity === "HIGH" ? "HIGH" : o.severity === "MEDIUM" ? "MEDIUM" : "LOW";
  return {
    symptoms: (o.symptoms as { key?: unknown }[])
      .filter((s) => typeof s?.key === "string")
      .map((s) => ({ key: s.key as string })),
    durationDays:
      typeof o.durationDays === "number" && o.durationDays >= 0 ? Math.floor(o.durationDays) : null,
    severity: o.redFlags === true ? "HIGH" : sev,
    followUpQ: typeof o.followUp === "string" && o.followUp.trim() ? o.followUp.trim() : "",
    lang: typeof o.language === "string" ? o.language : "hi",
  };
}

const RX_SPLIT_SYSTEM = `You split a doctor's spoken prescription into MEDICINES and ADVICE. Doctors dictate in Hindi/Hinglish/English ("Paracetamol 650 subah shaam 3 din, take good sleep and go for morning walk"). Reply with ONLY a JSON object, no other text:
{"medicines":[{"name":"<medicine name as said>","dose":"<e.g. 650mg or null>","freq":"<morning|evening|morning-evening|night|thrice|as-directed>","days":<integer or null>}],"advice":["<each lifestyle instruction as said, in the speaker's language>"]}
Medicines: anything swallowed or applied that has (or should have) a dose or schedule. Advice: rest, water, sleep, walks, diet, follow-up visits, warnings — free text, every instruction kept as its own bullet. Never invent a dose, freq or days: use null. If unsure whether something is a medicine, put it in medicines with null fields.`;

export interface LlmRxItem {
  name: string;
  dose: string | null;
  freq: string;
  days: number | null;
}

/** Doctor side: dictated text → structured medicines + free-form advice.
 *  Medicines carry the 4 compulsory fields; lifestyle instructions come
 *  back as advice bullets — never dropped, never merged into medicines. */
export interface LlmRxSplit {
  medicines: LlmRxItem[];
  advice: string[];
}

/** Doctor side: dictated prescription → structured items (validated downstream). */
export async function understandPrescription(
  transcript: string,
  env: LlmEnv = process.env as LlmEnv
): Promise<LlmRxItem[]> {
  return (await understandRxSplit(transcript, env)).medicines;
}

export async function understandRxSplit(
  transcript: string,
  env: LlmEnv = process.env as LlmEnv
): Promise<LlmRxSplit> {
  const raw = await chatComplete(
    [
      { role: "system", content: RX_SPLIT_SYSTEM },
      { role: "user", content: transcript.slice(0, 1000) },
    ],
    env
  );
  const o = extractJsonObject(raw) as Record<string, unknown>;
  if (!o || typeof o !== "object" || !Array.isArray(o.medicines)) {
    throw new LlmError("bad-payload", "rx shape wrong");
  }
  const medicines = (o.medicines as Record<string, unknown>[])
    .filter((m) => typeof m?.name === "string" && (m.name as string).trim())
    .map((m) => ({
      name: (m.name as string).trim(),
      dose:
        typeof m.dose === "string" && (m.dose as string).trim() ? (m.dose as string).trim() : null,
      freq: typeof m.freq === "string" ? (m.freq as string) : "as-directed",
      days:
        typeof m.days === "number" && (m.days as number) > 0 ? Math.floor(m.days as number) : null,
    }));
  const advice = Array.isArray(o.advice)
    ? (o.advice as unknown[])
        .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
        .map((a) => a.trim())
    : [];
  return { medicines, advice };
}

const CALL_LANG_NAMES: Record<string, string> = {
  hi: "Hindi",
  en: "English",
  bn: "Bengali",
  mr: "Marathi",
  te: "Telugu",
  ta: "Tamil",
};

export interface CallReplyUnderstanding {
  intent: "taken" | "missed" | "snoozed" | "question" | "unclear";
  /** One-sentence answer in the patient's language (question intent only). */
  reply: string;
}

/**
 * Conversational fallback for care calls: when the deterministic phrase
 * matcher hears something it cannot classify ("which medicine?", long
 * rambling answers, heavy code-mix), Gemini reads the reply in the context
 * of the question just asked and returns a strict intent. Rules keep it
 * demo-safe: it may only answer from the given medicine name, never
 * diagnose, change a dose, or dismiss a symptom. Keyless callers never
 * reach here (route checks llmConfigured first).
 */
export async function understandCallReply(input: {
  utterance: string;
  question: string;
  lang: string;
  medicine: string;
}): Promise<CallReplyUnderstanding> {
  const langName = CALL_LANG_NAMES[input.lang] ?? "Hindi";
  const raw = await chatComplete([
    {
      role: "system",
      content: `You help a medicine-reminder phone call for a rural Indian patient. Reply with ONLY JSON: {"intent":"taken|missed|snoozed|question|unclear","reply":"..."}. Intents: taken = they took the dose; missed = they did not; snoozed = later/remind me; question = they asked something instead of answering; unclear = anything else. For question intent, reply with ONE short sentence in ${langName} answering ONLY from this fact: their medicine is "${input.medicine}". Never diagnose, never change a dose, never dismiss a symptom. For other intents reply is "".`,
    },
    {
      role: "user",
      content: `Asked (${langName}): "${input.question}"\nPatient replied: "${input.utterance.slice(0, 500)}"`,
    },
  ]);
  const o = extractJsonObject(raw) as Record<string, unknown>;
  const intent: unknown = o.intent;
  const reply = typeof o.reply === "string" ? o.reply.slice(0, 300) : "";
  if (
    intent !== "taken" &&
    intent !== "missed" &&
    intent !== "snoozed" &&
    intent !== "question" &&
    intent !== "unclear"
  ) {
    throw new LlmError("bad-payload", "call understanding returned no intent");
  }
  return { intent, reply };
}
