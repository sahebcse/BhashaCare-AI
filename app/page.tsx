import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { MockUserBar } from "@/components/layout/MockUserBar";

/**
 * Phase 0 main screen: shell + mock sign-in.
 * Voice intake ships in Phase 1 — this page proves cold boot with no keys.
 */
export default function Home() {
  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl bg-gradient-to-r from-teal-800 to-teal-600 p-6 text-white sm:p-8">
        <Badge tone="good">Round 2 prototype · Healthcare</Badge>
        <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl" lang="hi">
          बोलकर इलाज पाएं
        </h1>
        <p className="mt-2 max-w-xl text-base text-teal-50">
          Speak your symptoms in Hindi or Hinglish — no typing, no English
          forms. The doctor replies with a spoken prescription.
        </p>
      </section>

      <Card>
        <h2 className="text-lg font-bold text-slate-900">
          Step 1 — Continue as <span className="text-slate-500">(mock sign-in, no password)</span>
        </h2>
        <div className="mt-3">
          <MockUserBar />
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-bold text-slate-900">
          Step 2 — Speak <span className="text-slate-500">(arrives in Phase 1)</span>
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          The big mic button lives here. For now, doctors can preview their
          queue shell:
        </p>
        <Link
          href="/doctor"
          className="mt-3 inline-flex min-h-[48px] items-center rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800"
        >
          Open doctor queue →
        </Link>
      </Card>
    </div>
  );
}
