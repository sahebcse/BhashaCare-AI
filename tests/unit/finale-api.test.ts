import { describe, it, expect, beforeEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { closeDb, getDb } from "@/lib/db";
import { GET as listRem, POST as createRem } from "@/app/api/reminders/route";
import { PATCH as ackDose } from "@/app/api/reminders/[id]/route";
import { GET as listCalls, POST as ringCall } from "@/app/api/calls/route";
import { PATCH as turnCall } from "@/app/api/calls/[id]/route";
import { GET as getNote, POST as saveNote } from "@/app/api/notes/route";
import { GET as listGrants, POST as grant, DELETE as revoke } from "@/app/api/consent/route";
import { GET as listMsgs, POST as sendMsg } from "@/app/api/messages/route";
import { GET as family } from "@/app/api/family/route";
import { GET as asha } from "@/app/api/asha/route";
import { GET as getCase } from "@/app/api/cases/[id]/route";

function freshDb() {
  closeDb();
  process.env.SQLITE_PATH = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "bhasha-finale-")),
    "finale.db"
  );
  getDb(); // seeds 9 users + finale rows
}

const req = (url: string, init?: RequestInit & { user?: string }) => {
  const { user, ...rest } = init ?? {};
  return new Request(url, {
    ...rest,
    headers: {
      "Content-Type": "application/json",
      ...((rest.headers as Record<string, string> | undefined) ?? {}),
      ...(user ? { "x-user-id": user } : {}),
    },
  });
};

