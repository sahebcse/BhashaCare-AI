/**
 * Finale — code-side Rx validation (Nirman VoiceKit pattern: LLM maps
 * language to a draft, CODE decides). Every item comes out valid or
 * flagged for clarification — a dose is never invented to fill a gap.
 */

export interface RxDraftItem {
  name: string;
  dose: string | null;
  freqHi: string;
  freqEn?: string;
  days: number | null;
}

export interface ValidatedItem extends RxDraftItem {
  needsConfirm: boolean;
  confirmReason: string | null;
}

/** Small known-drug list for demo validation (real product: medicine API). */
const KNOWN = [
  "paracetamol", "dolo", "crocin", "cetirizine", "allegra", "azithral",
  "amoxicillin", "metformin", "glycomet", "amlodipine", "losartan",
  "thyroxine", "thyronorm", "omeprazole", "pantop", "ibuprofen", "combiflam",
  "ors", "zincovit", "vitamin",
];

const DOSE_RE = /^(\d+(?:\.\d+)?)\s*(mg|g|mcg|ml|iu|units?)?$/i;

export function validateRxItem(item: RxDraftItem): ValidatedItem {
  const knownDrug = KNOWN.some((k) => item.name.toLowerCase().includes(k));
  const doseOk = item.dose !== null && DOSE_RE.test(item.dose.trim());
  const daysOk = item.days !== null && item.days > 0 && item.days <= 30;
  if (!knownDrug) {
    return { ...item, needsConfirm: true, confirmReason: "unknown-drug" };
  }
  if (!doseOk) {
    return { ...item, needsConfirm: true, confirmReason: "missing-dose" };
  }
  if (!daysOk) {
    return { ...item, needsConfirm: true, confirmReason: "missing-days" };
  }
  return { ...item, needsConfirm: false, confirmReason: null };
}

export function validateRxDraft<T extends RxDraftItem>(items: T[]): {
  items: (T & { needsConfirm: boolean; confirmReason: string | null })[];
  blocked: boolean;
} {
  const out = items.map((it) => ({ ...it, ...validateRxItem(it) }));
  return { items: out, blocked: out.some((i) => i.needsConfirm) };
}
