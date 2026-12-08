import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { callTurnSchema } from "@/lib/validators";
import { getCaller, canSeePatient, audit } from "@/lib/api-auth";
import {
  readAnswer,
  nextStep,
  agentLine,
  SAFETY_LINE_HI,
  SAFETY_LINE_EN,
  type CallTurn,
} from "@/lib/call-engine";

/**
 * Finale — append a turn and get the engine's reply. Code owns the script:
 * the patient turn is read into a strict intent, the next fixed line is
 * returned. Red flags short-circuit to the safety line + family alert.
 */
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = callTurnSchema.safeParse(body);
  if (!parsed.success || parsed.data.speaker !== "patient")
    return NextResponse.json({ error: "patient turn required" }, { status: 400 });
  const db = getDb();
  const row = db.prepare("SELECT * FROM calls WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  if (!row) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!canSeePatient(caller, row.patientId as string))
    return NextResponse.json({ error: "not found" }, { status: 404 });
  if (row.status === "done" || row.status === "missed")
    return NextResponse.json({ error: "call already ended" }, { status: 400 });

  const patient = db.prepare("SELECT lang FROM mock_users WHERE id = ?").get(row.patientId as string) as
    | { lang: string }
    | undefined;
  const lang = patient?.lang ?? "hi";
  // Personalise the medicine question from the patient's active plan.
  const plan = db
    .prepare("SELECT medicine, doseLine FROM reminders WHERE patientId = ? AND active = 1 ORDER BY createdAt LIMIT 1")
    .get(row.patientId as string) as { medicine: string; doseLine: string } | undefined;
  const turns = JSON.parse((row.turns as string) || "[]") as CallTurn[];
  turns.push({ speaker: "patient", text: parsed.data.text });

  const answer = readAnswer(parsed.data.text);
  let agentText: string;
  let step = nextStep(turns, answer);
  if (answer.redFlag) {
    step = "done";
    agentText = lang === "en" ? SAFETY_LINE_EN : SAFETY_LINE_HI;
    db.prepare(
      "INSERT INTO messages (id, patientId, audience, body, channel, status) VALUES (?, ?, 'family', ?, 'inapp', 'logged')"
    ).run(
      `msg-${Date.now().toString(36)}`,
      row.patientId as string,
      `URGENT: red-flag symptom reported on call ${id}: "${parsed.data.text.slice(0, 200)}". Family advised to call 108.`
    );
    db.prepare("UPDATE calls SET redFlag = 1 WHERE id = ?").run(id);
    audit(caller.id, "call.redflag", undefined, `${id}:${parsed.data.text.slice(0, 80)}`);
  } else if (step === "done") {
    agentText = agentLine("closing", lang);
  } else if (step === "medicine" && answer.status === "unclear") {
    agentText =
      lang === "en"
        ? "Sorry, I did not catch that. Just say yes or no."
        : "माफ़ कीजिए, सुन नहीं पाई। सिर्फ़ हाँ या ना बोलिए।";
  } else {
    agentText = agentLine(step, lang, {
      medicine: plan?.medicine ?? (lang === "en" ? "your medicine" : "दवाई"),
      doseLine: plan?.doseLine ?? "",
      summary: "",
      next: "8",
    });
  }
  turns.push({ speaker: "agent", text: agentText });
  const script = JSON.parse((row.script as string) || "[]") as { step: string; line: string }[];
  script.push({ step, line: agentText });
  const status = step === "done" ? "done" : "active";
  db.prepare("UPDATE calls SET turns = ?, script = ?, status = ? WHERE id = ?").run(
    JSON.stringify(turns),
    JSON.stringify(script),
    status,
    id
  );
  return NextResponse.json({ agentText, step, status, answer });
}
