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
  getDb()
    .prepare(
      "INSERT INTO mock_users (id, name, nameHi, role, lang, email) VALUES ('u-d','Dr D','डॉ','DOCTOR','hi','d@t.in'), ('u-h','Help H','स','HELPER','hi','h@t.in'), ('u-p2','Pat2','म','PATIENT','hi','p2@t.in')"
    )
    .run();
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

  it("POST unknown patient → 400 (staff filing)", async () => {
    const res = await createCase(
      req("http://x/api/cases", {
        method: "POST",
        user: "u-d",
        body: JSON.stringify({ patientId: "ghost", transcript: "x" }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("POST invalid severity → 400", async () => {
    const res = await createCase(
      req("http://x/api/cases", {
        method: "POST",
        user: "u-p",
        body: JSON.stringify({ patientId: "u-p", transcript: "x", severity: "CRITICAL" }),
      })
    );
    expect(res.status).toBe(400);
  });

  it("POST invalid JSON → 400", async () => {
    const res = await createCase(req("http://x/api/cases", { method: "POST", user: "u-p", body: "{oops" }));
    expect(res.status).toBe(400);
  });

  it("POST without sign-in → 401; patient filing for someone else → 403", async () => {
    const anon = await createCase(
      req("http://x/api/cases", {
        method: "POST",
        body: JSON.stringify({ patientId: "u-p", transcript: "x" }),
      })
    );
    expect(anon.status).toBe(401);
    const other = await createCase(
      req("http://x/api/cases", {
        method: "POST",
        user: "u-p",
        body: JSON.stringify({ patientId: "u-d", transcript: "x" }),
      })
    );
    expect(other.status).toBe(403);
  });

  it("GET unknown id → 404; PATCH unknown id → 404", async () => {
    const ctx = { params: Promise.resolve({ id: "case-nope" }) };
    expect((await getCase(req("http://x/api/cases/case-nope", { user: "u-p" }), ctx)).status).toBe(404);
    expect(
      (
        await patchCase(
          req("http://x/api/cases/case-nope", { method: "PATCH", user: "u-d", body: '{"status":"done"}' }),
          ctx
        )
      ).status
    ).toBe(404);
  });

  it("GET without sign-in → 401; patient reading another's case → 404", async () => {
    const anonCtx = { params: Promise.resolve({ id: "case-nope" }) };
    expect((await getCase(req("http://x/api/cases/case-nope"), anonCtx)).status).toBe(401);
    const created = await (
      await createCase(
        req("http://x/api/cases", {
          method: "POST",
          user: "u-p",
          body: JSON.stringify({ patientId: "u-p", transcript: "x" }),
        })
      )
    ).json();
    const ctx = { params: Promise.resolve({ id: created.id }) };
    expect((await getCase(req(`http://x/api/cases/${created.id}`, { user: "u-d" }), ctx)).status).toBe(200);
    expect((await getCase(req(`http://x/api/cases/${created.id}`), ctx)).status).toBe(401);
    // another patient sees "not found" — no existence leak
    expect((await getCase(req(`http://x/api/cases/${created.id}`, { user: "u-p2" }), ctx)).status).toBe(404);
    closeDb();
  });

  it("PATCH as patient or unsigned → 403/401 even on own case", async () => {
    const created = await (
      await createCase(
        req("http://x/api/cases", {
          method: "POST",
          user: "u-p",
          body: JSON.stringify({ patientId: "u-p", transcript: "x" }),
        })
      )
    ).json();
    const ctx = { params: Promise.resolve({ id: created.id }) } as {
      params: Promise<{ id: string }>;
    };
    expect(
      (await patchCase(req(`http://x/api/cases/${created.id}`, { method: "PATCH", body: '{"status":"done"}' }), ctx)).status
    ).toBe(401);
    expect(
      (await patchCase(req(`http://x/api/cases/${created.id}`, { method: "PATCH", user: "u-p", body: '{"status":"done"}' }), ctx)).status
    ).toBe(403);
    closeDb();
  });

  it("PATCH invalid status → 400", async () => {
    const created = await (
      await createCase(
        req("http://x/api/cases", {
          method: "POST",
          user: "u-p",
          body: JSON.stringify({ patientId: "u-p", transcript: "bukhar" }),
        })
      )
    ).json();
    const ctx = { params: Promise.resolve({ id: created.id }) };
    const res = await patchCase(
      req(`http://x/api/cases/${created.id}`, { method: "PATCH", user: "u-d", body: '{"status":"archived"}' }),
      ctx
    );
    expect(res.status).toBe(400);
    closeDb();
  });

  it("assign to doctor → 200 + assigneeName; transfer works", async () => {
    const created = await (
      await createCase(
        req("http://x/api/cases", {
          method: "POST",
          user: "u-p",
          body: JSON.stringify({ patientId: "u-p", transcript: "x" }),
        })
      )
    ).json();
    const ctx = { params: Promise.resolve({ id: created.id }) } as {
      params: Promise<{ id: string }>;
    };
    // need staff users in this temp DB
    const { getDb } = await import("@/lib/db");
    getDb()
      .prepare(
        "INSERT OR IGNORE INTO mock_users (id, name, nameHi, role, lang, email) VALUES ('u-d','Dr D','डॉ','DOCTOR','hi','d@t.in'), ('u-h','Help H','स','HELPER','hi','h@t.in')"
      )
      .run();
    const a1 = await patchCase(
      req(`http://x/api/cases/${created.id}`, { method: "PATCH", user: "u-d", body: '{"assigneeId":"u-d"}' }),
      ctx
    );
    expect(a1.status).toBe(200);
    expect(((await a1.json()) as { assigneeName: string }).assigneeName).toBe("Dr D");
    // transfer to helper
    const a2 = await patchCase(
      req(`http://x/api/cases/${created.id}`, { method: "PATCH", user: "u-d", body: '{"assigneeId":"u-h"}' }),
      ctx
    );
    expect(((await a2.json()) as { assigneeName: string }).assigneeName).toBe("Help H");
    // unassign
    const a3 = await patchCase(
      req(`http://x/api/cases/${created.id}`, { method: "PATCH", user: "u-h", body: '{"assigneeId":null}' }),
      ctx
    );
    expect(((await a3.json()) as { assigneeId: null }).assigneeId).toBeNull();
    closeDb();
  });

  it("assign to patient or unknown user → 400", async () => {
    const created = await (
      await createCase(
        req("http://x/api/cases", {
          method: "POST",
          user: "u-p",
          body: JSON.stringify({ patientId: "u-p", transcript: "x" }),
        })
      )
    ).json();
    const ctx = { params: Promise.resolve({ id: created.id }) } as {
      params: Promise<{ id: string }>;
    };
    const badRole = await patchCase(
      req(`http://x/api/cases/${created.id}`, { method: "PATCH", user: "u-d", body: '{"assigneeId":"u-p"}' }),
      ctx
    );
    expect(badRole.status).toBe(400);
    const unknown = await patchCase(
      req(`http://x/api/cases/${created.id}`, { method: "PATCH", user: "u-d", body: '{"assigneeId":"ghost"}' }),
      ctx
    );
    expect(unknown.status).toBe(400);
    closeDb();
  });
});
