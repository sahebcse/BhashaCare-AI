import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCaller, canSeePatient } from "@/lib/api-auth";

function parseItems(rx: Record<string, unknown>) {
  try {
    return JSON.parse((rx.items as string) || "[]");
  } catch {
    return [];
  }
}

function parseAdvice(rx: Record<string, unknown>): string[] {
  try {
    const a = JSON.parse((rx.advice as string) || "[]");
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/**
 * GET /api/records?patientId= — one call powering the Records page:
 * the patient's past reports (uploads, with file data for view/download)
 * plus every case with its prescription (the doctor's Rx history).
 * Upload = consent: scoped by canSeePatient (self, staff, linked grantees).
 */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const params = new URL(req.url).searchParams;
  const patientId = params.get("patientId") ?? caller.id;
  if (!canSeePatient(caller, patientId)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const db = getDb();
  const cases = (
    db
      .prepare("SELECT * FROM cases WHERE patientId = ? ORDER BY createdAt DESC")
      .all(patientId) as Record<string, unknown>[]
  ).map((c) => {
    const rx = db.prepare("SELECT * FROM prescriptions WHERE caseId = ?").get(c.id as string) as
      | Record<string, unknown>
      | undefined;
    return {
      ...c,
      symptoms: JSON.parse((c.symptoms as string) || "[]"),
      prescription: rx
        ? {
            items: parseItems(rx),
            instructionsHi: rx.instructionsHi ?? "",
            instructionsEn: rx.instructionsEn ?? null,
            advice: parseAdvice(rx),
            doctorName: rx.doctorName ?? null,
            createdAt: rx.createdAt ?? null,
          }
        : null,
    };
  });
  const reports = db
    .prepare("SELECT * FROM reports WHERE patientId = ? ORDER BY createdAt DESC")
    .all(patientId);
  return NextResponse.json({ cases, reports });
}
