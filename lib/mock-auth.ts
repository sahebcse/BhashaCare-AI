"use client";

import { useSyncExternalStore } from "react";
import {
  MOCK_USER_STORAGE_KEY,
  getMockUserById,
  getMockUserByEmail,
  type MockUser,
} from "./mock-users";

function readStoredId(): string | null {
  try {
    return window.localStorage.getItem(MOCK_USER_STORAGE_KEY);
  } catch {
    return null;
  }
}

let currentId: string | null =
  typeof window === "undefined" ? null : readStoredId();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function refreshFromStorage(): void {
  const id = readStoredId();
  if (id !== currentId) {
    currentId = id;
    emit();
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", refreshFromStorage);
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

function getSnapshot(): string | null {
  return currentId;
}

function getServerSnapshot(): null {
  return null;
}

export function signInAs(id: string): MockUser | null {
  const u = getMockUserById(id) ?? null;
  try {
    if (u) window.localStorage.setItem(MOCK_USER_STORAGE_KEY, u.id);
    else window.localStorage.removeItem(MOCK_USER_STORAGE_KEY);
  } catch {
    /* private mode — session only */
  }
  currentId = u ? u.id : null;
  emit();
  return u;
}

export function signOut(): void {
  try {
    window.localStorage.removeItem(MOCK_USER_STORAGE_KEY);
  } catch {
    /* private mode */
  }
  currentId = null;
  emit();
}

export function signInByEmail(email: string): MockUser | null {
  const u = getMockUserByEmail(email) ?? null;
  if (u) signInAs(u.id);
  return u;
}

/**
 * Identity header for mutating API calls (see lib/api-auth.ts).
 * The server resolves this id to a role and enforces role boundaries.
 */
export function authHeaders(): Record<string, string> {
  try {
    const id = window.localStorage.getItem(MOCK_USER_STORAGE_KEY);
    return id ? { "x-user-id": id } : {};
  } catch {
    return {};
  }
}

/** Reactive mock session — updates every component on sign-in/out, no reload. */
export function useMockUser(): {
  user: MockUser | null;
  ready: boolean;
  select: (id: string) => void;
  selectByEmail: (email: string) => MockUser | null;
  clear: () => void;
} {
  const id = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const user = id ? (getMockUserById(id) ?? null) : null;
  return {
    user,
    ready: true,
    select: (sid: string) => {
      signInAs(sid);
    },
    selectByEmail: (email: string) => signInByEmail(email),
    clear: () => signOut(),
  };
}
