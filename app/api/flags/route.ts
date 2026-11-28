import { NextResponse } from "next/server";
import { getProviderFlags } from "@/lib/providers";

/** Exposes effective provider mode — no secrets, booleans only (plan.md §6). */
export async function GET() {
  return NextResponse.json(getProviderFlags());
}
