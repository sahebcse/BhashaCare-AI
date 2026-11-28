import { z } from "zod";

export const langSchema = z.enum(["hi", "en"]);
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
});

export const prescribeRequestSchema = z.object({
  caseId: z.string().min(1),
  transcript: z.string().trim().min(1, "transcript must not be empty"),
  lang: langSchema.default("hi"),
});

export type ParseRequest = z.infer<typeof parseRequestSchema>;
export type CreateCaseInput = z.infer<typeof createCaseSchema>;
export type PrescribeItem = z.infer<typeof prescribeItemSchema>;
