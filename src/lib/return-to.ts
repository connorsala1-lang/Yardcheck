const SAFE_PATH = /^\/[A-Za-z0-9/_?=&.%-]*$/;

export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value) return null;
  let decoded = value.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//")) return null;
  if (decoded.includes("://") || decoded.includes("\\") || decoded.includes("@")) return null;
  if (decoded.includes("\n") || decoded.includes("\r")) return null;
  if (!SAFE_PATH.test(decoded.split("#")[0] || "")) return null;
  if (decoded === "/login" || decoded.startsWith("/login?")) return null;
  return decoded;
}

export function loginPathFor(returnTo: string | null | undefined): string {
  const safe = safeReturnTo(returnTo);
  return safe ? `/login?returnTo=${encodeURIComponent(safe)}` : "/login";
}

export function postLoginPath(
  role: "driver" | "office",
  returnTo: string | null | undefined,
): string {
  const safe = safeReturnTo(returnTo);
  if (safe) {
    if (role === "driver" && safe.startsWith("/check/") && safe !== "/check") {
      const machineId = safe.slice("/check/".length).split(/[?#]/)[0];
      if (machineId) return `/operator/check/${machineId}`;
    }
    if (role === "office") return safe;
    if (role === "driver" && (safe === "/operator" || safe.startsWith("/operator/"))) {
      return safe;
    }
  }
  return role === "driver" ? "/operator" : "/";
}

export function driverCheckMessage(assigned: boolean): string | null {
  if (assigned) return null;
  return "This machine is not assigned to your profile. Ask the office if you need to check it.";
}
