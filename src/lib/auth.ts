import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { getSessionSecret } from "./session-secret";

export const SESSION_COOKIE = "yc_session";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 14;

export type SessionRole = "driver" | "office";

export type SessionUser = {
  role: SessionRole;
  id: string;
  email: string;
  name: string;
  driver_id?: string;
  session_version?: number;
};

type SessionPayload = SessionUser & { exp: number };

export function sessionSecret(): string | null {
  return getSessionSecret();
}

export function hashSecret(value: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(value, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifySecret(value: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const actual = scryptSync(value, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function encode(value: string): string {
  return Buffer.from(value).toString("base64url");
}

function decode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf8");
}

function sign(payload: string): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionToken(user: SessionUser): string {
  const payload: SessionPayload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const body = encode(JSON.stringify(payload));
  const signature = sign(body);
  if (!signature) {
    throw new Error("SESSION_SECRET is required to create a session");
  }
  return `${body}.${signature}`;
}

export function readSessionToken(token: string | undefined | null): SessionUser | null {
  if (!token || !token.includes(".")) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = sign(body);
  if (!expected) return null;
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(decode(body)) as SessionPayload;
    if (!payload?.role || !payload.id || !payload.exp) return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return {
      role: payload.role,
      id: payload.id,
      email: payload.email,
      name: payload.name,
      driver_id: payload.driver_id,
      session_version: payload.session_version,
    };
  } catch {
    return null;
  }
}

export function sessionCookieOptions(secure = false) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure,
    maxAge: SESSION_MAX_AGE_SEC,
  };
}

export function publicUser(user: SessionUser) {
  return {
    role: user.role,
    id: user.id,
    email: user.email,
    name: user.name,
    driver_id: user.driver_id ?? (user.role === "driver" ? user.id : undefined),
  };
}
