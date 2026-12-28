"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AlertBucket, ComplianceAlert } from "@/lib/types";

const GROUPS: { bucket: AlertBucket; title: string }[] = [
  { bucket: "overdue", title: "Overdue" },
  { bucket: "due_7", title: "Due within 7 days" },
  { bucket: "due_14", title: "Due within 14 days" },
  { bucket: "due_30", title: "Due within 30 days" },
];

export default function CompliancePage() {
  const [alerts, setAlerts] = useState<ComplianceAlert[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ alerts: ComplianceAlert[] }>("/api/compliance")
      .then((data) => setAlerts(data.alerts))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Statutory inspections
        </p>
        <h1 className="display text-4xl">Fleet compliance alerts</h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          Plant alerts cover LOLER, PUWER and service hours. Van and lorry alerts cover MOT,
          service and 6-weekly PMI dates.
        </p>
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      {GROUPS.map((group) => {
        const rows = alerts.filter((alert) => alert.bucket === group.bucket);
        return (
          <section key={group.bucket} className="yard-card p-4">
            <h2 className="display text-3xl">{group.title}</h2>
            <div className="mt-3 space-y-2">
              {rows.map((alert) => (
                <Link
                  key={`${alert.machine_id}-${alert.kind}`}
                  href={`/fleet/${alert.machine_id}`}
                  className="flex items-center justify-between gap-3 rounded-xl bg-[#f7f1e4] px-3 py-3"
                >
                  <div>
                    <div className="font-bold">
                      {alert.machine_id} · {alert.machine_name}
                    </div>
                    <div className="text-sm text-[var(--ink-soft)]">{alert.detail}</div>
                  </div>
                  <span className="text-xs font-extrabold uppercase">{alert.kind}</span>
                </Link>
              ))}
              {rows.length === 0 && (
                <p className="text-sm text-[var(--ink-soft)]">Nothing in this window.</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
