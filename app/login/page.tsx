"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useMockUser } from "@/components/layout/MockUserBar";
import { useI18n } from "@/components/i18n/LanguageContext";
import { MOCK_USERS, getMockUserByEmail, type UserRole } from "@/lib/mock-users";

type RoleKey = UserRole;

const ROLES: { role: RoleKey; titleKey: string }[] = [
  { role: "DOCTOR", titleKey: "login.doctors" },
  { role: "PATIENT", titleKey: "login.patients" },
  { role: "HELPER", titleKey: "login.helpers" },
  { role: "CAREGIVER", titleKey: "login.caregivers" },
];

const ROLE_ART: Record<RoleKey, string> = {
  DOCTOR: "🩺",
  PATIENT: "🎤",
  HELPER: "🤝",
  CAREGIVER: "👪",
};

function RoleShowcase({ role }: { role: RoleKey }) {
  const { tr } = useI18n();
  const feats: Record<RoleKey, { icon: string; title: string; desc: string }[]> = {
    DOCTOR: [
      { icon: "📥", title: tr("doctor.title"), desc: tr("doctor.openHint") },
      { icon: "🎙️", title: tr("doctor.dictate"), desc: tr("doctor.typePh") },
      { icon: "🔀", title: tr("assign.title"), desc: tr("assign.unassigned") },
    ],
    PATIENT: [
      { icon: "🎤", title: tr("box.speakTitle"), desc: tr("box.speakDesc") },
      { icon: "🔊", title: tr("box.listenTitle"), desc: tr("box.listenDesc") },
      { icon: "🌐", title: tr("lang.label"), desc: tr("home.heroSub") },
    ],
    HELPER: [
      { icon: "📋", title: tr("doctor.title"), desc: tr("doctor.empty") },
      { icon: "🔀", title: tr("assign.title"), desc: tr("assign.open") },
      { icon: "✅", title: tr("doctor.markDone"), desc: tr("doctor.doneToast") },
    ],
    CAREGIVER: [
      { icon: "👪", title: tr("family.title"), desc: tr("family.meds") },
      { icon: "📊", title: tr("family.chart14"), desc: tr("family.alerts") },
      { icon: "🖨️", title: tr("family.report"), desc: tr("calls.title") },
    ],
  };
  return (
    <div className="flex h-full flex-col justify-center rounded-2xl bg-gradient-to-br from-teal-800 to-teal-600 p-6 text-white sm:p-8">
      <div aria-hidden className="text-7xl">
        {ROLE_ART[role]}
      </div>
      <h2 className="mt-3 text-2xl font-extrabold sm:text-3xl">
        {role === "DOCTOR"
          ? tr("login.doctors")
          : role === "PATIENT"
            ? tr("login.patients")
            : role === "CAREGIVER"
              ? tr("login.caregivers")
              : tr("login.helpers")}
      </h2>
      <ul className="mt-4 flex flex-col gap-3">
        {feats[role].map((f) => (
          <li key={f.title} className="flex items-start gap-3 rounded-xl bg-white/10 p-3">
            <span aria-hidden className="text-2xl">
              {f.icon}
            </span>
            <span>
              <span className="block font-bold">{f.title}</span>
              <span className="block text-sm text-teal-50">{f.desc}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/";
  const { user, ready, select } = useMockUser();
  const { tr, lang } = useI18n();
  const signedIn = ready && !!user;
  const [role, setRole] = useState<RoleKey>("PATIENT");
  const [picked, setPicked] = useState<Record<RoleKey, string>>({
    DOCTOR: MOCK_USERS.find((u) => u.role === "DOCTOR")!.email,
    PATIENT: MOCK_USERS.find((u) => u.role === "PATIENT")!.email,
    HELPER: MOCK_USERS.find((u) => u.role === "HELPER")!.email,
    CAREGIVER: MOCK_USERS.find((u) => u.role === "CAREGIVER")!.email,
  });
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState(false);

  const go = (id: string, dest?: string) => {
    setBusy(true);
    select(id);
    router.push(dest ?? next);
  };

  const loginRole = (r: RoleKey) => {
    const u = MOCK_USERS.find((x) => x.email === picked[r]);
    if (!u) return;
    const dest =
      u.role === "PATIENT"
        ? "/"
        : u.role === "CAREGIVER"
          ? "/family"
          : next === "/"
            ? u.role === "HELPER"
              ? "/asha"
              : "/doctor"
            : next;
    go(u.id, dest);
  };

  const manual = () => {
    const found = getMockUserByEmail(email);
    if (!found) {
      setEmailError(true);
      return;
    }
    setEmailError(false);
    go(found.id);
  };

  return (
    <div className="mx-auto w-full max-w-5xl">
      <h1 className="text-2xl font-extrabold text-slate-900" lang={lang}>
        {signedIn ? tr("login.switch") : tr("login.title")}
      </h1>
      <p className="mt-1 text-sm text-slate-500" lang={lang}>
        {signedIn ? `${tr("login.current")} ${user?.name ?? ""} — ${tr("login.sub")}` : tr("login.sub")}
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {/* LEFT 50% — what the selected role can do */}
        <RoleShowcase role={role} />

        {/* RIGHT 50% — three stacked role boxes with user dropdowns */}
        <div className="flex flex-col gap-3">
          {ROLES.map(({ role: r, titleKey }) => {
            const users = MOCK_USERS.filter((u) => u.role === r);
            const selected = r === role;
            return (
              <div
                key={r}
                role="button"
                tabIndex={0}
                onClick={() => setRole(r)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") setRole(r);
                }}
                aria-pressed={selected}
                className={`rounded-2xl border-2 bg-white p-4 transition ${
                  selected
                    ? "border-teal-700 shadow-md"
                    : "border-slate-200 hover:border-teal-300"
                }`}
              >
                <p className="text-sm font-bold text-slate-800">
                  <span aria-hidden className="mr-1">
                    {ROLE_ART[r]}
                  </span>
                  {tr(titleKey)}
                </p>
                <div className="mt-2 flex gap-2" onClick={(e) => e.stopPropagation()}>
                  <select
                    value={picked[r]}
                    onChange={(e) => {
                      setPicked((p) => ({ ...p, [r]: e.target.value }));
                      setRole(r);
                    }}
                    aria-label={tr(titleKey)}
                    className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.email}>
                        {u.name} · {u.email}
                      </option>
                    ))}
                  </select>
                  <Button disabled={busy} onClick={() => loginRole(r)}>
                    {busy ? tr("login.signingIn") : tr("login.loginAs")}
                  </Button>
                </div>
              </div>
            );
          })}

          <Card>
            <h2 className="font-bold text-slate-900">{tr("login.manual")}</h2>
            <div className="mt-2 flex gap-2">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={tr("login.emailPh")}
                inputMode="email"
                className="min-h-[48px] flex-1 rounded-xl border border-slate-200 px-3"
              />
              <Button disabled={busy} onClick={manual}>
                {busy ? tr("login.signingIn") : signedIn ? tr("login.switch") : tr("login.signIn")}
              </Button>
            </div>
            {emailError && <p className="mt-1 text-sm text-red-700">{tr("login.unknown")}</p>}
          </Card>
        </div>
      </div>

      <Link href="/" className="mt-4 inline-block text-sm font-semibold text-teal-800 underline">
        {tr("login.back")}
      </Link>
    </div>
  );
}

/** Mock sign-in page — onboarded demo users, one tap, no passwords (cf. wedding login). */
export default function LoginPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <LoginInner />
    </Suspense>
  );
}
