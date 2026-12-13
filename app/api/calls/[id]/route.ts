import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { callTurnSchema } from "@/lib/validators";
import { getCaller, canSeePatient, audit } from "@/lib/api-auth";
import {
  readAnswer,
  nextStep,
  agentLine,
  safetyLine,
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
  const script = JSON.parse((row.script as string) || "[]") as { step: string; line: string }[];
  const lastStep = script.length > 0 ? script[script.length - 1].step : "greeting";
  let agentText: string;
  let step = nextStep(turns, answer, lastStep);
  if (answer.redFlag) {
    step = "done";
    agentText = safetyLine(lang);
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
  } else if (step === "snoozeOk") {
    // Patient confirmed: book a real 30-minute follow-up — a scheduled call
    // row (visible in history) + snooze the active medicine plan.
    const dueAt = new Date(Date.now() + 30 * 60 * 1000);
    const hh = String(dueAt.getHours()).padStart(2, "0");
    const mm = String(dueAt.getMinutes()).padStart(2, "0");
    db.prepare(
      "INSERT INTO calls (id, patientId, kind, status, script, turns) VALUES (?, ?, 'scheduled', 'ringing', ?, ?)"
    ).run(
      `call-${randomUUID().slice(0, 8)}`,
      row.patientId as string,
      JSON.stringify([{ step: "snoozeOk", line: agentLine("snoozeOk", lang) }]),
      JSON.stringify([{ speaker: "agent", text: agentLine("snoozeOk", lang) }])
    );
    if (plan) {
      db.prepare("UPDATE reminders SET snoozeUntil = ? WHERE patientId = ? AND active = 1").run(
        dueAt.toISOString(),
        row.patientId as string
      );
    }
    agentText = `${agentLine("snoozeOk", lang)}`;
    audit(caller.id, "call.snooze30", undefined, `${id}:${hh}:${mm}`);
  } else if (step === "medicine" && answer.status === "unclear") {
    agentText = agentLine("retry", lang);
  } else {
    agentText = agentLine(step, lang, {
      medicine: plan?.medicine ?? (lang === "en" ? "your medicine" : "दवाई"),
      doseLine: plan?.doseLine ?? "",
      summary: "",
      next: "8",
    });
  }
  turns.push({ speaker: "agent", text: agentText });
  script.push({ step, line: agentText });
  const status = step === "done" || step === "snoozeOk" ? "done" : "active";
  db.prepare("UPDATE calls SET turns = ?, script = ?, status = ? WHERE id = ?").run(
    JSON.stringify(turns),
    JSON.stringify(script),
    status,
    id
  );
  return NextResponse.json({ agentText, step, status, answer, lang });
}
