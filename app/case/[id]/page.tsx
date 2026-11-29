import { Suspense } from "react";
import { CaseDetail } from "@/components/case/CaseDetail";

/** Unwraps route params inside the Suspense boundary so the page streams
 *  instead of blocking prerender (Next 16 cacheComponents, plan.md §7-Phase 3). */
async function CaseLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CaseDetail id={id} />;
}

/** Phase 3 — case detail (server wrapper, client detail + audio). */
export default function CasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="h-8 w-2/3 animate-pulse rounded-xl bg-teal-100" />
          <div className="rounded-2xl border border-teal-100 bg-white p-4">
            <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="mt-2 h-4 w-5/6 animate-pulse rounded bg-slate-100" />
          </div>
          <p className="text-center text-sm text-slate-500">Loading…</p>
        </div>
      }
    >
      <CaseLoader params={params} />
    </Suspense>
  );
}
