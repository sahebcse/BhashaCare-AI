import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
import { meenaReports } from "./seed-pdf";

let db: DatabaseSync | null = null;

export function dbPath(): string {
  return (
    process.env.SQLITE_PATH ?? path.join(process.cwd(), "data", "bhasha.db")
  );
}
/** Schema — source of truth mirrors plan.md §3 + finale translation console,
 *  call-based adherence, consent vault (see wispr-hack.md Round 3 appendix). */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS mock_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  nameHi TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('PATIENT','DOCTOR','HELPER','CAREGIVER')),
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
  doctorName TEXT,
  advice TEXT NOT NULL DEFAULT '[]',
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS clinical_notes (
  caseId TEXT PRIMARY KEY REFERENCES cases(id),
  summaryEn TEXT NOT NULL DEFAULT '',
  summaryLang TEXT NOT NULL DEFAULT '',
  severity TEXT NOT NULL DEFAULT 'LOW',
  updatedAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  patientId TEXT NOT NULL REFERENCES mock_users(id),
  medicine TEXT NOT NULL,
  doseLine TEXT NOT NULL DEFAULT '',
  times TEXT NOT NULL DEFAULT '["08:00","20:00"]',
  lang TEXT NOT NULL DEFAULT 'hi',
  active INTEGER NOT NULL DEFAULT 1,
  snoozeUntil TEXT,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS dose_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reminderId TEXT NOT NULL REFERENCES reminders(id),
  patientId TEXT NOT NULL REFERENCES mock_users(id),
  day TEXT NOT NULL,
  slot TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'unclear' CHECK (status IN ('taken','missed','snoozed','unclear')),
  note TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY,
  patientId TEXT NOT NULL REFERENCES mock_users(id),
  kind TEXT NOT NULL DEFAULT 'scheduled' CHECK (kind IN ('scheduled','inbound')),
  status TEXT NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing','active','done','missed')),
  script TEXT NOT NULL DEFAULT '[]',
  turns TEXT NOT NULL DEFAULT '[]',
  redFlag INTEGER NOT NULL DEFAULT 0,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  patientId TEXT NOT NULL REFERENCES mock_users(id),
  audience TEXT NOT NULL DEFAULT 'family' CHECK (audience IN ('family','staff')),
  body TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'inapp',
  status TEXT NOT NULL DEFAULT 'logged',
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS medicine_stock (
  patientId TEXT NOT NULL REFERENCES mock_users(id),
  medicine TEXT NOT NULL,
  daysLeft INTEGER NOT NULL DEFAULT 7,
  updatedAt TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (patientId, medicine)
);
CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  patientId TEXT NOT NULL REFERENCES mock_users(id),
  caseId TEXT REFERENCES cases(id),
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data TEXT NOT NULL,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS consent_grants (
  id TEXT PRIMARY KEY,
  patientId TEXT NOT NULL REFERENCES mock_users(id),
  granteeId TEXT NOT NULL REFERENCES mock_users(id),
  scope TEXT NOT NULL DEFAULT 'records',
  revokedAt TEXT,
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actorId TEXT NOT NULL,
  action TEXT NOT NULL,
  caseId TEXT,
  detail TEXT NOT NULL DEFAULT '',
  createdAt TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
CREATE INDEX IF NOT EXISTS idx_calls_patient ON calls(patientId);
CREATE INDEX IF NOT EXISTS idx_dose_patient_day ON dose_log(patientId, day);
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
    const rxCols = db
      .prepare("PRAGMA table_info(prescriptions)")
      .all() as { name: string }[];
    if (!rxCols.some((c) => c.name === "doctorName")) {
      db.exec("ALTER TABLE prescriptions ADD COLUMN doctorName TEXT");
    }
    if (!rxCols.some((c) => c.name === "advice")) {
      db.exec("ALTER TABLE prescriptions ADD COLUMN advice TEXT NOT NULL DEFAULT '[]'");
    }
  } catch {
    /* PRAGMA unavailable — column comes from SCHEMA on fresh DBs */
  }
  // Finale: widen the role CHECK to CAREGIVER on pre-finale DBs. SQLite
  // cannot ALTER a CHECK, so rebuild the table (data preserved). FK
  // enforcement must be off during the swap (cases reference mock_users).
  try {
    const sql = (
      db
        .prepare("SELECT sql FROM sqlite_master WHERE name = 'mock_users'")
        .get() as { sql?: string } | undefined
    )?.sql ?? "";
    if (sql && !sql.includes("CAREGIVER")) {
      db.exec("PRAGMA foreign_keys = OFF");
      try {
        db.exec("DROP TABLE IF EXISTS mock_users_new");
        db.exec(`
          CREATE TABLE mock_users_new (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            nameHi TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('PATIENT','DOCTOR','HELPER','CAREGIVER')),
            lang TEXT NOT NULL DEFAULT 'hi',
            email TEXT NOT NULL,
            createdAt TEXT NOT NULL DEFAULT (datetime('now'))
          )`);
        db.exec(`
          INSERT INTO mock_users_new (id, name, nameHi, role, lang, email, createdAt)
            SELECT id, name, nameHi, role, lang, email, createdAt FROM mock_users`);
        db.exec("DROP TABLE mock_users");
        db.exec("ALTER TABLE mock_users_new RENAME TO mock_users");
      } finally {
        db.exec("PRAGMA foreign_keys = ON");
      }
    }
  } catch {
    /* fresh DBs already carry the widened CHECK */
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
    `INSERT OR IGNORE INTO cases (id, patientId, lang, transcript, symptoms, durationDays, severity, followUpQ, status, assigneeId)
     VALUES (@id, @patientId, @lang, @transcript, @symptoms, @durationDays, @severity, @followUpQ, @status, @assigneeId)`
  );
  for (const c of SEED_CASES) insertCase.run(c);
  const insertRx = d.prepare(
    `INSERT OR IGNORE INTO prescriptions (id, caseId, items, instructionsHi, instructionsEn, needsKey, doctorName, advice)
     VALUES (@id, @caseId, @items, @instructionsHi, @instructionsEn, @needsKey, @doctorName, @advice)`
  );
  for (const r of SEED_RX) insertRx.run(r);
  // Curate demo seed rows (seed-* only, never user data): the seeded pad
  // shows its doctor, so backfill the assignment + signature on old DBs.
  try {
    d.prepare("UPDATE cases SET assigneeId = 'u-sharma' WHERE id = 'seed-case-1' AND assigneeId IS NULL").run();
    d.prepare("UPDATE prescriptions SET doctorName = 'Dr. Sharma' WHERE caseId = 'seed-case-1' AND doctorName IS NULL").run();
    d.prepare("UPDATE prescriptions SET doctorName = 'Dr. Verma' WHERE caseId = 'seed-case-2' AND doctorName IS NULL").run();
  } catch {
    /* best-effort demo curation */
  }
  // Finale seeds (all INSERT OR IGNORE — idempotent like the rest).
  const insertReminder = d.prepare(
    `INSERT OR IGNORE INTO reminders (id, patientId, medicine, doseLine, times, lang)
     VALUES (@id, @patientId, @medicine, @doseLine, @times, @lang)`
  );
  for (const r of SEED_REMINDERS) insertReminder.run(r);
  const insertStock = d.prepare(
    `INSERT OR IGNORE INTO medicine_stock (patientId, medicine, daysLeft)
     VALUES (@patientId, @medicine, @daysLeft)`
  );
  for (const s of SEED_STOCK) insertStock.run(s);
  const insertGrant = d.prepare(
    `INSERT OR IGNORE INTO consent_grants (id, patientId, granteeId, scope)
     VALUES (@id, @patientId, @granteeId, @scope)`
  );
  for (const g of SEED_GRANTS) insertGrant.run(g);
  const insertNote = d.prepare(
    `INSERT OR IGNORE INTO clinical_notes (caseId, summaryEn, summaryLang, severity)
     VALUES (@caseId, @summaryEn, @summaryLang, @severity)`
  );
  for (const n of SEED_NOTES) insertNote.run(n);
  // Hardcoded past reports for Meena Devi (real openable PDFs, generated).
  const pdfs = meenaReports();
  const insertReport = d.prepare(
    `INSERT OR IGNORE INTO reports (id, patientId, caseId, name, mime, size, data)
     VALUES (@id, @patientId, @caseId, @name, @mime, @size, @data)`
  );
  SEED_REPORTS.forEach((r, i) =>
    insertReport.run({ ...r, size: pdfs[i].size, data: pdfs[i].data })
  );
  const insertMessage = d.prepare(
    `INSERT OR IGNORE INTO messages (id, patientId, audience, body, channel, status)
     VALUES (@id, @patientId, @audience, @body, @channel, @status)`
  );
  for (const m of SEED_MESSAGES) insertMessage.run(m);
  // A few days of dose history so the family chart has shape on boot.
  const logDose = d.prepare(
    `INSERT INTO dose_log (reminderId, patientId, day, slot, status)
     SELECT @reminderId, @patientId, @day, @slot, @status
     WHERE NOT EXISTS (
       SELECT 1 FROM dose_log WHERE reminderId = @reminderId AND day = @day AND slot = @slot
     )`
  );
  const days: string[] = [];
  for (let i = 6; i >= 1; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    days.push(dt.toISOString().slice(0, 10));
  }
  for (const r of SEED_REMINDERS) {
    for (const day of days) {
      for (const slot of JSON.parse(r.times) as string[]) {
        logDose.run({
          reminderId: r.id,
          patientId: r.patientId,
          day,
          slot,
          status: day === days[days.length - 1] && r.id === "seed-rem-2" ? "missed" : "taken",
        });
      }
    }
  }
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
  { id: "u-rohan", name: "Rohan Sharma", nameHi: "रोहन शर्मा", role: "CAREGIVER", lang: "hi", email: "family@demo.in" },
  { id: "u-divya", name: "Divya Iyer", nameHi: "திவ்யா ஐயர்", role: "CAREGIVER", lang: "ta", email: "divya@demo.in" },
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
    assigneeId: null,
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
    assigneeId: null,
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
    assigneeId: null,
  },
  // Hardcoded end-to-end case for Meena Devi (one-go showcase):
  // case-m03 is closed with a detailed Rx; case-m04 is live in the queue,
  // unassigned, with a past report attached for the doctor to review.
  {
    id: "case-m03",
    patientId: "u-meena",
    lang: "hi",
    transcript: "paanch din se halka bukhar aur gala kharab hai, dawai se aaram nahi mila",
    symptoms: JSON.stringify([
      { key: "fever", labelHi: "बुखार", labelEn: "Fever" },
      { key: "throat", labelHi: "गले में दर्द", labelEn: "Sore throat" },
    ]),
    durationDays: 5,
    severity: "MEDIUM",
    followUpQ: "क्या खांसी या बलगम भी है?",
    status: "done",
    assigneeId: "u-sharma",
  },
  {
    id: "case-m04",
    patientId: "u-meena",
    lang: "hi",
    transcript: "do din se bukhar aur khansi hai, gala mein dard bhi hai",
    symptoms: JSON.stringify([
      { key: "fever", labelHi: "बुखार", labelEn: "Fever" },
      { key: "cough", labelHi: "खांसी", labelEn: "Cough" },
      { key: "throat", labelHi: "गले में दर्द", labelEn: "Sore throat" },
    ]),
    durationDays: 2,
    severity: "MEDIUM",
    followUpQ: "क्या और कोई तकलीफ है?",
    status: "queued",
    assigneeId: null,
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
    doctorName: "Dr. Sharma",
    advice: JSON.stringify(["आराम करें और हल्का भोजन लें"]),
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
    doctorName: "Dr. Verma",
    advice: JSON.stringify(["ठंडी चीजों से परहेज करें"]),
  },
  // Detailed prescription for the closed showcase case (medicines + advice).
  {
    id: "demo-rx-1",
    caseId: "case-m03",
    items: JSON.stringify([
      {
        name: "Paracetamol 650",
        dose: "650mg",
        freqKey: "morning-evening",
        freqHi: "सुबह-शाम खाने के बाद",
        freqEn: "Morning and evening after food",
        days: 5,
        needsConfirm: false,
      },
      {
        name: "Azithromycin 500",
        dose: "500mg",
        freqKey: "night",
        freqHi: "रात को खाने के बाद",
        freqEn: "At night after food",
        days: 3,
        needsConfirm: false,
      },
      {
        name: "Cetirizine 10",
        dose: "10mg",
        freqKey: "morning",
        freqHi: "सुबह नाश्ते के बाद",
        freqEn: "In the morning after breakfast",
        days: 5,
        needsConfirm: false,
      },
    ]),
    instructionsHi: "Paracetamol 650 सुबह-शाम 5 दिन, Azithromycin 500 रात को 3 दिन, Cetirizine 10 सुबह 5 दिन।",
    instructionsEn: "Paracetamol 650 morning-evening 5 days, Azithromycin 500 at night 3 days, Cetirizine 10 mornings 5 days.",
    needsKey: 0,
    doctorName: "Dr. Sharma",
    advice: JSON.stringify([
      "Take complete rest for 3 days",
      "Drink warm water and eat light food",
      "Return if fever crosses 102F or breathing gets difficult",
    ]),
  },
] as const;

