"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckPdfButton } from "@/components/CheckPdf";
import { QrStickerModal } from "@/components/QrStickerModal";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDate, formatDateTime, meterReading } from "@/lib/format";
import { suggestServiceInterval } from "@/lib/service-prediction";
import type { Defect, Driver, Machine, PrestartCheck } from "@/lib/types";

type DrawerData = {
  machine: Machine;
  defects: Defect[];
  checks: PrestartCheck[];
  drivers: Driver[];
};

function VehicleCompliancePanel({
  machineId,
  registration,
  onChanged,
}: {
  machineId: string;
  registration: string | null;
  onChanged?: () => void;
}) {
  const [reg, setReg] = useState(registration ?? "");
  const [note, setNote] = useState("");
  const [motDue, setMotDue] = useState("");
  const [taxDue, setTaxDue] = useState("");
  const [detail, setDetail] = useState<{
    check: { mot_due: string | null; tax_due: string | null; mot_status: string | null; tax_status: string | null; make: string | null; colour: string | null; fuel: string | null } | null;
    mot_history: Array<{ date?: string; miles?: number }>;
  } | null>(null);

  async function load() {
    const data = await api<NonNullable<typeof detail>>(`/api/machines/${encodeURIComponent(machineId)}/compliance`);
    setDetail(data);
    setMotDue(data.check?.mot_due ?? "");
    setTaxDue(data.check?.tax_due ?? "");
  }

  useEffect(() => {
    setReg(registration ?? "");
    load().catch(() => undefined);
    // Reload when the drawer machine changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineId, registration]);

  async function lookup() {
    const data = await api<{ message?: string; found?: boolean }>(
      `/api/machines/${encodeURIComponent(machineId)}/compliance`,
      { method: "POST", body: JSON.stringify({ registration: reg }) },
    );
    setNote(data.message || "");
    await load();
    onChanged?.();
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-bold">
        Registration
        <input
          className="yard-input mt-1"
          value={reg}
          onChange={(event) => setReg(event.target.value)}
          onBlur={() => {
            if (reg.trim() && reg.replace(/\s+/g, "").toUpperCase() !== (registration ?? "").replace(/\s+/g, "").toUpperCase()) {
              lookup().catch(() => undefined);
            }
          }}
        />
      </label>
      <button type="button" className="yard-btn yard-btn-dark" onClick={() => lookup().catch(() => undefined)}>
        Look up registration
      </button>
      {note && <p className="font-bold">{note}</p>}
      {!detail?.check && <p>MOT and tax: Not checked - office to confirm</p>}
      {detail?.check && (
        <>
          <p>
            {detail.check.make || "Make unknown"}
            {detail.check.colour ? ` · ${detail.check.colour}` : ""}
            {detail.check.fuel ? ` · ${detail.check.fuel}` : ""}
          </p>
          <p>MOT {detail.check.mot_status || "unknown"} · due {detail.check.mot_due || "not set"}</p>
          <p>Tax {detail.check.tax_status || "unknown"} · due {detail.check.tax_due || "not set"}</p>
          {detail.mot_history?.length ? (
            <p>MOT mileage: {detail.mot_history.map((row) => `${row.date || ""} ${row.miles ?? ""}`).join(", ")}</p>
          ) : null}
        </>
      )}
      {(!detail?.check || detail.check.mot_status == null) && (
        <div className="grid gap-2">
          <label className="block text-sm font-bold">
            MOT due
            <input className="yard-input mt-1" type="date" value={motDue} onChange={(event) => setMotDue(event.target.value)} />
          </label>
          <label className="block text-sm font-bold">
            Tax due
            <input className="yard-input mt-1" type="date" value={taxDue} onChange={(event) => setTaxDue(event.target.value)} />
          </label>
          <button
            type="button"
            className="yard-btn yard-btn-ghost"
            onClick={() =>
              api(`/api/machines/${encodeURIComponent(machineId)}/compliance`, {
                method: "POST",
                body: JSON.stringify({ mot_due: motDue, tax_due: taxDue }),
              }).then(() => load())
            }
          >
            Save MOT and tax dates
          </button>
        </div>
      )}
    </div>
  );
}

export function MachineDrawer({
  machineId,
  onClose,
  onChanged,
}: {
  machineId: string;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<DrawerData | null>(null);
  const [error, setError] = useState("");
  const [qrOpen, setQrOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dates, setDates] = useState({
    current_reading: "",
    service_interval_units: "",
    next_service_reading: "",
    service_due_date: "",
    mot_due_date: "",
    pmi_6wk_due_date: "",
    loler_due_date: "",
    puwer_due_date: "",
  });

  async function load() {
    const payload = await api<DrawerData>(`/api/office/machines/${encodeURIComponent(machineId)}`);
    setData(payload);
    const machine = payload.machine;
    setDates({
      current_reading: String(machine.current_reading ?? ""),
      service_interval_units: String(machine.service_interval_units ?? ""),
      next_service_reading: String(machine.next_service_reading ?? ""),
      service_due_date: machine.service_due_date ?? "",
      mot_due_date: machine.mot_due_date ?? "",
      pmi_6wk_due_date: machine.pmi_6wk_due_date ?? machine.pmi_due_date ?? "",
      loler_due_date: machine.loler_due_date ?? "",
      puwer_due_date: machine.puwer_due_date ?? "",
    });
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // Reload when the open machine changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [machineId]);

  async function saveDates() {
    setError("");
    try {
      await api(`/api/machines/${encodeURIComponent(machineId)}`, {
        method: "PATCH",
        body: JSON.stringify({
          current_reading: dates.current_reading ? Number(dates.current_reading) : null,
          service_interval_units: dates.service_interval_units ? Number(dates.service_interval_units) : null,
          next_service_reading: dates.next_service_reading ? Number(dates.next_service_reading) : null,
          service_due_date: dates.service_due_date || null,
          mot_due_date: dates.mot_due_date || null,
          pmi_6wk_due_date: dates.pmi_6wk_due_date || null,
          loler_due_date: dates.loler_due_date || null,
          puwer_due_date: dates.puwer_due_date || null,
        }),
      });
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save dates");
    }
  }

  async function markServiced() {
    if (saving) return;
    setSaving(true);
    try {
      await api(`/api/machines/${encodeURIComponent(machineId)}/mark-serviced`, { method: "POST" });
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark serviced");
    } finally {
      setSaving(false);
    }
  }

  async function act(defect: Defect, action: "mark_fixed" | "sign_off" | "send_back") {
    await api(`/api/defects/${defect.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        action,
        expected_status: defect.workflow_status || "reported",
        fitter_name: action === "mark_fixed" ? window.prompt("Fitter name") || "" : undefined,
      }),
    });
    await load();
    onChanged?.();
  }

  const machine = data?.machine;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex justify-end" onClick={onClose}>
      <aside
        className="h-full w-full max-w-xl overflow-y-auto bg-[var(--paper)] p-4 space-y-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="display text-4xl">{machineId}</h2>
          <button type="button" className="yard-btn yard-btn-ghost" onClick={onClose}>Close</button>
        </div>
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        {!machine && <p>Loading machine…</p>}
        {machine && data && (
          <>
            <div className="flex items-center gap-2">
              <StatusBadge value={machine.status} />
              <span>{machine.name}</span>
            </div>
            <p>{meterReading(machine.vehicle_class, machine.current_reading, machine.current_reading)}</p>
            {(machine.vehicle_class === "Van" || machine.vehicle_class === "Lorry") && (
              <VehicleCompliancePanel machineId={machine.id} registration={machine.registration} onChanged={onChanged} />
            )}
            <CheckPdfButton check={machine.latest_check} />
            {(machine.setup_status === "operator_confirmed" || machine.setup_status === "guessed" || machine.setup_status === "unset") && (
              <button
                type="button"
                className="yard-btn yard-btn-primary w-full"
                onClick={async () => {
                  const guess = machine.setup_guess ? JSON.parse(machine.setup_guess) : {};
                  await api(`/api/machines/${encodeURIComponent(machine.id)}/confirm-setup`, {
                    method: "POST",
                    body: JSON.stringify({ ...guess, office_confirm: true }),
                  });
                  await load();
                  onChanged?.();
                }}
              >
                Confirm new machine
              </button>
            )}
            <section className="space-y-2">
              <h3 className="font-bold">Open defects</h3>
              {data.defects.length === 0 && <p>No open defects.</p>}
              {data.defects.map((defect) => (
                <div key={defect.id} className="yard-card p-3 space-y-2">
                  <p>{defect.description}</p>
                  <button
                    type="button"
                    className="yard-btn yard-btn-dark"
                    onClick={() => act(defect, (defect.workflow_status || "reported") === "fixed" ? "sign_off" : "mark_fixed")}
                  >
                    {(defect.workflow_status || "reported") === "fixed" ? "Sign off" : "Mark fixed by fitter"}
                  </button>
                  {(defect.workflow_status || "reported") === "fixed" && (
                    <button type="button" className="yard-btn yard-btn-ghost" onClick={() => act(defect, "send_back")}>
                      Not fixed — send back
                    </button>
                  )}
                </div>
              ))}
            </section>
            <section className="yard-card p-3 space-y-2">
              <h3 className="font-bold">Dates and service</h3>
              {(
                [
                  ["current_reading", "Current reading"],
                  ["service_interval_units", "Service interval"],
                  ["next_service_reading", "Next service reading"],
                  ["service_due_date", "Service due"],
                  ["mot_due_date", "MOT"],
                  ["pmi_6wk_due_date", "6-weekly PMI"],
                  ["loler_due_date", "LOLER"],
                  ["puwer_due_date", "PUWER"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block text-sm font-bold">
                  {label}
                  <input
                    className="yard-input mt-1"
                    type={key.endsWith("date") ? "date" : "text"}
                    value={dates[key]}
                    onChange={(event) => setDates((current) => ({ ...current, [key]: event.target.value }))}
                  />
                </label>
              ))}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="yard-btn yard-btn-primary" onClick={saveDates}>Save dates</button>
                <button
                  type="button"
                  className="yard-btn yard-btn-ghost"
                  onClick={() => {
                    const suggestion = suggestServiceInterval(machine.make_model, machine.category);
                    setDates((current) => ({ ...current, service_interval_units: String(suggestion.interval_units) }));
                  }}
                >
                  Suggest for model
                </button>
                <button type="button" className="yard-btn yard-btn-dark" disabled={saving} onClick={markServiced}>
                  Mark serviced
                </button>
              </div>
            </section>
            <section className="space-y-2">
              <h3 className="font-bold">Recent checks</h3>
              {data.checks.map((check) => (
                <div key={check.id} className="flex items-center justify-between gap-2">
                  <Link href={`/checks/${check.id}`}>{check.id} · {formatDateTime(check.date_time)}</Link>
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
              ))}
            </section>
            <p>Assigned drivers: {data.drivers.map((driver) => driver.name).join(", ") || "none"}</p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/check/${machine.id}`} className="yard-btn yard-btn-primary">Start check</Link>
              <Link href={`/fleet/${machine.id}`} className="yard-btn yard-btn-ghost">Full page</Link>
              <button type="button" className="yard-btn yard-btn-dark" onClick={() => setQrOpen(true)}>Print QR sticker</button>
            </div>
            <p className="text-sm">Next dates: LOLER {formatDate(machine.loler_due_date)} · service {formatDate(machine.service_due_date)}</p>
          </>
        )}
        {qrOpen && machine && <QrStickerModal machine={machine} onClose={() => setQrOpen(false)} />}
      </aside>
    </div>
  );
}
