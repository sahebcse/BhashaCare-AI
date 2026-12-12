/** Provider switch (plan.md §6): env present? use it : local fallback. Never throws. */

export type SttMode = "browser" | "wispr" | "sarvam";
export type LlmMode = "local" | "key-backed";
/** Finale — simulated in-browser calls and local message log by default;
 *  real telephony / WhatsApp providers stay key-gated like Wispr. */
export type CallMode = "simulated" | "provider";
export type MsgMode = "local" | "provider";

export interface ProviderFlags {
  stt: SttMode;
  llm: LlmMode;
  calls: CallMode;
  messaging: MsgMode;
  wisprConfigured: boolean;
  sarvamConfigured: boolean;
  llmConfigured: boolean;
  telephonyConfigured: boolean;
  whatsappConfigured: boolean;
}

/** Provider switch (plan.md §6): env present? use it : local fallback. Never throws.
 * Env vars are read explicitly (not via spread) so the QA env-coverage check
 * (QA-06) can trace every required variable to `.env.example`. */
type EnvLike = Record<string, string | undefined>;

const DEFAULT_ENV: EnvLike = {
  STT_PROVIDER: process.env.STT_PROVIDER,
  WISPR_API_KEY: process.env.WISPR_API_KEY,
  WISPR_API_URL: process.env.WISPR_API_URL,
  SARVAM_API_KEY: process.env.SARVAM_API_KEY,
  LLM_API_KEY: process.env.LLM_API_KEY,
  LLM_BASE_URL: process.env.LLM_BASE_URL,
  LLM_MODEL: process.env.LLM_MODEL,
  TELEPHONY_API_KEY: process.env.TELEPHONY_API_KEY,
  WHATSAPP_API_KEY: process.env.WHATSAPP_API_KEY,
};

function resolveStt(
  explicit: string | undefined,
  sarvamKeyed: boolean,
  wisprKeyed: boolean
): SttMode {
  // Explicit choice wins when its key exists, else safe fallback to browser.
  if (explicit === "sarvam") return sarvamKeyed ? "sarvam" : "browser";
  if (explicit === "wispr") return wisprKeyed ? "wispr" : "browser";
  // Auto-upgrade: Sarvam first (built for Indian languages), then Wispr.
  if (sarvamKeyed) return "sarvam";
  if (wisprKeyed) return "wispr";
  return "browser"; // any other value (incl. unset) → free browser path
}

export function getProviderFlags(env: EnvLike = DEFAULT_ENV): ProviderFlags {
  const wisprConfigured = Boolean(env.WISPR_API_KEY?.trim() && env.WISPR_API_URL?.trim());
  const sarvamConfigured = Boolean(env.SARVAM_API_KEY?.trim());
  const llmConfigured = Boolean(env.LLM_API_KEY?.trim());
  const telephonyConfigured = Boolean(env.TELEPHONY_API_KEY?.trim());
  const whatsappConfigured = Boolean(env.WHATSAPP_API_KEY?.trim());
  return {
    stt: resolveStt(env.STT_PROVIDER?.trim(), sarvamConfigured, wisprConfigured),
    llm: llmConfigured ? "key-backed" : "local",
    calls: telephonyConfigured ? "provider" : "simulated",
    messaging: whatsappConfigured ? "provider" : "local",
    wisprConfigured,
    sarvamConfigured,
    llmConfigured,
    telephonyConfigured,
    whatsappConfigured,
  };
}
