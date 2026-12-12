import { describe, it, expect, beforeEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { randomUUID } from "node:crypto";
import { getDb, closeDb } from "@/lib/db";
import { buildInstructionsHi } from "@/lib/parse-hinglish";
import { POST } from "@/app/api/prescribe/route";

function freshDb() {
  closeDb();
  process.env.SQLITE_PATH = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "bhasha-rx-")),
    "rx.db"
  );
  const db = getDb();
  db.prepare(
    `INSERT INTO mock_users (id, name, nameHi, role, lang, email) VALUES ('u-doc','Dr Test','डॉ','DOCTOR','hi','d@t.in')`
  ).run();
  const caseId = `case-${randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO cases (id, patientId, lang, transcript, symptoms, severity, status)
     VALUES (?, 'u-doc', 'hi', 'bukhar', '[]', 'LOW', 'queued')`
  ).run(caseId);
  return caseId;
}

function req(body: unknown, user = "u-doc") {
  return new Request("http://localhost/api/prescribe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(user ? { "x-user-id": user } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/prescribe (plan.md §7-Phase 2, ≥10 incl. engine)", () => {
  let caseId: string;
  beforeEach(() => {
    caseId = freshDb();
  });

  it("201 + structured items for full dictation", async () => {
    const res = await POST(req({ caseId, transcript: "Paracetamol 650 subah shaam 3 din" }));
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.items[0].dose).toBe("650mg");
    expect(data.items[0].days).toBe(3);
    expect(data.items[0].needsConfirm).toBe(false);
    expect(data.instructionsHi).toMatch(/Paracetamol/);
  });

  it("201 with needsConfirm when dose/days missing — never invented", async () => {
    const res = await POST(req({ caseId, transcript: "Cetirizine raat ko" }));
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.items[0].dose).toBeNull();
    expect(data.items[0].days).toBeNull();
    expect(data.items[0].needsConfirm).toBe(true);
  });

  it("404 for unknown case", async () => {
    const res = await POST(req({ caseId: "case-nope", transcript: "Dolo 650 subah 3 din" }));
    expect(res.status).toBe(404);
  });

  it("400 for empty transcript", async () => {
    const res = await POST(req({ caseId, transcript: "   " }));
    expect(res.status).toBe(400);
  });

  it("400 for invalid JSON", async () => {
    const res = await POST(req("{oops"));
    expect(res.status).toBe(400);
  });

  it("401 without sign-in; 403 for patients — only staff may prescribe", async () => {
    expect((await POST(req({ caseId, transcript: "Dolo 650" }, ""))).status).toBe(401);
    getDb()
      .prepare(
        "INSERT INTO mock_users (id, name, nameHi, role, lang, email) VALUES ('u-pat','Pat','म','PATIENT','hi','p@t.in')"
      )
      .run();
    expect((await POST(req({ caseId, transcript: "Dolo 650" }, "u-pat"))).status).toBe(403);
    closeDb();
  });

  it("stamps the dictating doctor's name on the pad", async () => {
    const res = await POST(req({ caseId, transcript: "Paracetamol 650 subah shaam 3 din" }));
    const data = await res.json();
    expect(data.doctorName).toBe("Dr Test");
    const row = getDb().prepare("SELECT doctorName FROM prescriptions WHERE caseId = ?").get(caseId) as {
      doctorName: string;
    };
    expect(row.doctorName).toBe("Dr Test");
    closeDb();
  });

  it("re-prescribe overwrites (one Rx per case)", async () => {
    await POST(req({ caseId, transcript: "Dolo 650 subah 2 din" }));
    const res = await POST(req({ caseId, transcript: "Paracetamol 650 raat ko 5 din" }));
    const data = await res.json();
    expect(data.items[0].days).toBe(5);
    const n = (
      getDb().prepare("SELECT COUNT(*) AS n FROM prescriptions WHERE caseId = ?").get(caseId) as {
        n: number;
      }
    ).n;
    expect(n).toBe(1);
    closeDb();
  });
});

describe("validation gate (finale: code decides, doctor confirms)", () => {
  let caseId: string;
  beforeEach(() => {
    caseId = freshDb();
  });

  it("blocked:false for a complete known prescription", async () => {
    const res = await POST(req({ caseId, transcript: "Paracetamol 650 subah shaam 3 din" }));
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.blocked).toBe(false);
    expect(data.items[0].needsConfirm).toBe(false);
  });

  it("blocked:true + unknown-drug reason for a mystery medicine", async () => {
    const res = await POST(req({ caseId, transcript: "Mysterycure 650 subah shaam 3 din" }));
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.blocked).toBe(true);
    expect(data.items[0].confirmReason).toBe("unknown-drug");
  });

  it("blocked:true + missing-dose reason when dose can't be heard", async () => {
    const res = await POST(req({ caseId, transcript: "Dolo subah shaam 3 din" }));
    const data = await res.json();
    expect(data.blocked).toBe(true);
    expect(data.items.map((i: { confirmReason: string | null }) => i.confirmReason)).toContain(
      "missing-dose"
    );
  });

  it("PUT updates items + advice, re-validates, keeps doctor", async () => {
    const { PUT } = await import("@/app/api/prescribe/route");
    const putReq = (body: unknown) =>
      new Request("http://localhost/api/prescribe", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user-id": "u-doc" },
        body: JSON.stringify(body),
      });
    await POST(req({ caseId, transcript: "Dolo 650 subah 2 din" }));
    const res = await PUT(
      putReq({
        caseId,
        items: [
          { name: "Dolo", dose: "650mg", freqKey: "morning", freqHi: "x", days: 2, needsConfirm: false, confirmed: true },
        ],
        advice: ["Take rest", "Drink warm water"],
      })
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.blocked).toBe(false);
    expect(data.advice).toEqual(["Take rest", "Drink warm water"]);
    expect(data.doctorName).toBe("Dr Test");
    expect(data.items[0].confirmed).toBe(true);
    const row = getDb().prepare("SELECT advice FROM prescriptions WHERE caseId = ?").get(caseId) as {
      advice: string;
    };
    expect(JSON.parse(row.advice)).toHaveLength(2);
  });

  it("PUT rejects bad payloads and unknown cases", async () => {
    const { PUT } = await import("@/app/api/prescribe/route");
    const putReq = (body: unknown) =>
      new Request("http://localhost/api/prescribe", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user-id": "u-doc" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });
    expect((await PUT(putReq({ caseId, items: [], advice: [] }))).status).toBe(400);
    expect(
      (
        await PUT(
          putReq({
            caseId: "case-nope",
            items: [{ name: "X", dose: "1mg", freqKey: "night", freqHi: "x", days: 1, needsConfirm: false, confirmed: true }],
            advice: [],
          })
        )
      ).status
    ).toBe(404);
    expect((await PUT(putReq("{oops"))).status).toBe(400);
  });
});

describe("buildInstructionsHi", () => {
  it("renders dose + freq + days sentence", () => {
    const s = buildInstructionsHi([
      { name: "Paracetamol", dose: "650mg", freqKey: "morning-evening", freqHi: "सुबह-शाम खाने के बाद", days: 3, needsConfirm: false },
    ]);
    expect(s).toMatch(/Paracetamol/);
    expect(s).toMatch(/3 दिन तक/);
  });

  it("notes missing days instead of inventing", () => {
    const s = buildInstructionsHi([
      { name: "Cetirizine", dose: null, freqKey: "night", freqHi: "रात को", days: null, needsConfirm: true },
    ]);
    expect(s).toMatch(/कितने दिन/);
  });
});
