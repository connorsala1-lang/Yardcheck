"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { ClassBadge } from "@/components/ClassBadge";
import { StatusBadge } from "@/components/StatusBadge";
import { api, uploadPhoto } from "@/lib/api";
import { formatDateTime, meterLabel, meterReading } from "@/lib/format";
import type {
  CheckItemMaster,
  CheckResult,
  CheckSubmitItem,
  DefectSeverity,
  Driver,
  Machine,
  PrestartCheckDetail,
} from "@/lib/types";

type DraftItem = {
  result: CheckResult | "";
  orange_note: string;
  red_severity: DefectSeverity | "";
  red_description: string;
  photo_url: string;
  photo_busy: boolean;
};

const emptyDraft = (): DraftItem => ({
  result: "",
  orange_note: "",
  red_severity: "",
  red_description: "",
  photo_url: "",
  photo_busy: false,
});

export function CheckSheet({
  initialMachineId,
  initialDriverId,
  operatorMode = false,
}: {
  initialMachineId?: string;
  initialDriverId?: string;
  operatorMode?: boolean;
}) {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [driverId, setDriverId] = useState(initialDriverId ?? (operatorMode ? "DRV-01" : ""));
  const [allFleet, setAllFleet] = useState(!operatorMode && !initialDriverId);
  const [machineId, setMachineId] = useState(initialMachineId ?? "");
  const [items, setItems] = useState<CheckItemMaster[]>([]);
  const [drafts, setDrafts] = useState<Record<number, DraftItem>>({});
  const [engineHours, setEngineHours] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState<PrestartCheckDetail | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    Promise.all([
      api<{ drivers: Driver[] }>("/api/drivers"),
      api<{ machines: Machine[] }>("/api/machines"),
    ])
      .then(([driverData, machineData]) => {
        setDrivers(driverData.drivers);
        setMachines(machineData.machines);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const selectedDriver = drivers.find((driver) => driver.id === driverId) ?? null;
  const selectedMachine = machines.find((machine) => machine.id === machineId) ?? null;

  const visibleMachines = useMemo(() => {
    if (operatorMode) {
      if (!selectedDriver) return [];
      return machines.filter(
        (machine) =>
          selectedDriver.assigned_machine_ids.includes(machine.id) ||
          machine.id === machineId,
      );
    }
    if (allFleet || !selectedDriver) return machines;
    return machines.filter(
      (machine) =>
        selectedDriver.assigned_machine_ids.includes(machine.id) ||
        machine.id === machineId,
    );
  }, [allFleet, machines, selectedDriver, machineId, operatorMode]);

  useEffect(() => {
    if (!selectedMachine) {
      setItems([]);
      return;
    }
    setEngineHours(
      String(
        selectedMachine.vehicle_class === "Plant"
          ? selectedMachine.current_hours
          : (selectedMachine.current_mileage ?? 0),
      ),
    );
    api<{ items: CheckItemMaster[] }>(
      `/api/check-items?category=${encodeURIComponent(selectedMachine.category)}`,
    )
      .then((data) => {
        setItems(data.items);
        const next: Record<number, DraftItem> = {};
        for (const item of data.items) next[item.item_order] = emptyDraft();
        setDrafts(next);
      })
      .catch((err: Error) => setError(err.message));
  }, [selectedMachine]);

  const answered = items.filter((item) => drafts[item.item_order]?.result).length;

  function updateDraft(order: number, patch: Partial<DraftItem>) {
    setDrafts((current) => ({
      ...current,
      [order]: { ...(current[order] ?? emptyDraft()), ...patch },
    }));
  }

  async function onPhoto(order: number, file: File | undefined) {
    if (!file) return;
    updateDraft(order, { photo_busy: true });
    try {
      const url = await uploadPhoto(file);
      updateDraft(order, { photo_url: url, photo_busy: false });
    } catch (err) {
      updateDraft(order, { photo_busy: false });
      setError(err instanceof Error ? err.message : "Photo upload failed");
    }
  }

  async function submit() {
    setError("");
    if (!selectedMachine) {
      setError("Choose a machine first");
      return;
    }
    const operator = selectedDriver?.name ?? "";
    if (!operator) {
      setError("Choose the driver profile before submitting");
      return;
    }
    const payloadItems: CheckSubmitItem[] = [];
    for (const item of items) {
      const draft = drafts[item.item_order];
      if (!draft?.result) {
        setError(`Answer item ${item.item_order}: ${item.check_item}`);
        return;
      }
      payloadItems.push({
        master_item_id: item.id,
        item_order: item.item_order,
        check_item: item.check_item,
        result: draft.result,
        orange_note: draft.orange_note,
        red_severity: draft.red_severity || undefined,
        red_description: draft.red_description,
        photo_url: draft.photo_url || undefined,
      });
    }
    setBusy(true);
    try {
      const data = await api<{ check: PrestartCheckDetail }>("/api/checks", {
        method: "POST",
        body: JSON.stringify({
          machine_id: selectedMachine.id,
          driver_id: selectedDriver?.id ?? null,
          operator_name: operator,
          engine_hours: Number(engineHours),
          notes,
          items: payloadItems,
        }),
      });
      setSubmitted(data.check);
      router.replace(`/checks/${data.check.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit check");
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    return (
      <div className="space-y-4">
        <div className="yard-card p-5">
          <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
            Submitted tick sheet
          </p>
          <h1 className="display text-4xl mt-1">
            {submitted.machine_id} · {submitted.id}
          </h1>
          <div className="mt-3 flex flex-wrap gap-2 items-center">
            <StatusBadge value={submitted.overall_status} />
            <span className="text-sm text-[var(--ink-soft)]">
              {submitted.operator_name} · {formatDateTime(submitted.date_time)} ·{" "}
              {meterReading(
                submitted.machine_vehicle_class,
                submitted.engine_hours,
                submitted.engine_hours,
              )}
            </span>
          </div>
          {submitted.notes && <p className="mt-3">{submitted.notes}</p>}
        </div>
        <div className="space-y-3">
          {submitted.items.map((item) => (
            <article key={item.id} className="yard-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[var(--ink-soft)]">
                    Item {item.item_order}
                  </div>
                  <h2 className="text-lg font-bold leading-snug">{item.check_item}</h2>
                </div>
                <StatusBadge value={item.result} />
              </div>
              {item.result === "Orange" && item.orange_note && (
                <p className="mt-3 rounded-xl bg-[var(--orange-bg)] p-3 text-[var(--orange)]">
                  Watchlist: {item.orange_note}
                </p>
              )}
              {item.result === "Red" && (
                <div className="mt-3 rounded-xl bg-[var(--red-bg)] p-3 text-[var(--red)]">
                  <div className="font-bold">{item.red_severity}</div>
                  <p>{item.red_description}</p>
                </div>
              )}
              {item.photo_url && (item.result === "Red" || item.result === "Orange") && (
                <div className="mt-3">
                  <PhotoThumb src={item.photo_url} onOpen={setLightbox} />
                </div>
              )}
            </article>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            href={operatorMode ? "/operator" : "/checks"}
            className="yard-btn yard-btn-dark"
          >
            {operatorMode ? "Back to my machines" : "Check history"}
          </Link>
          <button
            type="button"
            className="yard-btn yard-btn-ghost"
            onClick={() => {
              setSubmitted(null);
              setNotes("");
            }}
          >
            Start another check
          </button>
        </div>
        <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          {operatorMode ? "Operator Mode" : "Daily pre-start"}
        </p>
        <h1 className="display text-4xl">Check sheet</h1>
      </div>

      <section className="yard-card p-4 space-y-3">
        <label className="block">
          <span className="text-sm font-bold">Driver profile</span>
          <select
            className="yard-input mt-1"
            value={driverId}
            onChange={(event) => {
              const next = event.target.value;
              setDriverId(next);
              setAllFleet(!operatorMode && !next);
              const driver = drivers.find((item) => item.id === next);
              if (
                driver &&
                machineId &&
                !driver.assigned_machine_ids.includes(machineId) &&
                !initialMachineId
              ) {
                setMachineId("");
              }
            }}
          >
            {!operatorMode && <option value="">Owner / workshop — all fleet</option>}
            {drivers
              .filter((driver) => driver.active)
              .map((driver) => (
                <option key={driver.id} value={driver.id}>
                  {driver.name} · {driver.primary_site}
                </option>
              ))}
          </select>
        </label>
        {!operatorMode && (
          <label className="flex items-center gap-3 min-h-12">
            <input
              type="checkbox"
              checked={allFleet}
              onChange={(event) => setAllFleet(event.target.checked)}
              className="h-5 w-5"
            />
            <span className="font-semibold">All Fleet (owner / workshop)</span>
          </label>
        )}
        <label className="block">
          <span className="text-sm font-bold">Machine</span>
          <select
            className="yard-input mt-1"
            value={machineId}
            onChange={(event) => setMachineId(event.target.value)}
          >
            <option value="">Select machine</option>
            {visibleMachines.map((machine) => (
              <option key={machine.id} value={machine.id}>
                {machine.id} · {machine.name} · {machine.vehicle_class}
                {machine.category !== machine.vehicle_class ? ` · ${machine.category}` : ""}
              </option>
            ))}
          </select>
        </label>
        {selectedMachine && (
          <div className="rounded-xl bg-[#f7f1e4] p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2 font-bold">
              <ClassBadge value={selectedMachine.vehicle_class} />
              <span>
                {selectedMachine.make_model}
                {selectedMachine.category !== selectedMachine.vehicle_class
                  ? ` · ${selectedMachine.category}`
                  : ""}
                {selectedMachine.registration ? ` · ${selectedMachine.registration}` : ""}
              </span>
            </div>
            <div className="text-[var(--ink-soft)]">
              Last recorded{" "}
              {meterReading(
                selectedMachine.vehicle_class,
                selectedMachine.current_hours,
                selectedMachine.current_mileage,
              )}{" "}
              · {selectedMachine.status}
            </div>
            {selectedMachine.status === "Stopped" && (
              <p className="mt-2 font-bold text-[var(--red)]">
                This machine is STOPPED. Do not put it back to work until the red defect is cleared.
              </p>
            )}
          </div>
        )}
        <label className="block">
          <span className="text-sm font-bold">
            {selectedMachine
              ? meterLabel(selectedMachine.vehicle_class)
              : "Engine hours now"}
          </span>
          <input
            className="yard-input mt-1"
            inputMode="decimal"
            value={engineHours}
            onChange={(event) => setEngineHours(event.target.value)}
          />
        </label>
      </section>

      {selectedMachine && (
        <>
          <div className="flex items-center justify-between text-sm font-bold">
            <span>
              {selectedMachine.vehicle_class === "Lorry"
                ? "UK DVSA lorry walkaround"
                : selectedMachine.vehicle_class === "Van"
                  ? "UK van daily pre-use"
                  : `${selectedMachine.category} sheet`}{" "}
              · {items.length} items
            </span>
            <span>
              {answered}/{items.length} answered
            </span>
          </div>
          <div className="space-y-3">
            {items.map((item) => {
              const draft = drafts[item.item_order] ?? emptyDraft();
              return (
                <article key={item.id} className="yard-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-extrabold text-[var(--amber)]">
                        {item.item_order}
                        {item.critical_stop_work ? " · critical" : ""}
                      </div>
                      <h2 className="text-lg font-bold leading-snug">{item.check_item}</h2>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        ["Green", "Green", "Good", "traffic-green"],
                        ["Orange", "Orange", "Monitor", "traffic-orange"],
                        ["Red", "Red", "Defect", "traffic-red"],
                        ["NA", "N/A", "Not applicable", "traffic-na"],
                      ] as const
                    ).map(([value, label, hint, klass]) => (
                      <button
                        key={value}
                        type="button"
                        className={`traffic ${klass} ${draft.result === value ? "active" : ""}`}
                        onClick={() =>
                          updateDraft(item.item_order, {
                            result: value,
                            ...(value === "Green" || value === "NA"
                              ? {
                                  orange_note: "",
                                  red_severity: "",
                                  red_description: "",
                                  photo_url: "",
                                }
                              : {}),
                          })
                        }
                      >
                        <span className="flex flex-col leading-tight">
                          <span>{label}</span>
                          <span className="text-[11px] font-bold opacity-80">{hint}</span>
                        </span>
                      </button>
                    ))}
                  </div>

                  {draft.result === "Orange" && (
                    <div className="mt-3 rounded-xl border border-orange-300 bg-[var(--orange-bg)] p-3 space-y-2">
                      <label className="block text-sm font-bold text-[var(--orange)]">
                        Fitter watchlist note
                        <textarea
                          className="yard-input mt-1 min-h-20"
                          value={draft.orange_note}
                          onChange={(event) =>
                            updateDraft(item.item_order, { orange_note: event.target.value })
                          }
                          placeholder="What should the fitter watch at next service?"
                        />
                      </label>
                      <label className="block text-sm font-bold">
                        Optional photo
                        <input
                          className="mt-1 block w-full"
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(event) =>
                            onPhoto(item.item_order, event.target.files?.[0])
                          }
                        />
                      </label>
                      {draft.photo_busy && <p className="text-sm">Uploading photo…</p>}
                      {draft.photo_url && (
                        <PhotoThumb src={draft.photo_url} onOpen={setLightbox} />
                      )}
                    </div>
                  )}

                  {draft.result === "Red" && (
                    <div className="mt-3 rounded-xl border border-red-300 bg-[var(--red-bg)] p-3 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          className={`yard-btn ${
                            draft.red_severity === "Safe to use"
                              ? "yard-btn-dark"
                              : "yard-btn-ghost"
                          }`}
                          onClick={() =>
                            updateDraft(item.item_order, { red_severity: "Safe to use" })
                          }
                        >
                          Safe to use
                        </button>
                        <button
                          type="button"
                          className={`yard-btn ${
                            draft.red_severity === "Stop work immediately"
                              ? "yard-btn-danger"
                              : "yard-btn-ghost"
                          }`}
                          onClick={() =>
                            updateDraft(item.item_order, {
                              red_severity: "Stop work immediately",
                            })
                          }
                        >
                          Stop work immediately
                        </button>
                      </div>
                      <label className="block text-sm font-bold text-[var(--red)]">
                        Defect description
                        <textarea
                          className="yard-input mt-1 min-h-20"
                          value={draft.red_description}
                          onChange={(event) =>
                            updateDraft(item.item_order, {
                              red_description: event.target.value,
                            })
                          }
                          placeholder="What is wrong, and where on the machine?"
                        />
                      </label>
                      <label className="block text-sm font-bold">
                        Take / upload photo
                        <input
                          className="mt-1 block w-full"
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={(event) =>
                            onPhoto(item.item_order, event.target.files?.[0])
                          }
                        />
                      </label>
                      {draft.photo_busy && <p className="text-sm">Uploading photo…</p>}
                      {draft.photo_url && (
                        <PhotoThumb src={draft.photo_url} onOpen={setLightbox} />
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <section className="yard-card p-4 space-y-3">
            <label className="block">
              <span className="text-sm font-bold">Shift notes (optional)</span>
              <textarea
                className="yard-input mt-1 min-h-20"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </label>
            {error && (
              <p className="rounded-xl bg-[var(--red-bg)] p-3 font-bold text-[var(--red)]">
                {error}
              </p>
            )}
            <button
              type="button"
              className="yard-btn yard-btn-primary w-full text-lg"
              disabled={busy}
              onClick={submit}
            >
              {busy ? "Saving check…" : "Submit check sheet"}
            </button>
          </section>
        </>
      )}

      {!selectedMachine && error && (
        <p className="rounded-xl bg-[var(--red-bg)] p-3 font-bold text-[var(--red)]">{error}</p>
      )}
      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
