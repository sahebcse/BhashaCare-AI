import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { doseAckSchema } from "@/lib/validators";
import { getCaller, canSeePatient } from "@/lib/api-auth";

/**
 * Finale — dose acknowledgement ("le li" / "nahi li" / "baad mein").
 * Writes today's dose_log row; a taken dose decrements stock (never below 0).
 * Honesty rule: "taken" means the patient SAID so — recorded as said.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = doseAckSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid ack" }, { status: 400 });
  const db = getDb();
  const rem = db.prepare("SELECT * FROM reminders WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!rem) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!canSeePatient(caller, rem.patientId as string))
    return NextResponse.json({ error: "not found" }, { status: 404 });
  const day = new Date().toISOString().slice(0, 10);
  const { status, slot, note } = parsed.data;
  const pid = rem.patientId as string;
  const med = rem.medicine as string;
  const updated = db
    .prepare("UPDATE dose_log SET status = ?, note = ? WHERE reminderId = ? AND day = ? AND slot = ?")
    .run(status, note, id, day, slot);
  if (updated.changes === 0) {
    db.prepare(
      "INSERT INTO dose_log (reminderId, patientId, day, slot, status, note) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(id, pid, day, slot, status, note);
  }
  if (status === "taken") {
    db.prepare(
      "UPDATE medicine_stock SET daysLeft = MAX(0, daysLeft - 1), updatedAt = datetime('now') WHERE patientId = ? AND medicine = ?"
    ).run(pid, med);
    db.prepare("INSERT OR IGNORE INTO medicine_stock (patientId, medicine, daysLeft) VALUES (?, ?, 6)").run(pid, med);
  }
  if (status === "snoozed") {
    const until = new Date(Date.now() + 30 * 60000).toISOString();
    db.prepare("UPDATE reminders SET snoozeUntil = ? WHERE id = ?").run(until, id);
  }
  // Family alert on missed dose (local log; provider send is key-gated).
  if (status === "missed") {
    db.prepare(
      "INSERT INTO messages (id, patientId, audience, body, channel, status) VALUES (?, ?, 'family', ?, 'inapp', 'logged')"
    ).run(
      `msg-${Date.now().toString(36)}`,
      pid,
      `Missed dose: ${med} (${slot || "today"}). Reason noted: ${note || "—"}.`
    );
  }
  return NextResponse.json({ ok: true, day, status });
}
