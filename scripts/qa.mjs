/**
 * QA pipeline (plan.md §7-Phase 5) — `npm run qa`.
 * Verifies every expectation in plan.md. Exits non-zero on any FAIL.
 * Docker cold-boot runs when a daemon is reachable, otherwise SKIP + standalone
 * production-runner verification (documented environment fallback).
 */
import { spawn, execSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
};

const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const exists = (p) => fs.existsSync(path.join(ROOT, p));

// ---- 1. Repo hygiene ----
check(".env absent (no real keys in checkout)", !exists(".env"));
const example = exists(".env.example") ? read(".env.example") : "";
const srcFiles = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (["node_modules", ".next", ".git", "data"].includes(e.name)) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) srcFiles.push(p);
  }
};
walk(path.join(ROOT, "lib"));
walk(path.join(ROOT, "app"));
walk(path.join(ROOT, "scripts"));
const used = new Set();
for (const f of srcFiles) {
  const m = fs.readFileSync(f, "utf8").matchAll(/process\.env\.([A-Z_]+)/g);
  for (const x of m) used.add(x[1]);
}
const missing = [...used].filter(
  (k) => !new RegExp(`^${k}=`, "m").test(example) && k !== "NODE_ENV"
);
check(".env.example covers every process.env.*", missing.length === 0, missing.join(",") || `${used.size} vars ok`);
let leaked = false;
try {
  const touched = execSync("git log --all --format=%H -- .env", { cwd: ROOT }).toString().trim();
  leaked = touched.length > 0;
} catch { /* no history yet — treat as clean */ }
check("no leaked keys in git history (.env never committed)", !leaked);

