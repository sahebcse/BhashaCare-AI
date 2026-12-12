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
    expect(first.users).toBe(9);
    expect(first.cases).toBe(5);
    expect(first.rxs).toBe(3);

    const second = seedDemo();
    expect(second).toEqual(first);
    expect(count("mock_users")).toBe(9);
    expect(count("cases")).toBe(5);
    expect(count("prescriptions")).toBe(3);
    expect(count("reminders")).toBe(3);
    expect(count("consent_grants")).toBe(2);
    expect(count("reports")).toBe(2);
    expect(count("messages")).toBe(1);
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
    expect(count("mock_users")).toBe(9);
    expect(count("cases")).toBe(5);
    expect(count("prescriptions")).toBe(3);
    closeDb();
  });

  it("migrates pre-finale DBs: role CHECK widened, old rows kept, caregivers seed", async () => {
    closeDb();
    const file = path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "bhasha-legacy-")),
      "legacy.db"
    );
    process.env.SQLITE_PATH = file;
    const { DatabaseSync } = await import("node:sqlite");
    const legacy = new DatabaseSync(file);
    legacy.exec(`CREATE TABLE mock_users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, nameHi TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('PATIENT','DOCTOR','HELPER')),
      lang TEXT NOT NULL DEFAULT 'hi', email TEXT NOT NULL,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')))`);
    legacy.exec(`CREATE TABLE cases (
      id TEXT PRIMARY KEY, patientId TEXT NOT NULL REFERENCES mock_users(id),
      lang TEXT NOT NULL DEFAULT 'hi', transcript TEXT NOT NULL,
      symptoms TEXT NOT NULL DEFAULT '[]', durationDays INTEGER,
      severity TEXT NOT NULL DEFAULT 'LOW', followUpQ TEXT, status TEXT NOT NULL DEFAULT 'new',
      createdAt TEXT NOT NULL DEFAULT (datetime('now')))`);
    legacy.exec(`CREATE TABLE prescriptions (
      id TEXT PRIMARY KEY, caseId TEXT NOT NULL UNIQUE REFERENCES cases(id),
      items TEXT NOT NULL DEFAULT '[]', instructionsHi TEXT NOT NULL DEFAULT '',
      instructionsEn TEXT, needsKey INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL DEFAULT (datetime('now')))`);
    legacy.exec(
      "INSERT INTO mock_users (id, name, nameHi, role, lang, email) VALUES ('u-old','Old','ओ','PATIENT','hi','o@x.in')"
    );
    legacy.close();
    const { getDb } = await import("@/lib/db");
    const seeded = getDb();
    // legacy row survived the rebuild, full roster seeded on top
    expect(count("mock_users")).toBe(10);
    expect(
      seeded.prepare("SELECT name FROM mock_users WHERE id = 'u-old'").get()
    ).toBeTruthy();
    // widened CHECK accepts caregivers now
    seeded.prepare(
      "INSERT INTO mock_users (id, name, nameHi, role, lang, email) VALUES ('u-t','T','टी','CAREGIVER','hi','t@x.in')"
    ).run();
    expect(count("mock_users")).toBe(11);
    closeDb();
  });
});
