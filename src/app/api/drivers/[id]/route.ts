import { requireOffice, requireSession } from "@/lib/auth-guard";
import { getDriver, setDriverMachines, updateDriver } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const driverId = decodeURIComponent(id);
  if (auth.user.role === "driver" && driverId !== (auth.user.driver_id || auth.user.id)) {
    return jsonError("Office access required", 403);
  }
  const driver = getDriver(driverId);
  if (!driver) return jsonError("Driver not found", 404);
  return jsonOk({ driver });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const driverId = decodeURIComponent(id);
  const body = await request.json();
  const pin = body.pin != null ? String(body.pin).trim() : "";
  if (pin && !/^\d{4}$/.test(pin)) return jsonError("PIN must be 4 digits");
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
    login_email:
      body.login_email !== undefined
        ? String(body.login_email ?? "").trim() || null
        : undefined,
    pin: pin || undefined,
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
