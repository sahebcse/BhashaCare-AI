import { describe, it, expect, beforeEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { getDb, closeDb } from "@/lib/db";
import { POST as postReport, GET as getReports, DELETE as deleteReport } from "@/app/api/reports/route";
import { GET as getRecords } from "@/app/api/records/route";
import { GET as getCase } from "@/app/api/cases/[id]/route";

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(100, 7),
]);
const PDF = Buffer.concat([Buffer.from("%PDF-1.4 fake"), Buffer.alloc(100, 8)]);
const EXE = Buffer.from("MZ fake executable payload");

function freshDb() {
  closeDb();
  process.env.SQLITE_PATH = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "bhasha-rep-")),
    "rep.db"
  );
  const db = getDb();
  for (const [id, role] of [
    ["u-pat", "PATIENT"],
    ["u-other", "PATIENT"],
    ["u-doc", "DOCTOR"],
    ["u-kin", "CAREGIVER"],
  ] as const) {
    db.prepare(
      "INSERT INTO mock_users (id, name, nameHi, role, lang, email) VALUES (?, ?, 'x', ?, 'hi', 'e@x.in')"
    ).run(id, id, role);
  }
  db.prepare(
    `INSERT INTO cases (id, patientId, lang, transcript, symptoms, severity, status)
     VALUES ('case-1', 'u-pat', 'hi', 'bukhar', '[]', 'LOW', 'queued')`
  ).run();
  db.prepare(
    `INSERT INTO prescriptions (id, caseId, items, instructionsHi, needsKey, doctorName, advice)
     VALUES ('rx-1', 'case-1', '[{"name":"Dolo","dose":"650mg","freqKey":"morning","freqHi":"x","days":2,"needsConfirm":false}]', 'x', 0, 'Dr Test', '["rest"]')`
  ).run();
}

const up = (body: unknown, user = "u-pat", method = "POST") =>
  new Request("http://localhost/api/reports", {
    method,
    headers: { "Content-Type": "application/json", ...(user ? { "x-user-id": user } : {}) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const pngPayload = (over: Record<string, unknown> = {}) => ({
  patientId: "u-pat",
  caseId: "case-1",
  name: "cbc.png",
  mime: "image/png",
  size: PNG.length,
  data: PNG.toString("base64"),
  ...over,
});

describe("patient reports (upload = consent, unlimited)", () => {
  beforeEach(freshDb);

  it("201 + metadata on valid PDF/PNG upload, linked to the case", async () => {
    const res = await postReport(up(pngPayload()));
    expect(res.status).toBe(201);
    const j = await res.json();
    expect(j.name).toBe("cbc.png");
    expect(j.caseId).toBe("case-1");
    expect(j.data).toBeUndefined();
    const pdf = await postReport(up({ ...pngPayload(), name: "x.pdf", mime: "application/pdf", size: PDF.length, data: PDF.toString("base64") }));
    expect(pdf.status).toBe(201);
  });

  it("401 anonymous; 403 patient uploading for someone else", async () => {
    expect((await postReport(up(pngPayload(), ""))).status).toBe(401);
    expect((await postReport(up(pngPayload({ patientId: "u-other" })))).status).toBe(403);
  });

  it("400 on bad mime, oversize, magic mismatch, wrong case", async () => {
    expect((await postReport(up(pngPayload({ mime: "image/gif" })))).status).toBe(400);
    expect((await postReport(up(pngPayload({ size: 6 * 1024 * 1024 })))).status).toBe(400);
    expect(
      (await postReport(up(pngPayload({ data: EXE.toString("base64"), size: EXE.length })))).status
    ).toBe(400);
    expect((await postReport(up(pngPayload({ caseId: "case-nope" })))).status).toBe(400);
    expect((await postReport(up("{oops"))).status).toBe(400);
  });

  it("GET lists own reports; others 404; staff see all", async () => {
    await postReport(up(pngPayload()));
    const mine = await getReports(
      new Request("http://localhost/api/reports?patientId=u-pat", { headers: { "x-user-id": "u-pat" } })
    );
    expect(mine.status).toBe(200);
    expect((await mine.json()).length).toBe(1);
    expect(
      (await getReports(
        new Request("http://localhost/api/reports?patientId=u-pat", { headers: { "x-user-id": "u-other" } })
      )).status
    ).toBe(404);
    const doc = await getReports(
      new Request("http://localhost/api/reports?patientId=u-pat", { headers: { "x-user-id": "u-doc" } })
    );
    expect(doc.status).toBe(200);
    expect(
      (await getReports(new Request("http://localhost/api/reports", { headers: { "x-user-id": "u-pat" } }))).status
    ).toBe(400);
  });

  it("DELETE by owner or staff; others 404", async () => {
    const created = await (await postReport(up(pngPayload()))).json();
    expect(
      (await deleteReport(
        new Request(`http://localhost/api/reports?id=${created.id}`, { method: "DELETE", headers: { "x-user-id": "u-other" } })
      )).status
    ).toBe(404);
    expect(
      (await deleteReport(
        new Request(`http://localhost/api/reports?id=${created.id}`, { method: "DELETE", headers: { "x-user-id": "u-pat" } })
      )).status
    ).toBe(200);
    const again = await (await postReport(up(pngPayload()))).json();
    expect(
      (await deleteReport(
        new Request(`http://localhost/api/reports?id=${again.id}`, { method: "DELETE", headers: { "x-user-id": "u-doc" } })
      )).status
    ).toBe(200);
    expect(
      (await deleteReport(
        new Request("http://localhost/api/reports?id=rep-nope", { method: "DELETE", headers: { "x-user-id": "u-doc" } })
      )).status
    ).toBe(404);
  });

  it("GET /api/records returns cases with Rx + reports; scoped", async () => {
    await postReport(up(pngPayload()));
    const res = await getRecords(
      new Request("http://localhost/api/records", { headers: { "x-user-id": "u-pat" } })
    );
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.cases.length).toBe(1);
    expect(j.cases[0].prescription.items[0].name).toBe("Dolo");
    expect(j.cases[0].prescription.advice).toEqual(["rest"]);
    expect(j.reports.length).toBe(1);
    expect(j.reports[0].data).toBeTruthy();
    expect(
      (await getRecords(
        new Request("http://localhost/api/records", { headers: { "x-user-id": "u-other" } })
      )).status
    ).toBe(200); // own (empty) record
    expect(
      (await getRecords(
        new Request("http://localhost/api/records?patientId=u-pat", { headers: { "x-user-id": "u-other" } })
      )).status
    ).toBe(404);
    expect(
      (await getRecords(
        new Request("http://localhost/api/records?patientId=u-pat", { headers: { "x-user-id": "u-doc" } })
      )).status
    ).toBe(200);
    expect((await getRecords(new Request("http://localhost/api/records"))).status).toBe(401);
  });

  it("GET /api/cases/[id] includes reports array", async () => {
    const empty = await getCase(
      new Request("http://localhost/api/c/x", { headers: { "x-user-id": "u-pat" } }),
      { params: Promise.resolve({ id: "case-1" }) }
    );
    expect(empty.status).toBe(200);
    expect((await empty.json()).reports).toEqual([]);
    await postReport(up(pngPayload()));
    const full = await getCase(
      new Request("http://localhost/api/c/x", { headers: { "x-user-id": "u-pat" } }),
      { params: Promise.resolve({ id: "case-1" }) }
    );
    const j = await full.json();
    expect(j.reports.length).toBe(1);
    expect(j.reports[0].data).toBeTruthy();
  });
});
