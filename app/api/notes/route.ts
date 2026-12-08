import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { noteSchema } from "@/lib/validators";
import { getCaller, isStaff, canSeePatient, audit } from "@/lib/api-auth";

/** Finale — translation-console clinical notes (Vani Setu OPD summary).
 *  Staff write; case viewers (incl. linked caregivers) read. */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const caseId = searchParams.get("caseId");
  if (!caseId) return NextResponse.json({ error: "caseId required" }, { status: 400 });
  const db = getDb();
  const c = db.prepare("SELECT patientId FROM cases WHERE id = ?").get(caseId) as
    | { patientId: string }
    | undefined;
  if (!c) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!canSeePatient(caller, c.patientId))
    return NextResponse.json({ error: "not found" }, { status: 404 });
  const note = db.prepare("SELECT * FROM clinical_notes WHERE caseId = ?").get(caseId);
  audit(caller.id, "note.read", caseId);
  return NextResponse.json(note ?? null);
}

export async function POST(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!isStaff(caller))
    return NextResponse.json({ error: "doctors and helpers only" }, { status: 403 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = noteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid note" }, { status: 400 });
  const db = getDb();
  const c = db.prepare("SELECT id FROM cases WHERE id = ?").get(parsed.data.caseId);
  if (!c) return NextResponse.json({ error: "unknown case" }, { status: 400 });
  db.prepare(
    `INSERT INTO clinical_notes (caseId, summaryEn, summaryLang, severity, updatedAt)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(caseId) DO UPDATE SET
       summaryEn = excluded.summaryEn, summaryLang = excluded.summaryLang,
       severity = excluded.severity, updatedAt = datetime('now')`
  ).run(parsed.data.caseId, parsed.data.summaryEn, parsed.data.summaryLang, parsed.data.severity);
  audit(caller.id, "note.write", parsed.data.caseId);
  const note = db.prepare("SELECT * FROM clinical_notes WHERE caseId = ?").get(parsed.data.caseId);
  return NextResponse.json(note, { status: 201 });
}
