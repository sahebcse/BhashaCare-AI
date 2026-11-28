import { describe, it, expect, beforeEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { closeDb, getDb } from "@/lib/db";
import { GET as listCases, POST as createCase } from "@/app/api/cases/route";
import { GET as getCase, PATCH as patchCase } from "@/app/api/cases/[id]/route";

function freshDb() {
  closeDb();
  process.env.SQLITE_PATH = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), "bhasha-cases-")),
    "cases.db"
  );
  getDb()
    .prepare(
      "INSERT INTO mock_users (id, name, nameHi, role, lang, email) VALUES ('u-p','Pat','म','PATIENT','hi','p@t.in')"
    )
    .run();
}

const req = (url: string, init?: RequestInit) =>
  new Request(url, { ...init, headers: { "Content-Type": "application/json" } });

describe("cases API edge cases (QA-04 + guards)", () => {
  beforeEach(freshDb);

  it("GET ?status=bogus → 400, not a silent dump", async () => {
    const res = await listCases(req("http://x/api/cases?status=bogus"));
    expect(res.status).toBe(400);
  });

  it("GET with no filter → 200 list", async () => {
    const res = await listCases(req("http://x/api/cases"));
    expect(res.status).toBe(200);
    expect(Array.isArray(await res.json())).toBe(true);
  });

  it("POST unknown patient → 400", async () => {
    const res = await createCase(
      req("http://x/api/cases", {
        method: "POST",
        body: JSON.stringify({ patientId: "ghost", transcript: "x" }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("POST invalid severity → 400", async () => {
    const res = await createCase(
      req("http://x/api/cases", {
        method: "POST",
        body: JSON.stringify({ patientId: "u-p", transcript: "x", severity: "CRITICAL" }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("POST invalid JSON → 400", async () => {
    const res = await createCase(req("http://x/api/cases", { method: "POST", body: "{oops" }));
    expect(res.status).toBe(400);
  });

  it("GET unknown id → 404; PATCH unknown id → 404", async () => {
    const ctx = { params: Promise.resolve({ id: "case-nope" }) };
    expect((await getCase(req("http://x/api/cases/case-nope"), ctx)).status).toBe(404);
    expect(
      (
        await patchCase(
          req("http://x/api/cases/case-nope", { method: "PATCH", body: '{"status":"done"}' }),
          ctx
        )
      ).status
    ).toBe(404);
  });

  it("PATCH invalid status → 400", async () => {
    const created = await (
      await createCase(
        req("http://x/api/cases", {
          method: "POST",
          body: JSON.stringify({ patientId: "u-p", transcript: "bukhar" }),
        })
      )
    ).json();
    const ctx = { params: Promise.resolve({ id: created.id }) };
    const res = await patchCase(
      req(`http://x/api/cases/${created.id}`, { method: "PATCH", body: '{"status":"archived"}' }),
      ctx
    );
    expect(res.status).toBe(400);
    closeDb();
  });
});
