"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime, gbp } from "@/lib/format";
import type { ComplianceAlert, DashboardStats } from "@/lib/types";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [alerts, setAlerts] = useState<ComplianceAlert[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ stats: DashboardStats; alerts: ComplianceAlert[] }>("/api/dashboard")
      .then((data) => {
        setStats(data.stats);
        setAlerts(data.alerts);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error) return <p className="font-bold text-[var(--red)]">{error}</p>;
  if (!stats) return <p>Loading yard dashboard…</p>;

  const cards = [
    { label: "Fleet compliance", value: `${stats.compliance_pct}%`, href: "/fleet?filter=noncompliant" },
    { label: "Open red defects", value: String(stats.open_red_defects), href: "/defects?tab=red" },
    { label: "Orange watchlist", value: String(stats.orange_watchlist), href: "/defects?tab=orange" },
    {
      label: "LOLER overdue / due soon",
      value: `${stats.loler_overdue} / ${stats.loler_due_soon}`,
      href: "/fleet?filter=loler",
    },
    { label: "Monthly maintenance", value: gbp(stats.monthly_maintenance_spend), href: "/costing" },
    { label: "Machines stopped", value: String(stats.stopped_count), href: "/fleet?filter=stopped" },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
            Owner dashboard
          </p>
          <h1 className="display text-4xl sm:text-5xl">KPH yard this morning</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/operator" className="yard-btn yard-btn-primary">
            Operator Mode
          </Link>
          <Link href="/check" className="yard-btn yard-btn-dark">
            Open check sheet
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {cards.map((card) => (
          <Link key={card.label} href={card.href} className="yard-card p-4 block">
            <div className="text-xs font-bold uppercase tracking-wide text-[var(--ink-soft)]">
              {card.label}
            </div>
            <div className="display text-4xl mt-1">{card.value}</div>
          </Link>
        ))}
      </div>

      <section className="yard-card p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="display text-3xl">Compliance alerts</h2>
          <Link href="/compliance" className="font-bold text-[var(--amber)]">
            View all
          </Link>
        </div>
        <div className="mt-3 space-y-2">
          {alerts.slice(0, 6).map((alert) => (
            <div
              key={`${alert.machine_id}-${alert.kind}`}
              className="flex items-center justify-between gap-3 rounded-xl bg-[#f7f1e4] px-3 py-3"
            >
              <div>
                <div className="font-bold">
                  {alert.machine_id} · {alert.kind}
                </div>
                <div className="text-sm text-[var(--ink-soft)]">{alert.detail}</div>
              </div>
              <StatusBadge
                value={alert.bucket === "overdue" ? "Stopped" : "Orange"}
              />
            </div>
          ))}
          {alerts.length === 0 && <p>No LOLER, PUWER or service alerts in the next 30 days.</p>}
        </div>
      </section>

      <section className="yard-card p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="display text-3xl">Recent checks</h2>
          <Link href="/checks" className="font-bold text-[var(--amber)]">
            History
          </Link>
        </div>
        <div className="mt-3 divide-y divide-[var(--line)]">
          {stats.recent_checks.map((check) => (
            <Link
              key={check.id}
              href={`/checks/${check.id}`}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div>
                <div className="font-bold">
                  {check.machine_id} · {check.operator_name}
                </div>
                <div className="text-sm text-[var(--ink-soft)]">
                  {formatDateTime(check.date_time)}
                </div>
              </div>
              <StatusBadge value={check.overall_status} />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
