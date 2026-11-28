/** Provider switch (plan.md §6): env present? use it : local fallback. Never throws. */

export type SttMode = "browser" | "sarvam";
export type LlmMode = "local" | "key-backed";

export interface ProviderFlags {
  stt: SttMode;
  llm: LlmMode;
  sarvamConfigured: boolean;
  llmConfigured: boolean;
}

/** Provider switch (plan.md §6): env present? use it : local fallback. Never throws.
 * Env vars are read explicitly (not via spread) so the QA env-coverage check
 * (QA-06) can trace every required variable to `.env.example`. */
type EnvLike = Record<string, string | undefined>;

const DEFAULT_ENV: EnvLike = {
  STT_PROVIDER: process.env.STT_PROVIDER,
  SARVAM_API_KEY: process.env.SARVAM_API_KEY,
  LLM_API_KEY: process.env.LLM_API_KEY,
};

export function getProviderFlags(env: EnvLike = DEFAULT_ENV): ProviderFlags {
  const sarvamConfigured = Boolean(env.SARVAM_API_KEY?.trim());
  const llmConfigured = Boolean(env.LLM_API_KEY?.trim());
  return {
    stt: env.STT_PROVIDER === "sarvam" && sarvamConfigured ? "sarvam" : "browser",
    llm: llmConfigured ? "key-backed" : "local",
    sarvamConfigured,
    llmConfigured,
  };
}
