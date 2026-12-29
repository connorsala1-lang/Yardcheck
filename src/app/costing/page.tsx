"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate, gbp, hours, todayInput } from "@/lib/format";
import type { JobCost, Machine, MachineCostSummary } from "@/lib/types";

export default function CostingPage() {
  const [jobs, setJobs] = useState<JobCost[]>([]);
  const [summary, setSummary] = useState<MachineCostSummary[]>([]);
  const [totals, setTotals] = useState<MachineCostSummary | null>(null);
  const [machines, setMachines] = useState<Machine[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    date: todayInput(),
    machine_id: "",
    job_site: "",
    hours_worked: "",
    fuel_cost_gbp: "0",
    repair_parts_gbp: "0",
    fitter_labour_gbp: "0",
    notes: "",
  });

  async function load() {
    const [costData, machineData] = await Promise.all([
      api<{
        jobs: JobCost[];
        by_machine: MachineCostSummary[];
        totals: MachineCostSummary;
      }>("/api/jobs"),
      api<{ machines: Machine[] }>("/api/machines"),
    ]);
    setJobs(costData.jobs);
    setSummary(costData.by_machine);
    setTotals(costData.totals);
    setMachines(machineData.machines);
    setForm((current) => ({
      ...current,
      machine_id: current.machine_id || machineData.machines[0]?.id || "",
    }));
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    try {
      await api("/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          hours_worked: Number(form.hours_worked),
          fuel_cost_gbp: Number(form.fuel_cost_gbp),
          repair_parts_gbp: Number(form.repair_parts_gbp),
          fitter_labour_gbp: Number(form.fitter_labour_gbp),
        }),
      });
      setForm({ ...form, job_site: "", hours_worked: "", notes: "" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save job");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Machine hours & repair log
        </p>
        <h1 className="display text-4xl">Job costing</h1>
      </div>
      {totals && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="yard-card p-4">
            <div className="text-xs font-bold uppercase text-[var(--ink-soft)]">Hours</div>
            <div className="display text-3xl">{hours(totals.hours_worked)}</div>
          </div>
          <div className="yard-card p-4">
            <div className="text-xs font-bold uppercase text-[var(--ink-soft)]">Total spend</div>
            <div className="display text-3xl">{gbp(totals.total_cost_gbp)}</div>
          </div>
          <div className="yard-card p-4">
            <div className="text-xs font-bold uppercase text-[var(--ink-soft)]">Cost / hour</div>
            <div className="display text-3xl">
              {totals.cost_per_hour == null ? "—" : gbp(totals.cost_per_hour)}
            </div>
          </div>
          <div className="yard-card p-4">
            <div className="text-xs font-bold uppercase text-[var(--ink-soft)]">Fuel</div>
            <div className="display text-3xl">{gbp(totals.fuel_cost_gbp)}</div>
          </div>
        </div>
      )}

      <section className="yard-card p-4 overflow-x-auto">
        <h2 className="display text-3xl">Cost per machine</h2>
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="text-left text-[var(--ink-soft)]">
              <th className="py-2">Machine</th>
              <th>Hours</th>
              <th>Spend</th>
              <th>£ / h</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((row) => (
              <tr key={row.machine_id} className="border-t border-[var(--line)]">
                <td className="py-2 font-bold">
                  {row.machine_id} · {row.machine_name}
                </td>
                <td>{hours(row.hours_worked)}</td>
                <td>{gbp(row.total_cost_gbp)}</td>
                <td>{row.cost_per_hour == null ? "—" : gbp(row.cost_per_hour)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <form onSubmit={onSubmit} className="yard-card p-4 space-y-3">
        <h2 className="display text-3xl">Log a job</h2>
        <input
          type="date"
          className="yard-input"
          value={form.date}
          onChange={(event) => setForm({ ...form, date: event.target.value })}
          required
        />
        <select
          className="yard-input"
          value={form.machine_id}
          onChange={(event) => setForm({ ...form, machine_id: event.target.value })}
        >
          {machines.map((machine) => (
            <option key={machine.id} value={machine.id}>
              {machine.id} · {machine.name}
            </option>
          ))}
        </select>
        <input
          className="yard-input"
          placeholder="Job site"
          value={form.job_site}
          onChange={(event) => setForm({ ...form, job_site: event.target.value })}
          required
        />
        <input
          className="yard-input"
          placeholder="Hours worked"
          inputMode="decimal"
          value={form.hours_worked}
          onChange={(event) => setForm({ ...form, hours_worked: event.target.value })}
          required
        />
        <div className="grid grid-cols-3 gap-2">
          <input
            className="yard-input"
            placeholder="Fuel £"
            value={form.fuel_cost_gbp}
            onChange={(event) => setForm({ ...form, fuel_cost_gbp: event.target.value })}
          />
          <input
            className="yard-input"
            placeholder="Parts £"
            value={form.repair_parts_gbp}
            onChange={(event) => setForm({ ...form, repair_parts_gbp: event.target.value })}
          />
          <input
            className="yard-input"
            placeholder="Labour £"
            value={form.fitter_labour_gbp}
            onChange={(event) => setForm({ ...form, fitter_labour_gbp: event.target.value })}
          />
        </div>
        <input
          className="yard-input"
          placeholder="Notes"
          value={form.notes}
          onChange={(event) => setForm({ ...form, notes: event.target.value })}
        />
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        <button type="submit" className="yard-btn yard-btn-primary w-full">
          Save job cost
        </button>
      </form>

      <section className="yard-card p-4">
        <h2 className="display text-3xl">Recent log</h2>
        <div className="mt-3 divide-y divide-[var(--line)]">
          {jobs.map((job) => (
            <div key={job.id} className="py-3">
              <div className="font-bold">
                {job.id} · {job.machine_id} · {job.job_site}
              </div>
              <div className="text-sm text-[var(--ink-soft)]">
                {formatDate(job.date)} · {hours(job.hours_worked)} · {gbp(job.total_cost_gbp)}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
