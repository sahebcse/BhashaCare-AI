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
  role: "PATIENT" | "DOCTOR" | "HELPER";
}

export function getCaller(req: Request): Caller | null {
  const id = req.headers.get("x-user-id")?.trim();
  if (!id) return null;
  try {
    const row = getDb()
      .prepare("SELECT id, role FROM mock_users WHERE id = ?")
      .get(id) as { id: string; role: string } | undefined;
    if (!row || (row.role !== "PATIENT" && row.role !== "DOCTOR" && row.role !== "HELPER")) {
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
