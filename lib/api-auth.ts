import { getDb } from "./db";

/**
 * Mock-grade caller identity (plan.md §6 — demo auth, not real security).
 * The client declares who it acts as via the `x-user-id` header (mock sign-in
 * lives in localStorage); the server resolves the id to a role and enforces
 * role boundaries on every mutation. Spoofable by design — real auth (OTP +
 * sessions) is a Round 3 item — but the UI, API and QA all honour it, so each
 * role only ever sees and touches what is meant for it.
 */
export interface Caller {
  id: string;
  role: "PATIENT" | "DOCTOR" | "HELPER" | "CAREGIVER";
}

export function getCaller(req: Request): Caller | null {
  const id = req.headers.get("x-user-id")?.trim();
  if (!id) return null;
  try {
    const row = getDb()
      .prepare("SELECT id, role FROM mock_users WHERE id = ?")
      .get(id) as { id: string; role: string } | undefined;
    if (
      !row ||
      (row.role !== "PATIENT" &&
        row.role !== "DOCTOR" &&
        row.role !== "HELPER" &&
        row.role !== "CAREGIVER")
    ) {
      return null;
    }
    return { id: row.id, role: row.role };
  } catch {
    return null;
  }
}

export function isStaff(caller: Caller | null): caller is Caller & { role: "DOCTOR" | "HELPER" } {
  return caller?.role === "DOCTOR" || caller?.role === "HELPER";
}

/**
 * Finale — can this caller see this patient's data?
 * Staff see all; patients see themselves; caregivers see linked patients
 * (consent_grants, unrevoked). Used by family/consent/call endpoints and
 * extended to case detail so linked family can follow along.
 */
export function canSeePatient(caller: Caller, patientId: string): boolean {
  if (isStaff(caller)) return true;
  if (caller.id === patientId) return true;
  if (caller.role !== "CAREGIVER") return false;
  try {
    const link = getDb()
      .prepare(
        "SELECT id FROM consent_grants WHERE patientId = ? AND granteeId = ? AND revokedAt IS NULL"
      )
      .get(patientId, caller.id);
    return Boolean(link);
  } catch {
    return false;
  }
}

/** Finale — audit trail for sensitive views (records page surfaces it). */
export function audit(actorId: string, action: string, caseId?: string, detail = ""): void {
  try {
    getDb()
      .prepare("INSERT INTO audit_log (actorId, action, caseId, detail) VALUES (?, ?, ?, ?)")
      .run(actorId, action, caseId ?? null, detail);
  } catch {
    /* audit must never break the request */
  }
}
