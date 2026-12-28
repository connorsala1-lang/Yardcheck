import { NextResponse } from "next/server";
import {
  createSessionToken,
  publicUser,
  sessionCookieOptions,
  SESSION_COOKIE,
  verifySecret,
} from "@/lib/auth";
import { getDriverAuthByEmail, getOfficeUserByEmail } from "@/lib/db";
import { jsonError, requestOrigin } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const mode = String(body.mode ?? "");
  const email = String(body.email ?? "").trim();
  const secure = requestOrigin(request).startsWith("https://");

  if (mode === "driver") {
    const pin = String(body.pin ?? "").trim();
    if (!email || !/^\d{4}$/.test(pin)) {
      return jsonError("Enter your driver email and 4-digit PIN");
    }
    const record = getDriverAuthByEmail(email);
    if (!record || !record.driver.active || !verifySecret(pin, record.pin_hash)) {
      return jsonError("Email or PIN is incorrect", 401);
    }
    const user = {
      role: "driver" as const,
      id: record.driver.id,
      email: record.driver.login_email || email,
      name: record.driver.name,
      driver_id: record.driver.id,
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
      return jsonError("Email or password is incorrect", 401);
    }
    const user = {
      role: "office" as const,
      id: office.id,
      email: office.email,
      name: office.name,
    };
    const response = NextResponse.json({ ok: true, user: publicUser(user) });
    response.cookies.set(SESSION_COOKIE, createSessionToken(user), sessionCookieOptions(secure));
    return response;
  }

  return jsonError("Choose Driver or Owner / Office login");
}
