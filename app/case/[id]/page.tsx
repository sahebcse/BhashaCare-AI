import Link from "next/link";
import { Card } from "@/components/ui/Card";

/** Phase 0 placeholder — full detail + Listen button ship in Phase 3. */
export default function CasePage() {
  return (
    <Card>
      <h1 className="text-xl font-bold text-slate-900">
        Case detail <span className="text-slate-500">(arrives in Phase 3)</span>
      </h1>
      <p className="mt-2 text-slate-600">
        Summary, structured Rx card and the Hindi “Listen” audio button live
        here.
      </p>
      <Link
        href="/"
        className="mt-4 inline-flex min-h-[48px] items-center rounded-xl bg-teal-700 px-5 py-3 font-semibold text-white hover:bg-teal-800"
      >
        ← Back home
      </Link>
    </Card>
  );
}
