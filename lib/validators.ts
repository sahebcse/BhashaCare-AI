import { z } from "zod";

export const langSchema = z.enum(["hi", "en", "bn", "mr", "te", "ta"]);
export const severitySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
export const caseStatusSchema = z.enum(["new", "queued", "done"]);

export const symptomSchema = z.object({
  key: z.string().min(1),
  labelHi: z.string().min(1),
  labelEn: z.string().min(1),
});

export const parseRequestSchema = z.object({
  transcript: z.string().trim().min(1, "transcript must not be empty"),
  lang: langSchema.default("hi"),
});

export const createCaseSchema = z.object({
  patientId: z.string().min(1),
  lang: langSchema.default("hi"),
  transcript: z.string().trim().min(1, "transcript must not be empty"),
  symptoms: z.array(symptomSchema).default([]),
  severity: severitySchema.default("LOW"),
  durationDays: z.number().int().nonnegative().optional(),
  followUpQ: z.string().optional(),
});

export const updateCaseSchema = z.object({
  status: caseStatusSchema.optional(),
  assigneeId: z.string().min(1).nullable().optional(),
}).refine((d) => d.status !== undefined || d.assigneeId !== undefined, {
  message: "nothing to update",
});

export const prescribeItemSchema = z.object({
  name: z.string().min(1),
  dose: z.string().nullable().default(null),
  freqKey: z.string().default("as-directed"),
  freqHi: z.string().min(1),
  freqEn: z.string().optional(),
  days: z.number().int().positive().nullable().default(null),
  needsConfirm: z.boolean().default(false),
  /** Doctor explicitly confirmed all four fields (name/dose/schedule/days). */
  confirmed: z.boolean().default(false),
});

export const prescribeRequestSchema = z.object({
  caseId: z.string().min(1),
  transcript: z.string().trim().min(1, "transcript must not be empty"),
  lang: langSchema.default("hi"),
});

/** Doctor corrections: full item list + advice bullets, re-validated server-side. */
export const updatePrescriptionSchema = z.object({
  caseId: z.string().min(1),
  items: z.array(prescribeItemSchema).min(1),
  advice: z.array(z.string().trim().min(1).max(500)).max(10).default([]),
});

/** Finale — adherence + calls + notes + consent + messaging. */
export const reminderSchema = z.object({
  patientId: z.string().min(1),
  medicine: z.string().trim().min(1),
  doseLine: z.string().default(""),
  times: z.array(z.string().regex(/^\d{2}:\d{2}$/)).min(1).max(4).default(["08:00", "20:00"]),
  lang: langSchema.default("hi"),
});

export const doseAckSchema = z.object({
  status: z.enum(["taken", "missed", "snoozed", "unclear"]),
  slot: z.string().default(""),
  note: z.string().default(""),
});

export const callTurnSchema = z.object({
  speaker: z.enum(["agent", "patient"]),
  text: z.string().trim().min(1).max(1000),
});

export const createCallSchema = z.object({
  patientId: z.string().min(1),
  kind: z.enum(["scheduled", "inbound"]).default("scheduled"),
});

export const noteSchema = z.object({
  caseId: z.string().min(1),
  summaryEn: z.string().trim().min(1).max(2000),
  summaryLang: z.string().max(2000).default(""),
  severity: severitySchema.default("LOW"),
});

export const consentSchema = z.object({
  granteeId: z.string().min(1),
  scope: z.string().default("records"),
});

/** Patient-uploaded past reports (PDF/photos, base64). Upload = consent:
 *  treating staff and linked caregivers may view; no grant flow needed. */
export const REPORT_MIMES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;

export const reportUploadSchema = z.object({
  patientId: z.string().min(1),
  caseId: z.string().min(1).nullable().default(null),
  name: z.string().trim().min(1).max(120),
  mime: z.enum(REPORT_MIMES),
  size: z.number().int().min(1).max(5 * 1024 * 1024),
  data: z.string().min(1).max(7_000_000),
});

export const messageSchema = z.object({
  patientId: z.string().min(1),
  audience: z.enum(["family", "staff"]).default("family"),
  body: z.string().trim().min(1).max(1000),
});

export type ParseRequest = z.infer<typeof parseRequestSchema>;
export type CreateCaseInput = z.infer<typeof createCaseSchema>;
export type PrescribeItem = z.infer<typeof prescribeItemSchema>;
