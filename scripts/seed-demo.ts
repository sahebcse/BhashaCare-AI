import { getDb, count, closeDb } from "@/lib/db";
import { MOCK_USERS } from "@/lib/mock-users";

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
];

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
];

/** Idempotent demo seed — safe to run twice (plan.md §7-Phase 0). */
export function seedDemo(): { users: number; cases: number; rxs: number } {
  const db = getDb();

  const insertUser = db.prepare(
    `INSERT OR IGNORE INTO mock_users (id, name, nameHi, role, lang, email)
     VALUES (@id, @name, @nameHi, @role, @lang, @email)`
  );
  for (const u of MOCK_USERS)
    insertUser.run({
      id: u.id,
      name: u.name,
      nameHi: u.nameHi,
      role: u.role,
      lang: u.lang,
      email: u.email,
    });

  const insertCase = db.prepare(
    `INSERT OR IGNORE INTO cases (id, patientId, lang, transcript, symptoms, durationDays, severity, followUpQ, status)
     VALUES (@id, @patientId, @lang, @transcript, @symptoms, @durationDays, @severity, @followUpQ, @status)`
  );
  for (const c of SEED_CASES) insertCase.run(c);

  const insertRx = db.prepare(
    `INSERT OR IGNORE INTO prescriptions (id, caseId, items, instructionsHi, instructionsEn, needsKey)
     VALUES (@id, @caseId, @items, @instructionsHi, @instructionsEn, @needsKey)`
  );
  for (const r of SEED_RX) insertRx.run(r);

  return { users: count("mock_users"), cases: count("cases"), rxs: count("prescriptions") };
}

const isMain = process.argv[1]?.endsWith("seed-demo.ts") ?? false;
if (isMain) {
  const res = seedDemo();
  console.log(
    `seeded: users=${res.users} cases=${res.cases} prescriptions=${res.rxs}`
  );
  closeDb();
}
