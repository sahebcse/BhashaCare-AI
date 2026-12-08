"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { useMockUser } from "@/components/layout/MockUserBar";
import { authHeaders } from "@/lib/mock-auth";
import { useI18n } from "@/components/i18n/LanguageContext";
import { MOCK_USERS } from "@/lib/mock-users";

interface Grant {
  id: string;
  granteeId: string;
  granteeName: string;
  scope: string;
  revokedAt: string | null;
  createdAt: string;
}

interface AuditRow {
  actor: string;
  action: string;
  detail: string;
  createdAt: string;
}

/** Finale — patient-owned consent vault: grant/revoke record access,
 *  plus a visible audit trail of who viewed the record. */
export default function RecordsPage() {
  const { user, ready } = useMockUser();
  const { tr } = useI18n();
  const [grants, setGrants] = useState<Grant[]>([]);
  const [pick, setPick] = useState("u-sharma");

  const load = async () => {
    const res = await fetch("/api/consent", { headers: authHeaders() });
    if (res.ok) setGrants(await res.json());
  };

  useEffect(() => {
    if (ready && user) void load();
  }, [ready, user]);

  if (!ready) return null;
  if (!user || user.role !== "PATIENT")
    return (
      <Card>
        <p className="font-bold">{tr("case.notFound")}</p>
      </Card>
    );

  const grant = async () => {
    const res = await fetch("/api/consent", {
      method: "POST",
      headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ granteeId: pick, scope: "records" }),
    });
    if (res.ok) void load();
  };

  const revoke = async (id: string) => {
    const res = await fetch(`/api/consent?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    if (res.ok) void load();
  };

  const candidates = MOCK_USERS.filter((u) => u.id !== user.id && u.role !== "PATIENT");

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-extrabold text-slate-900">🔐 {tr("rec.title")}</h1>
      <Card>
        <h2 className="font-extrabold">{tr("rec.grantedTo")}</h2>
        {grants.length === 0 && <p className="mt-1 text-sm text-slate-500">{tr("rec.noGrants")}</p>}
        <ul className="mt-2 flex flex-col gap-2">
          {grants.map((g) => (
            <li key={g.id} className="flex items-center justify-between gap-2 text-sm">
              <span>
                <span className="font-semibold">{g.granteeName}</span>{" "}
                <Badge tone={g.revokedAt ? "neutral" : "good"}>
                  {g.revokedAt ? tr("rec.revoked") : tr("rec.active")}
                </Badge>
              </span>
              {!g.revokedAt && (
                <Button onClick={() => void revoke(g.id)} variant="secondary">
                  {tr("rec.revoke")}
                </Button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex gap-2">
          <select
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            className="min-h-[48px] flex-1 rounded-xl border border-slate-300 px-3"
          >
            {candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {tr(`role.${c.role}`)}
              </option>
            ))}
          </select>
          <Button onClick={grant}>{tr("rec.grant")}</Button>
        </div>
      </Card>
      <AuditList />
    </div>
  );
}

function AuditList() {
  const { tr } = useI18n();
  const [rows, setRows] = useState<AuditRow[]>([]);
  useEffect(() => {
    fetch("/api/audit", { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : []))
      .then(setRows)
      .catch(() => {});
  }, []);
  return (
    <Card>
      <h2 className="font-extrabold">👁️ {tr("rec.audit")}</h2>
      <ul className="mt-2 flex max-h-56 flex-col gap-1 overflow-y-auto text-sm">
        {rows.slice(0, 30).map((r, i) => (
          <li key={i} className="text-slate-600">
            <span className="font-semibold">{r.actor}</span> · {r.action} ·{" "}
            {new Date(r.createdAt).toLocaleString()}
          </li>
        ))}
        {rows.length === 0 && <li className="text-slate-500">—</li>}
      </ul>
    </Card>
  );
}
