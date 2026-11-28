"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { useMockUser } from "@/components/layout/MockUserBar";
import { useI18n } from "@/components/i18n/LanguageContext";
import { MOCK_USERS, getMockUserByEmail, type UserRole } from "@/lib/mock-users";

const GROUPS: { role: UserRole; key: "login.doctors" | "login.helpers" | "login.patients" }[] = [
  { role: "DOCTOR", key: "login.doctors" },
  { role: "HELPER", key: "login.helpers" },
  { role: "PATIENT", key: "login.patients" },
];

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/";
  const { select, user } = useMockUser();
  const { tr } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [email, setEmail] = useState("patient@demo.in");
  const [emailError, setEmailError] = useState(false);

  const go = (id: string, dest?: string) => {
    setBusy(id);
    select(id);
    router.push(dest ?? next);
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
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <Card>
        <h1 className="text-2xl font-bold text-teal-900">{tr("login.title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{tr("login.sub")}</p>

        {GROUPS.map((g) => (
          <div key={g.role} className="mt-4 rounded-2xl border border-teal-100 p-3">
            <p className="text-sm font-bold text-slate-800">{tr(g.key)}</p>
            <div className="mt-2 flex flex-col gap-2">
              {MOCK_USERS.filter((u) => u.role === g.role).map((u) => (
                <Button
                  key={u.id}
                  disabled={busy !== null}
                  onClick={() =>
                    go(u.id, u.role === "PATIENT" ? "/" : next === "/" ? "/doctor" : next)
                  }
                  variant={user?.id === u.id ? "secondary" : "primary"}
                >
                  {busy === u.id
                    ? tr("login.signingIn")
                    : `${tr("login.loginAs")}: ${u.name} · ${u.email}`}
                </Button>
              ))}
            </div>
          </div>
        ))}
      </Card>

      <Card>
        <h2 className="font-bold text-slate-900">{tr("login.manual")}</h2>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={tr("login.emailPh")}
          inputMode="email"
          className="mt-2 min-h-[48px] w-full rounded-xl border border-slate-200 px-3"
        />
        {emailError && <p className="mt-1 text-sm text-red-700">{tr("login.unknown")}</p>}
        <Button disabled={busy !== null} onClick={manual} className="mt-2 w-full">
          {tr("login.signIn")}
        </Button>
        <Link href="/" className="mt-3 inline-block text-sm font-semibold text-teal-800 underline">
          {tr("login.back")}
        </Link>
      </Card>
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
