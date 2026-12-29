import { requireSession } from "@/lib/auth-guard";
import {
  getDriver,
  listDefects,
  listMachines,
  withLatestChecks,
} from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { londonDateOf, londonToday } from "@/lib/london";
import { currentReading } from "@/lib/reading";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const requested = new URL(request.url).searchParams.get("driver_id");
  const driverId =
    auth.user.role === "driver" ? auth.user.driver_id || auth.user.id : requested;
  if (!driverId) return jsonError("Choose a driver", 400);
  if (auth.user.role === "driver" && driverId !== (auth.user.driver_id || auth.user.id)) {
    return jsonError("You can only open your own operator home", 403);
  }
  const driver = getDriver(driverId);
  if (!driver) return jsonError("Driver not found", 404);

  const assigned = new Set(driver.assigned_machine_ids);
  const machines = withLatestChecks(listMachines().filter((machine) => assigned.has(machine.id))).map(
    (machine) => ({
      ...machine,
      reading: currentReading(machine),
      checked_today: Boolean(
        machine.latest_check && londonDateOf(machine.latest_check.date_time) === londonToday(),
      ),
    }),
  );
  const defects = listDefects({ status: "Open" })
    .filter((defect) => assigned.has(defect.machine_id))
    .map((defect) => ({
      id: defect.id,
      machine_id: defect.machine_id,
      check_item: defect.check_item,
      description: defect.description,
      severity: defect.severity,
      rating: defect.rating,
      status: defect.status,
    }));

  const latestAssigned = machines
    .filter((machine) => machine.latest_check)
    .sort((a, b) => String(b.latest_check?.date_time).localeCompare(String(a.latest_check?.date_time)))[0];

  return jsonOk({
    driver: {
      id: driver.id,
      name: driver.name,
      primary_site: driver.primary_site,
      tickets_certs: driver.tickets_certs,
      client_email: driver.client_email,
      assigned_machine_ids: driver.assigned_machine_ids,
    },
    machines,
    defects,
    last_machine_id: latestAssigned?.id ?? machines[0]?.id ?? null,
    today: londonToday(),
  });
}
