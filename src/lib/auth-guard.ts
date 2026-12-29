import { cookies } from "next/headers";
import { getCheck, getDriver, getOfficeSessionVersion } from "./db";
import { jsonError } from "./http";
import {
  SESSION_COOKIE,
  readSessionToken,
  type SessionUser,
} from "./auth";

export async function getRequestSession(): Promise<SessionUser | null> {
  const jar = await cookies();
  const user = readSessionToken(jar.get(SESSION_COOKIE)?.value);
  if (!user) return null;
  if (user.role === "driver") {
    const driver = getDriver(user.driver_id || user.id);
    if (!driver?.active) return null;
    if ((user.session_version ?? 1) !== (driver.session_version ?? 1)) return null;
    return user;
  }
  if ((user.session_version ?? 1) !== getOfficeSessionVersion(user.id)) return null;
  return user;
}

export async function requireSession(): Promise<
  { user: SessionUser; error?: undefined } | { user?: undefined; error: Response }
> {
  const user = await getRequestSession();
  if (!user) return { error: jsonError("Sign in required", 401) };
  return { user };
}

export async function requireOffice(): Promise<
  { user: SessionUser; error?: undefined } | { user?: undefined; error: Response }
> {
  const auth = await requireSession();
  if (auth.error) return auth;
  if (auth.user.role !== "office") {
    return { error: jsonError("Office access required", 403) };
  }
  return auth;
}

export function driverAssignedTo(driverId: string, machineId: string): boolean {
  const driver = getDriver(driverId);
  return Boolean(driver?.assigned_machine_ids.includes(machineId));
}

export function driverOwnsCheck(driverId: string, checkId: string): boolean {
  const check = getCheck(checkId);
  return Boolean(check && check.driver_id === driverId);
}

export function canAccessDriverRecord(user: SessionUser, driverId: string): boolean {
  if (user.role === "office") return true;
  return (user.driver_id || user.id) === driverId;
}
