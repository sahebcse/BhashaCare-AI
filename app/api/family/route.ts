import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCaller, isStaff } from "@/lib/api-auth";

/** Finale — family dashboard (Anvaya pattern): linked patients with meds,
 *  stock, 14-day dose history, recent calls and alerts. */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const db = getDb();
  const patients = (
    isStaff(caller)
      ? (db.prepare("SELECT * FROM mock_users WHERE role = 'PATIENT'").all() as Record<string, unknown>[])
      : (db
          .prepare(
            `SELECT m.* FROM mock_users m JOIN consent_grants g ON g.patientId = m.id
             WHERE g.granteeId = ? AND g.revokedAt IS NULL`
          )
          .all(caller.id) as Record<string, unknown>[])
  ).filter(Boolean);
  const out = patients.map((p) => {
    const pid = p.id as string;
    const reminders = (
      db.prepare("SELECT * FROM reminders WHERE patientId = ? AND active = 1").all(pid) as Record<
        string,
        unknown
      >[]
    ).map((r) => ({ ...r, times: JSON.parse((r.times as string) || "[]") }));
    const stockRows = db.prepare("SELECT * FROM medicine_stock WHERE patientId = ?").all(pid) as Record<
      string,
      unknown
    >[];
    const withStock = reminders.map((r: Record<string, unknown>) => ({
      ...r,
      stockDays: (stockRows.find((s) => s["medicine"] === r["medicine"]) as
        | { daysLeft: number }
        | undefined)?.daysLeft ?? null,
    }));
    const stock = stockRows;
    const cutoff = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
    const doses = db
      .prepare("SELECT day, status FROM dose_log WHERE patientId = ? AND day >= ? ORDER BY day")
      .all(pid, cutoff) as { day: string; status: string }[];
    const byDay: Record<string, { taken: number; missed: number }> = {};
    for (const d of doses) {
      byDay[d.day] ??= { taken: 0, missed: 0 };
      if (d.status === "taken") byDay[d.day].taken++;
      else if (d.status === "missed") byDay[d.day].missed++;
    }
    const calls = db
      .prepare("SELECT id, kind, status, redFlag, createdAt FROM calls WHERE patientId = ? ORDER BY createdAt DESC LIMIT 5")
      .all(pid);
    const alerts = db
      .prepare(
        "SELECT body, createdAt FROM messages WHERE patientId = ? AND audience = 'family' ORDER BY createdAt DESC LIMIT 5"
      )
      .all(pid);
    return { patient: p, reminders: withStock, stock, history: byDay, calls, alerts };
  });
  return NextResponse.json(out);
}
