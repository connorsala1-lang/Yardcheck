export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const driverId =
    typeof window !== "undefined" ? window.localStorage.getItem("yc_driver_id") || "" : "";
  const response = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(driverId ? { "x-yardcheck-driver": driverId } : {}),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && typeof window !== "undefined") {
    window.location.href = "/login";
  }
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`) as Error & {
      status?: number;
    };
    error.status = response.status;
    throw error;
  }
  return data as T;
}

export async function uploadPhoto(file: File): Promise<string> {
  const form = new FormData();
  form.append("file", file);
  const data = await api<{ url: string }>("/api/uploads", {
    method: "POST",
    body: form,
  });
  return data.url;
}