// ---- 2/3/6. Server contract: production build + next start (what Docker runs) ----
try {
  execSync("npm run build", { cwd: ROOT, stdio: "ignore", timeout: 420000 });
  check("production build clean", true);
} catch {
  check("production build clean", false);
}
const tmpDb = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "bhasha-qa-")), "qa.db");
// QA-06b: refuse to test the wrong server — a stale process on PORT would
// answer health checks and poison every contract assertion (seen live).
try {
  const probe = await fetch(`http://localhost:${PORT}/api/health`);
  if (probe.ok) {
    console.log(`FAIL  port ${PORT} already serves — kill the stale server first`);
    process.exit(1);
  }
} catch { /* free — proceed */ }
// Seed the temp DB BEFORE boot so patient/seed rows exist for the contract checks.
try {
  execSync("npm run db:seed", { cwd: ROOT, env: { ...process.env, SQLITE_PATH: tmpDb }, stdio: "ignore" });
  check("qa temp DB seeded", true);
} catch {
  check("qa temp DB seeded", false);
}
const PORT = "3999";
// Spawn `next start` DIRECTLY via node (not via `npm run start`): on Windows,
// killing an npm wrapper leaves the grandchild server orphaned on its port,
// and the next run then tests the stale server (seen live — ghost :3999).
const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next", { paths: [ROOT] });
const server = spawn(process.execPath, [nextBin, "start", "--port", PORT], {
  cwd: ROOT,
  env: { ...process.env, SQLITE_PATH: tmpDb, PORT },
  stdio: "ignore",
});
const base = `http://localhost:${PORT}`;
async function waitFor(url, timeoutMs = 60000) {
  const t0 = Date.now();
  for (;;) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch { /* warming up */ }
    if (Date.now() - t0 > timeoutMs) return false;
    await new Promise((r) => setTimeout(r, 1000));
  }
}
const up = await waitFor(`${base}/api/health`);
check("production server boots keyless (temp DB)", up);
let apiOk = false;
let flagsOk = false;
let caseId = null;
if (up) {
  try {
    const parse = await (await fetch(`${base}/api/parse`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript: "kal raat se bukhar", lang: "hi" }),
    })).json();
    const flags = await (await fetch(`${base}/api/flags`)).json();
    flagsOk = flags.stt === "browser" && flags.llm === "local" &&
      flags.calls === "simulated" && flags.messaging === "local";
    const H = (uid) => ({ "Content-Type": "application/json", "x-user-id": uid });
    const created = await (await fetch(`${base}/api/cases`, {
      method: "POST", headers: H("u-meena"),
      body: JSON.stringify({ patientId: "u-meena", transcript: "bukhar", symptoms: [], severity: "LOW" }),
    })).json();
    caseId = created.id;
    const one = await (await fetch(`${base}/api/cases/${caseId}`, { headers: { "x-user-id": "u-meena" } })).json();
    const rx = await (await fetch(`${base}/api/prescribe`, {
      method: "POST", headers: H("u-sharma"),
      body: JSON.stringify({ caseId, transcript: "Paracetamol 650 subah shaam 3 din" }),
    })).json();
    const patched = await (await fetch(`${base}/api/cases/${caseId}`, {
      method: "PATCH", headers: H("u-sharma"),
      body: JSON.stringify({ status: "done" }),
    })).json();
    // Role boundaries: unsigned → 401, patient prescribing/closing → 403,
    // patient reading another's case → 404 (no existence leak).
    const anonPost = await fetch(`${base}/api/cases`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patientId: "u-meena", transcript: "x" }),
    });
    const patientRx = await fetch(`${base}/api/prescribe`, {
      method: "POST", headers: H("u-meena"),
      body: JSON.stringify({ caseId, transcript: "Dolo 650" }),
    });
    const patientPatch = await fetch(`${base}/api/cases/${caseId}`, {
      method: "PATCH", headers: H("u-meena"),
      body: JSON.stringify({ status: "done" }),
    });
    const otherRead = await fetch(`${base}/api/cases/${caseId}`, { headers: { "x-user-id": "u-ramesh" } });
    const bad = await fetch(`${base}/api/parse`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript: "" }),
    });
    const badStatus = await fetch(`${base}/api/cases?status=bogus`);
    // Wispr unconfigured on QA runners → 503 key-not-set, never 500
    const noKeyForm = new FormData();
    noKeyForm.append("audio", new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" }), "a.webm");
    const noKey = await fetch(`${base}/api/transcribe`, { method: "POST", body: noKeyForm });
    const emptyAudio = new FormData();
    emptyAudio.append("audio", new Blob([], { type: "audio/webm" }), "a.webm");
    const badAudio = await fetch(`${base}/api/transcribe`, { method: "POST", body: emptyAudio });
    // Finale: family board (linked caregiver), ASHA board (staff), consent vault.
    const fam = await (await fetch(`${base}/api/family`, { headers: H("u-rohan") })).json();
    const famDenied = await fetch(`${base}/api/asha`, { headers: H("u-meena") });
    const ashaBoard = await (await fetch(`${base}/api/asha`, { headers: H("u-asha") })).json();
    const grant = await (await fetch(`${base}/api/consent`, {
      method: "POST", headers: H("u-meena"),
      body: JSON.stringify({ granteeId: "u-divya", scope: "records" }),
    })).json();
    const linkedRead = await fetch(`${base}/api/cases/${caseId}`, { headers: { "x-user-id": "u-divya" } });
    apiOk =
      parse.symptoms?.[0]?.key === "fever" &&
      rx.items?.[0]?.dose === "650mg" &&
      one.id === caseId &&
      patched.status === "done" &&
      bad.status === 400 &&
      badStatus.status === 400 &&
      anonPost.status === 401 &&
      patientRx.status === 403 &&
      patientPatch.status === 403 &&
      otherRead.status === 404 &&
      noKey.status === 503 &&
      badAudio.status === 400 &&
      Array.isArray(fam) && fam.length === 1 &&
      famDenied.status === 403 &&
      ashaBoard.queue >= 2 &&
      grant.id &&
      linkedRead.status === 200;
  } catch (e) {
    console.log("   contract error:", String(e).slice(0, 200));
  }
}
check("no-key behavior: flags browser/local", flagsOk);
check("API contract: parse/cases/get/prescribe/patch/400s", apiOk);
for (const p of ["/", "/doctor", `/case/${caseId ?? "seed-case-1"}`, "/calls", "/family", "/asha", "/records", "/c/demo-clinic"]) {
  try {
    const r = await fetch(`${base}${p}`);
    check(`GET ${p} → ${r.status}`, r.status === 200);
  } catch {
    check(`GET ${p}`, false);
  }
}
server.kill("SIGKILL"); // direct node child — no npm wrapper to orphan it
await new Promise((r) => setTimeout(r, 2000));

