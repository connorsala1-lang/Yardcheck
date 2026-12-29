"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FleetComplianceBoard } from "@/components/FleetComplianceBoard";
import { MachineDrawer } from "@/components/MachineDrawer";
import { QrStickerModal } from "@/components/QrStickerModal";
import { api } from "@/lib/api";
import {
  PLANT_CATEGORIES,
  VEHICLE_CLASSES,
  isRoadVehicle,
  type Driver,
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
  pmi_6wk_due_date: "",
  status: "In service",
};

export default function FleetPage() {
  return (
    <Suspense fallback={<p>Loading fleet…</p>}>
      <FleetPageInner />
    </Suspense>
  );
}

function FleetPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const filter = searchParams.get("filter") || "";
  const view = searchParams.get("view") || "all";
  const openMachine = searchParams.get("machine") || "";
  const [machines, setMachines] = useState<Machine[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Machine | null>(null);
  const [open, setOpen] = useState(false);
  const [qrMachine, setQrMachine] = useState<Machine | null>(null);
  const [lookupNote, setLookupNote] = useState("");

  async function load() {
    const [machineData, driverData] = await Promise.all([
      api<{ machines: Machine[] }>("/api/machines"),
      api<{ drivers: Driver[] }>("/api/drivers"),
    ]);
    setMachines(machineData.machines);
    setDrivers(driverData.drivers);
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
      pmi_6wk_due_date: machine.pmi_6wk_due_date ?? machine.pmi_due_date ?? "",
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
      pmi_due_date: form.pmi_6wk_due_date || form.pmi_due_date || null,
      pmi_6wk_due_date: form.pmi_6wk_due_date || form.pmi_due_date || null,
      registration: form.registration || null,
    };
    try {
      const saved = editing
        ? await api<{ lookup?: { message?: string } | null }>(`/api/machines/${editing.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : await api<{ lookup?: { message?: string } | null }>("/api/machines", {
            method: "POST",
            body: JSON.stringify(payload),
          });
      setLookupNote(saved.lookup?.message || "");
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
        <button
          type="button"
          className="yard-btn yard-btn-dark"
          onClick={async () => {
            const id = window.prompt("Fleet number");
            if (!id) return;
            try {
              await api("/api/machines", { method: "POST", body: JSON.stringify({ id, bare: true }) });
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not add machine");
            }
          }}
        >
          Add fleet number only
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/fleet" className={`yard-btn ${view === "due" ? "yard-btn-ghost" : "yard-btn-dark"}`}>All machines</Link>
        <Link href="/fleet?view=due" className={`yard-btn ${view === "due" ? "yard-btn-dark" : "yard-btn-ghost"}`}>Coming due</Link>
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      {lookupNote && <p className="font-bold text-[var(--green)]">{lookupNote}</p>}
      {filter && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-bold">
            Filter:{" "}
            {filter === "noncompliant"
              ? "Needs attention"
              : filter === "loler"
                ? "LOLER overdue or due soon"
                : filter === "stopped"
                  ? "Stopped machines"
                  : filter}
          </p>
          <Link href="/fleet" className="yard-btn yard-btn-ghost">
            Clear filter
          </Link>
        </div>
      )}
      <FleetComplianceBoard
        machines={machines.filter((machine) => {
          if (filter === "stopped") return machine.status === "Stopped";
          if (filter === "loler") {
            if (machine.vehicle_class !== "Plant" || !machine.loler_due_date) return false;
            const days = Math.round(
              (new Date(`${machine.loler_due_date}T00:00:00`).getTime() - Date.now()) / 86400000,
            );
            return days <= 30;
          }
          if (view === "due" && machine.service_prediction?.status === "OK" && machine.status !== "Stopped") {
            const dueSoon = [machine.loler_due_date, machine.mot_due_date, machine.tax_due_date, machine.service_due_date, machine.puwer_due_date]
              .filter(Boolean)
              .some((date) => {
                const days = Math.round((new Date(`${date}T00:00:00`).getTime() - Date.now()) / 86400000);
                return days <= 30;
              });
            if (!dueSoon) return false;
          }
          if (filter === "noncompliant") {
            return machine.status === "Stopped" || Boolean(machine.service_prediction && machine.service_prediction.status !== "OK");
          }
          return true;
        })}
        drivers={drivers}
        heading="Machines on the yard"
        onMachineUpdated={(machine) =>
          setMachines((current) =>
            current.map((item) => (item.id === machine.id ? machine : item)),
          )
        }
        onEdit={startEdit}
        onQr={setQrMachine}
      />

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
                {form.vehicle_class === "Lorry" && (
                  <label className="block text-sm font-bold">
                    6-weekly PMI due
                    <input
                      type="date"
                      className="yard-input mt-1"
                      value={form.pmi_6wk_due_date}
                      onChange={(event) =>
                        setForm({ ...form, pmi_6wk_due_date: event.target.value })
                      }
                    />
                  </label>
                )}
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
      {openMachine && (
        <MachineDrawer
          machineId={openMachine}
          onClose={() => {
            router.replace(view === "due" ? "/fleet?view=due" : "/fleet");
          }}
          onChanged={() => load().catch(() => undefined)}
        />
      )}
    </div>
  );
}
