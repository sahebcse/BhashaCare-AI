/** Provider switch (plan.md §6): env present? use it : local fallback. Never throws. */

export type SttMode = "browser" | "sarvam";
export type LlmMode = "local" | "key-backed";

export interface ProviderFlags {
  stt: SttMode;
  llm: LlmMode;
  sarvamConfigured: boolean;
  llmConfigured: boolean;
}

type EnvLike = Record<string, string | undefined>;

export function getProviderFlags(env: EnvLike = process.env): ProviderFlags {
  const sarvamConfigured = Boolean(env.SARVAM_API_KEY?.trim());
  const llmConfigured = Boolean(env.LLM_API_KEY?.trim());
  return {
    stt: env.STT_PROVIDER === "sarvam" && sarvamConfigured ? "sarvam" : "browser",
    llm: llmConfigured ? "key-backed" : "local",
    sarvamConfigured,
    llmConfigured,
  };
}
