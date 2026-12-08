import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCaller } from "@/lib/api-auth";

/** Finale — audit trail. Patients see views of their own record; staff see all. */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const db = getDb();
  let rows: unknown[];
  if (caller.role === "PATIENT") {
    rows = db
      .prepare(
        `SELECT a.*, m.name AS actor FROM audit_log a LEFT JOIN mock_users m ON m.id = a.actorId
         WHERE a.caseId IN (SELECT id FROM cases WHERE patientId = ?)
         ORDER BY a.createdAt DESC LIMIT 50`
      )
      .all(caller.id);
  } else {
    rows = db
      .prepare(
        `SELECT a.*, m.name AS actor FROM audit_log a LEFT JOIN mock_users m ON m.id = a.actorId
         ORDER BY a.createdAt DESC LIMIT 50`
      )
      .all();
  }
  return NextResponse.json(rows);
}
