import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { createCaseSchema } from "@/lib/validators";
import { getCaller } from "@/lib/api-auth";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  // QA-04: unknown status values are a client bug — say so instead of dumping everything.
  if (status !== null && status !== "queued" && status !== "new" && status !== "done") {
    return NextResponse.json({ error: "invalid status filter" }, { status: 400 });
  }
  const db = getDb();
  const rows =
    status !== null
      ? db
          .prepare(
            `SELECT c.*, m.name AS patientName, a.name AS assigneeName FROM cases c
             JOIN mock_users m ON m.id = c.patientId
             LEFT JOIN mock_users a ON a.id = c.assigneeId
             WHERE c.status = ? ORDER BY c.createdAt DESC`
          )
          .all(status)
      : db
          .prepare(
            `SELECT c.*, m.name AS patientName, a.name AS assigneeName FROM cases c
             JOIN mock_users m ON m.id = c.patientId
             LEFT JOIN mock_users a ON a.id = c.assigneeId
             ORDER BY c.createdAt DESC`
          )
          .all();
  return NextResponse.json(
    (rows as Record<string, unknown>[]).map((r) => ({
      ...r,
      symptoms: JSON.parse((r.symptoms as string) || "[]"),
    }))
  );
}

/** Voice-confirmed creation only — UI must confirm before calling (plan.md §3).
 *  Role rule: patients file for themselves; doctors/helpers may file for anyone. */
export async function POST(req: Request) {
  const caller = getCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "sign in required" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = createCaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid case payload" }, { status: 400 });
  }
  const d = parsed.data;
  if (caller.role === "PATIENT" && d.patientId !== caller.id) {
    return NextResponse.json({ error: "patients can only file for themselves" }, { status: 403 });
  }
  const db = getDb();
  const patient = db
    .prepare("SELECT id FROM mock_users WHERE id = ?")
    .get(d.patientId);
  if (!patient) {
    return NextResponse.json({ error: "unknown patient" }, { status: 400 });
  }
  const id = `case-${randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO cases (id, patientId, lang, transcript, symptoms, durationDays, severity, followUpQ, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued')`
  ).run(
    id,
    d.patientId,
    d.lang,
    d.transcript,
    JSON.stringify(d.symptoms),
    d.durationDays ?? null,
    d.severity,
    d.followUpQ ?? null
  );
  const row = db.prepare("SELECT * FROM cases WHERE id = ?").get(id);
  return NextResponse.json({ ...(row as object), symptoms: d.symptoms }, { status: 201 });
}
