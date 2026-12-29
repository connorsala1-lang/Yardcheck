"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckPdfButton } from "@/components/CheckPdf";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import {
  FLEET_SECTIONS,
  compliancePriority,
  fleetSectionForMachine,
  machineDueEntries,
  machineMatchesSearch,
  priorityLabel,
  sortMachinesByUrgency,
  type CompliancePriority,
} from "@/lib/fleet";
import { suggestServiceInterval } from "@/lib/service-prediction";
import type { Driver, FleetSection, Machine } from "@/lib/types";

const PRIORITY_STYLES: Record<CompliancePriority, string> = {
  overdue: "bg-[var(--red-bg)] text-[var(--red)]",
  due_14: "bg-[var(--red-bg)] text-[var(--red)]",
  due_30: "bg-[var(--orange-bg)] text-[var(--orange)]",
  ok: "bg-[var(--green-bg)] text-[var(--green)]",
};

type DateDraft = {
  mot_due_date: string;
  service_due_date: string;
  pmi_6wk_due_date: string;
  loler_due_date: string;
  puwer_due_date: string;
  current_reading: string;
  next_service_reading: string;
  service_interval_units: string;
};

function draftFromMachine(machine: Machine): DateDraft {
  return {
    mot_due_date: machine.mot_due_date ?? "",
    service_due_date: machine.service_due_date ?? "",
    pmi_6wk_due_date: machine.pmi_6wk_due_date ?? machine.pmi_due_date ?? "",
    loler_due_date: machine.loler_due_date ?? "",
    puwer_due_date: machine.puwer_due_date ?? "",
    current_reading: String(machine.current_reading ?? machine.service_prediction?.current_reading ?? ""),
    next_service_reading: String(
      machine.next_service_reading ?? machine.service_prediction?.next_service_reading ?? "",
    ),
    service_interval_units: String(
      machine.service_interval_units ?? machine.service_prediction?.service_interval_units ?? "",
    ),
  };
}