describe("finale API contract (roles + engine)", () => {
  beforeEach(freshDb);

  it("reminders: anon 401; patient files for self 201; staff files for anyone", async () => {
    expect(await (await createRem(req("http://x/api/reminders", { method: "POST", body: "{}" }))).status).toBe(401);
    const bad = await createRem(
      req("http://x/api/reminders", { method: "POST", user: "u-meena", body: JSON.stringify({ patientId: "u-ramesh", medicine: "X" }) })
    );
    expect(bad.status).toBe(403);
    const ok = await createRem(
      req("http://x/api/reminders", { method: "POST", user: "u-meena", body: JSON.stringify({ patientId: "u-meena", medicine: "Dolo 650", times: ["08:00"] }) })
    );
    expect(ok.status).toBe(201);
    const staff = await createRem(
      req("http://x/api/reminders", { method: "POST", user: "u-asha", body: JSON.stringify({ patientId: "u-ramesh", medicine: "ORS" }) })
    );
    expect(staff.status).toBe(201);
  });

  it("dose ack: taken decrements stock; missed logs a family message; stranger 404", async () => {
    const before = (getDb().prepare("SELECT daysLeft FROM medicine_stock WHERE patientId = 'u-meena' AND medicine = 'Metformin 500'").get() as { daysLeft: number }).daysLeft;
    const ack = await ackDose(
      req("http://x/api/reminders/seed-rem-1", { method: "PATCH", user: "u-meena", body: JSON.stringify({ status: "taken", slot: "08:00" }) }),
      { params: Promise.resolve({ id: "seed-rem-1" }) }
    );
    expect(ack.status).toBe(200);
    const after = (getDb().prepare("SELECT daysLeft FROM medicine_stock WHERE patientId = 'u-meena' AND medicine = 'Metformin 500'").get() as { daysLeft: number }).daysLeft;
    expect(after).toBe(before - 1);
    const miss = await ackDose(
      req("http://x/api/reminders/seed-rem-2", { method: "PATCH", user: "u-asha", body: JSON.stringify({ status: "missed", slot: "08:00", note: "chakkar" }) }),
      { params: Promise.resolve({ id: "seed-rem-2" }) }
    );
    expect(miss.status).toBe(200);
    const msgs = (await (await listMsgs(req("http://x/api/messages?patientId=u-meena", { user: "u-asha" }))).json()) as unknown[];
    expect(msgs.length).toBeGreaterThan(0);
    const stranger = await ackDose(
      req("http://x/api/reminders/seed-rem-1", { method: "PATCH", user: "u-ramesh", body: JSON.stringify({ status: "taken" }) }),
      { params: Promise.resolve({ id: "seed-rem-1" }) }
    );
    expect(stranger.status).toBe(404);
  });

  it("calls: patient rings for self; engine replies; red flag ends + alerts", async () => {
    const other = await ringCall(
      req("http://x/api/calls", { method: "POST", user: "u-meena", body: JSON.stringify({ patientId: "u-ramesh", kind: "inbound" }) })
    );
    expect(other.status).toBe(403);
    const ring = await ringCall(
      req("http://x/api/calls", { method: "POST", user: "u-meena", body: JSON.stringify({ patientId: "u-meena", kind: "inbound" }) })
    );
    expect(ring.status).toBe(201);
    const call = (await ring.json()) as { id: string };
    const t1 = await turnCall(
      req(`http://x/api/calls/${call.id}`, { method: "PATCH", user: "u-meena", body: JSON.stringify({ speaker: "patient", text: "haan le li" }) }),
      { params: Promise.resolve({ id: call.id }) }
    );
    expect(t1.status).toBe(200);
    const j1 = (await t1.json()) as { agentText: string; answer: { status: string } };
    expect(j1.answer.status).toBe("taken");
    expect(j1.agentText.length).toBeGreaterThan(0);
    const t2 = await turnCall(
      req(`http://x/api/calls/${call.id}`, { method: "PATCH", user: "u-meena", body: JSON.stringify({ speaker: "patient", text: "seene mein dard hai" }) }),
      { params: Promise.resolve({ id: call.id }) }
    );
    const j2 = (await t2.json()) as { step: string; status: string; answer: { redFlag: boolean } };
    expect(j2.answer.redFlag).toBe(true);
    expect(j2.step).toBe("done");
    // ended calls reject further turns
    const t3 = await turnCall(
      req(`http://x/api/calls/${call.id}`, { method: "PATCH", user: "u-meena", body: JSON.stringify({ speaker: "patient", text: "hello" }) }),
      { params: Promise.resolve({ id: call.id }) }
    );
    expect(t3.status).toBe(400);
    // caregiver sees the call via link
    const fam = await listCalls(req("http://x/api/calls?patientId=u-meena", { user: "u-rohan" }));
    expect(fam.status).toBe(200);
  });

  it("notes: staff write, patient 403, linked caregiver reads", async () => {
    const deny = await saveNote(
      req("http://x/api/notes", { method: "POST", user: "u-meena", body: JSON.stringify({ caseId: "seed-case-2", summaryEn: "x" }) })
    );
    expect(deny.status).toBe(403);
    const ok = await saveNote(
      req("http://x/api/notes", { method: "POST", user: "u-sharma", body: JSON.stringify({ caseId: "seed-case-2", summaryEn: "Cough and cold, 3 days.", summaryLang: "3 din se khansi." }) })
    );
    expect(ok.status).toBe(201);
    const read = await getNote(req("http://x/api/notes?caseId=seed-case-2", { user: "u-meena" }));
    expect(read.status).toBe(200);
    const linked = await getNote(req("http://x/api/notes?caseId=seed-case-1", { user: "u-rohan" }));
    expect(linked.status).toBe(200);
    const stranger = await getNote(req("http://x/api/notes?caseId=seed-case-1", { user: "u-divya" }));
    expect(stranger.status).toBe(404);
  });

  it("consent vault: grant → caregiver sees case; revoke → hidden again", async () => {
    // u-rohan already linked to u-meena via seed; link check on case read
    const linked = await getCase(req("http://x/api/cases/seed-case-1", { user: "u-rohan" }), { params: Promise.resolve({ id: "seed-case-1" }) });
    expect(linked.status).toBe(200);
    const unlinked = await getCase(req("http://x/api/cases/seed-case-1", { user: "u-divya" }), { params: Promise.resolve({ id: "seed-case-1" }) });
    expect(unlinked.status).toBe(404);
    // patient grants u-divya, who then sees it
    const g = await grant(
      req("http://x/api/consent", { method: "POST", user: "u-meena", body: JSON.stringify({ granteeId: "u-divya", scope: "records" }) })
    );
    expect(g.status).toBe(201);
    const gid = ((await g.json()) as { id: string }).id;
    expect((await getCase(req("http://x/api/cases/seed-case-1", { user: "u-divya" }), { params: Promise.resolve({ id: "seed-case-1" }) })).status).toBe(200);
    const r = await revoke(req(`http://x/api/consent?id=${gid}`, { method: "DELETE", user: "u-meena" }));
    expect(r.status).toBe(200);
    expect((await getCase(req("http://x/api/cases/seed-case-1", { user: "u-divya" }), { params: Promise.resolve({ id: "seed-case-1" }) })).status).toBe(404);
    const grants = (await (await listGrants(req("http://x/api/consent", { user: "u-meena" }))).json()) as unknown[];
    expect(grants.length).toBeGreaterThanOrEqual(1);
  });

  it("family + asha: role-gated aggregates", async () => {
    const selfView = (await (await family(req("http://x/api/family", { user: "u-meena" }))).json()) as unknown[];
    expect(selfView).toEqual([]); // patients are not their own grantees
    const fam = await (await family(req("http://x/api/family", { user: "u-rohan" }))).json() as { patient: { id: string }; history: object }[];
    expect(fam.length).toBe(1);
    expect(fam[0].patient.id).toBe("u-meena");
    expect(Object.keys(fam[0].history).length).toBeGreaterThan(0);
    expect((await asha(req("http://x/api/asha", { user: "u-meena" }))).status).toBe(403);
    const a = await (await asha(req("http://x/api/asha", { user: "u-asha" }))).json() as {
      queue: number; windows: { rate: number | null }[]; segments: { segment: string }[]; lowStock: unknown[]; urgent: unknown[];
    };
    expect(a.queue).toBeGreaterThanOrEqual(2);
    expect(a.windows.length).toBe(2);
    expect(a.segments.length).toBeGreaterThanOrEqual(3);
    expect(a.lowStock.length).toBeGreaterThanOrEqual(1);
  });

  it("messages: staff-only writes, patient reads own", async () => {
    expect((await sendMsg(req("http://x/api/messages", { method: "POST", user: "u-meena", body: JSON.stringify({ patientId: "u-meena", body: "hi" }) }))).status).toBe(403);
    const ok = await sendMsg(
      req("http://x/api/messages", { method: "POST", user: "u-asha", body: JSON.stringify({ patientId: "u-meena", body: "Kal camp hai" }) })
    );
    expect(ok.status).toBe(201);
    const mine = (await (await listMsgs(req("http://x/api/messages", { user: "u-meena" }))).json()) as unknown[];
    expect(mine.length).toBeGreaterThan(0);
  });
});
