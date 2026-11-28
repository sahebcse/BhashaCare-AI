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
  assigneeId TEXT REFERENCES mock_users(id),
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
  // Phase 6: case assignment — ALTER migrates DBs created before the column existed
  // (fresh DBs already get it from SCHEMA above).
  try {
    const cols = db
      .prepare("PRAGMA table_info(cases)")
      .all() as { name: string }[];
    if (!cols.some((c) => c.name === "assigneeId")) {
      db.exec("ALTER TABLE cases ADD COLUMN assigneeId TEXT REFERENCES mock_users(id)");
    }
  } catch {
    /* PRAGMA unavailable — column comes from SCHEMA on fresh DBs */
  }
  ensureSeed(db);
  return db;
}

/**
 * Boot-time demo seed (INSERT OR IGNORE — idempotent).
 * Docker judges boot with an empty volume and never run seed scripts, so the
 * app must be fully usable (mock users + demo queue) from a cold start.
 */
export function ensureSeed(target?: DatabaseSync): { users: number; cases: number; rxs: number } {
  const d = target ?? getDb();
  const insertUser = d.prepare(
    `INSERT OR IGNORE INTO mock_users (id, name, nameHi, role, lang, email)
     VALUES (@id, @name, @nameHi, @role, @lang, @email)`
  );
  for (const u of SEED_USERS) {
    insertUser.run({
      id: u.id,
      name: u.name,
      nameHi: u.nameHi,
      role: u.role,
      lang: u.lang,
      email: u.email,
    });
  }
  const insertCase = d.prepare(
    `INSERT OR IGNORE INTO cases (id, patientId, lang, transcript, symptoms, durationDays, severity, followUpQ, status)
     VALUES (@id, @patientId, @lang, @transcript, @symptoms, @durationDays, @severity, @followUpQ, @status)`
  );
  for (const c of SEED_CASES) insertCase.run(c);
  const insertRx = d.prepare(
    `INSERT OR IGNORE INTO prescriptions (id, caseId, items, instructionsHi, instructionsEn, needsKey)
     VALUES (@id, @caseId, @items, @instructionsHi, @instructionsEn, @needsKey)`
  );
  for (const r of SEED_RX) insertRx.run(r);
  return { users: count("mock_users"), cases: count("cases"), rxs: count("prescriptions") };
}

const SEED_USERS = [
  { id: "u-meena", name: "Meena Devi", nameHi: "मीना देवी", role: "PATIENT", lang: "hi", email: "patient@demo.in" },
  { id: "u-ramesh", name: "Ramesh Yadav", nameHi: "रमेश यादव", role: "PATIENT", lang: "hi", email: "ramesh@demo.in" },
  { id: "u-lakshmi", name: "Lakshmi Devi", nameHi: "லட்சுமி தேவி", role: "PATIENT", lang: "ta", email: "lakshmi@demo.in" },
  { id: "u-sharma", name: "Dr. Sharma", nameHi: "डॉ. शर्मा", role: "DOCTOR", lang: "hi", email: "doctor@demo.in" },
  { id: "u-verma", name: "Dr. Verma", nameHi: "Dr. Verma", role: "DOCTOR", lang: "en", email: "verma@demo.in" },
  { id: "u-asha", name: "ASHA Worker", nameHi: "आशा कार्यकर्ता", role: "HELPER", lang: "hi", email: "asha@demo.in" },
  { id: "u-ravi", name: "Ravi Kumar", nameHi: "রবি কুমার", role: "HELPER", lang: "bn", email: "ravi@demo.in" },
];

const SEED_CASES = [
  {
    id: "seed-case-1",
    patientId: "u-meena",
    lang: "hi",
    transcript: "kal raat se tez bukhar hai aur sar mein dard hai",
    symptoms: JSON.stringify([
      { key: "fever", labelHi: "बुखार", labelEn: "Fever" },
      { key: "headache", labelHi: "सिर दर्द", labelEn: "Headache" },
    ]),
    durationDays: 1,
    severity: "MEDIUM",
    followUpQ: "क्या आपको खांसी या सांस लेने में कोई दिक्कत है?",
    status: "queued",
  },
  {
    id: "seed-case-2",
    patientId: "u-meena",
    lang: "hi",
    transcript: "teen din se khansi aur sardi hai",
    symptoms: JSON.stringify([
      { key: "cough", labelHi: "खांसी", labelEn: "Cough" },
      { key: "cold", labelHi: "सर्दी", labelEn: "Cold" },
    ]),
    durationDays: 3,
    severity: "LOW",
    followUpQ: "क्या बुखार भी है?",
    status: "queued",
  },
  {
    id: "seed-case-3",
    patientId: "u-meena",
    lang: "hi",
    transcript: "chakkar aa raha hai aur BP high hai",
    symptoms: JSON.stringify([
      { key: "dizziness", labelHi: "चक्कर", labelEn: "Dizziness" },
      { key: "bp", labelHi: "बीपी", labelEn: "Blood pressure" },
    ]),
    durationDays: null,
    severity: "MEDIUM",
    followUpQ: "क्या सीने में दर्द भी है?",
    status: "new",
  },
] as const;

const SEED_RX = [
  {
    id: "seed-rx-1",
    caseId: "seed-case-1",
    items: JSON.stringify([
      {
        name: "Paracetamol 650",
        dose: "650mg",
        freqHi: "सुबह-शाम खाने के बाद",
        freqEn: "Morning and evening after food",
        days: 3,
        needsConfirm: false,
      },
    ]),
    instructionsHi: "सुबह और शाम खाने के बाद एक गोली, 3 दिन तक।",
    instructionsEn: "One tablet morning and evening after food, for 3 days.",
    needsKey: 0,
  },
  {
    id: "seed-rx-2",
    caseId: "seed-case-2",
    items: JSON.stringify([
      {
        name: "Cetirizine 10",
        dose: "10mg",
        freqHi: "रात को सोते समय",
        freqEn: "At night before sleep",
        days: 5,
        needsConfirm: false,
      },
    ]),
    instructionsHi: "रात को सोते समय एक गोली, 5 दिन तक।",
    instructionsEn: "One tablet at night, for 5 days.",
    needsKey: 0,
  },
] as const;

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
