import { NextResponse, type NextRequest } from "next/server";
import { loginPathFor, postLoginPath } from "@/lib/return-to";

const SESSION_COOKIE = "yc_session";
const OFFICE_PREFIXES = [
  "/fleet",
  "/compliance",
  "/checklists",
  "/drivers",
  "/defects",
  "/costing",
  "/pricing",
  "/checks",
  "/feedback",
  "/settings",
];

function sessionSecret(): string | null {
  // Edge middleware cannot read the local secret file. Route handlers still
  // enforce the full session check, including the development file secret.
  const secret = process.env.SESSION_SECRET?.trim();
  return secret || null;
}

function base64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function readRole(token: string | undefined): Promise<"driver" | "office" | null> {
  if (!token || !token.includes(".")) return null;
  const secret = sessionSecret();
  if (!secret) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const expected = btoa(String.fromCharCode(...new Uint8Array(signed)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  if (expected !== signature) return null;
  try {
    const json = JSON.parse(new TextDecoder().decode(base64UrlToBytes(body))) as {
      role?: string;
      exp?: number;
    };
    if (!json.role || !json.exp || json.exp < Math.floor(Date.now() / 1000)) return null;
    return json.role === "driver" || json.role === "office" ? json.role : null;
  } catch {
    return null;
  }
}

function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/api/company" ||
    pathname.startsWith("/_next/") ||
    pathname === "/manifest.json" ||
    pathname === "/sw.js" ||
    pathname === "/favicon.ico" ||
    pathname.startsWith("/icon-") ||
    pathname.startsWith("/apple-touch-icon") ||
    pathname.startsWith("/favicon")
  );
}

function isOfficePage(pathname: string): boolean {
  if (pathname === "/" || pathname === "/check") return true;
  return OFFICE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const role = await readRole(request.cookies.get(SESSION_COOKIE)?.value);

  if (pathname === "/login") {
    if (role) {
      const returnTo =
        request.nextUrl.searchParams.get("returnTo") || request.nextUrl.searchParams.get("next");
      return NextResponse.redirect(new URL(postLoginPath(role, returnTo), request.url));
    }
    return NextResponse.next();
  }

  if (isPublicPath(pathname)) return NextResponse.next();

  const isApi = pathname.startsWith("/api/");

  if (!role) {
    if (isApi) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }
    const returnTo = `${pathname}${request.nextUrl.search}`;
    return NextResponse.redirect(new URL(loginPathFor(returnTo), request.url));
  }

  if (role === "driver") {
    if (pathname.startsWith("/check/") && !isApi) {
      const machineId = pathname.slice("/check/".length).split("/")[0];
      if (machineId) {
        return NextResponse.redirect(
          new URL(`/operator/check/${encodeURIComponent(decodeURIComponent(machineId))}`, request.url),
        );
      }
    }
    if (isOfficePage(pathname) && !isApi) {
      return NextResponse.redirect(new URL("/operator", request.url));
    }
    if (
      pathname === "/api/dashboard" ||
      pathname === "/api/compliance" ||
      pathname.startsWith("/api/office/") ||
      (pathname === "/api/feedback" && request.method !== "POST") ||
      pathname.startsWith("/api/feedback/")
    ) {
      if (pathname.startsWith("/api/feedback/photos/")) {
        return NextResponse.next();
      }
      return NextResponse.json({ error: "Office access required" }, { status: 403 });
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
