import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { callTurnSchema, createCallSchema } from "@/lib/validators";
import { getCaller, isStaff, canSeePatient, audit } from "@/lib/api-auth";
import {
  readAnswer,
  nextStep,
  agentLine,
  SAFETY_LINE_HI,
  SAFETY_LINE_EN,
  type CallTurn,
} from "@/lib/call-engine";

function withTurns(row: Record<string, unknown>) {
  return {
    ...row,
    script: JSON.parse((row.script as string) || "[]"),
    turns: JSON.parse((row.turns as string) || "[]"),
  };
}

/** Finale — simulated voice calls (Anvaya pattern). Patients see their own;
 *  staff see all; caregivers see linked patients. */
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
      .prepare("SELECT * FROM calls WHERE patientId = ? ORDER BY createdAt DESC LIMIT 50")
      .all(patientId) as Record<string, unknown>[];
  } else if (isStaff(caller)) {
    rows = db.prepare("SELECT * FROM calls ORDER BY createdAt DESC LIMIT 50").all() as Record<
      string,
      unknown
    >[];
  } else if (caller.role === "CAREGIVER") {
    rows = db
      .prepare(
        `SELECT c.* FROM calls c JOIN consent_grants g ON g.patientId = c.patientId
         WHERE g.granteeId = ? AND g.revokedAt IS NULL ORDER BY c.createdAt DESC LIMIT 50`
      )
      .all(caller.id) as Record<string, unknown>[];
  } else {
    rows = db
      .prepare("SELECT * FROM calls WHERE patientId = ? ORDER BY createdAt DESC LIMIT 50")
      .all(caller.id) as Record<string, unknown>[];
  }
  return NextResponse.json(rows.map(withTurns));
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
  const parsed = createCallSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid call" }, { status: 400 });
  const { patientId, kind } = parsed.data;
  // Patients ring for themselves (inbound); staff schedule for anyone.
  if (caller.role === "PATIENT" && (patientId !== caller.id || kind !== "inbound"))
    return NextResponse.json({ error: "patients can only ring for themselves" }, { status: 403 });
  if (caller.role === "CAREGIVER" && !canSeePatient(caller, patientId))
    return NextResponse.json({ error: "not found" }, { status: 404 });
  const db = getDb();
  const patient = db.prepare("SELECT * FROM mock_users WHERE id = ?").get(patientId) as
    | { lang: string }
    | undefined;
  if (!patient) return NextResponse.json({ error: "unknown patient" }, { status: 400 });
  const lang = (patient.lang as string) || "hi";
  const first = agentLine("greeting", lang);
  const id = `call-${randomUUID().slice(0, 8)}`;
  const script = [{ step: "greeting", line: first }];
  db.prepare(
    "INSERT INTO calls (id, patientId, kind, status, script, turns) VALUES (?, ?, ?, 'ringing', ?, ?)"
  ).run(id, patientId, kind, JSON.stringify(script), JSON.stringify([{ speaker: "agent", text: first }]));
  audit(caller.id, "call.ring", undefined, `${kind}:${patientId}`);
  const row = db.prepare("SELECT * FROM calls WHERE id = ?").get(id);
  return NextResponse.json({ ...withTurns(row as Record<string, unknown>), lang }, { status: 201 });
}
