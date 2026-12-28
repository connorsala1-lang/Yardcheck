import { getDriver, setDriverMachines, updateDriver } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const driver = getDriver(decodeURIComponent(id));
  if (!driver) return jsonError("Driver not found", 404);
  return jsonOk({ driver });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const driverId = decodeURIComponent(id);
  const body = await request.json();
  let driver = updateDriver(driverId, {
    name: body.name != null ? String(body.name).trim() : undefined,
    tickets_certs:
      body.tickets_certs != null ? String(body.tickets_certs).trim() : undefined,
    primary_site:
      body.primary_site != null ? String(body.primary_site).trim() : undefined,
    client_email:
      body.client_email !== undefined
        ? String(body.client_email ?? "").trim() || null
        : undefined,
    active: body.active != null ? Boolean(body.active) : undefined,
  });
  if (!driver) return jsonError("Driver not found", 404);
  if (Array.isArray(body.assigned_machine_ids)) {
    driver = setDriverMachines(
      driverId,
      body.assigned_machine_ids.map(String),
    );
  }
  return jsonOk({ driver });
}
