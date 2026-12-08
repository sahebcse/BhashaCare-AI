import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { messageSchema } from "@/lib/validators";
import { getCaller, isStaff, canSeePatient, audit } from "@/lib/api-auth";

/** Finale — message outbox (caregiver alerts, staff notes). Keyless mode
 *  keeps a local "logged" trail; provider send stays env-gated. */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const patientId = searchParams.get("patientId");
  const db = getDb();
  let rows: unknown[];
  if (patientId) {
    if (!canSeePatient(caller, patientId))
      return NextResponse.json({ error: "not found" }, { status: 404 });
    rows = db
      .prepare("SELECT * FROM messages WHERE patientId = ? ORDER BY createdAt DESC LIMIT 50")
      .all(patientId);
  } else if (isStaff(caller)) {
    rows = db.prepare("SELECT * FROM messages ORDER BY createdAt DESC LIMIT 50").all();
  } else if (caller.role === "CAREGIVER") {
    rows = db
      .prepare(
        `SELECT m.* FROM messages m JOIN consent_grants g ON g.patientId = m.patientId
         WHERE g.granteeId = ? AND g.revokedAt IS NULL ORDER BY m.createdAt DESC LIMIT 50`
      )
      .all(caller.id);
  } else {
    rows = db
      .prepare("SELECT * FROM messages WHERE patientId = ? ORDER BY createdAt DESC LIMIT 50")
      .all(caller.id);
  }
  return NextResponse.json(rows);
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
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid message" }, { status: 400 });
  const db = getDb();
  const id = `msg-${randomUUID().slice(0, 8)}`;
  db.prepare(
    "INSERT INTO messages (id, patientId, audience, body, channel, status) VALUES (?, ?, ?, ?, 'inapp', 'logged')"
  ).run(id, parsed.data.patientId, parsed.data.audience, parsed.data.body);
  audit(caller.id, "message.send", undefined, `${parsed.data.audience}:${parsed.data.patientId}`);
  const row = db.prepare("SELECT * FROM messages WHERE id = ?").get(id);
  return NextResponse.json(row, { status: 201 });
}
