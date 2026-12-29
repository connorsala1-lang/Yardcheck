import { driverAssignedTo, requireOffice, requireSession } from "@/lib/auth-guard";
import { getCheckByIdempotencyKey, getDriver, listChecksFiltered, submitCheck } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import type { CheckSubmitPayload } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const params = new URL(request.url).searchParams;
  const limit = Number(params.get("limit") ?? 50);
  const offset = Number(params.get("offset") ?? 0);
  const result = listChecksFiltered({
    machineId: params.get("machine") || undefined,
    date: params.get("date") || undefined,
    result: params.get("result") || undefined,
    flag: params.get("flag") || undefined,
    limit: Number.isFinite(limit) ? limit : 50,
    offset: Number.isFinite(offset) ? offset : 0,
  });
  return jsonOk(result);
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  try {
    const body = (await request.json()) as CheckSubmitPayload;
    if (auth.user.role === "driver") {
      const driverId = auth.user.driver_id || auth.user.id;
      if (!driverAssignedTo(driverId, body.machine_id)) {
        return jsonError("Not assigned to your profile", 403);
      }
      const driver = getDriver(driverId);
      body.driver_id = driverId;
      body.operator_name = driver?.name || auth.user.name;
    }
    const existing = body.idempotency_key?.trim()
      ? getCheckByIdempotencyKey(body.idempotency_key.trim())
      : null;
    const check = submitCheck(body);
    return jsonOk({ check }, existing ? 200 : 201);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save check");
  }
}
