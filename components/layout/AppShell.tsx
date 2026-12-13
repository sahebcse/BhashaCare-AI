"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { MockUserBar, useMockUser } from "./MockUserBar";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Toaster } from "@/components/ui/Toaster";
import { useI18n } from "@/components/i18n/LanguageContext";
import { canAccessDoctor, showCallsNav, showFamilyNav, showAshaNav } from "@/lib/mock-users";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { tr } = useI18n();
  const { user } = useMockUser();
  // Hidden demo route: full-bleed slide viewer, no header/nav/footer.
  // (Hooks stay above the early return so hook order never changes.)
  if (pathname === "/deck" || pathname?.startsWith("/deck/")) {
    return <>{children}</>;
  }
  const showDoctor = canAccessDoctor(user);
  // Each role sees only its own doors (page/API guards unchanged).
  const showCalls = showCallsNav(user);
  const showFamily = showFamilyNav(user);
  const showAsha = showAshaNav(user);
  return (
    <div className="flex min-h-full flex-col bg-teal-50/50">
      <header className="border-b border-teal-100 bg-white">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-2">
            <span
              aria-hidden
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-teal-700 text-lg font-bold text-white"
            >
              भा
            </span>
            <span className="leading-tight">
              <span className="block text-lg font-extrabold text-teal-900">
                BhashaCare
              </span>
              <span className="block text-xs text-slate-500">{tr("app.speakCare")}</span>
            </span>
          </Link>
          <nav className="flex items-center gap-2 text-sm font-semibold" aria-label="Main">
            <Link href="/" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
              {tr("nav.home")}
            </Link>
            {showDoctor && (
              <Link href="/doctor" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
                {tr("nav.doctor")}
              </Link>
            )}
            {user?.role === "PATIENT" && (
              <Link href="/records" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
                {tr("nav.records")}
              </Link>
            )}
            {user?.role === "PATIENT" && (
              <Link href="/reminders" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
                {tr("nav.reminders")}
              </Link>
            )}
            {showCalls && (
              <Link href="/calls" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
                {tr("nav.calls")}
              </Link>
            )}
            {showFamily && (
              <Link href="/family" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
                {tr("nav.family")}
              </Link>
            )}
            {showAsha && (
              <Link href="/asha" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
                {tr("nav.asha")}
              </Link>
            )}
            {!user ? (
              <Link href="/login" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
                {tr("nav.login")}
              </Link>
            ) : (
              <Link href="/login" className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50">
                {user.name.split(" ")[0]}
              </Link>
            )}
            <LanguageSwitcher />
          </nav>
        </div>
        <div className="mx-auto w-full max-w-4xl px-4 pb-3">
          {user && <MockUserBar compact />}
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">{children}</main>
      <Toaster />
      <footer className="border-t border-teal-100 bg-white">
        <div className="mx-auto w-full max-w-4xl px-4 py-3 text-xs text-slate-500">
          {tr("footer.note")}
        </div>
      </footer>
    </div>
  );
}
