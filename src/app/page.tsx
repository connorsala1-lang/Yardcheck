"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckPdfButton } from "@/components/CheckPdf";
import { api } from "@/lib/api";
import { formatDateTime, gbp } from "@/lib/format";
import type { DashboardStats, LatestCheckSummary } from "@/lib/types";

type TodayPayload = {
  counts: { good: number; defective: number; unchecked: number };
  actions: Array<{ id: string; machine_id: string; title: string; detail: string }>;
  tiles: Array<{
    id: string;
    name: string;
    status: string;
    bucket: "good" | "defective" | "unchecked";
    latest_check: LatestCheckSummary | null;
  }>;
};

export default function TodayPage() {
  const [today, setToday] = useState<TodayPayload | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [filter, setFilter] = useState<"all" | "good" | "defective" | "unchecked">("all");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const [todayData, dashboard] = await Promise.all([
      api<TodayPayload>("/api/office/today"),
      api<{ stats: DashboardStats }>("/api/dashboard"),
    ]);
    setToday(todayData);
    setStats(dashboard.stats);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") load().catch(() => undefined);
    }, 60000);
    const onFocus = () => load().catch(() => undefined);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const tiles = useMemo(() => {
    if (!today) return [];
    const needle = query.trim().toLowerCase();
    return today.tiles.filter((tile) => {
      if (filter !== "all" && tile.bucket !== filter) return false;
      if (!needle) return true;
      return `${tile.id} ${tile.name}`.toLowerCase().includes(needle);
    });
  }, [today, filter, query]);

  if (error) return <p className="font-bold text-[var(--red)]">{error}</p>;
  if (!today || !stats) return <p>Loading today…</p>;

  const actions = showAll ? today.actions : today.actions.slice(0, 10);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">Office</p>
          <h1 className="display text-4xl sm:text-5xl">Today</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/check" className="yard-btn yard-btn-dark">Start a check</Link>
          <Link href="/operator" className="yard-btn yard-btn-primary">Operator Mode</Link>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          ["good", "Good", today.counts.good],
          ["defective", "Defective", today.counts.defective],
          ["unchecked", "Not checked today", today.counts.unchecked],
        ].map(([id, label, value]) => (
          <button
            key={id}
            type="button"
            className="yard-card p-4 text-left"
            onClick={() => setFilter(id as typeof filter)}
          >
            <div className="text-sm font-bold">{label}</div>
            <div className="display text-4xl">{value}</div>
          </button>
        ))}
      </div>

      <section className="yard-card p-4 space-y-3">
        <h2 className="display text-3xl">Needs action</h2>
        {actions.map((action) => (
          <Link
            key={action.id}
            href={action.title.includes("worth a look") ? "/checks?flag=worth_a_look" : `/fleet?machine=${encodeURIComponent(action.machine_id)}`}
            className="block rounded-xl bg-[#f7f1e4] p-3"
          >
            <div className="font-bold">{action.title}</div>
            <div>{action.detail}</div>
          </Link>
        ))}
        {today.actions.length > 10 && (
          <button type="button" className="yard-btn yard-btn-ghost" onClick={() => setShowAll(true)}>
            Show all
          </button>
        )}
      </section>

      <section className="space-y-3">
        <input className="yard-input" placeholder="Search machines" value={query} onChange={(event) => setQuery(event.target.value)} />
        <div className="grid gap-3 md:grid-cols-2">
          {tiles.map((tile) => (
            <article key={tile.id} className="yard-card p-4 space-y-2">
              <Link href={`/fleet?machine=${encodeURIComponent(tile.id)}`} className="block">
                <div className="display text-3xl">{tile.id}</div>
                <div className="font-bold">{tile.name}</div>
                <div>
                  {tile.bucket === "good" ? "Good" : tile.bucket === "defective" ? "Defective" : "Not checked today"}
                </div>
                <div className="text-sm">
                  {tile.latest_check
                    ? `Last check ${formatDateTime(tile.latest_check.date_time)}`
                    : "No check yet"}
                </div>
              </Link>
              <CheckPdfButton check={tile.latest_check} />
            </article>
          ))}
        </div>
      </section>

      <details className="yard-card p-4">
        <summary className="display text-3xl">More figures</summary>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Link href="/fleet?filter=noncompliant" className="yard-card p-3">Fleet compliance {stats.compliance_pct}%</Link>
          <Link href="/defects?tab=red" className="yard-card p-3">Open red defects {stats.open_red_defects}</Link>
          <Link href="/defects?tab=orange" className="yard-card p-3">Orange watchlist {stats.orange_watchlist}</Link>
          <Link href="/fleet?filter=loler" className="yard-card p-3">LOLER {stats.loler_overdue} / {stats.loler_due_soon}</Link>
          <Link href="/costing" className="yard-card p-3">Monthly maintenance {gbp(stats.monthly_maintenance_spend)}</Link>
          <Link href="/fleet?filter=stopped" className="yard-card p-3">Machines stopped {stats.stopped_count}</Link>
        </div>
      </details>
    </div>
  );
}