export function FleetComplianceBoard({
  machines,
  drivers,
  onMachineUpdated,
  heading = "Fleet compliance",
  onEdit,
  onQr,
}: {
  machines: Machine[];
  drivers: Driver[];
  onMachineUpdated: (machine: Machine) => void;
  heading?: string;
  onEdit?: (machine: Machine) => void;
  onQr?: (machine: Machine) => void;
}) {
  const [section, setSection] = useState<FleetSection>("all");
  const [query, setQuery] = useState("");
  const [drafts, setDrafts] = useState<Record<string, DateDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const searched = useMemo(
    () => machines.filter((machine) => machineMatchesSearch(machine, query, drivers)),
    [drivers, machines, query],
  );

  const counts = useMemo(() => {
    const next: Record<FleetSection, number> = {
      all: searched.length,
      excavators: 0,
      rollers: 0,
      dumpers: 0,
      other_plant: 0,
      lorries: 0,
      vans: 0,
    };
    for (const machine of searched) next[fleetSectionForMachine(machine)] += 1;
    return next;
  }, [searched]);

  const visible = useMemo(() => {
    const filtered =
      section === "all"
        ? searched
        : searched.filter((machine) => fleetSectionForMachine(machine) === section);
    return sortMachinesByUrgency(filtered);
  }, [searched, section]);

  function draftFor(machine: Machine): DateDraft {
    return drafts[machine.id] ?? draftFromMachine(machine);
  }

  async function saveDates(machine: Machine) {
    const draft = draftFor(machine);
    setSavingId(machine.id);
    setError("");
    try {
      const data = await api<{ machine: Machine }>(`/api/machines/${machine.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          mot_due_date: draft.mot_due_date || null,
          service_due_date: draft.service_due_date || null,
          pmi_due_date: draft.pmi_6wk_due_date || null,
          pmi_6wk_due_date: draft.pmi_6wk_due_date || null,
          loler_due_date: draft.loler_due_date || null,
          puwer_due_date: draft.puwer_due_date || null,
          current_reading: draft.current_reading === "" ? null : Number(draft.current_reading),
          next_service_reading:
            draft.next_service_reading === "" ? null : Number(draft.next_service_reading),
          service_interval_units:
            draft.service_interval_units === "" ? null : Number(draft.service_interval_units),
        }),
      });
      onMachineUpdated(data.machine);
      setDrafts((current) => {
        const next = { ...current };
        delete next[machine.id];
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save compliance dates");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
            Coming due
          </p>
          <h2 className="display text-3xl">{heading}</h2>
        </div>
        <input
          className="yard-input max-w-md"
          placeholder="Search asset ID, reg, make/model or site"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {FLEET_SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`yard-btn !min-h-10 whitespace-nowrap ${
              section === item.id ? "yard-btn-dark" : "yard-btn-ghost"
            }`}
            onClick={() => setSection(item.id)}
          >
            {item.label} ({counts[item.id]})
          </button>
        ))}
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <div className="grid gap-3">
        {visible.map((machine) => {
          const priority = compliancePriority(machine);
          const dues = machineDueEntries(machine);
          const draft = draftFor(machine);
          const dirty =
            JSON.stringify(draft) !== JSON.stringify(draftFromMachine(machine));
          return (
            <article key={machine.id} className="yard-card p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="display text-3xl">{machine.id}</div>
                    <ClassBadge value={machine.vehicle_class} />
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold uppercase ${PRIORITY_STYLES[priority]}`}
                    >
                      {priorityLabel(priority)}
                    </span>
                  </div>
                  <div className="font-bold">
                    {machine.name} · {machine.make_model}
                    {machine.registration ? ` · ${machine.registration}` : ""}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {dues.map((due) => (
                      <span
                        key={`${machine.id}-${due.kind}`}
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold uppercase ${
                          due.days < 0 || due.days <= 14
                            ? "bg-[var(--red-bg)] text-[var(--red)]"
                            : due.days <= 30
                              ? "bg-[var(--orange-bg)] text-[var(--orange)]"
                              : "bg-[var(--green-bg)] text-[var(--green)]"
                        }`}
                      >
                        {due.badge}
                      </span>
                    ))}
                    {dues.length === 0 && (
                      <span className="text-sm text-[var(--ink-soft)]">No due dates set</span>
                    )}
                    {machine.service_prediction && (
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold uppercase ${
                          machine.service_prediction.status === "OVERDUE"
                            ? "bg-[var(--red-bg)] text-[var(--red)]"
                            : machine.service_prediction.status === "DUE SOON"
                              ? "bg-[var(--orange-bg)] text-[var(--orange)]"
                              : "bg-[var(--green-bg)] text-[var(--green)]"
                        }`}
                      >
                        {machine.service_prediction.pill}
                      </span>
                    )}
                  </div>
                  {machine.service_prediction && (
                    <p className="mt-2 text-sm text-[var(--ink-soft)]">
                      Current {Math.round(machine.service_prediction.current_reading).toLocaleString("en-GB")}{" "}
                      {machine.service_prediction.usage_unit} · Next service{" "}
                      {Math.round(machine.service_prediction.next_service_reading).toLocaleString("en-GB")}{" "}
                      {machine.service_prediction.usage_unit}
                      {machine.service_prediction.predicted_service_date
                        ? ` · Predicted ${formatDate(machine.service_prediction.predicted_service_date)}`
                        : ""}
                    </p>
                  )}
                </div>
                <StatusBadge value={machine.status} />
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {machine.vehicle_class === "Van" || machine.vehicle_class === "Lorry" ? (
                  <>
                    <label className="block text-sm font-bold">
                      MOT due
                      <input
                        type="date"
                        className="yard-input mt-1"
                        value={draft.mot_due_date}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [machine.id]: { ...draft, mot_due_date: event.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="block text-sm font-bold">
                      Service due
                      <input
                        type="date"
                        className="yard-input mt-1"
                        value={draft.service_due_date}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [machine.id]: {
                              ...draft,
                              service_due_date: event.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    {machine.vehicle_class === "Lorry" && (
                      <label className="block text-sm font-bold">
                        6-weekly PMI due
                        <input
                          type="date"
                          className="yard-input mt-1"
                          value={draft.pmi_6wk_due_date}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [machine.id]: {
                                ...draft,
                                pmi_6wk_due_date: event.target.value,
                              },
                            }))
                          }
                        />
                      </label>
                    )}
                  </>
                ) : (
                  <>
                    <label className="block text-sm font-bold">
                      Service due
                      <input
                        type="date"
                        className="yard-input mt-1"
                        value={draft.service_due_date}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [machine.id]: {
                              ...draft,
                              service_due_date: event.target.value,
                            },
                          }))
                        }
                      />
                    </label>
                    <label className="block text-sm font-bold">
                      LOLER due
                      <input
                        type="date"
                        className="yard-input mt-1"
                        value={draft.loler_due_date}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [machine.id]: { ...draft, loler_due_date: event.target.value },
                          }))
                        }
                      />
                    </label>
                    <label className="block text-sm font-bold">
                      PUWER due
                      <input
                        type="date"
                        className="yard-input mt-1"
                        value={draft.puwer_due_date}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [machine.id]: { ...draft, puwer_due_date: event.target.value },
                          }))
                        }
                      />
                    </label>
                  </>
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                <label className="block text-sm font-bold">
                  Current {machine.service_prediction?.usage_unit ?? "reading"}
                  <input
                    className="yard-input mt-1"
                    inputMode="decimal"
                    value={draft.current_reading}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [machine.id]: { ...draft, current_reading: event.target.value },
                      }))
                    }
                  />
                </label>
                <label className="block text-sm font-bold">
                  Next service target
                  <input
                    className="yard-input mt-1"
                    inputMode="decimal"
                    value={draft.next_service_reading}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [machine.id]: { ...draft, next_service_reading: event.target.value },
                      }))
                    }
                  />
                </label>
                <label className="block text-sm font-bold">
                  Service interval
                  <input
                    className="yard-input mt-1"
                    inputMode="numeric"
                    value={draft.service_interval_units}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [machine.id]: { ...draft, service_interval_units: event.target.value },
                      }))
                    }
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="yard-btn yard-btn-primary !min-h-10"
                  disabled={!dirty || savingId === machine.id}
                  onClick={() => saveDates(machine)}
                >
                  {savingId === machine.id ? "Saving…" : "Save dates"}
                </button>
                <button
                  type="button"
                  className="yard-btn yard-btn-ghost !min-h-10"
                  onClick={() => {
                    const suggestion = suggestServiceInterval(machine.make_model, machine.category);
                    setDrafts((current) => ({
                      ...current,
                      [machine.id]: {
                        ...draft,
                        service_interval_units: String(suggestion.interval_units),
                      },
                    }));
                  }}
                >
                  Suggest for model
                </button>
                <button
                  type="button"
                  className="yard-btn yard-btn-dark !min-h-10"
                  disabled={savingId === machine.id}
                  onClick={async () => {
                    setSavingId(machine.id);
                    setError("");
                    try {
                      const data = await api<{ machine: Machine }>(
                        `/api/machines/${machine.id}/mark-serviced`,
                        { method: "POST" },
                      );
                      onMachineUpdated(data.machine);
                      setDrafts((current) => {
                        const next = { ...current };
                        delete next[machine.id];
                        return next;
                      });
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not mark serviced");
                    } finally {
                      setSavingId(null);
                    }
                  }}
                >
                  Mark Serviced
                </button>
                <CheckPdfButton check={machine.latest_check} compact />
                <Link href={`/fleet/${machine.id}`} className="yard-btn yard-btn-ghost !min-h-10">
                  Details
                </Link>
                <Link href={`/check/${machine.id}`} className="yard-btn yard-btn-ghost !min-h-10">
                  Open check
                </Link>
                {onEdit && (
                  <button
                    type="button"
                    className="yard-btn yard-btn-ghost !min-h-10"
                    onClick={() => onEdit(machine)}
                  >
                    Edit
                  </button>
                )}
                {onQr && (
                  <button
                    type="button"
                    className="yard-btn yard-btn-dark !min-h-10"
                    onClick={() => onQr(machine)}
                  >
                    Print QR Cab Sticker
                  </button>
                )}
                <span className="self-center text-xs text-[var(--ink-soft)]">
                  Next due {dues[0] ? `${dues[0].badge} · ${formatDate(dues[0].date)}` : "none"}
                </span>
              </div>
            </article>
          );
        })}
        {visible.length === 0 && (
          <p className="text-sm text-[var(--ink-soft)]">No assets match this filter.</p>
        )}
      </div>
    </section>
  );
}
