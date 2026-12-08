"use client";

import { useEffect, useState } from "react";
import { useI18n } from "@/components/i18n/LanguageContext";
import { authHeaders } from "@/lib/mock-auth";
import { toast } from "@/lib/toast";

interface StaffUser {
  id: string;
  name: string;
  role: string;
  email: string;
}

/**
 * Assign / transfer a case to a doctor or helper (Phase 6).
 * Unassigned → assigned; assigned → transfer or unassign.
 */
export function AssignBar({
  caseId,
  assigneeId,
  assigneeName,
  onChanged,
}: {
  caseId: string;
  assigneeId: string | null;
  assigneeName?: string | null;
  onChanged?: () => void;
}) {
  const { tr } = useI18n();
  const [staff, setStaff] = useState<StaffUser[]>([]);
  const [value, setValue] = useState(assigneeId ?? "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/users")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: StaffUser[]) => {
        if (!cancelled)
          setStaff(list.filter((u) => u.role === "DOCTOR" || u.role === "HELPER"));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Remount-driven sync: parents pass key={caseId + assigneeId} so a fresh
  // mount picks up external changes — no render-phase setState needed.
  const save = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/cases/${caseId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ assigneeId: value === "" ? null : value }),
      });
      if (!res.ok) throw new Error("assign failed");
      toast(tr("assign.saved"));
      onChanged?.();
    } catch {
      toast(tr("assign.fail"));
    } finally {
      setBusy(false);
    }
  };

  const dirty = value !== (assigneeId ?? "");

  return (
    <div className="rounded-xl border border-teal-100 bg-white p-3">
      <p className="text-sm font-bold text-slate-800">
        {tr("assign.title")}:{" "}
        <span className="font-semibold text-teal-800">
          {assigneeName ?? assigneeId ?? tr("assign.unassigned")}
        </span>
      </p>
      <div className="mt-2 flex gap-2">
        <select
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-label={tr("assign.label")}
          className="min-h-[48px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm"
        >
          <option value="">{tr("assign.unassigned")}</option>
          {staff.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name} · {u.role}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={!dirty || busy}
          onClick={save}
          className="min-h-[48px] rounded-xl bg-teal-700 px-4 font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {tr("assign.open")}
        </button>
      </div>
    </div>
  );
}
