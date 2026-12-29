"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { CheckPdfActions } from "@/components/CheckPdf";
import { formatDateTime, meterReading } from "@/lib/format";
import type { Driver, Machine, PrestartCheckDetail } from "@/lib/types";

export function LockedCheckSheet({
  check,
  driver,
  machine,
  operatorMode,
}: {
  check: PrestartCheckDetail;
  driver: Driver | null;
  machine: Machine | null;
  operatorMode: boolean;
}) {
  const [lightbox, setLightbox] = useState<string | null>(null);

  const pendingLocal = check.id.startsWith("LOCAL-");
  const vehicleLabel = useMemo(() => {
    const name = check.machine_name || machine?.name || "";
    const reg = check.machine_registration || machine?.registration;
    return [check.machine_id, name, reg].filter(Boolean).join(" · ");
  }, [check, machine]);

  return (
    <div className="space-y-4">
      <div className="yard-card p-5">
        <div className="inline-flex rounded-full bg-[var(--green-bg)] px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-[var(--green)]">
          Submitted & Locked — No further edits allowed
        </div>
        <h1 className="display text-4xl mt-3">
          {check.machine_id} · {check.id}
        </h1>
        <div className="mt-3 flex flex-wrap gap-2 items-center">
          <ClassBadge value={check.machine_vehicle_class} />
          <StatusBadge value={check.overall_status} />
        </div>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Submitted</dt>
            <dd>{formatDateTime(check.date_time)}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Inspection ID</dt>
            <dd>{check.id}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Driver</dt>
            <dd>{check.operator_name}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Machine / vehicle</dt>
            <dd>{vehicleLabel}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">
              {check.machine_vehicle_class === "Plant" ? "Hours" : "Odometer"}
            </dt>
            <dd>
              {meterReading(
                check.machine_vehicle_class,
                check.engine_hours,
                check.engine_hours,
              )}
            </dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Overall status</dt>
            <dd>{check.overall_status}</dd>
          </div>
        </dl>
        {check.notes && <p className="mt-3">{check.notes}</p>}
      </div>

      {!pendingLocal && <CheckPdfActions check={check} driver={driver} />}

      <div className="space-y-3">
        {check.items.map((item) => (
          <article key={item.id} className="yard-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--ink-soft)]">
                  Item {item.item_order}
                </div>
                <h2 className="text-lg font-bold leading-snug">{item.check_item}</h2>
              </div>
              <StatusBadge value={item.result} />
            </div>
            {item.result === "Orange" && item.orange_note && (
              <p className="mt-3 rounded-xl bg-[var(--orange-bg)] p-3 text-[var(--orange)]">
                Watchlist: {item.orange_note}
              </p>
            )}
            {item.result === "Red" && (
              <div className="mt-3 rounded-xl bg-[var(--red-bg)] p-3 text-[var(--red)]">
                <div className="font-bold">{item.red_severity}</div>
                <p>{item.red_description}</p>
              </div>
            )}
            {item.photo_url && (item.result === "Red" || item.result === "Orange") && (
              <div className="mt-3">
                <PhotoThumb src={item.photo_url} onOpen={setLightbox} />
              </div>
            )}
          </article>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          href={operatorMode ? "/operator" : "/check"}
          className="yard-btn yard-btn-dark"
        >
          {operatorMode ? "Back to my vehicles" : "Start another check sheet"}
        </Link>
        <Link
          href={operatorMode ? "/operator" : "/operator"}
          className="yard-btn yard-btn-ghost"
        >
          {operatorMode ? "Start another check sheet" : "Back to my vehicles"}
        </Link>
      </div>
      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
