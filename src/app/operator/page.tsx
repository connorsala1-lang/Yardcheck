"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { meterReading } from "@/lib/format";
import type { Driver, Machine } from "@/lib/types";

const STORAGE_KEY = "yardcheck.operator.driverId";

export default function OperatorPage() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [driverId, setDriverId] = useState("DRV-01");
  const [error, setError] = useState("");

  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) setDriverId(saved);
    Promise.all([
      api<{ drivers: Driver[] }>("/api/drivers"),
      api<{ machines: Machine[] }>("/api/machines"),
    ])
      .then(([driverData, machineData]) => {
        setDrivers(driverData.drivers.filter((driver) => driver.active));
        setMachines(machineData.machines);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const driver = drivers.find((item) => item.id === driverId) ?? drivers[0] ?? null;
  const assigned = useMemo(() => {
    if (!driver) return [];
    return machines.filter((machine) => driver.assigned_machine_ids.includes(machine.id));
  }, [driver, machines]);

  function chooseDriver(id: string) {
    setDriverId(id);
    window.localStorage.setItem(STORAGE_KEY, id);
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Pretend operator
        </p>
        <h1 className="display text-4xl">Operator Mode</h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          Jump in as a yard driver, pick an assigned plant machine, van or lorry, and run the
          Green / Orange / Red pre-start with the phone camera.
        </p>
      </div>

      {error && <p className="font-bold text-[var(--red)]">{error}</p>}

      <section className="yard-card p-4 space-y-3">
        <div className="text-sm font-bold">Who are you today?</div>
        <div className="grid gap-2">
          {drivers.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => chooseDriver(item.id)}
              className={`rounded-xl border px-4 py-3 text-left ${
                driver?.id === item.id
                  ? "border-[var(--amber)] bg-[#fff4df]"
                  : "border-[var(--line)] bg-white"
              }`}
            >
              <div className="font-extrabold">{item.name}</div>
              <div className="text-sm text-[var(--ink-soft)]">{item.primary_site}</div>
              <div className="text-xs text-[var(--ink-soft)]">{item.tickets_certs}</div>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="yard-btn yard-btn-primary w-full"
          onClick={() => chooseDriver(driver?.id ?? "DRV-01")}
        >
          Start as {driver?.name ?? "Gavin Reid"}
        </button>
      </section>

      {driver && (
        <section className="space-y-3">
          <h2 className="display text-3xl">{driver.name}&apos;s vehicles</h2>
          {assigned.map((machine) => (
            <article key={machine.id} className="yard-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="display text-3xl">{machine.id}</div>
                    <ClassBadge value={machine.vehicle_class} />
                  </div>
                  <div className="font-bold">{machine.name}</div>
                  <div className="text-sm text-[var(--ink-soft)]">
                    {machine.registration ? `${machine.registration} · ` : ""}
                    {machine.category} ·{" "}
                    {meterReading(
                      machine.vehicle_class,
                      machine.current_hours,
                      machine.current_mileage,
                    )}
                  </div>
                </div>
                <StatusBadge value={machine.status} />
              </div>
              <Link
                href={`/operator/check/${machine.id}?driver=${driver.id}`}
                className="yard-btn yard-btn-primary w-full mt-3"
              >
                Start Check Sheet
              </Link>
            </article>
          ))}
          {assigned.length === 0 && (
            <p className="yard-card p-4">No machines assigned to this driver.</p>
          )}
        </section>
      )}
    </div>
  );
}
