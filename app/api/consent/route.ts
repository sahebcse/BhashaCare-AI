import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { consentSchema } from "@/lib/validators";
import { getCaller, isStaff, audit } from "@/lib/api-auth";

/** Finale — patient-owned consent vault. Patients grant/revoke; staff read. */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const patientId = searchParams.get("patientId") ?? caller.id;
  const db = getDb();
  if (patientId !== caller.id && !isStaff(caller))
    return NextResponse.json({ error: "not found" }, { status: 404 });
  const rows = db
    .prepare(
      `SELECT g.*, m.name AS granteeName FROM consent_grants g
       JOIN mock_users m ON m.id = g.granteeId
       WHERE g.patientId = ? ORDER BY g.createdAt DESC`
    )
    .all(patientId);
  return NextResponse.json(rows);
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
  const parsed = consentSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid grant" }, { status: 400 });
  // Only the patient grants access to their own records.
  if (caller.role !== "PATIENT")
    return NextResponse.json({ error: "patients grant their own access" }, { status: 403 });
  const db = getDb();
  const grantee = db.prepare("SELECT id FROM mock_users WHERE id = ?").get(parsed.data.granteeId);
  if (!grantee) return NextResponse.json({ error: "unknown user" }, { status: 400 });
  if (parsed.data.granteeId === caller.id)
    return NextResponse.json({ error: "cannot grant to self" }, { status: 400 });
  const id = `grant-${randomUUID().slice(0, 8)}`;
  db.prepare(
    "INSERT INTO consent_grants (id, patientId, granteeId, scope) VALUES (?, ?, ?, ?)"
  ).run(id, caller.id, parsed.data.granteeId, parsed.data.scope);
  audit(caller.id, "consent.grant", undefined, parsed.data.granteeId);
  const row = db.prepare("SELECT * FROM consent_grants WHERE id = ?").get(id);
  return NextResponse.json(row, { status: 201 });
}

export async function DELETE(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const db = getDb();
  const grant = db.prepare("SELECT * FROM consent_grants WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!grant) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (grant.patientId !== caller.id && !isStaff(caller))
    return NextResponse.json({ error: "not found" }, { status: 404 });
  db.prepare("UPDATE consent_grants SET revokedAt = datetime('now') WHERE id = ?").run(id);
  audit(caller.id, "consent.revoke", undefined, id);
  return NextResponse.json({ ok: true });
}
