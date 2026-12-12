import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getCaller, canSeePatient } from "@/lib/api-auth";
import { understandSymptoms } from "@/lib/llm";
import { getProviderFlags } from "@/lib/providers";
import { symptomLabels } from "@/lib/parse-hinglish";

/**
 * GET /api/recap?caseId= — bullet-point discussion summary, generated at the
 * END of the visit from everything recorded (spoken symptoms, duration,
 * severity, follow-up, prescription). LLM writes it when keyed (patient's
 * own language); otherwise deterministic bullets from stored data.
 * Same role rules as case reads (owner / staff / linked caregiver).
 */
export async function GET(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const caseId = searchParams.get("caseId");
  if (!caseId) return NextResponse.json({ error: "caseId required" }, { status: 400 });
  const db = getDb();
  const kase = db.prepare("SELECT * FROM cases WHERE id = ?").get(caseId) as
    | Record<string, unknown>
    | undefined;
  if (!kase) return NextResponse.json({ error: "not found" }, { status: 404 });
  if (!canSeePatient(caller, kase.patientId as string)) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const rx = db.prepare("SELECT * FROM prescriptions WHERE caseId = ?").get(caseId) as
    | Record<string, unknown>
    | undefined;
  const symptoms = (JSON.parse((kase.symptoms as string) || "[]") as { key: string }[]).map(
    (s) => {
      const labels = symptomLabels(s.key);
      return labels ? `${labels.labelEn} (${labels.labelHi})` : s.key;
    }
  );
  const items = rx
    ? (JSON.parse((rx.items as string) || "[]") as { name: string; dose: string | null; days: number | null }[])
    : [];
  const advice: string[] = rx
    ? (JSON.parse((rx.advice as string) || "[]") as unknown[]).filter(
        (a): a is string => typeof a === "string"
      )
    : [];
  const facts = [
    `Patient reported: ${symptoms.length ? symptoms.join(", ") : (kase.transcript as string)}`,
    `Duration: ${kase.durationDays ?? "unknown"} day(s); severity ${kase.severity}`,
    `Follow-up asked: ${(kase.followUpQ as string) || "—"}`,
    items.length
      ? `Prescribed: ${items.map((i) => `${i.name}${i.dose ? ` ${i.dose}` : ""}${i.days ? ` × ${i.days}d` : ""}`).join("; ")}`
      : "Prescribed: nothing yet",
    advice.length ? `Advice: ${advice.join(" | ")}` : "",
  ].filter(Boolean);

  if (getProviderFlags().llmConfigured) {
    try {
      const { chatComplete, extractJsonObject } = await import("@/lib/llm");
      const raw = await chatComplete([
        {
          role: "system",
          content:
            "You write a 3-6 bullet discharge recap for a rural Indian patient from their visit facts. Reply with ONLY JSON: {\"bullets\":[\"...\", ...]}. Plain words, no jargon, same language as the facts.",
        },
        { role: "user", content: facts.join("\n").slice(0, 1500) },
      ]);
      const o = extractJsonObject(raw) as Record<string, unknown>;
      if (o && Array.isArray(o.bullets)) {
        const bullets = (o.bullets as unknown[]).filter(
          (b): b is string => typeof b === "string" && b.trim().length > 0
        );
        if (bullets.length > 0) return NextResponse.json({ bullets, provider: "llm" });
      }
    } catch {
      /* fall through to deterministic bullets */
    }
  }
  return NextResponse.json({ bullets: facts, provider: "local" });
}
