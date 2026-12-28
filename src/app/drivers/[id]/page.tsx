"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ClassBadge } from "@/components/ClassBadge";
import { DriverTicketsWallet } from "@/components/DriverTicketsWallet";
import { api } from "@/lib/api";
import type { Driver, Machine } from "@/lib/types";

export default function DriverDetailPage() {
  const params = useParams<{ id: string }>();
  const [driver, setDriver] = useState<Driver | null>(null);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [assigned, setAssigned] = useState<string[]>([]);
  const [clientEmail, setClientEmail] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    Promise.all([
      api<{ driver: Driver }>(`/api/drivers/${params.id}`),
      api<{ machines: Machine[] }>("/api/machines"),
    ])
      .then(([driverData, machineData]) => {
        setDriver(driverData.driver);
        setAssigned(driverData.driver.assigned_machine_ids);
        setClientEmail(driverData.driver.client_email ?? "");
        setLoginEmail(driverData.driver.login_email ?? "");
        setMachines(machineData.machines);
      })
      .catch((err: Error) => setError(err.message));
  }, [params.id]);

  async function saveAssignments() {
    setError("");
    setSaved("");
    try {
      const data = await api<{ driver: Driver }>(`/api/drivers/${params.id}`, {
        method: "PATCH",
        body: JSON.stringify({ assigned_machine_ids: assigned }),
      });
      setDriver(data.driver);
      setSaved("Machine assignments saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save assignments");
    }
  }

  async function saveLogin() {
    setError("");
    setSaved("");
    try {
      const data = await api<{ driver: Driver }>(`/api/drivers/${params.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          login_email: loginEmail,
          ...(pin ? { pin } : {}),
        }),
      });
      setDriver(data.driver);
      setLoginEmail(data.driver.login_email ?? "");
      setPin("");
      setSaved("Driver login email and PIN updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save driver login");
    }
  }

  async function saveClientEmail() {
    setError("");
    setSaved("");
    try {
      const data = await api<{ driver: Driver }>(`/api/drivers/${params.id}`, {
        method: "PATCH",
        body: JSON.stringify({ client_email: clientEmail }),
      });
      setDriver(data.driver);
      setClientEmail(data.driver.client_email ?? "");
      setSaved("Saved client / site agent email updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save client email");
    }
  }

  if (error && !driver) return <p className="font-bold text-[var(--red)]">{error}</p>;
  if (!driver) return <p>Loading driver…</p>;

  const assignedMachines = machines.filter((machine) => assigned.includes(machine.id));

  return (
    <div className="space-y-4">
      <Link href="/drivers" className="font-bold text-[var(--amber)]">
        ← All drivers
      </Link>
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          {driver.id}
        </p>
        <h1 className="display text-4xl">{driver.name}</h1>
        <p className="mt-1">{driver.tickets_certs}</p>
        <p className="font-semibold">{driver.primary_site}</p>
      </div>

      <section className="yard-card p-4 space-y-3">
        <h2 className="display text-3xl">Driver login</h2>
        <label className="block text-sm font-bold">
          Login email
          <input
            className="yard-input mt-1"
            type="email"
            value={loginEmail}
            onChange={(event) => setLoginEmail(event.target.value)}
            placeholder="driver@kph.co.uk"
          />
        </label>
        <label className="block text-sm font-bold">
          New 4-digit PIN
          <input
            className="yard-input mt-1"
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="Leave blank to keep current PIN"
          />
        </label>
        <button type="button" className="yard-btn yard-btn-primary" onClick={saveLogin}>
          Save login
        </button>
      </section>

      <section className="yard-card p-4 space-y-3">
        <h2 className="display text-3xl">Saved client / site agent email</h2>
        <input
          className="yard-input"
          type="email"
          value={clientEmail}
          onChange={(event) => setClientEmail(event.target.value)}
          placeholder="siteagent@example.co.uk"
        />
        <button type="button" className="yard-btn yard-btn-primary" onClick={saveClientEmail}>
          Save client email
        </button>
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        {saved && <p className="font-bold text-[var(--green)]">{saved}</p>}
      </section>

      <section className="yard-card p-4 space-y-2">
        <h2 className="display text-3xl">Assigned machines</h2>
        {assignedMachines.map((machine) => (
          <div
            key={machine.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f7f1e4] px-3 py-3"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="font-bold">
                  {machine.id} · {machine.name}
                </div>
                <ClassBadge value={machine.vehicle_class} />
              </div>
              <div className="text-sm text-[var(--ink-soft)]">
                {machine.registration ? `${machine.registration} · ` : ""}
                {machine.category}
              </div>
            </div>
            <Link
              href={`/check/${machine.id}?driver=${driver.id}`}
              className="yard-btn yard-btn-primary !min-h-10"
            >
              Start Check Sheet
            </Link>
          </div>
        ))}
      </section>

      <section className="yard-card p-4 space-y-3">
        <h2 className="display text-3xl">Assign / unassign</h2>
        {machines.map((machine) => (
          <label key={machine.id} className="flex items-center gap-3 min-h-11">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={assigned.includes(machine.id)}
              onChange={(event) =>
                setAssigned((current) =>
                  event.target.checked
                    ? [...current, machine.id]
                    : current.filter((id) => id !== machine.id),
                )
              }
            />
            <span>
              {machine.id} · {machine.name} · {machine.vehicle_class} · {machine.category}
            </span>
          </label>
        ))}
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        {saved && <p className="font-bold text-[var(--green)]">{saved}</p>}
        <button type="button" className="yard-btn yard-btn-primary" onClick={saveAssignments}>
          Save assignments
        </button>
      </section>

      <DriverTicketsWallet driver={driver} />
    </div>
  );
}
