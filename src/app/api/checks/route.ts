import { listChecks, submitCheck } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import type { CheckSubmitPayload } from "@/lib/types";

export const runtime = "nodejs";

export function GET(request: Request) {
  const limit = Number(new URL(request.url).searchParams.get("limit") ?? 50);
  return jsonOk({ checks: listChecks(Number.isFinite(limit) ? limit : 50) });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CheckSubmitPayload;
    const check = submitCheck(body);
    return jsonOk({ check }, 201);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save check");
  }
}
