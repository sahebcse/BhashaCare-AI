import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { prescribeRequestSchema, updatePrescriptionSchema } from "@/lib/validators";
import { getCaller, isStaff } from "@/lib/api-auth";
import { parsePrescription, buildInstructionsHi } from "@/lib/parse-hinglish";
import { validateRxDraft } from "@/lib/rx-validate";
import { understandRxSplit } from "@/lib/llm";
import { getProviderFlags } from "@/lib/providers";
import { rxSentence, type LocalDoseItem } from "@/lib/i18n";
import type { DoseItem } from "@/lib/parse-hinglish";

const FREQ_KEYS = new Set([
  "morning",
  "evening",
  "morning-evening",
  "night",
  "thrice",
  "after-food",
  "as-directed",
]);

function toDoseItem(m: {
  name: string;
  dose: string | null;
  freq: string;
  days: number | null;
  freqHi?: string;
  freqEn?: string;
}): DoseItem {
  const freqKey = FREQ_KEYS.has(m.freq) ? m.freq : "as-directed";
  return {
    name: m.name,
    dose: m.dose,
    freqKey,
    freqHi: m.freqHi ?? "डॉक्टर के बताए अनुसार",
    freqEn: m.freqEn,
    days: m.days,
    needsConfirm: m.dose == null || m.days == null,
  };
}

/**
 * POST {caseId, transcript, lang} → structured Rx + advice, saved to case.
 * Medicines and lifestyle advice are split apart (LLM when keyed, local
 * fallback keeps everything as medicines so nothing is ever dropped).
 * Missing dose/days are FLAGGED (needsConfirm), never invented.
 * Returns {items, advice, blocked, instructionsEn}. Spoken language is
 * detected per utterance — English dictation yields English instructions.
 * Role rule: only doctors/helpers may dictate prescriptions.
 */
export async function POST(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!isStaff(caller)) {
    return NextResponse.json({ error: "doctors and helpers only" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = prescribeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid prescribe payload" }, { status: 400 });
  }
  const { caseId, transcript } = parsed.data;
  const db = getDb();
  const kase = db.prepare("SELECT id FROM cases WHERE id = ?").get(caseId);
  if (!kase) {
    return NextResponse.json({ error: "unknown case" }, { status: 404 });
  }

  let items: DoseItem[] = parsePrescription(transcript);
  let advice: string[] = [];
  let provider = "local";
  if (items.length > 0 && getProviderFlags().llmConfigured) {
    try {
      const split = await understandRxSplit(transcript);
      const meds = split.medicines.map(toDoseItem);
      if (meds.length > 0) {
        items = meds;
        advice = split.advice;
        provider = "llm";
      }
    } catch {
      /* local parse stands — advice stays empty, nothing dropped */
    }
  }
  if (items.length === 0) {
    return NextResponse.json({ error: "no medicines heard" }, { status: 400 });
  }
  return saveRx(db, caseId, caller.id, items, advice, provider);
}

function saveRx(
  db: ReturnType<typeof getDb>,
  caseId: string,
  callerId: string,
  itemsIn: DoseItem[],
  adviceIn: string[],
  provider: string
) {
  const { items: validated, blocked } = validateRxDraft(itemsIn);
  const instructionsHi = buildInstructionsHi(validated);
  const instructionsEn = rxSentence("en", validated as unknown as LocalDoseItem[]);
  const id = `rx-${randomUUID().slice(0, 8)}`;
  const doctor = db.prepare("SELECT name FROM mock_users WHERE id = ?").get(callerId) as
    | { name: string }
    | undefined;
  db.prepare(
    `INSERT INTO prescriptions (id, caseId, items, instructionsHi, instructionsEn, needsKey, doctorName, advice)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)
     ON CONFLICT(caseId) DO UPDATE SET items=excluded.items, instructionsHi=excluded.instructionsHi,
       instructionsEn=excluded.instructionsEn, doctorName=excluded.doctorName, advice=excluded.advice`
  ).run(
    id,
    caseId,
    JSON.stringify(validated),
    instructionsHi,
    instructionsEn,
    doctor?.name ?? null,
    JSON.stringify(adviceIn)
  );
  const row = db.prepare("SELECT * FROM prescriptions WHERE caseId = ?").get(caseId) as Record<
    string,
    unknown
  >;
  return NextResponse.json(
    {
      ...row,
      items: JSON.parse((row.items as string) || "[]"),
      advice: JSON.parse((row.advice as string) || "[]"),
      blocked,
      provider,
    },
    { status: 201 }
  );
}

/**
 * PUT {caseId, items, advice} — doctor corrections: full item list
 * (per-bullet mic edits + manual fixes + per-item confirm flags),
 * re-validated server-side. Same role rules as POST.
 */
export async function PUT(req: Request) {
  const caller = getCaller(req);
  if (!caller) return NextResponse.json({ error: "sign in required" }, { status: 401 });
  if (!isStaff(caller)) {
    return NextResponse.json({ error: "doctors and helpers only" }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const parsed = updatePrescriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid prescription update" }, { status: 400 });
  }
  const db = getDb();
  const kase = db.prepare("SELECT id FROM cases WHERE id = ?").get(parsed.data.caseId);
  if (!kase) {
    return NextResponse.json({ error: "unknown case" }, { status: 404 });
  }
  return saveRx(
    db,
    parsed.data.caseId,
    caller.id,
    parsed.data.items as unknown as DoseItem[],
    parsed.data.advice,
    "edited"
  );
}
