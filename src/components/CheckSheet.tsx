"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CameraButton } from "@/components/CameraButton";
import { ClassBadge } from "@/components/ClassBadge";
import { LockedCheckSheet } from "@/components/LockedCheckSheet";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { api, uploadPhoto } from "@/lib/api";
import { CHECK_SECTIONS, sectionForItem } from "@/lib/check-sections";
import { DEFECT_REASONS, defectDescription, displayRating, itemKey } from "@/lib/check-flow";
import { meterLabel, meterReading } from "@/lib/format";
import {
  cacheJson,
  clearDraft,
  draftKey,
  loadDraft,
  officeDraftKey,
  putOutboxItem,
  readCachedJson,
  saveDraft,
  savePhotoBlob,
} from "@/lib/offline-store";
import { machineNeedsSetup, SETUP_CATEGORIES, type SetupGuess } from "@/lib/machine-setup";
import { currentReading } from "@/lib/reading";
import type {
  CheckItemMaster,
  CheckResult,
  CheckSubmitItem,
  Defect,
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
  reason_code?: string;
  cannot_photo?: boolean;
  answer_source?: string;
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
  const [driverId, setDriverId] = useState(initialDriverId ?? "");
  const [allFleet, setAllFleet] = useState(!operatorMode && !initialDriverId);
  const [machineId, setMachineId] = useState(initialMachineId ?? "");
  const [items, setItems] = useState<CheckItemMaster[]>([]);
  const [drafts, setDrafts] = useState<Record<number, DraftItem>>({});
  const [engineHours, setEngineHours] = useState("");
  const [editingReading, setEditingReading] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState<PrestartCheckDetail | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [lockedDriver, setLockedDriver] = useState(false);
  const [offlineBanner, setOfflineBanner] = useState("");
  const [pendingLock, setPendingLock] = useState(false);
  const [machinePhoto, setMachinePhoto] = useState("");
  const [machinePhotoId, setMachinePhotoId] = useState("");
  const [machinePhotoMissing, setMachinePhotoMissing] = useState("");
  const [openDefects, setOpenDefects] = useState<Defect[]>([]);
  const [defectAnswers, setDefectAnswers] = useState<Record<string, "still_there" | "now_ok" | "worse">>({});
  const [problemOrder, setProblemOrder] = useState<number | null>(null);
  const defectCameraRef = useRef<HTMLInputElement>(null);
  const [startedAt] = useState(() => new Date().toISOString());
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [officeId, setOfficeId] = useState("");
  const [checklistNote, setChecklistNote] = useState("");
  const [setupGuess, setSetupGuess] = useState<SetupGuess | null>(null);
  const [setupFallback, setSetupFallback] = useState("");
  const [setupEditing, setSetupEditing] = useState(false);
  const [setupForm, setSetupForm] = useState({ category: "excavator", make: "", model: "", size: "" });
  const [meterGuess, setMeterGuess] = useState("");

  const ownerKey = driverId || (officeId ? `office:${officeId}` : "office");

  useEffect(() => {
    Promise.all([
      api<{ user: { role: string; id?: string; driver_id?: string }; driver: Driver | null }>("/api/auth/me"),
      api<{ drivers: Driver[] }>("/api/drivers"),
      api<{ machines: Machine[] }>("/api/machines"),
    ])
      .then(async ([session, driverData, machineData]) => {
        setDrivers(driverData.drivers);
        setMachines(machineData.machines);
        if (session.user.role === "office" && session.user.id) setOfficeId(session.user.id);
        if (session.user.role === "driver" && session.driver) {
          window.localStorage.setItem("yc_driver_id", session.driver.id);
          setLockedDriver(true);
          setDriverId(session.driver.id);
          setAllFleet(false);
          if (initialMachineId && !session.driver.assigned_machine_ids.includes(initialMachineId)) {
            setError("This machine is not assigned to your profile. Ask the office if you need to check it.");
            setMachineId("");
          }
        }
      })
      .catch(async (err: Error) => {
        const stored = window.localStorage.getItem("yc_driver_id") || "";
        const cachedDriver = stored ? await readCachedJson<Driver>(`driver:${stored}`) : undefined;
        const cachedMachines = stored ? await readCachedJson<Machine[]>(`machines:${stored}`) : undefined;
        if (cachedDriver && cachedMachines) {
          setDrivers([cachedDriver]);
          setMachines(cachedMachines);
          setLockedDriver(true);
          setDriverId(cachedDriver.id);
          return;
        }
        setError(err.message);
      });
  }, [initialMachineId]);

  const selectedDriver = drivers.find((driver) => driver.id === driverId) ?? null;
  const selectedMachine = machines.find((machine) => machine.id === machineId) ?? null;

  useEffect(() => {
    if (!selectedMachine) {
      setItems([]);
      return;
    }
    setEngineHours(String(currentReading(selectedMachine)));
    const machineIdForSheet = selectedMachine.id;
    Promise.all([
      api<{ items: CheckItemMaster[] }>(`/api/check-items?machine_id=${encodeURIComponent(machineIdForSheet)}`),
      api<{ defects: Defect[] }>(`/api/operator/machines/${encodeURIComponent(machineIdForSheet)}/defects`).catch(
        () => ({ defects: [] as Defect[] }),
      ),
    ])
      .then(async ([data, defectData]) => {
        await cacheJson(`items:${ownerKey}:${machineIdForSheet}`, data.items);
        await cacheJson(`defects:${ownerKey}:${machineIdForSheet}`, defectData.defects);
        setItems(data.items);
        setOpenDefects(defectData.defects);
        const next: Record<number, DraftItem> = {};
        for (const item of data.items) next[item.item_order] = emptyDraft();
        const saved =
          (await loadDraft(draftKey(ownerKey, machineIdForSheet))) ||
          (officeId ? await loadDraft(officeDraftKey(officeId, machineIdForSheet)) : undefined) ||
          (!driverId ? await loadDraft(draftKey("office", machineIdForSheet)) : undefined);
        if (saved) {
          setEngineHours(saved.engineHours || String(currentReading(selectedMachine)));
          setNotes(saved.notes);
          setMachinePhoto(saved.machinePhoto || "");
          setMachinePhotoId(saved.machinePhotoId || "");
          setMachinePhotoMissing(saved.machinePhotoMissing || "");
          const added: string[] = [];
          for (const item of data.items) {
            if (saved.drafts[item.item_order]) {
              next[item.item_order] = {
                ...emptyDraft(),
                ...saved.drafts[item.item_order],
                result: (saved.drafts[item.item_order].result || "") as DraftItem["result"],
                red_severity: (saved.drafts[item.item_order].red_severity || "") as DraftItem["red_severity"],
                photo_busy: false,
              };
            } else {
              added.push(item.check_item);
            }
          }
          if (added.length) {
            setChecklistNote(
              `The office changed this checklist. Your saved answers are kept. New items to check: ${added.join("; ")}`,
            );
          }
        }
        setDrafts(next);
      })
      .catch(async (err: Error) => {
        const cached = await readCachedJson<CheckItemMaster[]>(`items:${ownerKey}:${machineIdForSheet}`);
        const cachedDefects = await readCachedJson<Defect[]>(`defects:${ownerKey}:${machineIdForSheet}`);
        if (!cached) {
          setError(err.message);
          return;
        }
        setItems(cached);
        setOpenDefects(cachedDefects ?? []);
        const next: Record<number, DraftItem> = {};
        for (const item of cached) next[item.item_order] = emptyDraft();
        const saved = await loadDraft(draftKey(ownerKey, machineIdForSheet));
        if (saved) {
          setEngineHours(saved.engineHours || String(currentReading(selectedMachine)));
          setNotes(saved.notes);
          setMachinePhoto(saved.machinePhoto || "");
          setMachinePhotoId(saved.machinePhotoId || "");
          setMachinePhotoMissing(saved.machinePhotoMissing || "");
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
      });
  }, [selectedMachine, ownerKey, driverId, officeId]);

  useEffect(() => {
    if (!machineId || items.length === 0 || submitted) return;
    const handle = window.setTimeout(() => {
      saveDraft({
        key: draftKey(ownerKey, machineId),
        driverId: ownerKey,
        machineId,
        engineHours,
        notes,
        drafts,
        machinePhoto,
        machinePhotoId,
        machinePhotoMissing,
        updatedAt: new Date().toISOString(),
      }).catch(() => undefined);
    }, 200);
    return () => window.clearTimeout(handle);
  }, [ownerKey, machineId, engineHours, notes, drafts, items.length, submitted, machinePhoto, machinePhotoId, machinePhotoMissing]);

  const sections = useMemo(() => {
    return CHECK_SECTIONS.map((section) => ({
      ...section,
      items: items.filter(
        (item) => sectionForItem(selectedMachine?.category || "", item.item_order, item.section) === section.id,
      ),
    })).filter((section) => section.items.length > 0);
  }, [items, selectedMachine]);

  function itemAnswered(item: CheckItemMaster, draftMap = drafts, answers = defectAnswers): boolean {
    const defects = openDefects.filter((defect) => defect.item_order === item.item_order);
    if (defects.length > 0) return defects.every((defect) => Boolean(answers[defect.id]));
    return Boolean(draftMap[item.item_order]?.result);
  }

  function scrollToNextUnanswered(
    fromOrder: number,
    draftMap: Record<number, DraftItem>,
    answers: Record<string, "still_there" | "now_ok" | "worse">,
  ) {
    const next = items.find((item) => item.item_order !== fromOrder && !itemAnswered(item, draftMap, answers));
    const target = next ?? items.find((item) => !itemAnswered(item, draftMap, answers));
    if (!target) return;
    window.setTimeout(() => {
      document.getElementById(`item-${target.item_order}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  }

  function updateDraft(order: number, patch: Partial<DraftItem>, scroll = false) {
    setDrafts((current) => {
      const next = {
        ...current,
        [order]: { ...(current[order] ?? emptyDraft()), ...patch },
      };
      if (scroll && patch.result) scrollToNextUnanswered(order, next, defectAnswers);
      return next;
    });
  }

  async function storePhoto(file: File): Promise<{ url: string; id: string }> {
    const id = crypto.randomUUID();
    await savePhotoBlob({ id, blob: file, mime: file.type || "image/jpeg" });
    if (!navigator.onLine) return { url: URL.createObjectURL(file), id };
    try {
      return { url: await uploadPhoto(file), id };
    } catch {
      return { url: URL.createObjectURL(file), id };
    }
  }

  async function submit() {
    setError("");
    if (!selectedMachine) {
      setError("Choose a machine first");
      return;
    }
    if (!engineHours.trim()) {
      setError("Enter the hours or mileage reading");
      return;
    }
    if (!machinePhoto && !machinePhotoMissing) {
      setError("Take a photo of the machine, or say why you cannot");
      return;
    }
    const missing = items.find((item) => !itemAnswered(item));
    if (missing) {
      setError(`Check ${missing.check_item} before submitting`);
      document.getElementById(`item-${missing.item_order}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const payloadItems: CheckSubmitItem[] = items.map((item) => {
      const draft = drafts[item.item_order]!;
      return {
        master_item_id: item.id,
        item_order: item.item_order,
        check_item: item.check_item,
        result: draft.result as CheckResult,
        orange_note: draft.orange_note,
        red_severity: draft.red_severity || undefined,
        red_description: draft.red_description,
        photo_url: draft.photo_url?.startsWith("blob:") ? undefined : draft.photo_url || undefined,
        item_key: item.item_key || itemKey(item),
        answer_source: draft.answer_source || "individual",
        reason_code: draft.reason_code,
        cannot_photo: draft.cannot_photo,
      };
    });
    const payload = {
      machine_id: selectedMachine.id,
      driver_id: selectedDriver?.id ?? null,
      operator_name: selectedDriver?.name || "Office",
      engine_hours: Number(engineHours),
      notes,
      items: payloadItems,
      idempotency_key: idempotencyKey,
      schema_version: 2,
      machine_photo_url: machinePhoto.startsWith("blob:") ? undefined : machinePhoto || undefined,
      machine_photo_missing_reason: machinePhotoMissing || undefined,
      started_at: startedAt,
      submitted_at: new Date().toISOString(),
      duration_seconds: Math.max(0, Math.round((Date.now() - new Date(startedAt).getTime()) / 1000)),
      defect_reviews: Object.entries(defectAnswers).map(([defect_id, outcome]) => ({ defect_id, outcome })),
    };
    const queueOffline = async () => {
      await putOutboxItem({
        id: idempotencyKey,
        driverId: ownerKey,
        createdAt: new Date().toISOString(),
        payload: {
          ...payload,
          items: items.map((item) => ({
            ...payloadItems.find((entry) => entry.item_order === item.item_order)!,
            photo_id: drafts[item.item_order]?.photo_id,
          })),
          machine_photo_id: machinePhotoId || undefined,
        },
        machine: selectedMachine,
        driver: selectedDriver,
        status: "pending",
      });
      await clearDraft(draftKey(ownerKey, selectedMachine.id));
      setPendingLock(true);
      setOfflineBanner("Saved on phone — not yet sent to office");
      setSubmitted({
        id: `LOCAL-${idempotencyKey.slice(0, 8)}`,
        date_time: new Date().toISOString(),
        machine_id: selectedMachine.id,
        driver_id: selectedDriver?.id ?? null,
        operator_name: payload.operator_name,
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
        items: [],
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
      await clearDraft(draftKey(ownerKey, selectedMachine.id));
      setSubmitted(data.check);
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (!status || status >= 500) {
        await queueOffline();
      } else {
        setError(err instanceof Error ? err.message : "Could not submit check");
      }
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    const stop = submitted.overall_status === "Red" || selectedMachine?.status === "Stopped";
    return (
      <div className="space-y-3">
        <p className={`rounded-xl p-4 text-2xl font-extrabold ${stop ? "bg-[var(--red-bg)] text-[var(--red)]" : submitted.overall_status === "Orange" ? "bg-[var(--orange-bg)] text-[var(--orange)]" : "bg-[var(--green-bg)] text-[var(--green)]"}`}>
          {stop ? "DO NOT USE" : submitted.overall_status === "Orange" ? "Watch" : "OK to use"}
        </p>
        {pendingLock && (
          <p className="rounded-xl bg-[var(--orange-bg)] p-3 font-bold text-[var(--orange)]">
            Saved on phone — not yet sent to office
          </p>
        )}
        <LockedCheckSheet check={submitted} driver={selectedDriver} machine={selectedMachine} operatorMode={operatorMode || lockedDriver} />
      </div>
    );
  }

  const answered = items.filter((item) => itemAnswered(item)).length;
  const complete = items.length > 0 && items.every((item) => itemAnswered(item));

  return (
    <div className="space-y-4 pb-36">
      <div className="sticky top-[72px] z-20 rounded-xl bg-[var(--paper-2)] px-3 py-2 font-bold shadow-sm">
        {answered} of {items.length} done
      </div>
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          {operatorMode ? "Operator Mode" : "Daily pre-start"}
        </p>
        <h1 className="display text-4xl">{selectedMachine ? selectedMachine.id : "Check sheet"}</h1>
      </div>
      {offlineBanner && <p className="rounded-xl bg-[var(--orange-bg)] p-3 font-bold text-[var(--orange)]">{offlineBanner}</p>}
      {checklistNote && <p className="rounded-xl bg-[var(--orange-bg)] p-3 font-bold text-[var(--orange)]">{checklistNote}</p>}
      {error && <p className="rounded-xl bg-[var(--red-bg)] p-3 font-bold text-[var(--red)]">{error}</p>}

      {!operatorMode && !lockedDriver && (
        <section className="yard-card p-4 space-y-3">
          <label className="block text-sm font-bold">
            Driver profile
            <select className="yard-input mt-1" value={driverId} onChange={(event) => setDriverId(event.target.value)}>
              <option value="">Owner / workshop — all fleet</option>
              {drivers.filter((driver) => driver.active).map((driver) => (
                <option key={driver.id} value={driver.id}>{driver.name}</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-3 min-h-12">
            <input type="checkbox" checked={allFleet} onChange={(event) => setAllFleet(event.target.checked)} />
            All Fleet
          </label>
          <select className="yard-input" value={machineId} onChange={(event) => setMachineId(event.target.value)}>
            <option value="">Select machine</option>
            {machines.map((machine) => (
              <option key={machine.id} value={machine.id}>{machine.id} · {machine.name}</option>
            ))}
          </select>
        </section>
      )}

      {selectedMachine && (
        <>
          {selectedMachine.status === "Stopped" && (
            <p className="rounded-xl bg-[var(--red-bg)] p-3 font-extrabold text-[var(--red)]">DO NOT USE</p>
          )}
          {machineNeedsSetup(selectedMachine) && (
            <section className="yard-card p-4 space-y-3">
              <h2 className="display text-3xl">What machine is this?</h2>
              {setupGuess && !setupEditing && (
                <>
                  <p className="text-2xl font-bold">{setupGuess.label}</p>
                  <p>Confidence {Math.round((setupGuess.confidence || 0) * 100)}%</p>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      className="yard-btn yard-btn-ok"
                      onClick={async () => {
                        const data = await api<{ machine: Machine }>(
                          `/api/machines/${encodeURIComponent(selectedMachine.id)}/confirm-setup`,
                          { method: "POST", body: JSON.stringify(setupGuess) },
                        );
                        setMachines((current) => current.map((machine) => (machine.id === data.machine.id ? data.machine : machine)));
                      }}
                    >
                      Confirm
                    </button>
                    <button type="button" className="yard-btn yard-btn-dark yard-btn-xl" onClick={() => setSetupEditing(true)}>
                      Change
                    </button>
                  </div>
                </>
              )}
              {(setupEditing || setupFallback) && (
                <div className="space-y-2">
                  {setupFallback && <p className="font-bold">{setupFallback}</p>}
                  <select className="yard-input" value={setupForm.category} onChange={(event) => setSetupForm({ ...setupForm, category: event.target.value })}>
                    {SETUP_CATEGORIES.map((category) => (
                      <option key={category}>{category}</option>
                    ))}
                  </select>
                  <input className="yard-input" placeholder="Make" value={setupForm.make} onChange={(event) => setSetupForm({ ...setupForm, make: event.target.value })} />
                  <input className="yard-input" placeholder="Model" value={setupForm.model} onChange={(event) => setSetupForm({ ...setupForm, model: event.target.value })} />
                  <button
                    type="button"
                    className="yard-btn yard-btn-primary w-full"
                    onClick={async () => {
                      const data = await api<{ machine: Machine }>(
                        `/api/machines/${encodeURIComponent(selectedMachine.id)}/confirm-setup`,
                        { method: "POST", body: JSON.stringify(setupForm) },
                      );
                      setMachines((current) => current.map((machine) => (machine.id === data.machine.id ? data.machine : machine)));
                    }}
                  >
                    Use this machine type
                  </button>
                </div>
              )}
            </section>
          )}
          <section className="yard-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ClassBadge value={selectedMachine.vehicle_class} />
              <span className="font-bold">{selectedMachine.name}</span>
            </div>
            <CameraButton
              label={`Take photo of ${selectedMachine.id}`}
              previewUrl={machinePhoto}
              onPhoto={async (file) => {
                const stored = await storePhoto(file);
                setMachinePhoto(stored.url);
                setMachinePhotoId(stored.id);
                setMachinePhotoMissing("");
                if (selectedMachine && machineNeedsSetup(selectedMachine) && stored.url && !stored.url.startsWith("blob:")) {
                  const identified = await api<{ fallback: boolean; guess: SetupGuess | null; message?: string }>(
                    `/api/machines/${encodeURIComponent(selectedMachine.id)}/identify`,
                    { method: "POST", body: JSON.stringify({ photo_url: stored.url }) },
                  );
                  if (identified.guess) {
                    setSetupGuess(identified.guess);
                    setSetupForm({
                      category: identified.guess.category || "excavator",
                      make: identified.guess.make,
                      model: identified.guess.model,
                      size: identified.guess.size,
                    });
                    setSetupEditing(false);
                  } else {
                    setSetupFallback(identified.message || "Choose the machine type yourself.");
                    setSetupEditing(true);
                  }
                }
              }}
              onClear={() => {
                setMachinePhoto("");
                setMachinePhotoId("");
              }}
              onOpen={setLightbox}
            />
            <button type="button" className="yard-btn yard-btn-ghost w-full" onClick={() => setMachinePhotoMissing("Camera broken or unsafe")}>
              Can&apos;t take photo
            </button>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold">{meterLabel(selectedMachine.vehicle_class)}</div>
                <div className="text-xl font-bold">
                  {meterReading(selectedMachine.vehicle_class, Number(engineHours), Number(engineHours))}
                </div>
              </div>
              <button type="button" className="yard-btn yard-btn-ghost" onClick={() => setEditingReading(true)}>
                Change
              </button>
            </div>
            <CameraButton
              label={selectedMachine.vehicle_class === "Plant" ? "Snap the hour meter" : "Snap the odometer"}
              onPhoto={async (file) => {
                const stored = await storePhoto(file);
                if (!stored.url || stored.url.startsWith("blob:")) {
                  setEditingReading(true);
                  setError("Enter the reading yourself.");
                  return;
                }
                const data = await api<{ fallback: boolean; reading: number | null; message?: string }>(
                  `/api/machines/${encodeURIComponent(selectedMachine.id)}/read-meter`,
                  { method: "POST", body: JSON.stringify({ photo_url: stored.url }) },
                );
                if (data.reading != null) setMeterGuess(String(data.reading));
                else {
                  setEditingReading(true);
                  setError(data.message || "Enter the reading yourself.");
                }
              }}
            />
            {meterGuess && (
              <div className="space-y-2">
                <p className="text-xl font-bold">Reading {meterGuess}</p>
                <button type="button" className="yard-btn yard-btn-ok w-full" onClick={() => { setEngineHours(meterGuess); setMeterGuess(""); }}>
                  Confirm reading
                </button>
              </div>
            )}
            {editingReading && (
              <input className="yard-input" inputMode="decimal" value={engineHours} onChange={(event) => setEngineHours(event.target.value)} />
            )}
          </section>

          <input
            ref={defectCameraRef}
            className="sr-only"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file || problemOrder == null) return;
              const stored = await storePhoto(file);
              updateDraft(problemOrder, { photo_url: stored.url, photo_id: stored.id });
            }}
          />

          {!machineNeedsSetup(selectedMachine) && sections.map((section) => (
            <section key={section.id} className="space-y-3">
              <h2 className="display text-3xl">{section.label}</h2>
              {section.items.map((item) => {
                const draft = drafts[item.item_order] ?? emptyDraft();
                const defects = openDefects.filter((defect) => defect.item_order === item.item_order);
                return (
                  <article key={item.item_key || item.id} id={`item-${item.item_order}`} className="yard-card p-4 space-y-3">
                    <div className="text-xs font-extrabold text-[var(--ink-soft)]">
                      {item.custom ? "Added by office" : `Item ${item.item_order}`}
                      {item.critical_stop_work ? " · critical" : ""}
                    </div>
                    <h3 className="text-xl font-bold leading-snug">{item.check_item}</h3>
                    <p className="font-bold">{itemAnswered(item) ? displayRating(draft.result) : "Not checked"}</p>
                    {defects.length > 0 ? (
                      defects.map((defect) => (
                        <div key={defect.id} className="rounded-xl bg-[#f7f1e4] p-3 space-y-2">
                          <p className="font-bold">Open fault: {defect.description}</p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              className="yard-btn yard-btn-danger yard-btn-xl"
                              onClick={() => {
                                const nextAnswers = { ...defectAnswers, [defect.id]: "still_there" as const };
                                setDefectAnswers(nextAnswers);
                                const itemDefects = defects;
                                const still = itemDefects.some((entry) => (entry.id === defect.id ? "still_there" : nextAnswers[entry.id]) === "still_there");
                                const worst = itemDefects.some((entry) => entry.rating === "Red" && (entry.id === defect.id || nextAnswers[entry.id] === "still_there"));
                                updateDraft(item.item_order, {
                                  result: still ? (worst ? "Red" : "Orange") : "Green",
                                  red_severity: defect.severity,
                                  red_description: defect.description,
                                  orange_note: defect.description,
                                  answer_source: "existing_defect",
                                });
                                if (itemDefects.every((entry) => nextAnswers[entry.id])) {
                                  scrollToNextUnanswered(item.item_order, drafts, nextAnswers);
                                }
                              }}
                            >
                              Still there
                            </button>
                            <button
                              type="button"
                              className="yard-btn yard-btn-ok"
                              onClick={() => {
                                const nextAnswers = { ...defectAnswers, [defect.id]: "now_ok" as const };
                                setDefectAnswers(nextAnswers);
                                const still = defects.some((entry) => nextAnswers[entry.id] === "still_there");
                                const worstRed = defects.some(
                                  (entry) => entry.rating === "Red" && nextAnswers[entry.id] === "still_there",
                                );
                                updateDraft(item.item_order, {
                                  result: still ? (worstRed ? "Red" : "Orange") : "Green",
                                  answer_source: "existing_defect",
                                });
                                if (defects.every((entry) => nextAnswers[entry.id])) {
                                  scrollToNextUnanswered(item.item_order, drafts, nextAnswers);
                                }
                              }}
                            >
                              Now OK
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            className={`yard-btn yard-btn-ok ${draft.result === "Green" ? "active" : ""}`}
                            onClick={() => updateDraft(item.item_order, { result: "Green", answer_source: "individual" }, true)}
                          >
                            OK
                          </button>
                          <button
                            type="button"
                            className="yard-btn yard-btn-danger yard-btn-xl"
                            onClick={() => {
                              setProblemOrder(item.item_order);
                              defectCameraRef.current?.click();
                            }}
                          >
                            Defect
                          </button>
                        </div>
                        {!item.critical_stop_work && (
                          <button
                            type="button"
                            className="yard-btn yard-btn-na"
                            onClick={() => updateDraft(item.item_order, { result: "NA", answer_source: "individual" }, true)}
                          >
                            N/A
                          </button>
                        )}
                      </>
                    )}
                    {problemOrder === item.item_order && (
                      <div className="space-y-2 rounded-xl border border-[var(--line)] p-3">
                        <CameraButton
                          label="Take photo"
                          previewUrl={draft.photo_url}
                          busy={draft.photo_busy}
                          onPhoto={async (file) => {
                            const stored = await storePhoto(file);
                            updateDraft(item.item_order, { photo_url: stored.url, photo_id: stored.id });
                          }}
                          onOpen={setLightbox}
                        />
                        <div className="flex flex-wrap gap-2">
                          {DEFECT_REASONS.map((reason) => (
                            <button
                              key={reason}
                              type="button"
                              className={`yard-btn ${draft.reason_code === reason ? "yard-btn-dark" : "yard-btn-ghost"}`}
                              onClick={() => updateDraft(item.item_order, { reason_code: reason })}
                            >
                              {reason}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            className="yard-btn yard-btn-primary"
                            onClick={() =>
                              updateDraft(item.item_order, {
                                result: "Orange",
                                answer_source: "individual",
                                orange_note: defectDescription({ reason: draft.reason_code, photo: Boolean(draft.photo_url) }),
                              })
                            }
                          >
                            Watch
                          </button>
                          <button
                            type="button"
                            className="yard-btn yard-btn-danger"
                            onClick={() =>
                              updateDraft(item.item_order, {
                                result: "Red",
                                answer_source: "individual",
                                red_description: defectDescription({ reason: draft.reason_code, photo: Boolean(draft.photo_url) }),
                              })
                            }
                          >
                            Fault
                          </button>
                        </div>
                        {draft.result === "Red" && (
                          <div className="grid grid-cols-2 gap-2">
                            <button type="button" className="yard-btn yard-btn-ghost" onClick={() => updateDraft(item.item_order, { red_severity: "Safe to use" })}>
                              Safe to use
                            </button>
                            <button type="button" className="yard-btn yard-btn-danger" onClick={() => updateDraft(item.item_order, { red_severity: "Stop work immediately" })}>
                              Stop work
                            </button>
                          </div>
                        )}
                        <button type="button" className="yard-btn yard-btn-ghost w-full" onClick={() => updateDraft(item.item_order, { cannot_photo: true })}>
                          Can&apos;t take photo
                        </button>
                        <button
                          type="button"
                          className="yard-btn yard-btn-dark w-full"
                          onClick={() => {
                            setProblemOrder(null);
                            if (drafts[item.item_order]?.result) {
                              scrollToNextUnanswered(item.item_order, drafts, defectAnswers);
                            }
                          }}
                        >
                          Done
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          ))}

          <details className="yard-card p-4">
            <summary className="font-bold">Add a shift note</summary>
            <textarea className="yard-input mt-2 min-h-20" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </details>
        </>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--line)] bg-[var(--paper-2)] p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <p className="mb-2 text-center font-bold">I walked round and checked every item</p>
        <p className="mb-2 text-center font-bold">{answered} of {items.length} done</p>
        <button
          type="button"
          className="yard-btn yard-btn-primary yard-btn-xl w-full"
          disabled={busy || !complete || Boolean(selectedMachine && machineNeedsSetup(selectedMachine))}
          onClick={submit}
        >
          {busy ? "Saving check…" : "Submit check"}
        </button>
      </div>
      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
