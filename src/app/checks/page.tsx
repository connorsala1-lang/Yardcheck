"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckPdfButton } from "@/components/CheckPdf";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime, meterReading } from "@/lib/format";
import type { PrestartCheck } from "@/lib/types";

export default function ChecksPage() {
  return (
    <Suspense fallback={<p>Loading check history…</p>}>
      <ChecksPageInner />
    </Suspense>
  );
}

function ChecksPageInner() {
  const searchParams = useSearchParams();
  const [checks, setChecks] = useState<PrestartCheck[]>([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [machine, setMachine] = useState(searchParams.get("machine") || "");
  const [date, setDate] = useState(searchParams.get("date") || "");
  const [result, setResult] = useState(searchParams.get("result") || "");
  const flag = searchParams.get("flag") || "";

  useEffect(() => {
    const params = new URLSearchParams({ limit: "50" });
    if (machine) params.set("machine", machine);
    if (date) params.set("date", date);
    if (result) params.set("result", result);
    if (flag) params.set("flag", flag);
    api<{ checks: PrestartCheck[]; total: number }>(`/api/checks?${params}`)
      .then((data) => {
        setChecks(data.checks);
        setTotal(data.total);
      })
      .catch((err: Error) => setError(err.message));
  }, [machine, date, result, flag]);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">Tick sheets</p>
        <h1 className="display text-4xl">Check history</h1>
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <input className="yard-input" placeholder="Machine" value={machine} onChange={(event) => setMachine(event.target.value)} />
        <input className="yard-input" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        <select className="yard-input" value={result} onChange={(event) => setResult(event.target.value)}>
          <option value="">Any result</option>
          <option value="Green">OK</option>
          <option value="Orange">Watch</option>
          <option value="Red">Fault</option>
        </select>
      </div>
      {flag === "worth_a_look" && (
        <div className="flex items-center gap-2">
          <p className="font-bold">Showing checks worth a look</p>
          <Link href="/checks" className="yard-btn yard-btn-ghost">Clear filter</Link>
        </div>
      )}
      <p className="font-bold">{total} checks</p>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <div className="yard-card divide-y divide-[var(--line)]">
        {checks.map((check) => (
          <div key={check.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <Link href={`/checks/${check.id}`} className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <span>{check.id} · {check.machine_id} · {check.operator_name}</span>
                <ClassBadge value={check.machine_vehicle_class} />
              </div>
              <div className="text-sm text-[var(--ink-soft)]">
                {formatDateTime(check.date_time)} · {meterReading(check.machine_vehicle_class, check.engine_hours, check.engine_hours)}
              </div>
              {check.review_flags?.length ? <div className="font-bold">Worth a look</div> : null}
            </Link>
            <div className="flex items-center gap-2">
              <StatusBadge value={check.overall_status} />
              <CheckPdfButton
                compact
                check={{
                  id: check.id,
                  date_time: check.date_time,
                  operator_name: check.operator_name,
                  overall_status: check.overall_status,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
