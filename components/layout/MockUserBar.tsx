"use client";

import Link from "next/link";
import {
  MOCK_USERS,
  getMockUserById,
} from "@/lib/mock-users";
import { useMockUser } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";

export { useMockUser };

/** Compact header switcher — full roster lives on /login. */
export function MockUserBar({ compact = false }: { compact?: boolean }) {
  const { user, ready, clear } = useMockUser();
  const { tr } = useI18n();
  const featured = MOCK_USERS.filter((u) =>
    ["u-meena", "u-sharma", "u-asha"].includes(u.id)
  );
  if (!ready) return null;

  if (user) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-slate-600">
          {tr("login.current")} {user.name} ({tr(`role.${user.role}` as never) || user.role})
        </span>
        <button
          type="button"
          onClick={clear}
          className="rounded-lg px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"
        >
          {tr("login.switch")}
        </button>
      </div>
    );
  }

  return (
    <div
      className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"}`}
    >
      {featured.map((u) => (
        <UserCard key={u.id} id={u.id} />
      ))}
      <Link
        href="/login"
        className="rounded-2xl border border-dashed border-teal-300 bg-teal-50/50 p-4 text-sm font-bold text-teal-800 hover:bg-teal-50"
      >
        {tr("home.moreUsers")}
      </Link>
    </div>
  );
}

function UserCard({ id }: { id: string }) {
  const { select } = useMockUser();
  const { tr, lang } = useI18n();
  const u = getMockUserById(id)!;
  const subtitle =
    lang === "en"
      ? `${u.role} · ${u.email}`
      : `${u.nameHi} · ${tr(`role.${u.role}` as never)}`;
  return (
    <button
      type="button"
      onClick={() => select(id)}
      className="min-h-[56px] rounded-2xl border border-teal-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-600 hover:shadow"
    >
      <span className="block text-base font-bold text-slate-900">{u.name}</span>
      <span className="block text-sm text-slate-600" lang={u.lang}>
        {subtitle}
      </span>
      <span className="mt-1 block text-xs font-semibold text-teal-700">
        {tr("login.loginAs")} →
      </span>
    </button>
  );
}