const SEED_REMINDERS = [
  {
    id: "seed-rem-1",
    patientId: "u-meena",
    medicine: "Metformin 500",
    doseLine: "सुबह-शाम खाने के बाद",
    times: JSON.stringify(["08:00", "20:00"]),
    lang: "hi",
  },
  {
    id: "seed-rem-2",
    patientId: "u-meena",
    medicine: "Amlodipine 5",
    doseLine: "सुबह खाली पेट",
    times: JSON.stringify(["08:00"]),
    lang: "hi",
  },
  {
    id: "seed-rem-3",
    patientId: "u-lakshmi",
    medicine: "Thyroxine 50",
    doseLine: "காலை வெறும் வயிற்றில்",
    times: JSON.stringify(["07:00"]),
    lang: "ta",
  },
] as const;

const SEED_STOCK = [
  { patientId: "u-meena", medicine: "Metformin 500", daysLeft: 12 },
  { patientId: "u-meena", medicine: "Amlodipine 5", daysLeft: 3 },
  { patientId: "u-lakshmi", medicine: "Thyroxine 50", daysLeft: 9 },
] as const;

const SEED_GRANTS = [
  { id: "seed-grant-1", patientId: "u-meena", granteeId: "u-rohan", scope: "records" },
  { id: "seed-grant-2", patientId: "u-lakshmi", granteeId: "u-divya", scope: "records" },
] as const;

