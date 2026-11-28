import { describe, it, expect, beforeEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { closeDb, count } from "@/lib/db";
import { seedDemo } from "@/scripts/seed-demo";

describe("seed idempotency (plan.md §7-Phase 0)", () => {  beforeEach(() => {
    closeDb();
    process.env.SQLITE_PATH = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "bhasha-test-")),
      "seed.db"
    );
  });

  it("running seed twice keeps counts stable", () => {
    const first = seedDemo();
    expect(first.users).toBe(7);
    expect(first.cases).toBe(3);
    expect(first.rxs).toBe(2);

    const second = seedDemo();
    expect(second).toEqual(first);
    expect(count("mock_users")).toBe(7);
    expect(count("cases")).toBe(3);
    expect(count("prescriptions")).toBe(2);
    closeDb();
  });
});

describe("boot auto-seed (fresh Docker volumes must just work)", () => {
  it("getDb() on an empty file yields seeded users+queue without seedDemo()", async () => {
    closeDb();
    process.env.SQLITE_PATH = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "bhasha-autoseed-")),
      "auto.db"
    );
    const { getDb } = await import("@/lib/db");
    getDb(); // boot path — no explicit seed call
    expect(count("mock_users")).toBe(7);
    expect(count("cases")).toBe(3);
    expect(count("prescriptions")).toBe(2);
    closeDb();
  });
});
