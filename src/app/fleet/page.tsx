"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { QrStickerModal } from "@/components/QrStickerModal";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDate, hours, meterReading } from "@/lib/format";
import {
  PLANT_CATEGORIES,
  VEHICLE_CLASSES,
  isRoadVehicle,
  type Machine,
  type MachineCategory,
  type VehicleClass,
} from "@/lib/types";

const emptyForm = {
  id: "",
  name: "",
  vehicle_class: "Plant" as VehicleClass,
  category: "360° Excavator" as MachineCategory,
  make_model: "",
  serial_no: "",
  registration: "",
  current_hours: "0",
  last_service_hours: "0",
  next_service_hours: "250",
  current_mileage: "0",
  loler_due_date: "",
  puwer_due_date: "",
  mot_due_date: "",
  service_due_date: "",
  pmi_due_date: "",
  status: "In service",
};

export default function FleetPage() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Machine | null>(null);
  const [open, setOpen] = useState(false);
  const [qrMachine, setQrMachine] = useState<Machine | null>(null);

  async function load() {
    const data = await api<{ machines: Machine[] }>("/api/machines");
    setMachines(data.machines);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  function startEdit(machine: Machine) {
    setEditing(machine);
    setForm({
      id: machine.id,
      name: machine.name,
      vehicle_class: machine.vehicle_class,
      category: machine.category,
      make_model: machine.make_model,
      serial_no: machine.serial_no,
      registration: machine.registration ?? "",
      current_hours: String(machine.current_hours),
      last_service_hours: String(machine.last_service_hours),
      next_service_hours: String(machine.next_service_hours),
      current_mileage: String(machine.current_mileage ?? 0),
      loler_due_date: machine.loler_due_date ?? "",
      puwer_due_date: machine.puwer_due_date ?? "",
      mot_due_date: machine.mot_due_date ?? "",
      service_due_date: machine.service_due_date ?? "",
      pmi_due_date: machine.pmi_due_date ?? "",
      status: machine.status,
    });
    setOpen(true);
  }

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setError("");
    const payload = {
      ...form,
      current_hours: Number(form.current_hours),
      last_service_hours: Number(form.last_service_hours),
      next_service_hours: Number(form.next_service_hours),
      current_mileage: Number(form.current_mileage),
      loler_due_date: form.loler_due_date || null,
      puwer_due_date: form.puwer_due_date || null,
      mot_due_date: form.mot_due_date || null,
      service_due_date: form.service_due_date || null,
      pmi_due_date: form.pmi_due_date || null,
      registration: form.registration || null,
    };
    try {
      if (editing) {
        await api(`/api/machines/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await api("/api/machines", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setOpen(false);
      setEditing(null);
      setForm(emptyForm);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save machine");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
            Fleet register
          </p>
          <h1 className="display text-4xl">Machines on the yard</h1>
        </div>
        <button
          type="button"
          className="yard-btn yard-btn-primary"
          onClick={() => {
            setEditing(null);
            setForm(emptyForm);
            setOpen(true);
          }}
        >
          Add machine
        </button>
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <div className="grid gap-3">
        {machines.map((machine) => (
          <article key={machine.id} className="yard-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="display text-3xl">{machine.id}</div>
                  <ClassBadge value={machine.vehicle_class} />
                </div>
                <div className="font-bold">
                  {machine.name} · {machine.make_model}
                  {machine.registration ? ` · ${machine.registration}` : ""}
                </div>
                <div className="text-sm text-[var(--ink-soft)]">
                  {machine.category} ·{" "}
                  {meterReading(
                    machine.vehicle_class,
                    machine.current_hours,
                    machine.current_mileage,
                  )}
                  {machine.vehicle_class === "Plant"
                    ? ` · next service ${hours(machine.next_service_hours)}`
                    : ""}
                </div>
                <div className="text-sm text-[var(--ink-soft)]">
                  {machine.vehicle_class === "Plant" ? (
                    <>
                      LOLER {formatDate(machine.loler_due_date)} · PUWER{" "}
                      {formatDate(machine.puwer_due_date)}
                    </>
                  ) : (
                    <>
                      MOT {formatDate(machine.mot_due_date)} · Service{" "}
                      {formatDate(machine.service_due_date)} · 6-weekly PMI{" "}
                      {formatDate(machine.pmi_due_date)}
                    </>
                  )}
                </div>
              </div>
              <StatusBadge value={machine.status} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={`/check/${machine.id}`} className="yard-btn yard-btn-primary !min-h-10">
                Open check
              </Link>
              <Link href={`/fleet/${machine.id}`} className="yard-btn yard-btn-ghost !min-h-10">
                Details
              </Link>
              <button
                type="button"
                className="yard-btn yard-btn-ghost !min-h-10"
                onClick={() => startEdit(machine)}
              >
                Edit
              </button>
              <button
                type="button"
                className="yard-btn yard-btn-dark !min-h-10"
                onClick={() => setQrMachine(machine)}
              >
                Print QR Cab Sticker
              </button>
            </div>
          </article>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 p-4 overflow-y-auto">
          <form onSubmit={onSave} className="yard-card mx-auto my-6 w-full max-w-lg p-5 space-y-3">
            <h2 className="display text-3xl">{editing ? "Edit machine" : "Add machine"}</h2>
            <input
              className="yard-input"
              placeholder="Machine ID"
              value={form.id}
              disabled={Boolean(editing)}
              onChange={(event) => setForm({ ...form, id: event.target.value })}
              required
            />
            <input
              className="yard-input"
              placeholder="Name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
            <select
              className="yard-input"
              value={form.vehicle_class}
              onChange={(event) => {
                const vehicle_class = event.target.value as VehicleClass;
                setForm({
                  ...form,
                  vehicle_class,
                  category:
                    vehicle_class === "Plant"
                      ? PLANT_CATEGORIES.includes(form.category)
                        ? form.category
                        : "360° Excavator"
                      : vehicle_class,
                });
              }}
            >
              {VEHICLE_CLASSES.map((vehicleClass) => (
                <option key={vehicleClass}>{vehicleClass}</option>
              ))}
            </select>
            {form.vehicle_class === "Plant" && (
              <select
                className="yard-input"
                value={form.category}
                onChange={(event) =>
                  setForm({ ...form, category: event.target.value as MachineCategory })
                }
              >
                {PLANT_CATEGORIES.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </select>
            )}
            <input
              className="yard-input"
              placeholder="Make / model"
              value={form.make_model}
              onChange={(event) => setForm({ ...form, make_model: event.target.value })}
              required
            />
            <input
              className="yard-input"
              placeholder="Serial number"
              value={form.serial_no}
              onChange={(event) => setForm({ ...form, serial_no: event.target.value })}
              required
            />
            {isRoadVehicle(form.vehicle_class) ? (
              <>
                <input
                  className="yard-input"
                  placeholder="Registration"
                  value={form.registration}
                  onChange={(event) => setForm({ ...form, registration: event.target.value })}
                />
                <input
                  className="yard-input"
                  placeholder="Current mileage"
                  value={form.current_mileage}
                  onChange={(event) => setForm({ ...form, current_mileage: event.target.value })}
                />
                <label className="block text-sm font-bold">
                  MOT due
                  <input
                    type="date"
                    className="yard-input mt-1"
                    value={form.mot_due_date}
                    onChange={(event) => setForm({ ...form, mot_due_date: event.target.value })}
                  />
                </label>
                <label className="block text-sm font-bold">
                  Service due
                  <input
                    type="date"
                    className="yard-input mt-1"
                    value={form.service_due_date}
                    onChange={(event) =>
                      setForm({ ...form, service_due_date: event.target.value })
                    }
                  />
                </label>
                <label className="block text-sm font-bold">
                  6-weekly PMI due
                  <input
                    type="date"
                    className="yard-input mt-1"
                    value={form.pmi_due_date}
                    onChange={(event) => setForm({ ...form, pmi_due_date: event.target.value })}
                  />
                </label>
              </>
            ) : (
              <>
                <input
                  className="yard-input"
                  placeholder="Current hours"
                  value={form.current_hours}
                  onChange={(event) => setForm({ ...form, current_hours: event.target.value })}
                />
                <input
                  className="yard-input"
                  placeholder="Last service hours"
                  value={form.last_service_hours}
                  onChange={(event) =>
                    setForm({ ...form, last_service_hours: event.target.value })
                  }
                />
                <input
                  className="yard-input"
                  placeholder="Next service hours"
                  value={form.next_service_hours}
                  onChange={(event) =>
                    setForm({ ...form, next_service_hours: event.target.value })
                  }
                />
                <label className="block text-sm font-bold">
                  LOLER due
                  <input
                    type="date"
                    className="yard-input mt-1"
                    value={form.loler_due_date}
                    onChange={(event) => setForm({ ...form, loler_due_date: event.target.value })}
                  />
                </label>
                <label className="block text-sm font-bold">
                  PUWER due
                  <input
                    type="date"
                    className="yard-input mt-1"
                    value={form.puwer_due_date}
                    onChange={(event) => setForm({ ...form, puwer_due_date: event.target.value })}
                  />
                </label>
              </>
            )}
            <select
              className="yard-input"
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              <option>In service</option>
              <option>Stopped</option>
            </select>
            <div className="flex gap-2">
              <button type="submit" className="yard-btn yard-btn-primary flex-1">
                Save machine
              </button>
              <button
                type="button"
                className="yard-btn yard-btn-ghost"
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
      {qrMachine && <QrStickerModal machine={qrMachine} onClose={() => setQrMachine(null)} />}
    </div>
  );
}
