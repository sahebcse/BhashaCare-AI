import Link from "next/link";
import type { ReactNode } from "react";
import { MockUserBar } from "./MockUserBar";
import { Toaster } from "@/components/ui/Toaster";

export function AppShell({ children }: { children: ReactNode }) {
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
              <span className="block text-xs text-slate-500" lang="hi">
                बोलकर इलाज — voice-first care
              </span>
            </span>
          </Link>
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <Link
              href="/"
              className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50"
            >
              Patient
            </Link>
            <Link
              href="/doctor"
              className="rounded-lg px-3 py-2 text-teal-800 hover:bg-teal-50"
            >
              Doctor
            </Link>
          </nav>
        </div>
        <div className="mx-auto w-full max-w-4xl px-4 pb-3">
          <MockUserBar compact />
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        {children}
      </main>
      <footer className="border-t border-teal-100 bg-white">
        <div className="mx-auto w-full max-w-4xl px-4 py-3 text-xs text-slate-500">
          BhashaCare-AI prototype · mock sign-in, no real data · Round 2 build
        </div>
      </footer>
      <Toaster />
    </div>
  );
}
