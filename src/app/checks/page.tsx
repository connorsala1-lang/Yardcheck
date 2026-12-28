"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime, meterReading } from "@/lib/format";
import type { PrestartCheck } from "@/lib/types";

export default function ChecksPage() {
  const [checks, setChecks] = useState<PrestartCheck[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ checks: PrestartCheck[] }>("/api/checks?limit=100")
      .then((data) => setChecks(data.checks))
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Tick sheets
        </p>
        <h1 className="display text-4xl">Check history</h1>
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <div className="yard-card divide-y divide-[var(--line)]">
        {checks.map((check) => (
          <Link
            key={check.id}
            href={`/checks/${check.id}`}
            className="flex items-center justify-between gap-3 px-4 py-3"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <span>
                  {check.id} · {check.machine_id} · {check.operator_name}
                </span>
                <ClassBadge value={check.machine_vehicle_class} />
              </div>
              <div className="text-sm text-[var(--ink-soft)]">
                {formatDateTime(check.date_time)} ·{" "}
                {meterReading(
                  check.machine_vehicle_class,
                  check.engine_hours,
                  check.engine_hours,
                )}
              </div>
            </div>
            <StatusBadge value={check.overall_status} />
          </Link>
        ))}
      </div>
    </div>
  );
}
