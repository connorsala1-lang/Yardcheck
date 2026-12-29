import { driverAssignedTo, requireSession } from "@/lib/auth-guard";
import { listDefects } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machineId = decodeURIComponent(id);
  if (
    auth.user.role === "driver" &&
    !driverAssignedTo(auth.user.driver_id || auth.user.id, machineId)
  ) {
    return jsonError("Not assigned to your profile", 403);
  }
  return jsonOk({
    defects: listDefects({ status: "Open" }).filter((defect) => defect.machine_id === machineId),
  });
}
