/** Provider switch (plan.md §6): env present? use it : local fallback. Never throws. */

export type SttMode = "browser" | "wispr";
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
  LLM_API_KEY: process.env.LLM_API_KEY,
  TELEPHONY_API_KEY: process.env.TELEPHONY_API_KEY,
  WHATSAPP_API_KEY: process.env.WHATSAPP_API_KEY,
};

function resolveStt(explicit: string | undefined, wisprKeyed: boolean): SttMode {
  if (explicit === "wispr" && wisprKeyed) return "wispr";
  if (explicit === "wispr") return "browser"; // key missing → safe fallback
  if (wisprKeyed) return "wispr"; // auto-upgrade when a Wispr key is set
  return "browser"; // any other value (incl. unset) → free browser path
}

export function getProviderFlags(env: EnvLike = DEFAULT_ENV): ProviderFlags {
  const wisprConfigured = Boolean(env.WISPR_API_KEY?.trim() && env.WISPR_API_URL?.trim());
  const llmConfigured = Boolean(env.LLM_API_KEY?.trim());
  const telephonyConfigured = Boolean(env.TELEPHONY_API_KEY?.trim());
  const whatsappConfigured = Boolean(env.WHATSAPP_API_KEY?.trim());
  return {
    stt: resolveStt(env.STT_PROVIDER?.trim(), wisprConfigured),
    llm: llmConfigured ? "key-backed" : "local",
    calls: telephonyConfigured ? "provider" : "simulated",
    messaging: whatsappConfigured ? "provider" : "local",
    wisprConfigured,
    llmConfigured,
    telephonyConfigured,
    whatsappConfigured,
  };
}
