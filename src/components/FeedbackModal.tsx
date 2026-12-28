"use client";

import { FormEvent, useState } from "react";
import { usePathname } from "next/navigation";
import { PhotoThumb } from "@/components/PhotoLightbox";
import { api, uploadPhoto } from "@/lib/api";
import { FEEDBACK_CATEGORIES, type FeedbackCategory } from "@/lib/types";

export function FeedbackModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const [category, setCategory] = useState<FeedbackCategory>("General");
  const [message, setMessage] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  if (!open) return null;

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      setPhotoUrl(await uploadPhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setDone("");
    try {
      await api("/api/feedback", {
        method: "POST",
        body: JSON.stringify({
          category,
          message,
          page_path: pathname,
          photo_path: photoUrl || null,
        }),
      });
      setMessage("");
      setPhotoUrl("");
      setDone("Thanks — your feedback was sent to the office.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send feedback");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 p-4 flex items-end sm:items-center justify-center">
      <form onSubmit={onSubmit} className="yard-card w-full max-w-lg p-5 space-y-3">
        <h2 className="display text-3xl">Send feedback</h2>
        <p className="text-sm text-[var(--ink-soft)]">
          Report a bug, missing feature, or idea from the yard. The office sees this straight away.
        </p>
        <div className="flex flex-wrap gap-2">
          {FEEDBACK_CATEGORIES.map((item) => (
            <button
              key={item}
              type="button"
              className={`yard-btn !min-h-10 ${category === item ? "yard-btn-dark" : "yard-btn-ghost"}`}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <textarea
          className="yard-input min-h-28"
          placeholder="What happened, or what would help on site?"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          required
        />
        <label className="block text-sm font-bold">
          Optional photo
          <input
            className="mt-1 block w-full"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(event) => onPhoto(event.target.files?.[0])}
          />
        </label>
        {photoUrl && <PhotoThumb src={photoUrl} onOpen={() => undefined} />}
        {error && <p className="font-bold text-[var(--red)]">{error}</p>}
        {done && (
          <p className="rounded-xl bg-[var(--green-bg)] p-3 font-semibold text-[var(--green)]">
            {done}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" className="yard-btn yard-btn-primary flex-1" disabled={busy}>
            {busy ? "Sending…" : "Send Feedback"}
          </button>
          <button type="button" className="yard-btn yard-btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </form>
    </div>
  );
}
