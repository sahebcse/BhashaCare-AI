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
    <Suspense fallback={<p className="text-slate-600">Loading…</p>}>
      <CaseLoader params={params} />
    </Suspense>
  );
}
