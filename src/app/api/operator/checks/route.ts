import { requireSession } from "@/lib/auth-guard";
import { listChecks } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (auth.user.role !== "driver") return jsonError("Driver access required", 403);
  const driverId = auth.user.driver_id || auth.user.id;
  return jsonOk({
    checks: listChecks(200).filter((check) => check.driver_id === driverId),
  });
}
