import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { reminderSchema } from "@/lib/validators";
import { getCaller, isStaff, canSeePatient } from "@/lib/api-auth";

/** Finale — adherence reminders. Patients see their own; staff file for
 *  anyone (pharmacy setup wizard); caregivers read linked patients. */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const patientId = searchParams.get("patientId");
  const db = getDb();
  let rows: Record<string, unknown>[];
  if (patientId) {
    if (!canSeePatient(caller, patientId))
      return NextResponse.json({ error: "not found" }, { status: 404 });
    rows = db
      .prepare("SELECT * FROM reminders WHERE patientId = ? AND active = 1 ORDER BY createdAt")
      .all(patientId) as Record<string, unknown>[];
  } else if (isStaff(caller)) {
    rows = db
      .prepare("SELECT * FROM reminders WHERE active = 1 ORDER BY createdAt DESC LIMIT 100")
      .all() as Record<string, unknown>[];
  } else {
    rows = db
      .prepare("SELECT * FROM reminders WHERE patientId = ? AND active = 1 ORDER BY createdAt")
      .all(caller.id) as Record<string, unknown>[];
  }
  const stock = db.prepare("SELECT * FROM medicine_stock").all() as Record<string, unknown>[];
  return NextResponse.json(
    (rows as Record<string, unknown>[]).map((r) => ({
      ...r,
      times: JSON.parse((r.times as string) || "[]"),
      stockDays: (stock.find((s) => s.patientId === r.patientId && s.medicine === r.medicine) as
        | { daysLeft: number }
        | undefined)?.daysLeft ?? null,
    }))
  );
}

export async function POST(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = reminderSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid reminder" }, { status: 400 });
  const d = parsed.data;
  // Role rule: patients file for themselves; staff file for anyone.
  if (caller.role === "PATIENT" && d.patientId !== caller.id)
    return NextResponse.json({ error: "patients can only file for themselves" }, { status: 403 });
  if (caller.role === "CAREGIVER" && !canSeePatient(caller, d.patientId))
    return NextResponse.json({ error: "not found" }, { status: 404 });
  const db = getDb();
  const patient = db.prepare("SELECT id FROM mock_users WHERE id = ?").get(d.patientId);
  if (!patient) return NextResponse.json({ error: "unknown patient" }, { status: 400 });
  const id = `rem-${randomUUID().slice(0, 8)}`;
  db.prepare(
    "INSERT INTO reminders (id, patientId, medicine, doseLine, times, lang) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, d.patientId, d.medicine, d.doseLine, JSON.stringify(d.times), d.lang);
  db.prepare(
    "INSERT OR IGNORE INTO medicine_stock (patientId, medicine, daysLeft) VALUES (?, ?, 7)"
  ).run(d.patientId, d.medicine);
  const row = db.prepare("SELECT * FROM reminders WHERE id = ?").get(id);
  return NextResponse.json(
    { ...(row as object), times: d.times, stockDays: 7 },
    { status: 201 }
  );
}
