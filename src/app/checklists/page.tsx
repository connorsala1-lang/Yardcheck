"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { CUSTOM_CATEGORY_SCOPES } from "@/lib/fleet";
import type { CustomCheckItem, Machine } from "@/lib/types";

export default function ChecklistManagerPage() {
  const [items, setItems] = useState<CustomCheckItem[]>([]);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [scopeType, setScopeType] = useState<"category" | "machine">("category");
  const [scopeValue, setScopeValue] = useState("excavator");
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function load() {
    const [itemData, machineData] = await Promise.all([
      api<{ items: CustomCheckItem[] }>("/api/check-items?custom=1&include_inactive=1"),
      api<{ machines: Machine[] }>("/api/machines"),
    ]);
    setItems(itemData.items);
    setMachines(machineData.machines);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  const machineOptions = useMemo(
    () => machines.map((machine) => ({ value: machine.id, label: `${machine.id} · ${machine.name}` })),
    [machines],
  );

  async function onAdd(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaved("");
    try {
      await api("/api/check-items", {
        method: "POST",
        body: JSON.stringify({
          scope_type: scopeType,
          scope_value: scopeValue,
          label,
        }),
      });
      setLabel("");
      setSaved("Custom check item added. It will appear on matching live check sheets.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add check item");
    }
  }

  async function toggleItem(item: CustomCheckItem) {
    setError("");
    try {
      await api(`/api/check-items/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !item.active }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update check item");
    }
  }

  async function removeItem(item: CustomCheckItem) {
    setError("");
    try {
      await api(`/api/check-items/${item.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete check item");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Office check sheets
        </p>
        <h1 className="display text-4xl">Checklist Manager</h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          Add extra pre-start items for a whole category or one machine. Operators see them
          on the live check sheet with Green / Orange / Red ratings and defect photos.
        </p>
      </div>

      <form onSubmit={onAdd} className="yard-card p-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-bold">
            Apply to
            <select
              className="yard-input mt-1"
              value={scopeType}
              onChange={(event) => {
                const next = event.target.value as "category" | "machine";
                setScopeType(next);
                setScopeValue(next === "category" ? "excavator" : machineOptions[0]?.value ?? "");
              }}
            >
              <option value="category">Category</option>
              <option value="machine">Specific machine</option>
            </select>
          </label>
          <label className="block text-sm font-bold">
            {scopeType === "category" ? "Category" : "Machine"}
            <select
              className="yard-input mt-1"
              value={scopeValue}
              onChange={(event) => setScopeValue(event.target.value)}
            >
              {(scopeType === "category" ? CUSTOM_CATEGORY_SCOPES : machineOptions).map(
                (option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
        <label className="block text-sm font-bold">
          Check item
          <input
            className="yard-input mt-1"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Check hydraulic breaker hoses & pins"
            required
          />
        </label>
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        {saved && <p className="font-bold text-[var(--green)]">{saved}</p>}
        <button type="submit" className="yard-btn yard-btn-primary">
          Add
        </button>
      </form>

      <div className="grid gap-3">
        {items.map((item) => (
          <article key={item.id} className="yard-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase text-[var(--ink-soft)]">
                  {item.category_group} · {item.scope_type} · {item.scope_value}
                </div>
                <h2 className="text-lg font-bold">{item.label}</h2>
                <p className="text-sm text-[var(--ink-soft)]">
                  {item.active ? "Active on live check sheets" : "Inactive"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="yard-btn yard-btn-ghost !min-h-10"
                  onClick={() => toggleItem(item)}
                >
                  {item.active ? "Deactivate" : "Activate"}
                </button>
                <button
                  type="button"
                  className="yard-btn yard-btn-danger !min-h-10"
                  onClick={() => removeItem(item)}
                >
                  Delete
                </button>
              </div>
            </div>
          </article>
        ))}
        {items.length === 0 && (
          <p className="text-sm text-[var(--ink-soft)]">No custom check items yet.</p>
        )}
      </div>
    </div>
  );
}
