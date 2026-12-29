"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckPdfButton } from "@/components/CheckPdf";
import { QrStickerModal } from "@/components/QrStickerModal";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDate, hours, meterReading } from "@/lib/format";
import type { Machine } from "@/lib/types";

export default function FleetDetailPage() {
  const params = useParams<{ id: string }>();
  const [machine, setMachine] = useState<Machine | null>(null);
  const [error, setError] = useState("");
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    api<{ machine: Machine }>(`/api/machines/${params.id}`)
      .then((data) => setMachine(data.machine))
      .catch((err: Error) => setError(err.message));
  }, [params.id]);

  if (error) return <p className="font-bold text-[var(--red)]">{error}</p>;
  if (!machine) return <p>Loading machine…</p>;

  return (
    <div className="space-y-4">
      <Link href="/fleet" className="font-bold text-[var(--amber)]">
        ← Fleet register
      </Link>
      <div className="yard-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="display text-5xl">{machine.id}</h1>
              <ClassBadge value={machine.vehicle_class} />
            </div>
            <p className="text-xl font-bold">{machine.name}</p>
            <p className="text-[var(--ink-soft)]">
              {machine.make_model} · {machine.registration || machine.serial_no}
            </p>
          </div>
          <StatusBadge value={machine.status} />
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">Category</dt>
            <dd>{machine.category}</dd>
          </div>
          <div>
            <dt className="font-bold text-[var(--ink-soft)]">
              {machine.vehicle_class === "Plant" ? "Hours" : "Mileage"}
            </dt>
            <dd>
              {meterReading(
                machine.vehicle_class,
                machine.current_hours,
                machine.current_mileage,
              )}
            </dd>
          </div>
          {machine.vehicle_class === "Plant" ? (
            <>
              <div>
                <dt className="font-bold text-[var(--ink-soft)]">LOLER due</dt>
                <dd>{formatDate(machine.loler_due_date)}</dd>
              </div>
              <div>
                <dt className="font-bold text-[var(--ink-soft)]">PUWER due</dt>
                <dd>{formatDate(machine.puwer_due_date)}</dd>
              </div>
              <div>
                <dt className="font-bold text-[var(--ink-soft)]">Service due</dt>
                <dd>{formatDate(machine.service_due_date)}</dd>
              </div>
              <div>
                <dt className="font-bold text-[var(--ink-soft)]">Next service hours</dt>
                <dd>{hours(machine.next_service_hours)}</dd>
              </div>
            </>
          ) : (
            <>
              <div>
                <dt className="font-bold text-[var(--ink-soft)]">MOT due</dt>
                <dd>{formatDate(machine.mot_due_date)}</dd>
              </div>
              <div>
                <dt className="font-bold text-[var(--ink-soft)]">Service due</dt>
                <dd>{formatDate(machine.service_due_date)}</dd>
              </div>
              {machine.vehicle_class === "Lorry" && (
                <div>
                  <dt className="font-bold text-[var(--ink-soft)]">6-weekly PMI</dt>
                  <dd>{formatDate(machine.pmi_6wk_due_date ?? machine.pmi_due_date)}</dd>
                </div>
              )}
            </>
          )}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/check/${machine.id}`} className="yard-btn yard-btn-primary">
            Open check sheet
          </Link>
          <CheckPdfButton check={machine.latest_check} />
          <button
            type="button"
            className="yard-btn yard-btn-dark"
            onClick={() => setQrOpen(true)}
          >
            Print QR Cab Sticker
          </button>
        </div>
      </div>
      {qrOpen && <QrStickerModal machine={machine} onClose={() => setQrOpen(false)} />}
    </div>
  );
}
