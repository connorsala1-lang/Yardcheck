"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime, gbp } from "@/lib/format";
import type { Defect } from "@/lib/types";

export default function DefectsPage() {
  return (
    <Suspense fallback={<p>Loading defects…</p>}>
      <DefectsPageInner />
    </Suspense>
  );
}

function DefectsPageInner() {
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab");
  const [tab, setTab] = useState<"red" | "orange">(requested === "orange" ? "orange" : "red");
  const [defects, setDefects] = useState<Defect[]>([]);
  const [error, setError] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [costs, setCosts] = useState<Record<string, string>>({});

  async function load() {
    const data = await api<{ defects: Defect[] }>("/api/defects?status=Open");
    setDefects(data.defects);
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  async function act(defect: Defect, action: "mark_fixed" | "sign_off" | "send_back") {
    setError("");
    try {
      await api(`/api/defects/${defect.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action,
          expected_status: defect.workflow_status || "reported",
          fitter_name: action === "mark_fixed" ? window.prompt("Fitter name") || "" : undefined,
          repair_cost_gbp: costs[defect.id] ? Number(costs[defect.id]) : null,
        }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update defect");
    }
  }

  const visible = defects.filter((defect) =>
    tab === "red" ? defect.rating === "Red" : defect.rating === "Orange",
  );

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Workshop board
        </p>
        <h1 className="display text-4xl">Defects & watchlist</h1>
      </div>
      {requested && (
        <Link href="/defects" className="yard-btn yard-btn-ghost">
          Clear filter
        </Link>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`yard-btn ${tab === "red" ? "yard-btn-danger" : "yard-btn-ghost"}`}
          onClick={() => setTab("red")}
        >
          Open Red Defects
        </button>
        <button
          type="button"
          className={`yard-btn ${tab === "orange" ? "yard-btn-primary" : "yard-btn-ghost"}`}
          onClick={() => setTab("orange")}
        >
          Orange Monitor / Watchlist
        </button>
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <div className="space-y-3">
        {visible.map((defect) => (
          <article key={defect.id} className="yard-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--ink-soft)]">{defect.id}</div>
                <h2 className="text-xl font-bold">
                  {defect.machine_id} · {defect.machine_name}
                </h2>
                <p className="text-sm text-[var(--ink-soft)]">
                  {defect.check_item ?? "Reported defect"} · {defect.reported_by} ·{" "}
                  {formatDateTime(defect.reported_date)}
                </p>
              </div>
              <StatusBadge value={defect.rating} />
            </div>
            <p className="mt-3">{defect.description}</p>
            <p className="mt-1 text-sm font-bold">{defect.severity}</p>
            {defect.photo_url && (
              <div className="mt-3">
                <PhotoThumb src={defect.photo_url} onOpen={setLightbox} />
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="text-sm font-bold">
                Repair cost £
                <input
                  className="yard-input mt-1 w-36"
                  inputMode="decimal"
                  value={costs[defect.id] ?? ""}
                  onChange={(event) =>
                    setCosts((current) => ({ ...current, [defect.id]: event.target.value }))
                  }
                  placeholder="optional"
                />
              </label>
              <button
                type="button"
                className="yard-btn yard-btn-dark"
                onClick={() =>
                  act(defect, (defect.workflow_status || "reported") === "fixed" ? "sign_off" : "mark_fixed")
                }
              >
                {(defect.workflow_status || "reported") === "reported" ? "Mark fixed by fitter" : "Sign off"}
              </button>
              {(defect.workflow_status || "reported") === "fixed" && (
                <button type="button" className="yard-btn yard-btn-ghost" onClick={() => act(defect, "send_back")}>
                  Not fixed — send back
                </button>
              )}
            </div>
            {defect.repair_cost_gbp != null && (
              <p className="mt-2 text-sm">Last cost {gbp(defect.repair_cost_gbp)}</p>
            )}
          </article>
        ))}
        {visible.length === 0 && (
          <p className="yard-card p-4">
            {tab === "red" ? "No open red defects." : "Watchlist is clear."}
          </p>
        )}
      </div>
      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
