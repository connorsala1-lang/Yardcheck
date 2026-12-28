"use client";

import { useEffect, useMemo, useState } from "react";
import { PhotoLightbox, PhotoThumb } from "@/components/PhotoLightbox";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { AppFeedback, FeedbackStatus } from "@/lib/types";

const FILTERS: Array<FeedbackStatus | "ALL"> = ["ALL", "NEW", "REVIEWED", "DONE"];

export default function FeedbackInboxPage() {
  const [items, setItems] = useState<AppFeedback[]>([]);
  const [counts, setCounts] = useState({ NEW: 0, REVIEWED: 0, DONE: 0 });
  const [filter, setFilter] = useState<FeedbackStatus | "ALL">("ALL");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [lightbox, setLightbox] = useState<string | null>(null);

  async function load() {
    const data = await api<{
      feedback: AppFeedback[];
      counts: { NEW: number; REVIEWED: number; DONE: number };
    }>("/api/feedback");
    setItems(data.feedback);
    setCounts(data.counts);
    setNotes(
      Object.fromEntries(data.feedback.map((item) => [item.id, item.office_note ?? ""])),
    );
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, []);

  const visible = useMemo(
    () => (filter === "ALL" ? items : items.filter((item) => item.status === filter)),
    [filter, items],
  );

  async function updateItem(item: AppFeedback, status: FeedbackStatus) {
    setError("");
    try {
      await api(`/api/feedback/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, office_note: notes[item.id] ?? "" }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update feedback");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
          Operator inbox
        </p>
        <h1 className="display text-4xl">Feedback</h1>
        <p className="mt-2 text-[var(--ink-soft)]">
          {counts.NEW} new · {counts.REVIEWED} reviewed · {counts.DONE} done
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            className={`yard-btn !min-h-10 ${filter === item ? "yard-btn-dark" : "yard-btn-ghost"}`}
            onClick={() => setFilter(item)}
          >
            {item}
          </button>
        ))}
      </div>
      {error && <p className="font-bold text-[var(--red)]">{error}</p>}
      <div className="grid gap-3">
        {visible.map((item) => (
          <article key={item.id} className="yard-card p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase text-[var(--ink-soft)]">
                  {item.category} · {item.user_role}
                </div>
                <h2 className="text-lg font-bold">{item.user_name}</h2>
                <p className="text-sm text-[var(--ink-soft)]">
                  {formatDateTime(item.created_at)}
                  {item.page_path ? ` · ${item.page_path}` : ""}
                </p>
              </div>
              <span className="inline-flex rounded-full bg-[#f7f1e4] px-2.5 py-1 text-xs font-extrabold uppercase">
                {item.status}
              </span>
            </div>
            <p>{item.message}</p>
            {item.photo_path && <PhotoThumb src={item.photo_path} onOpen={setLightbox} />}
            <label className="block text-sm font-bold">
              Office note
              <textarea
                className="yard-input mt-1 min-h-20"
                value={notes[item.id] ?? ""}
                onChange={(event) =>
                  setNotes((current) => ({ ...current, [item.id]: event.target.value }))
                }
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="yard-btn yard-btn-ghost !min-h-10"
                onClick={() => updateItem(item, "REVIEWED")}
              >
                Mark Reviewed
              </button>
              <button
                type="button"
                className="yard-btn yard-btn-primary !min-h-10"
                onClick={() => updateItem(item, "DONE")}
              >
                Mark Done
              </button>
            </div>
          </article>
        ))}
        {visible.length === 0 && (
          <p className="yard-card p-4 text-sm text-[var(--ink-soft)]">No feedback in this filter.</p>
        )}
      </div>
      <PhotoLightbox src={lightbox} onClose={() => setLightbox(null)} />
    </div>
  );
}
