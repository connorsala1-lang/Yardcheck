"use client";

import { useEffect, useMemo, useState } from "react";
import { LockedCheckSheet } from "@/components/LockedCheckSheet";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { ClassBadge } from "@/components/ClassBadge";
import { api, uploadPhoto } from "@/lib/api";
import { meterLabel, meterReading } from "@/lib/format";
import {
  cacheJson,
  clearDraft,
  compressImage,
  draftKey,
  loadDraft,
  putOutboxItem,
  readCachedJson,
  saveDraft,
  savePhotoBlob,
} from "@/lib/offline-store";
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
  photo_id?: string;
};

const emptyDraft = (): DraftItem => ({
  result: "",
  orange_note: "",
  red_severity: "",
  red_description: "",
  photo_url: "",
  photo_busy: false,
  photo_id: undefined,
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
  const [lockedDriver, setLockedDriver] = useState(false);
  const [offlineBanner, setOfflineBanner] = useState("");
  const [pendingLock, setPendingLock] = useState(false);
  const [pendingKey, setPendingKey] = useState("");

  useEffect(() => {
    Promise.all([
      api<{ user: { role: string; driver_id?: string }; driver: Driver | null }>("/api/auth/me"),
      api<{ drivers: Driver[] }>("/api/drivers"),
      api<{ machines: Machine[] }>("/api/machines"),
    ])
      .then(async ([session, driverData, machineData]) => {
        setDrivers(driverData.drivers);
        setMachines(machineData.machines);
        if (session.user.role === "driver" && session.driver) {
          window.localStorage.setItem("yc_driver_id", session.driver.id);
          await cacheJson(`driver:${session.driver.id}`, session.driver);
          await cacheJson(`machines:${session.driver.id}`, machineData.machines);
          setLockedDriver(true);
          setDriverId(session.driver.id);
          setAllFleet(false);
          if (
            initialMachineId &&
            !session.driver.assigned_machine_ids.includes(initialMachineId)
          ) {
            setError(
              "This machine is not assigned to your profile. Ask the office if you need to check it.",
            );
            setMachineId("");
          }
        }
      })
      .catch(async (err: Error) => {
        const driverIdStored = window.localStorage.getItem("yc_driver_id") || "";
        const cachedDriver = driverIdStored
          ? await readCachedJson<Driver>(`driver:${driverIdStored}`)
          : undefined;
        const cachedMachines = driverIdStored
          ? await readCachedJson<Machine[]>(`machines:${driverIdStored}`)
          : undefined;
        if (cachedDriver && cachedMachines) {
          setDrivers([cachedDriver]);
          setMachines(cachedMachines);
          setLockedDriver(true);
          setDriverId(cachedDriver.id);
          setAllFleet(false);
          if (
            initialMachineId &&
            !cachedDriver.assigned_machine_ids.includes(initialMachineId)
          ) {
            setError(
              "This machine is not assigned to your profile. Ask the office if you need to check it.",
            );
            setMachineId("");
          }
          setOfflineBanner("Working offline from the last saved vehicle list.");
          return;
        }
        setError(err.message);
      });
  }, [initialMachineId]);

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
    const machineIdForSheet = selectedMachine.id;
    api<{ items: CheckItemMaster[] }>(
      `/api/check-items?machine_id=${encodeURIComponent(machineIdForSheet)}`,
    )
      .then(async (data) => {
        if (driverId) await cacheJson(`items:${driverId}:${machineIdForSheet}`, data.items);
        setItems(data.items);
        const next: Record<number, DraftItem> = {};
        for (const item of data.items) next[item.item_order] = emptyDraft();
        const saved = driverId ? await loadDraft(draftKey(driverId, machineIdForSheet)) : undefined;
        if (saved) {
          setEngineHours(saved.engineHours);
          setNotes(saved.notes);
          for (const item of data.items) {
            if (saved.drafts[item.item_order]) {
              next[item.item_order] = {
                ...emptyDraft(),
                ...saved.drafts[item.item_order],
                result: (saved.drafts[item.item_order].result || "") as DraftItem["result"],
                red_severity: (saved.drafts[item.item_order].red_severity || "") as DraftItem["red_severity"],
                photo_busy: false,
              };
            }
          }
        }
        setDrafts(next);
      })
      .catch(async (err: Error) => {
        const cached = driverId
          ? await readCachedJson<CheckItemMaster[]>(`items:${driverId}:${machineIdForSheet}`)
          : undefined;
        if (cached) {
          setItems(cached);
          const next: Record<number, DraftItem> = {};
          for (const item of cached) next[item.item_order] = emptyDraft();
          const saved = driverId ? await loadDraft(draftKey(driverId, machineIdForSheet)) : undefined;
          if (saved) {
            setEngineHours(saved.engineHours);
            setNotes(saved.notes);
            for (const item of cached) {
              if (saved.drafts[item.item_order]) {
                next[item.item_order] = {
                ...emptyDraft(),
                ...saved.drafts[item.item_order],
                result: (saved.drafts[item.item_order].result || "") as DraftItem["result"],
                red_severity: (saved.drafts[item.item_order].red_severity || "") as DraftItem["red_severity"],
                photo_busy: false,
              };
              }
            }
          }
          setDrafts(next);
          setOfflineBanner("Working offline from the last saved check sheet.");
          return;
        }
        setError(err.message);
      });
  }, [selectedMachine, driverId]);

  useEffect(() => {
    const onSynced = (event: Event) => {
      const detail = (event as CustomEvent<{ checkId: string; idempotencyKey: string }>).detail;
      if (!pendingKey || detail.idempotencyKey !== pendingKey) return;
      api<{ check: PrestartCheckDetail }>(`/api/checks/${encodeURIComponent(detail.checkId)}`)
        .then((data) => {
          setSubmitted(data.check);
          setPendingLock(false);
          setOfflineBanner("");
        })
        .catch(() => undefined);
    };
    window.addEventListener("yardcheck-synced", onSynced);
    return () => window.removeEventListener("yardcheck-synced", onSynced);
  }, [pendingKey]);

  useEffect(() => {
    if (!driverId || !machineId || items.length === 0 || submitted) return;
    const handle = window.setTimeout(() => {
      saveDraft({
        key: draftKey(driverId, machineId),
        driverId,
        machineId,
        engineHours,
        notes,
        drafts,
        updatedAt: new Date().toISOString(),
      }).catch(() => undefined);
    }, 250);
    return () => window.clearTimeout(handle);
  }, [driverId, machineId, engineHours, notes, drafts, items.length, submitted]);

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
      const compressed = await compressImage(file);
      const photoId = crypto.randomUUID();
      await savePhotoBlob({ id: photoId, blob: compressed, mime: "image/jpeg" });
      const preview = URL.createObjectURL(compressed);
      if (!navigator.onLine) {
        updateDraft(order, { photo_url: preview, photo_id: photoId, photo_busy: false });
        return;
      }
      try {
        const url = await uploadPhoto(new File([compressed], "defect.jpg", { type: "image/jpeg" }));
        updateDraft(order, { photo_url: url, photo_id: photoId, photo_busy: false });
      } catch {
        updateDraft(order, { photo_url: preview, photo_id: photoId, photo_busy: false });
      }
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
        photo_url: draft.photo_url?.startsWith("blob:") ? undefined : draft.photo_url || undefined,
      });
    }
    const idempotencyKey = crypto.randomUUID();
    const payload = {
      machine_id: selectedMachine.id,
      driver_id: selectedDriver?.id ?? null,
      operator_name: operator,
      engine_hours: Number(engineHours),
      notes,
      items: payloadItems,
      idempotency_key: idempotencyKey,
    };
    const queueOffline = async () => {
      await putOutboxItem({
        id: idempotencyKey,
        driverId: selectedDriver?.id || driverId,
        createdAt: new Date().toISOString(),
        payload: {
          ...payload,
          items: items.map((item) => {
            const draft = drafts[item.item_order]!;
            return {
              master_item_id: item.id,
              item_order: item.item_order,
              check_item: item.check_item,
              result: draft.result,
              orange_note: draft.orange_note,
              red_severity: draft.red_severity || undefined,
              red_description: draft.red_description,
              photo_url: draft.photo_url?.startsWith("blob:") ? undefined : draft.photo_url || undefined,
              photo_id: draft.photo_id,
            };
          }),
        },
        machine: selectedMachine,
        driver: selectedDriver,
        status: "pending",
      });
      if (selectedDriver?.id) await clearDraft(draftKey(selectedDriver.id, selectedMachine.id));
      setPendingLock(true);
      setPendingKey(idempotencyKey);
      setOfflineBanner("Saved on phone - will send when you have signal");
      setSubmitted({
        id: `LOCAL-${idempotencyKey.slice(0, 8)}`,
        date_time: new Date().toISOString(),
        machine_id: selectedMachine.id,
        driver_id: selectedDriver?.id ?? null,
        operator_name: operator,
        engine_hours: Number(engineHours),
        overall_status: payloadItems.some((item) => item.result === "Red")
          ? "Red"
          : payloadItems.some((item) => item.result === "Orange")
            ? "Orange"
            : "Green",
        defect_flagged: payloadItems.some((item) => item.result === "Red"),
        defect_severity: null,
        notes: notes || null,
        machine_name: selectedMachine.name,
        machine_category: selectedMachine.category,
        machine_vehicle_class: selectedMachine.vehicle_class,
        machine_make_model: selectedMachine.make_model,
        machine_registration: selectedMachine.registration,
        items: payloadItems.map((item, index) => ({
          id: index + 1,
          check_id: `LOCAL-${idempotencyKey.slice(0, 8)}`,
          master_item_id: item.master_item_id,
          item_order: item.item_order,
          check_item: item.check_item,
          result: item.result,
          orange_note: item.orange_note ?? null,
          red_severity: item.red_severity ?? null,
          red_description: item.red_description ?? null,
          photo_url: drafts[item.item_order]?.photo_url || null,
        })),
      });
    };
    setBusy(true);
    try {
      if (!navigator.onLine) {
        await queueOffline();
        return;
      }
      const data = await api<{ check: PrestartCheckDetail }>("/api/checks", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (selectedDriver?.id) await clearDraft(draftKey(selectedDriver.id, selectedMachine.id));
      setSubmitted(data.check);
    } catch (err) {
      try {
        await queueOffline();
      } catch {
        setError(err instanceof Error ? err.message : "Could not submit check");
      }
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    return (
      <div className="space-y-3">
        {pendingLock && (
          <p className="rounded-xl bg-[var(--orange-bg)] p-3 font-bold text-[var(--orange)]">
            Saved on phone - will send when you have signal
          </p>
        )}
        <LockedCheckSheet
          check={submitted}
          driver={selectedDriver}
          machine={selectedMachine}
          operatorMode={operatorMode}
        />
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

      {offlineBanner && (
        <p className="rounded-xl bg-[var(--orange-bg)] p-3 font-bold text-[var(--orange)]">
          {offlineBanner}
        </p>
      )}

      <section className="yard-card p-4 space-y-3">
        {lockedDriver || operatorMode ? (
          <div className="rounded-xl bg-[#f7f1e4] p-3">
            <div className="text-sm font-bold">Driver profile</div>
            <div className="font-extrabold">{selectedDriver?.name ?? "Signed-in driver"}</div>
            <div className="text-sm text-[var(--ink-soft)]">{selectedDriver?.primary_site}</div>
          </div>
        ) : (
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
        )}
        {!operatorMode && !lockedDriver && (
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
            disabled={Boolean(initialMachineId) || lockedDriver}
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
                <article key={`${item.custom ? "custom" : "master"}-${item.id}`} className="yard-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-extrabold text-[var(--amber)]">
                        {item.custom
                          ? item.category_group || "Office Custom Checks"
                          : item.item_order}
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
                    )
                      .filter(([value]) => !(item.critical_stop_work && value === "NA"))
                      .map(([value, label, hint, klass]) => (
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
