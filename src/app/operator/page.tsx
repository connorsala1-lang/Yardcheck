"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ClassBadge } from "@/components/ClassBadge";
import { QrScanner } from "@/components/QrScanner";
import { api } from "@/lib/api";
import { formatDateTime, meterReading } from "@/lib/format";
import { cacheJson, loadDraft, readCachedJson } from "@/lib/offline-store";
import { listOutbox } from "@/lib/offline-store";
import { currentReading } from "@/lib/reading";
import type { Driver, Machine } from "@/lib/types";

type HomeMachine = Machine & {
  reading?: number;
  checked_today?: boolean;
};

type HomePayload = {
  driver: Driver;
  machines: HomeMachine[];
  defects: Array<{ id: string; machine_id: string; description: string; rating: string }>;
  last_machine_id: string | null;
};

export default function OperatorPage() {
  const [home, setHome] = useState<HomePayload | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [query, setQuery] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [draftMachine, setDraftMachine] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<HomePayload>("/api/operator/home")
      .then(async (data) => {
        setHome(data);
        window.localStorage.setItem("yc_driver_id", data.driver.id);
        await cacheJson(`home:${data.driver.id}`, data);
        await cacheJson(`driver:${data.driver.id}`, data.driver);
        await cacheJson(`machines:${data.driver.id}`, data.machines);
        for (const machine of data.machines) {
          api<{ items: unknown[] }>(`/api/check-items?machine_id=${encodeURIComponent(machine.id)}`)
            .then((items) => cacheJson(`items:${data.driver.id}:${machine.id}`, items.items))
            .catch(() => undefined);
          api<{ defects: unknown[] }>(`/api/operator/machines/${encodeURIComponent(machine.id)}/defects`)
            .then((defects) => cacheJson(`defects:${data.driver.id}:${machine.id}`, defects.defects))
            .catch(() => undefined);
          fetch(`/operator/check/${encodeURIComponent(machine.id)}`, { credentials: "include" }).catch(
            () => undefined,
          );
        }
        fetch(`/api/drivers/${encodeURIComponent(data.driver.id)}/tickets`, { credentials: "include" })
          .then((response) => (response.ok ? response.json() : null))
          .then(async (payload) => {
            if (!payload?.tickets) return;
            await cacheJson(`tickets:${data.driver.id}`, payload.tickets);
            for (const ticket of payload.tickets) {
              if (!ticket.photo_path) continue;
              const photo = await fetch(ticket.photo_path, { credentials: "include" }).catch(() => null);
              if (photo?.ok) await cacheJson(`ticket-photo:${ticket.id}`, ticket.photo_path);
            }
          })
          .catch(() => undefined);
      })
      .catch(async (err: Error) => {
        const driverId = window.localStorage.getItem("yc_driver_id") || "";
        const cached = driverId ? await readCachedJson<HomePayload>(`home:${driverId}`) : undefined;
        if (cached) {
          setHome(cached);
          return;
        }
        setError(err.message);
      });
  }, []);

  const driver = home?.driver ?? null;
  const machines = useMemo(() => home?.machines ?? [], [home]);

  useEffect(() => {
    if (!driver) return;
    const assigned = new Set(driver.assigned_machine_ids);
    const stored = window.localStorage.getItem(`yc_last_machine:${driver.id}`) || "";
    listOutbox(driver.id)
      .then((rows) => {
        const queued = rows
          .filter((row) => assigned.has(row.payload.machine_id))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
        const serverLast = home?.last_machine_id && assigned.has(home.last_machine_id) ? home.last_machine_id : "";
        const next =
          (queued && (!serverLast || queued.createdAt > (machines.find((m) => m.id === serverLast)?.latest_check?.date_time || ""))
            ? queued.payload.machine_id
            : "") ||
          (stored && assigned.has(stored) ? stored : "") ||
          serverLast ||
          machines[0]?.id ||
          "";
        setSelectedId(next);
        if (next) window.localStorage.setItem(`yc_last_machine:${driver.id}`, next);
      })
      .catch(() => {
        setSelectedId(machines[0]?.id || "");
      });
  }, [driver, home?.last_machine_id, machines]);

  const selected = machines.find((machine) => machine.id === selectedId) ?? null;

  useEffect(() => {
    if (!driver || !selected) {
      setDraftMachine("");
      return;
    }
    loadDraft(`${driver.id}:${selected.id}`)
      .then((draft) => {
        const meaningful = Boolean(
          draft &&
            (draft.notes ||
              draft.engineHours ||
              Object.values(draft.drafts).some((item) => item.result)),
        );
        setDraftMachine(meaningful ? selected.id : "");
      })
      .catch(() => setDraftMachine(""));
  }, [driver, selected]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return machines;
    return machines.filter((machine) =>
      [machine.id, machine.name, machine.make_model, machine.registration]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [machines, query]);

  const openDefects = home?.defects.filter((defect) => defect.machine_id === selected?.id) ?? [];
  const [compliance, setCompliance] = useState<{ mot: string; tax: string } | null>(null);

  useEffect(() => {
    if (!selected || (selected.vehicle_class !== "Van" && selected.vehicle_class !== "Lorry")) {
      setCompliance(null);
      return;
    }
    api<{ mot: string; tax: string }>(`/api/machines/${encodeURIComponent(selected.id)}/compliance`)
      .then(setCompliance)
      .catch(() => setCompliance({ mot: "unknown", tax: "unknown" }));
  }, [selected]);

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

      {selected && (
        <article className="yard-card p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="display text-4xl">{selected.id}</div>
            <ClassBadge value={selected.vehicle_class} />
          </div>
          <div className="font-bold text-xl">{selected.name}</div>
          <p className="text-[var(--ink-soft)]">
            {selected.make_model}
            {selected.registration ? ` · ${selected.registration}` : ""}
          </p>
          <p>
            {meterReading(selected.vehicle_class, currentReading(selected), currentReading(selected))}
          </p>
          {selected && (selected.vehicle_class === "Van" || selected.vehicle_class === "Lorry") && !selected.registration && (
            <label className="block font-bold">
              Confirm registration
              <input
                className="yard-input mt-1"
                defaultValue=""
                onBlur={(event) => {
                  const registration = event.target.value;
                  if (!registration.trim()) return;
                  api(`/api/machines/${encodeURIComponent(selected.id)}/compliance`, {
                    method: "POST",
                    body: JSON.stringify({ registration }),
                  }).catch(() => undefined);
                }}
              />
            </label>
          )}
          {compliance && (
            <div className="grid grid-cols-2 gap-3">
              <p className={`rounded-xl p-3 text-xl font-extrabold ${compliance.mot === "tick" ? "bg-[var(--green-bg)] text-[var(--green)]" : "bg-[var(--red-bg)] text-[var(--red)]"}`}>
                MOT&apos;d {compliance.mot === "tick" ? "✓" : compliance.mot === "cross" ? "✗" : "—"}
              </p>
              <p className={`rounded-xl p-3 text-xl font-extrabold ${compliance.tax === "tick" ? "bg-[var(--green-bg)] text-[var(--green)]" : "bg-[var(--red-bg)] text-[var(--red)]"}`}>
                Taxed {compliance.tax === "tick" ? "✓" : compliance.tax === "cross" ? "✗" : "—"}
              </p>
              {(compliance.mot !== "tick" || compliance.tax !== "tick") && (
                <p className="col-span-2 font-bold">
                  {compliance.mot === "unknown" || compliance.tax === "unknown"
                    ? "Not checked - office to confirm"
                    : "Tell the office before driving"}
                </p>
              )}
            </div>
          )}
          {selected.status === "Stopped" && (
            <p className="rounded-xl bg-[var(--red-bg)] p-3 text-lg font-extrabold text-[var(--red)]">
              DO NOT USE
            </p>
          )}
          <p>
            {selected.latest_check
              ? `Last checked ${formatDateTime(selected.latest_check.date_time)} by ${selected.latest_check.operator_name}`
              : "Not checked yet"}
          </p>
          {selected.checked_today && selected.latest_check && (
            <p className="font-bold">Already checked today by {selected.latest_check.operator_name}. You can still do another check.</p>
          )}
          <p>
            Open defects: {openDefects.length === 0 ? "none" : openDefects.map((defect) => defect.description).join("; ")}
          </p>
          {selected.service_prediction && <p>{selected.service_prediction.pill}</p>}
          {draftMachine === selected.id && (
            <Link href={`/operator/check/${selected.id}`} className="yard-btn yard-btn-dark yard-btn-xl w-full">
              Continue check
            </Link>
          )}
          <Link
            href={`/operator/check/${selected.id}`}
            className="yard-btn yard-btn-primary yard-btn-xl w-full"
            onClick={() => driver && window.localStorage.setItem(`yc_last_machine:${driver.id}`, selected.id)}
          >
            Start check: {selected.id}
          </Link>
        </article>
      )}

      {driver && machines.length === 0 && (
        <p className="yard-card p-4">No machines assigned to this driver.</p>
      )}

      {driver && machines.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" className="yard-btn yard-btn-dark yard-btn-xl" onClick={() => setScanOpen(true)}>
            Scan QR
          </button>
          <button
            type="button"
            className="yard-btn yard-btn-ghost yard-btn-xl"
            onClick={() => document.getElementById("my-machines")?.scrollIntoView({ behavior: "smooth" })}
          >
            My machines
          </button>
        </div>
      )}

      {driver && machines.length > 0 && (
        <section id="my-machines" className="space-y-3">
          <h2 className="display text-3xl">My machines</h2>
          <input
            className="yard-input"
            placeholder="Search your machines"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {visible.map((machine) => (
            <button
              key={machine.id}
              type="button"
              className="yard-card p-4 w-full text-left"
              onClick={() => {
                setSelectedId(machine.id);
                window.localStorage.setItem(`yc_last_machine:${driver.id}`, machine.id);
              }}
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="display text-3xl">{machine.id}</div>
                <ClassBadge value={machine.vehicle_class} />
              </div>
              <div className="font-bold">{machine.name}</div>
              <div className="text-sm text-[var(--ink-soft)]">
                {machine.checked_today ? "Checked today" : "Not checked today"}
                {machine.service_prediction ? ` · ${machine.service_prediction.pill}` : ""}
              </div>
            </button>
          ))}
        </section>
      )}

      {scanOpen && driver && (
        <QrScanner
          assignedIds={driver.assigned_machine_ids}
          onClose={() => setScanOpen(false)}
          onMachine={(machineId) => {
            setSelectedId(machineId);
            window.localStorage.setItem(`yc_last_machine:${driver.id}`, machineId);
            setScanOpen(false);
          }}
        />
      )}
    </div>
  );
}