const SEED_NOTES = [
  {
    caseId: "seed-case-1",
    summaryEn: "Fever with headache since last night (1 day). No cough reported yet. Moderate severity.",
    summaryLang: "कल रात से तेज़ बुखार और सिर दर्द (1 दिन)। अभी खांसी नहीं। मध्यम गंभीरता।",
    severity: "MEDIUM",
  },
] as const;

const SEED_REPORTS = [
  { id: "rep-m01", patientId: "u-meena", caseId: "case-m04", name: "CBC-blood-test.pdf", mime: "application/pdf" },
  { id: "rep-m02", patientId: "u-meena", caseId: null, name: "chest-xray-report.pdf", mime: "application/pdf" },
] as const;

const SEED_MESSAGES = [
  {
    id: "msg-m01",
    patientId: "u-meena",
    audience: "staff",
    body: "ASHA home visit: Meena has 102F fever with cough since 2 days. Collected past reports, escorted to clinic queue.",
    channel: "inapp",
    status: "logged",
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

export function count(
  table:
    | "mock_users"
    | "cases"
    | "prescriptions"
    | "reminders"
    | "calls"
    | "messages"
    | "consent_grants"
    | "dose_log"
    | "audit_log"
    | "reports"
    | "clinical_notes"
    | "medicine_stock"
): number {
  const row = getDb()
    .prepare(`SELECT COUNT(*) AS n FROM ${table}`)
    .get() as { n: number };
  return row.n;
}
