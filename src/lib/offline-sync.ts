import {
  deleteOutboxItem,
  listOutbox,
  loadPhotoBlob,
  type OutboxItem,
} from "./offline-store";

export type SyncResult = {
  sent: number;
  pending: number;
  needsLogin: boolean;
  lastSentId?: string;
};

async function uploadBlob(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", new File([blob], "defect.jpg", { type: blob.type || "image/jpeg" }));
  const response = await fetch("/api/uploads", {
    method: "POST",
    body: form,
    credentials: "include",
  });
  if (response.status === 401) {
    const error = new Error("Sign in required");
    (error as Error & { status?: number }).status = 401;
    throw error;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Photo upload failed");
  return data.url as string;
}

let syncing = false;

async function postCheck(item: OutboxItem): Promise<{ id: string; idempotency_key: string }> {
  const items = [];
  for (const answer of item.payload.items) {
    let photo_url = answer.photo_url;
    if (!photo_url && answer.photo_id) {
      const photo = await loadPhotoBlob(answer.photo_id);
      if (!photo) throw new Error("A saved photo is missing on this phone");
      photo_url = await uploadBlob(photo.blob);
    }
    items.push({ ...answer, photo_url });
  }
  let machinePhoto = item.payload.machine_photo_url;
  if (!machinePhoto && item.payload.machine_photo_id) {
    const photo = await loadPhotoBlob(item.payload.machine_photo_id);
    if (!photo) throw new Error("The machine photo is missing on this phone");
    machinePhoto = await uploadBlob(photo.blob);
  }
  const { putOutboxItem } = await import("./offline-store");
  await putOutboxItem({
    ...item,
    payload: { ...item.payload, items, machine_photo_url: machinePhoto },
  });
  const response = await fetch("/api/checks", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...item.payload, items, machine_photo_url: machinePhoto || item.payload.machine_photo_url }),
  });
  if (response.status === 401) {
    const error = new Error("Sign in required");
    (error as Error & { status?: number }).status = 401;
    throw error;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Could not sync check");
  return { id: data.check.id, idempotency_key: item.payload.idempotency_key };
}

export async function pendingOutboxCount(driverId?: string): Promise<number> {
  if (typeof indexedDB === "undefined") return 0;
  return (await listOutbox(driverId)).length;
}

export async function syncOutbox(driverId?: string): Promise<SyncResult> {
  if (typeof indexedDB === "undefined") {
    return { sent: 0, pending: 0, needsLogin: false };
  }
  if (syncing) {
    return { sent: 0, pending: (await listOutbox(driverId)).length, needsLogin: false };
  }
  syncing = true;
  const items = (await listOutbox(driverId)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let sent = 0;
  let needsLogin = false;
  let lastSentId: string | undefined;
  try {
  for (const item of items) {
    try {
      const synced = await postCheck(item);
      await deleteOutboxItem(item.id);
      sent += 1;
      lastSentId = synced.id;
      window.dispatchEvent(
        new CustomEvent("yardcheck-synced", {
          detail: { checkId: synced.id, idempotencyKey: synced.idempotency_key },
        }),
      );
    } catch (error) {
      if ((error as { status?: number }).status === 401) {
        needsLogin = true;
        await listOutbox(driverId).then(async (rows) => {
          const current = rows.find((row) => row.id === item.id);
          if (current) {
            const { putOutboxItem } = await import("./offline-store");
            await putOutboxItem({ ...current, status: "needs_login" });
          }
        });
        break;
      }
      const { putOutboxItem } = await import("./offline-store");
      await putOutboxItem({
        ...item,
        status: "failed",
        lastError: error instanceof Error ? error.message : "Could not send this check",
      });
    }
  }
  return {
    sent,
    pending: (await listOutbox(driverId)).length,
    needsLogin,
    lastSentId,
  };
  } finally {
    syncing = false;
  }
}

export function startOutboxSync(onChange?: (result: SyncResult) => void): () => void {
  let stopped = false;
  const run = () => {
    if (stopped) return;
    const driverId =
      typeof window !== "undefined" ? window.localStorage.getItem("yc_driver_id") || undefined : undefined;
    syncOutbox(driverId)
      .then((result) => onChange?.(result))
      .catch(() => undefined);
  };
  run();
  window.addEventListener("online", run);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") run();
  });
  const timer = window.setInterval(run, 30000);
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.ready
      .then((registration) => {
        const syncManager = (registration as ServiceWorkerRegistration & {
          sync?: { register: (tag: string) => Promise<void> };
        }).sync;
        return syncManager?.register("yardcheck-outbox");
      })
      .catch(() => undefined);
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type === "yardcheck-sync") run();
    });
  }
  return () => {
    stopped = true;
    window.removeEventListener("online", run);
    window.clearInterval(timer);
  };
}
