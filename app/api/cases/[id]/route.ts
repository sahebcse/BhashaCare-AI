import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { updateCaseSchema } from "@/lib/validators";
import { getCaller, isStaff, canSeePatient, audit } from "@/lib/api-auth";

function withSymptoms(row: Record<string, unknown>) {
  return { ...row, symptoms: JSON.parse((row.symptoms as string) || "[]") };
}

function withRx(rx: Record<string, unknown>) {
  let advice: unknown = [];
  try {
    advice = JSON.parse((rx.advice as string) || "[]");
  } catch {
    advice = [];
  }
  return { ...rx, items: JSON.parse((rx.items as string) || "[]"), advice };
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const caller = getCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "sign in required" }, { status: 401 });
  }
  const db = getDb();
  const row = db
    .prepare(
      `SELECT c.*, m.name AS patientName, a.name AS assigneeName FROM cases c
       JOIN mock_users m ON m.id = c.patientId
       LEFT JOIN mock_users a ON a.id = c.assigneeId
       WHERE c.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  // Role rule: patients see only their own cases; doctors/helpers see all;
  // linked caregivers (consent vault) may follow along read-only.
  if (!canSeePatient(caller, (row as Record<string, unknown>).patientId as string)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  audit(caller.id, "case.read", id);
  const rx = db
    .prepare("SELECT * FROM prescriptions WHERE caseId = ?")
    .get(id) as Record<string, unknown> | undefined;
  // Past reports (upload = consent): this case's attachments first, then the
  // patient's other uploads — the treating doctor sees the full history here.
  const reports = db
    .prepare(
      `SELECT * FROM reports WHERE patientId = ?
       ORDER BY CASE WHEN caseId = ? THEN 0 ELSE 1 END, createdAt DESC`
    )
    .all(row.patientId as string, id);
  return NextResponse.json({
    ...withSymptoms(row),
    prescription: rx ? withRx(rx) : null,
    reports,
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const caller = getCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "sign in required" }, { status: 401 });
  }
  // Role rule: only doctors/helpers may reassign or close cases.
  if (!isStaff(caller)) {
    return NextResponse.json({ error: "doctors and helpers only" }, { status: 403 });
  }
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = updateCaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid update" }, { status: 400 });
  }
  const db = getDb();
  const exists = db.prepare("SELECT id FROM cases WHERE id = ?").get(id);
  if (!exists) return NextResponse.json({ error: "not found" }, { status: 404 });

  const { status, assigneeId } = parsed.data;
  // Phase 6: assignees must be real doctors/helpers; null unassigns.
  if (assigneeId !== undefined) {
    if (assigneeId !== null) {
      const who = db.prepare("SELECT role FROM mock_users WHERE id = ?").get(assigneeId) as
        | { role: string }
        | undefined;
      if (!who || (who.role !== "DOCTOR" && who.role !== "HELPER")) {
        return NextResponse.json({ error: "assignee must be a doctor or helper" }, { status: 400 });
      }
    }
    db.prepare("UPDATE cases SET assigneeId = ? WHERE id = ?").run(assigneeId, id);
  }
  if (status !== undefined) {
    db.prepare("UPDATE cases SET status = ? WHERE id = ?").run(status, id);
  }
  const row = db
    .prepare(
      `SELECT c.*, m.name AS patientName, a.name AS assigneeName FROM cases c
       JOIN mock_users m ON m.id = c.patientId
       LEFT JOIN mock_users a ON a.id = c.assigneeId
       WHERE c.id = ?`
    )
    .get(id);
  return NextResponse.json(withSymptoms(row as Record<string, unknown>));
}
