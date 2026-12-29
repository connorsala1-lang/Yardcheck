import { requireOffice } from "@/lib/auth-guard";
import {
  getMachine,
  listChecksFiltered,
  listDefects,
  listDrivers,
  withLatestChecks,
} from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machine = getMachine(decodeURIComponent(id));
  if (!machine) return jsonError("Machine not found", 404);
  const withCheck = withLatestChecks([machine])[0];
  return jsonOk({
    machine: withCheck,
    defects: listDefects({ status: "Open" }).filter((defect) => defect.machine_id === machine.id),
    checks: listChecksFiltered({ machineId: machine.id, limit: 8 }).checks,
    drivers: listDrivers().filter((driver) => driver.assigned_machine_ids.includes(machine.id)),
  });
}
