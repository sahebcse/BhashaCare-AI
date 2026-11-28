"use client";

import { useEffect, useState } from "react";
import {
  MOCK_USER_STORAGE_KEY,
  MOCK_USERS,
  getMockUserById,
  type MockUser,
} from "@/lib/mock-users";

export function useMockUser(): {
  user: MockUser | null;
  ready: boolean;
  select: (id: string) => void;
  clear: () => void;
} {
  const [user, setUser] = useState<MockUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // localStorage is client-only: post-hydration sync is the correct pattern here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUser(() => {
      try {
        const id = window.localStorage.getItem(MOCK_USER_STORAGE_KEY);
        return id ? (getMockUserById(id) ?? null) : null;
      } catch {
        return null;
      }
    });
    setReady(true);
  }, []);

  const select = (id: string) => {
    const u = getMockUserById(id) ?? null;
    setUser(u);
    try {
      if (u) window.localStorage.setItem(MOCK_USER_STORAGE_KEY, u.id);
      else window.localStorage.removeItem(MOCK_USER_STORAGE_KEY);
    } catch {
      /* storage unavailable — session-only */
    }
  };

  const clear = () => select("");

  return { user, ready, select, clear };
}

/** "Continue as…" cards — mock sign-in, no passwords (plan.md §4). */
export function MockUserBar({ compact = false }: { compact?: boolean }) {
  const { user, ready, select } = useMockUser();
  if (!ready) return null;

  if (user) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-slate-600">
          <span lang="hi">नमस्ते</span>, {user.name} ({user.role})
        </span>
        <button
          type="button"
          onClick={() => select("")}
          className="rounded-lg px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"
        >
          Switch user
        </button>
      </div>
    );
  }

  return (
    <div
      className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 sm:grid-cols-3"}`}
    >
      {MOCK_USERS.map((u) => (
        <button
          key={u.id}
          type="button"
          onClick={() => select(u.id)}
          className="min-h-[56px] rounded-2xl border border-teal-200 bg-white p-4 text-left shadow-sm transition hover:border-teal-600 hover:shadow"
        >
          <span className="block text-base font-bold text-slate-900">
            {u.name}
          </span>
          <span className="block text-sm text-slate-600" lang="hi">
            {u.nameHi} · {u.role === "PATIENT" ? "मरीज़" : u.role === "DOCTOR" ? "डॉक्टर" : "सहायक"}
          </span>
          <span className="mt-1 block text-xs font-semibold text-teal-700">
            Continue as {u.role} →
          </span>
        </button>
      ))}
    </div>
  );
}
