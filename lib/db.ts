import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";

let db: DatabaseSync | null = null;

export function dbPath(): string {
  return (
    process.env.SQLITE_PATH ?? path.join(process.cwd(), "data", "bhasha.db")
  );
}

/** Schema — source of truth mirrors plan.md §3. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS mock_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  nameHi TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('PATIENT','DOCTOR','HELPER')),
  lang TEXT NOT NULL DEFAULT 'hi',
  email TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY,
  patientId TEXT NOT NULL REFERENCES mock_users(id),
  lang TEXT NOT NULL DEFAULT 'hi',
  transcript TEXT NOT NULL,
  symptoms TEXT NOT NULL DEFAULT '[]',
  durationDays INTEGER,
  severity TEXT NOT NULL DEFAULT 'LOW' CHECK (severity IN ('LOW','MEDIUM','HIGH')),
  followUpQ TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','queued','done')),
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS prescriptions (
  id TEXT PRIMARY KEY,
  caseId TEXT NOT NULL UNIQUE REFERENCES cases(id),
  items TEXT NOT NULL DEFAULT '[]',
  instructionsHi TEXT NOT NULL DEFAULT '',
  instructionsEn TEXT,
  needsKey INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
`;

export function getDb(): DatabaseSync {
  if (db) return db;
  const file = dbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(SCHEMA);
  return db;
}

/** Test/seed helper — close + forget so a new path can be opened. */
export function closeDb(): void {
  try {
    db?.close();
  } catch {
    /* already closed */
  }
  db = null;
}

export function count(table: "mock_users" | "cases" | "prescriptions"): number {
  const row = getDb()
    .prepare(`SELECT COUNT(*) AS n FROM ${table}`)
    .get() as { n: number };
  return row.n;
}
