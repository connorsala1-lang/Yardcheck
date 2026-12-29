"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ClassBadge } from "@/components/ClassBadge";
import { DriverTicketsWallet } from "@/components/DriverTicketsWallet";
import { api } from "@/lib/api";
import { meterReading } from "@/lib/format";
import { cacheJson, readCachedJson } from "@/lib/offline-store";
import type { Driver, Machine } from "@/lib/types";

export default function OperatorPage() {
  const [driver, setDriver] = useState<Driver | null>(null);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api<{ driver: Driver | null }>("/api/auth/me"),
      api<{ machines: Machine[] }>("/api/machines"),
    ])
      .then(async ([session, machineData]) => {
        setDriver(session.driver);
        setMachines(machineData.machines);
        if (session.driver) {
          window.localStorage.setItem("yc_driver_id", session.driver.id);
          await cacheJson(`driver:${session.driver.id}`, session.driver);
          await cacheJson(`machines:${session.driver.id}`, machineData.machines);
        }
      })
      .catch(async (err: Error) => {
        const driverId = window.localStorage.getItem("yc_driver_id") || "";
        const cachedDriver = driverId ? await readCachedJson<Driver>(`driver:${driverId}`) : undefined;
        const cachedMachines = driverId
          ? await readCachedJson<Machine[]>(`machines:${driverId}`)
          : undefined;
        if (cachedDriver && cachedMachines) {
          setDriver(cachedDriver);
          setMachines(cachedMachines);
          return;
        }
        setError(err.message);
      });
  }, []);

  const assigned = driver
    ? machines.filter((machine) => driver.assigned_machine_ids.includes(machine.id))
    : [];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Signed in driver
        </p>
        <h1 className="display text-4xl">{driver?.name ?? "Operator Mode"}</h1>
        {driver && (
          <p className="mt-2 text-[var(--ink-soft)]">
            {driver.primary_site} · {driver.tickets_certs}
          </p>
        )}
      </div>

      {error && <p className="font-bold text-[var(--red)]">{error}</p>}

      {driver && (
        <section className="space-y-3">
          <h2 className="display text-3xl">Your vehicles</h2>
          {assigned.map((machine) => (
            <article key={machine.id} className="yard-card p-4">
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
              <Link
                href={`/operator/check/${machine.id}`}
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

      {driver && <DriverTicketsWallet driver={driver} />}
    </div>
  );
}
