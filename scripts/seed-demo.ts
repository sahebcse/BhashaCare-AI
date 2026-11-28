import { ensureSeed, closeDb } from "@/lib/db";

/**
 * Idempotent demo seed CLI — safe to run twice (plan.md §7-Phase 0).
 * NOTE: getDb() auto-seeds on boot, so fresh Docker volumes are already
 * usable; this script is for local dev resets and the QA pipeline.
 */
export function seedDemo(): { users: number; cases: number; rxs: number } {
  return ensureSeed();
}

const isMain = process.argv[1]?.endsWith("seed-demo.ts") ?? false;
if (isMain) {
  const res = seedDemo();
  console.log(
    `seeded: users=${res.users} cases=${res.cases} prescriptions=${res.rxs}`
  );
  closeDb();
}
