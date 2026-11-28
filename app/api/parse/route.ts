import { NextResponse } from "next/server";
import { parseRequestSchema } from "@/lib/validators";
import { parseHinglish } from "@/lib/parse-hinglish";

/** POST {transcript, lang} → symptoms + severity + follow-up question. Never 500s on bad input. */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = parseRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "transcript must not be empty" },
      { status: 400 }
    );
  }
  const result = parseHinglish(parsed.data.transcript);
  return NextResponse.json({ ...result, provider: "local" });
}
