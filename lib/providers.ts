/** Provider switch (plan.md §6): env present? use it : local fallback. Never throws. */

export type SttMode = "browser" | "sarvam" | "wispr";
export type LlmMode = "local" | "key-backed";

export interface ProviderFlags {
  stt: SttMode;
  llm: LlmMode;
  sarvamConfigured: boolean;
  wisprConfigured: boolean;
  llmConfigured: boolean;
}

/** Provider switch (plan.md §6): env present? use it : local fallback. Never throws.
 * Env vars are read explicitly (not via spread) so the QA env-coverage check
 * (QA-06) can trace every required variable to `.env.example`. */
type EnvLike = Record<string, string | undefined>;

const DEFAULT_ENV: EnvLike = {
  STT_PROVIDER: process.env.STT_PROVIDER,
  SARVAM_API_KEY: process.env.SARVAM_API_KEY,
  WISPR_API_KEY: process.env.WISPR_API_KEY,
  WISPR_API_URL: process.env.WISPR_API_URL,
  LLM_API_KEY: process.env.LLM_API_KEY,
};

type SttChoice = "sarvam" | "wispr";

function resolveStt(explicit: string | undefined, keyed: Record<SttChoice, boolean>): SttMode {
  if ((explicit === "sarvam" || explicit === "wispr") && keyed[explicit]) return explicit;
  if (explicit === "wispr" || explicit === "sarvam") return "browser"; // key missing → safe fallback
  if (keyed.wispr) return "wispr"; // auto-upgrade when only a Wispr key is set
  if (keyed.sarvam) return "sarvam";
  return "browser";
}

export function getProviderFlags(env: EnvLike = DEFAULT_ENV): ProviderFlags {
  const sarvamConfigured = Boolean(env.SARVAM_API_KEY?.trim());
  const wisprConfigured = Boolean(env.WISPR_API_KEY?.trim() && env.WISPR_API_URL?.trim());
  const llmConfigured = Boolean(env.LLM_API_KEY?.trim());
  return {
    stt: resolveStt(env.STT_PROVIDER?.trim(), { sarvam: sarvamConfigured, wispr: wisprConfigured }),
    llm: llmConfigured ? "key-backed" : "local",
    sarvamConfigured,
    wisprConfigured,
    llmConfigured,
  };
}
