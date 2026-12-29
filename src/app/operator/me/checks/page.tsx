"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { PrestartCheck } from "@/lib/types";

export default function OperatorChecksPage() {
  const [checks, setChecks] = useState<PrestartCheck[]>([]);
  useEffect(() => {
    api<{ checks: PrestartCheck[] }>("/api/operator/checks").then((data) => setChecks(data.checks));
  }, []);
  return (
    <div className="space-y-3">
      <h1 className="display text-4xl">My past checks</h1>
      {checks.map((check) => (
        <Link key={check.id} href={`/operator/me/checks/${check.id}`} className="yard-card p-4 block">
          <div className="font-bold">{check.machine_id} · {check.overall_status}</div>
          <div>{formatDateTime(check.date_time)}</div>
        </Link>
      ))}
    </div>
  );
}
