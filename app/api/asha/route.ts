import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCaller, isStaff } from "@/lib/api-auth";

/** Finale — ASHA field analytics (helpers + doctors). Queue load, adherence
 *  7/30-day rates, low-stock list, urgent (red-flag) calls, SOS-style alerts. */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!isStaff(caller))
    return NextResponse.json({ error: "doctors and helpers only" }, { status: 403 });
  const db = getDb();
  const queue = (db.prepare("SELECT COUNT(*) AS n FROM cases WHERE status = 'queued'").get() as {
    n: number;
  }).n;
  const done = (db.prepare("SELECT COUNT(*) AS n FROM cases WHERE status = 'done'").get() as {
    n: number;
  }).n;
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const windows = [7, 30].map((span) => {
    const cutoff = fmt(new Date(Date.now() - span * 86400000));
    const rows = db
      .prepare("SELECT status, COUNT(*) AS n FROM dose_log WHERE day >= ? GROUP BY status")
      .all(cutoff) as { status: string; n: number }[];
    const taken = rows.find((r) => r.status === "taken")?.n ?? 0;
    const missed = rows.find((r) => r.status === "missed")?.n ?? 0;
    const total = taken + missed;
    return { span, taken, missed, rate: total ? Math.round((100 * taken) / total) : null };
  });
  const lowStock = db
    .prepare(
      `SELECT s.*, m.name AS patientName FROM medicine_stock s
       JOIN mock_users m ON m.id = s.patientId WHERE s.daysLeft <= 5 ORDER BY s.daysLeft`
    )
    .all();
  const urgent = db
    .prepare(
      `SELECT c.id, c.patientId, m.name AS patientName, c.createdAt FROM calls c
       JOIN mock_users m ON m.id = c.patientId WHERE c.redFlag = 1 ORDER BY c.createdAt DESC LIMIT 10`
    )
    .all();
  const alerts = db
    .prepare("SELECT * FROM messages ORDER BY createdAt DESC LIMIT 10")
    .all();
  const perPatient = db
    .prepare(
      `SELECT u.id, u.name,
        SUM(CASE WHEN d.status = 'taken' THEN 1 ELSE 0 END) AS taken,
        SUM(CASE WHEN d.status = 'missed' THEN 1 ELSE 0 END) AS missed
       FROM mock_users u LEFT JOIN dose_log d ON d.patientId = u.id
       WHERE u.role = 'PATIENT' GROUP BY u.id`
    )
    .all() as { id: string; name: string; taken: number; missed: number }[];
  const segments = perPatient.map((p) => {
    const total = (p.taken ?? 0) + (p.missed ?? 0);
    const rate = total ? Math.round((100 * (p.taken ?? 0)) / total) : null;
    return {
      ...p,
      rate,
      segment: rate === null ? "new" : rate >= 85 ? "steady" : rate >= 60 ? "at-risk" : "critical",
    };
  });
  return NextResponse.json({ queue, done, windows, lowStock, urgent, alerts, segments });
}
