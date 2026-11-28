import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { updateCaseSchema } from "@/lib/validators";

function withSymptoms(row: Record<string, unknown>) {
  return { ...row, symptoms: JSON.parse((row.symptoms as string) || "[]") };
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT c.*, m.name AS patientName FROM cases c
       JOIN mock_users m ON m.id = c.patientId WHERE c.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  const rx = db
    .prepare("SELECT * FROM prescriptions WHERE caseId = ?")
    .get(id) as Record<string, unknown> | undefined;
  return NextResponse.json({
    ...withSymptoms(row),
    prescription: rx
      ? { ...rx, items: JSON.parse((rx.items as string) || "[]") }
      : null,
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = updateCaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid status" }, { status: 400 });
  }
  const db = getDb();
  const exists = db.prepare("SELECT id FROM cases WHERE id = ?").get(id);
  if (!exists) return NextResponse.json({ error: "not found" }, { status: 404 });
  db.prepare("UPDATE cases SET status = ? WHERE id = ?").run(
    parsed.data.status,
    id
  );
  const row = db.prepare("SELECT * FROM cases WHERE id = ?").get(id);
  return NextResponse.json(withSymptoms(row as Record<string, unknown>));
}
