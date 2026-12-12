import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { reportUploadSchema } from "@/lib/validators";
import { getCaller, isStaff, canSeePatient } from "@/lib/api-auth";

export const MAX_REPORT_BYTES = 5 * 1024 * 1024;

function magicOk(mime: string, buf: Buffer): boolean {
  if (buf.length < 12) return false;
  if (mime === "application/pdf")
    return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
  if (mime === "image/png")
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (mime === "image/jpeg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === "image/webp")
    return buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP";
  return false;
}

const META = "id, patientId, caseId, name, mime, size, createdAt";

/**
 * Patient-uploaded past reports (PDF/photos, base64 in SQLite — docker-safe,
 * no volumes). Upload = consent: treating staff see them with the case, so
 * no grant flow gates this endpoint.
 */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const patientId = new URL(req.url).searchParams.get("patientId");
  if (!patientId) return NextResponse.json({ error: "patientId required" }, { status: 400 });
  if (!canSeePatient(caller, patientId)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const rows = getDb()
    .prepare(`SELECT ${META} FROM reports WHERE patientId = ? ORDER BY createdAt DESC`)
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
  const parsed = reportUploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid report payload" }, { status: 400 });
  }
  const d = parsed.data;
  // Patients upload for themselves; staff may upload for anyone.
  if (caller.role === "PATIENT" && d.patientId !== caller.id) {
    return NextResponse.json({ error: "patients can only upload for themselves" }, { status: 403 });
  }
  const db = getDb();
  const patient = db.prepare("SELECT id FROM mock_users WHERE id = ?").get(d.patientId);
  if (!patient) return NextResponse.json({ error: "unknown patient" }, { status: 400 });
  if (d.caseId) {
    const kase = db.prepare("SELECT patientId FROM cases WHERE id = ?").get(d.caseId) as
      | { patientId: string }
      | undefined;
    if (!kase || kase.patientId !== d.patientId) {
      return NextResponse.json({ error: "case does not belong to patient" }, { status: 400 });
    }
  }
  let buf: Buffer;
  try {
    buf = Buffer.from(d.data, "base64");
  } catch {
    return NextResponse.json({ error: "undecodable file data" }, { status: 400 });
  }
  // Exact byte check (base64 decode is exact) + 5 MB cap + magic bytes so a
  // renamed .exe can never be stored as a "report".
  if (buf.length === 0 || buf.length > MAX_REPORT_BYTES || buf.length !== d.size) {
    return NextResponse.json({ error: "bad file size" }, { status: 400 });
  }
  if (!magicOk(d.mime, buf)) {
    return NextResponse.json({ error: "file content does not match its type" }, { status: 400 });
  }
  const id = `rep-${randomUUID().slice(0, 8)}`;
  db.prepare(
    "INSERT INTO reports (id, patientId, caseId, name, mime, size, data) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, d.patientId, d.caseId, d.name, d.mime, buf.length, d.data);
  const row = db.prepare(`SELECT ${META} FROM reports WHERE id = ?`).get(id);
  return NextResponse.json(row, { status: 201 });
}

export async function DELETE(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const db = getDb();
  const row = db.prepare("SELECT patientId FROM reports WHERE id = ?").get(id) as
    | { patientId: string }
    | undefined;
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  // Owner patient or staff only — linked caregivers can view, not delete.
  if (caller.id !== row.patientId && !isStaff(caller)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  db.prepare("DELETE FROM reports WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}
