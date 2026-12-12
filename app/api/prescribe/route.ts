import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { prescribeRequestSchema } from "@/lib/validators";
import { getCaller, isStaff } from "@/lib/api-auth";
import { parsePrescription, buildInstructionsHi } from "@/lib/parse-hinglish";
import { validateRxDraft } from "@/lib/rx-validate";

/**
 * POST {caseId, transcript, lang} → structured Rx, saved to case.
 * Missing dose/days are FLAGGED (needsConfirm), never invented (plan.md §7-Phase 2).
 * Finale gate: code-side validation (unknown drug / dose range / days range)
 * marks items for clarification and returns blocked:true — the doctor must
 * explicitly confirm flagged items before closing (two-tap confirm in UI).
 * Role rule: only doctors/helpers may dictate prescriptions.
 */
export async function POST(req: Request) {
  const caller = getCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "sign in required" }, { status: 401 });
  }
  if (!isStaff(caller)) {
    return NextResponse.json({ error: "doctors and helpers only" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = prescribeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid prescribe payload" }, { status: 400 });
  }
  const { caseId, transcript } = parsed.data;
  const db = getDb();
  const kase = db.prepare("SELECT id FROM cases WHERE id = ?").get(caseId);
  if (!kase) {
    return NextResponse.json({ error: "unknown case" }, { status: 404 });
  }
  const items = parsePrescription(transcript);
  if (items.length === 0) {
    return NextResponse.json({ error: "no medicines heard" }, { status: 400 });
  }
  const { items: validated, blocked } = validateRxDraft(items);
  const instructionsHi = buildInstructionsHi(validated);
  const id = `rx-${randomUUID().slice(0, 8)}`;
  const doctor = db.prepare("SELECT name FROM mock_users WHERE id = ?").get(caller.id) as
    | { name: string }
    | undefined;
  db.prepare(
    `INSERT INTO prescriptions (id, caseId, items, instructionsHi, needsKey, doctorName)
     VALUES (?, ?, ?, ?, 0, ?)
     ON CONFLICT(caseId) DO UPDATE SET items=excluded.items, instructionsHi=excluded.instructionsHi, doctorName=excluded.doctorName`
  ).run(id, caseId, JSON.stringify(validated), instructionsHi, doctor?.name ?? null);
  const row = db
    .prepare("SELECT * FROM prescriptions WHERE caseId = ?")
    .get(caseId) as Record<string, unknown>;
  return NextResponse.json(
    { ...row, items: JSON.parse((row.items as string) || "[]"), blocked },
    { status: 201 }
  );
}