// ---- 2b. Docker ----
let dockerSeen = false;
try {
  execSync("docker info", { stdio: "ignore" });
  dockerSeen = true;
} catch { /* no daemon */ }
if (dockerSeen) {
  try {
    execSync("docker compose down -v", { cwd: ROOT, stdio: "ignore" });
    execSync("docker compose up --build -d", { cwd: ROOT, stdio: "ignore", timeout: 600000 });
    const healthy = await waitFor("http://localhost:3000/api/health", 90000);
    check("docker compose cold boot → /api/health", healthy);
    execSync("docker compose down", { cwd: ROOT, stdio: "ignore" });
  } catch (e) {
    check("docker compose cold boot", false, String(e).slice(0, 160));
  }
} else {
  console.log("SKIP  docker compose cold boot (no daemon on this machine) — standalone runner verified in Phase 0-3");
}

// ---- 4. Seed idempotency ----
try {
  const a = execSync("npm run db:seed", { cwd: ROOT, env: { ...process.env, SQLITE_PATH: tmpDb } }).toString();
  const b = execSync("npm run db:seed", { cwd: ROOT, env: { ...process.env, SQLITE_PATH: tmpDb } }).toString();
  check("seed idempotent (stable counts)", a === b, a.trim().split("\n").pop() ?? "");
} catch {
  check("seed idempotent", false);
}

// ---- 5. Unit tests + parse-hinglish line coverage ≥90% (plan.md Phase 5 #5) ----
try {
  execSync("npx vitest run --coverage", { cwd: ROOT, stdio: "ignore" });
  check("vitest green", true);
} catch {
  check("vitest green", false);
}
try {
  const summary = JSON.parse(
    fs.readFileSync(path.join(ROOT, "coverage", "coverage-summary.json"), "utf8")
  );
  const key = Object.keys(summary).find((k) =>
    k.replace(/\\/g, "/").endsWith("lib/parse-hinglish.ts")
  );
  const pct = key ? summary[key].lines.pct : 0;
  check("parse-hinglish line coverage ≥90%", pct >= 90, `${pct}% lines`);
} catch {
  check("parse-hinglish line coverage ≥90%", false, "no coverage summary");
}

// ---- 7. Artifacts ----
const pdf = path.join(ROOT, "pitch-deck", "BhashaCare.pdf");
check(
  "pitch-deck/BhashaCare.pdf exists ≤10MB",
  exists("pitch-deck/BhashaCare.pdf") && fs.statSync(pdf).size <= 10 * 1024 * 1024,
  exists("pitch-deck/BhashaCare.pdf") ? `${(fs.statSync(pdf).size / 1024).toFixed(0)}KB` : "missing"
);
const readme = exists("README.md") ? read("README.md") : "";
check("README has compose runbook + mock users", /docker compose up/.test(readme) && /Meena/.test(readme));
check("SETUP.md + DEMO.md present", exists("SETUP.md") && exists("DEMO.md"));

console.log(failures === 0 ? "\nQA GREEN — ready to submit" : `\nQA RED — ${failures} failing check(s)`);
process.exit(failures === 0 ? 0 : 1);
