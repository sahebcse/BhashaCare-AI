"use client";

import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { useMockUser } from "@/components/layout/MockUserBar";
import { canAccessDoctor } from "@/lib/mock-users";

/** Phase 0: role gate + queue placeholder (queue ships in Phase 2). */
export default function DoctorPage() {
  const { user, ready } = useMockUser();

  if (!ready) return <p className="text-slate-600">Loading…</p>;

  if (!canAccessDoctor(user)) {
    return (
      <Card>
        <h1 className="text-xl font-bold text-slate-900">Doctor queue</h1>
        <p className="mt-2 text-slate-600" lang="hi">
          यह पेज डॉक्टर या आशा कार्यकर्ता के लिए है। कृपया ऊपर “Dr. Sharma” या
          “ASHA Worker” चुनें।
        </p>
        <p className="mt-1 text-sm text-slate-500">
          This page is for doctors/helpers. Pick “Dr. Sharma” or “ASHA Worker”
          above to continue.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800"
        >
          ← Back to patient screen
        </Link>
      </Card>
    );
  }

  return (
    <Card>
      <h1 className="text-xl font-bold text-slate-900">
        Doctor queue <span className="text-slate-500">(Phase 2 builds this)</span>
      </h1>
      <p className="mt-2 text-slate-600">
        Welcome, {user?.name}. Queued voice cases will appear here with severity
        pills, then you’ll dictate prescriptions by voice.
      </p>
    </Card>
  );
}
