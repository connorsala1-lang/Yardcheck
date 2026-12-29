const DB_NAME = "yardcheck-offline";
const DB_VERSION = 1;

export type OfflineDraft = {
  key: string;
  driverId: string;
  machineId: string;
  engineHours: string;
  notes: string;
  drafts: Record<
    number,
    {
      result: string;
      orange_note: string;
      red_severity: string;
      red_description: string;
      photo_url: string;
      photo_id?: string;
    }
  >;
  updatedAt: string;
  spotKey?: string;
  machinePhoto?: string;
  machinePhotoId?: string;
  machinePhotoMissing?: string;
};

export type OfflinePhoto = {
  id: string;
  blob: Blob;
  mime: string;
};

export type OutboxItem = {
  id: string;
  driverId: string;
  createdAt: string;
  payload: {
    machine_id: string;
    driver_id: string | null;
    operator_name: string;
    engine_hours: number;
    notes?: string;
    idempotency_key: string;
    schema_version?: number;
    machine_photo_url?: string;
    machine_photo_id?: string;
    machine_photo_missing_reason?: string;
    spot_item_key?: string;
    started_at?: string;
    submitted_at?: string;
    duration_seconds?: number;
    defect_reviews?: Array<{ defect_id: string; outcome: string }>;
    items: Array<{
      master_item_id: number;
      item_order: number;
      check_item: string;
      result: string;
      orange_note?: string;
      red_severity?: string;
      red_description?: string;
      photo_url?: string;
      photo_id?: string;
    }>;
  };
  machine: unknown;
  driver: unknown;
  status: "pending" | "needs_login" | "failed";
  lastError?: string;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts", { keyPath: "key" });
      if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos", { keyPath: "id" });
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "id" });
      if (!db.objectStoreNames.contains("cache")) db.createObjectStore("cache", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  store: string,
  mode: IDBTransactionMode,
  run: (objectStore: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const objectStore = tx.objectStore(store);
    const request = run(objectStore);
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}

export function draftKey(driverId: string, machineId: string): string {
  if (driverId.startsWith("office:")) return `${driverId}:${machineId}`;
  return `${driverId}:${machineId}`;
}

export function officeDraftKey(officeId: string, machineId: string): string {
  return `office:${officeId}:${machineId}`;
}

export async function saveDraft(draft: OfflineDraft): Promise<void> {
  await withStore("drafts", "readwrite", (store) => store.put(draft));
}

export async function loadDraft(key: string): Promise<OfflineDraft | undefined> {
  return withStore("drafts", "readonly", (store) => store.get(key));
}

export async function clearDraft(key: string): Promise<void> {
  await withStore("drafts", "readwrite", (store) => store.delete(key));
}

export async function savePhotoBlob(photo: OfflinePhoto): Promise<void> {
  await withStore("photos", "readwrite", (store) => store.put(photo));
}

export async function loadPhotoBlob(id: string): Promise<OfflinePhoto | undefined> {
  return withStore("photos", "readonly", (store) => store.get(id));
}

export async function putOutboxItem(item: OutboxItem): Promise<void> {
  await withStore("outbox", "readwrite", (store) => store.put(item));
}

export async function listOutbox(driverId?: string): Promise<OutboxItem[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("outbox", "readonly");
    const request = tx.objectStore("outbox").getAll();
    request.onsuccess = () => {
      const rows = (request.result as OutboxItem[]) || [];
      resolve(driverId ? rows.filter((row) => row.driverId === driverId) : rows);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function deleteOutboxItem(id: string): Promise<void> {
  await withStore("outbox", "readwrite", (store) => store.delete(id));
}

export async function cacheJson(key: string, value: unknown): Promise<void> {
  await withStore("cache", "readwrite", (store) => store.put({ key, value, updatedAt: Date.now() }));
}

export async function readCachedJson<T>(key: string): Promise<T | undefined> {
  const row = await withStore<{ key: string; value: T }>("cache", "readonly", (store) => store.get(key));
  return row?.value;
}

export async function compressImage(file: File, maxSize = 1600, quality = 0.75): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality),
  );
  return blob || file;
}
