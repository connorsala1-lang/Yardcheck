"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ClassBadge } from "@/components/ClassBadge";
import { api } from "@/lib/api";
import type { Driver, DriverTicket, Machine } from "@/lib/types";

export default function DriversPage() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [tickets, setTickets] = useState("");
  const [site, setSite] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [loginEmail, setLoginEmail] = useState("");
  const [pin, setPin] = useState("");
  const [assigned, setAssigned] = useState<string[]>([]);
  const [ticketsByDriver, setTicketsByDriver] = useState<Record<string, DriverTicket[]>>({});

  async function load() {
    const [driverData, machineData] = await Promise.all([
      api<{ drivers: Driver[] }>("/api/drivers"),
      api<{ machines: Machine[] }>("/api/machines"),
    ]);
    setDrivers(driverData.drivers);
    setMachines(machineData.machines);
    const ticketEntries = await Promise.all(
      driverData.drivers.map(async (driver) => {
        const data = await api<{ tickets: DriverTicket[] }>(
          `/api/drivers/${encodeURIComponent(driver.id)}/tickets`,
        );
        return [driver.id, data.tickets] as const;
      }),
    );
    setTicketsByDriver(Object.fromEntries(ticketEntries));
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  async function onAdd(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await api("/api/drivers", {
        method: "POST",
        body: JSON.stringify({
          name,
          tickets_certs: tickets,
          primary_site: site,
          client_email: clientEmail,
          login_email: loginEmail,
          pin,
          assigned_machine_ids: assigned,
        }),
      });
      setName("");
      setTickets("");
      setSite("");
      setClientEmail("");
      setLoginEmail("");
      setPin("");
      setAssigned([]);
      setOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add driver");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
            Operators
          </p>
          <h1 className="display text-4xl">Driver profiles</h1>
        </div>
        <button type="button" className="yard-btn yard-btn-primary" onClick={() => setOpen(true)}>
          Add driver
        </button>
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <div className="grid gap-3">
        {drivers.map((driver) => {
          const assignedMachines = machines.filter((machine) =>
            driver.assigned_machine_ids.includes(machine.id),
          );
          return (
            <article key={driver.id} className="yard-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="display text-3xl">{driver.name}</h2>
                  <p className="text-sm text-[var(--ink-soft)]">{driver.tickets_certs}</p>
                  <p className="mt-1 font-semibold">{driver.primary_site}</p>
                  {driver.login_email && (
                    <p className="text-sm text-[var(--ink-soft)]">
                      Driver login email: {driver.login_email}
                    </p>
                  )}
                  {driver.client_email && (
                    <p className="text-sm text-[var(--ink-soft)]">
                      Saved client / site agent email: {driver.client_email}
                    </p>
                  )}
                  {(() => {
                    const tickets = ticketsByDriver[driver.id] ?? [];
                    const expired = tickets.filter((ticket) => ticket.status === "EXPIRED").length;
                    const soon = tickets.filter((ticket) => ticket.status === "EXPIRING SOON").length;
                    return (
                      <p className="mt-1 text-sm font-semibold">
                        {tickets.length} ticket{tickets.length === 1 ? "" : "s"}
                        {expired > 0 ? ` · ${expired} EXPIRED` : ""}
                        {soon > 0 ? ` · ${soon} EXPIRING SOON` : ""}
                      </p>
                    );
                  })()}
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/drivers/${encodeURIComponent(driver.id)}/tickets-pdf?download=1`}
                    className="yard-btn yard-btn-ghost"
                  >
                    Tickets PDF
                  </a>
                  <Link href={`/drivers/${driver.id}`} className="yard-btn yard-btn-ghost">
                    Manage
                  </Link>
                </div>
              </div>
              <div className="mt-3 space-y-2">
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
                {assignedMachines.length === 0 && (
                  <p className="text-sm text-[var(--ink-soft)]">No machines assigned.</p>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 p-4 flex items-end sm:items-center justify-center">
          <form onSubmit={onAdd} className="yard-card w-full max-w-lg p-5 space-y-3">
            <h2 className="display text-3xl">Add driver</h2>
            <input
              className="yard-input"
              placeholder="Full name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
            <input
              className="yard-input"
              placeholder="CPCS / NPORS tickets"
              value={tickets}
              onChange={(event) => setTickets(event.target.value)}
            />
            <input
              className="yard-input"
              placeholder="Primary site"
              value={site}
              onChange={(event) => setSite(event.target.value)}
            />
            <label className="block">
              <span className="text-sm font-bold">Driver login email</span>
              <input
                className="yard-input mt-1"
                type="email"
                placeholder="driver@kph.co.uk"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-sm font-bold">4-digit PIN</span>
              <input
                className="yard-input mt-1"
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="4-digit PIN"
                value={pin}
                onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
              />
            </label>
            <label className="block">
              <span className="text-sm font-bold">Saved client / site agent email</span>
              <input
                className="yard-input mt-1"
                type="email"
                placeholder="siteagent@example.co.uk"
                value={clientEmail}
                onChange={(event) => setClientEmail(event.target.value)}
              />
            </label>
            <div className="space-y-2">
              <div className="text-sm font-bold">Assign machines</div>
              {machines.map((machine) => (
                <label key={machine.id} className="flex items-center gap-3 min-h-10">
                  <input
                    type="checkbox"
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
                    {machine.id} · {machine.name}
                  </span>
                </label>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="submit" className="yard-btn yard-btn-primary flex-1">
                Save driver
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
    </div>
  );
}
