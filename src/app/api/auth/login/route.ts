import { NextResponse } from "next/server";
import {
  createSessionToken,
  publicUser,
  sessionCookieOptions,
  SESSION_COOKIE,
  verifySecret,
} from "@/lib/auth";
import { credentialsConfigured } from "@/lib/credentials";
import { getDriverAuthByEmail, getOfficeUserByEmail } from "@/lib/db";
import { jsonError, requestOrigin } from "@/lib/http";
import {
  clearLoginFailures,
  loginRateLimitStatus,
  recordLoginFailure,
} from "@/lib/login-rate-limit";
import { getSessionSecret } from "@/lib/session-secret";

export const runtime = "nodejs";

function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

export async function POST(request: Request) {
  if (!getSessionSecret() || !credentialsConfigured()) {
    return jsonError("Login is not configured", 503);
  }

  const body = await request.json().catch(() => ({}));
  const mode = String(body.mode ?? "");
  const email = String(body.email ?? "").trim();
  const ip = clientIp(request);
  const secure = requestOrigin(request).startsWith("https://");
  const limit = loginRateLimitStatus(email, ip);
  if (limit.limited) {
    return NextResponse.json(
      { error: "Too many failed login attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }

  if (mode === "driver") {
    const pin = String(body.pin ?? "").trim();
    if (!email || !/^\d{4}$/.test(pin)) {
      return jsonError("Enter your driver email and 4-digit PIN");
    }
    const record = getDriverAuthByEmail(email);
    if (!record || !record.driver.active || !verifySecret(pin, record.pin_hash)) {
      recordLoginFailure(email, ip);
      return jsonError("Email or PIN is incorrect", 401);
    }
    clearLoginFailures(email, ip);
    const user = {
      role: "driver" as const,
      id: record.driver.id,
      email: record.driver.login_email || email,
      name: record.driver.name,
      driver_id: record.driver.id,
      session_version: record.driver.session_version ?? 1,
    };
    const response = NextResponse.json({ ok: true, user: publicUser(user) });
    response.cookies.set(SESSION_COOKIE, createSessionToken(user), sessionCookieOptions(secure));
    return response;
  }

  if (mode === "office") {
    const password = String(body.password ?? "");
    if (!email || !password) return jsonError("Enter your office email and password");
    const office = getOfficeUserByEmail(email);
    if (!office || !verifySecret(password, office.password_hash)) {
      recordLoginFailure(email, ip);
      return jsonError("Email or password is incorrect", 401);
    }
    clearLoginFailures(email, ip);
    const user = {
      role: "office" as const,
      id: office.id,
      email: office.email,
      name: office.name,
      session_version: office.session_version ?? 1,
    };
    const response = NextResponse.json({ ok: true, user: publicUser(user) });
    response.cookies.set(SESSION_COOKIE, createSessionToken(user), sessionCookieOptions(secure));
    return response;
  }

  return jsonError("Choose Driver or Owner / Office login");
}
