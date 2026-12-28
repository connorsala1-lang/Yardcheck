"use client";

import { useEffect, useState } from "react";
import { FleetComplianceBoard } from "@/components/FleetComplianceBoard";
import { api } from "@/lib/api";
import type { Driver, Machine } from "@/lib/types";

export default function CompliancePage() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api<{ machines: Machine[] }>("/api/machines"),
      api<{ drivers: Driver[] }>("/api/drivers"),
    ])
      .then(([machineData, driverData]) => {
        setMachines(machineData.machines);
        setDrivers(driverData.drivers);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Statutory inspections
        </p>
        <h1 className="display text-4xl">Fleet Compliance</h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          Assets are sorted by the soonest MOT, service, 6-weekly PMI, LOLER or PUWER date.
          Overdue machines stay at the top of every category. Edit a date and save to SQLite.
        </p>
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <FleetComplianceBoard
        machines={machines}
        drivers={drivers}
        heading="Coming Due"
        onMachineUpdated={(machine) =>
          setMachines((current) =>
            current.map((item) => (item.id === machine.id ? machine : item)),
          )
        }
      />
    </div>
  );
}
