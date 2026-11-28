import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

/** Staff + patient roster for assignment dropdowns (mock users only). */
export async function GET() {
  const db = getDb();
  const rows = db
    .prepare("SELECT id, name, nameHi, role, lang, email FROM mock_users ORDER BY role, name")
    .all();
  return NextResponse.json(rows);
}
