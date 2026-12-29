"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckPdfActions, CheckPdfButton } from "@/components/CheckPdf";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime, meterReading } from "@/lib/format";
import type { PrestartCheckDetail } from "@/lib/types";

export default function CheckDetailPage() {
  const params = useParams<{ id: string }>();
  const [check, setCheck] = useState<PrestartCheckDetail | null>(null);
  const [error, setError] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);

  useEffect(() => {
    api<{ check: PrestartCheckDetail }>(`/api/checks/${params.id}`)
      .then((data) => setCheck(data.check))
      .catch((err: Error) => setError(err.message));
  }, [params.id]);

  if (error) return <p className="font-bold text-[var(--red)]">{error}</p>;
  if (!check) return <p>Loading tick sheet…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Link href="/checks" className="font-bold text-[var(--amber)]">
          ← Check history
        </Link>
        <Link href="/operator" className="font-bold text-[var(--amber)]">
          Operator Mode
        </Link>
      </div>
      {check.review_flags?.length ? (
        <section className="yard-card p-4 space-y-2">
          <h2 className="display text-3xl">Worth a look</h2>
          <p>Active time: {check.duration_seconds ?? "not recorded"} seconds</p>
          <p>Reason: {check.review_flags.join(", ")}</p>
          {!check.reviewed_at && (
            <button
              type="button"
              className="yard-btn yard-btn-dark"
              onClick={() =>
                api(`/api/office/checks/${encodeURIComponent(check.id)}/review`, { method: "POST" })
                  .then(() => api<{ check: PrestartCheckDetail }>(`/api/checks/${params.id}`))
                  .then((data) => setCheck(data.check))
                  .catch((err: Error) => setError(err.message))
              }
            >
              Mark reviewed
            </button>
          )}
          {check.reviewed_at && <p className="font-bold">Reviewed</p>}
        </section>
      ) : null}
      <CheckPdfButton
        check={{
          id: check.id,
          date_time: check.date_time,
          operator_name: check.operator_name,
          overall_status: check.overall_status,
        }}
      />
      <CheckPdfActions check={check} />
      <div className="yard-card p-5">
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Submitted tick sheet
        </p>
        <h1 className="display text-4xl">
          {check.machine_id} · {check.id}
        </h1>
        <div className="mt-3 flex flex-wrap gap-2 items-center">
          <ClassBadge value={check.machine_vehicle_class} />
          <StatusBadge value={check.overall_status} />
          <span className="text-sm text-[var(--ink-soft)]">
            {check.operator_name} · {formatDateTime(check.date_time)} ·{" "}
            {meterReading(
              check.machine_vehicle_class,
              check.engine_hours,
              check.engine_hours,
            )}
          </span>
        </div>
        {check.notes && <p className="mt-3">{check.notes}</p>}
      </div>
      <div className="space-y-3">
        {check.items.map((item) => (
          <article key={item.id} className="yard-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--ink-soft)]">Item {item.item_order}</div>
                <h2 className="text-lg font-bold leading-snug">{item.check_item}</h2>
              </div>
              <StatusBadge value={item.result} />
            </div>
            {item.result === "Orange" && item.orange_note && (
              <p className="mt-3 rounded-xl bg-[var(--orange-bg)] p-3">{item.orange_note}</p>
            )}
            {item.result === "Red" && (
              <div className="mt-3 rounded-xl bg-[var(--red-bg)] p-3">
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
      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
