"use client";

import { useMockUser } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";

export { useMockUser };

/**
 * Compact header status — mock sign-in lives ONLY on /login.
 * Logged out: link to /login. Logged in: identity + switch (logout).
 */
export function MockUserBar({ compact = false }: { compact?: boolean }) {
  const { user, ready, clear } = useMockUser();
  const { tr } = useI18n();
  void compact;
  if (!ready) return null;

  if (user) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-slate-600">
          {tr("login.current")} {user.name} ({tr(`role.${user.role}`)})
        </span>
        <button
          type="button"
          onClick={clear}
          className="rounded-lg px-3 py-1 text-sm font-semibold text-teal-800 hover:bg-teal-50"
        >
          {tr("login.switch")}
        </button>
      </div>
    );
  }

  // Logged out: the navbar Login link is the only entry point (no duplicate prompt here).
  return null;
}
