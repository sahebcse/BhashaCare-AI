import { NextResponse } from "next/server";

/** Docker HEALTHCHECK + QA gate (plan.md §2, §7-Phase 5). No keys required. */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "bhashacare-ai",
    time: new Date().toISOString(),
  });
}
