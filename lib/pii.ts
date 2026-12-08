/**
 * Finale — PII redaction (BranchVoice pattern, defense in depth).
 * OTP/PIN/CVV and long digit runs are masked before display, storage, or
 * any server AI call. Speech-to-text vendors may process audio first, so
 * this is best-effort — the UI warns it cannot catch every secret.
 */

const OTP_CTX =
  /(otp|pin|cvv|password|one[\s-]?time|verification|code|number|account|card)\W*.{0,24}?(\d[\d\s-]{3,}\d)/gi;
const LONG_RUN = /(?<!\d)(?:\d[\s-]?){10,}(?!\d)/g;
const CVV_LIKE = /(?<!\d)\d{3,4}(?!\d)/g;

export function maskSecrets(text: string): { text: string; masked: boolean } {
  let masked = false;
  let out = text.replace(OTP_CTX, (_m, ctx: string) => {
    masked = true;
    return `${ctx} ••••`;
  });
  out = out.replace(LONG_RUN, (m) => {
    masked = true;
    return `•••• (hidden ${m.replace(/\D/g, "").length} digits)`;
  });
  return { text: out, masked };
}

/** True when the text still carries an unmasked 3–4 digit code near a secret word. */
export function hasBareCode(text: string): boolean {
  const ctx = /(otp|pin|cvv|password|code)/i.test(text);
  return ctx && CVV_LIKE.test(text.replace(/•/g, ""));
}
