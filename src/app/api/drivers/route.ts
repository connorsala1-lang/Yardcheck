import { requireOffice, requireSession } from "@/lib/auth-guard";
import { createDriver, getDriver, listDrivers } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (auth.user.role === "driver") {
    const driver = getDriver(auth.user.driver_id || auth.user.id);
    return jsonOk({ drivers: driver ? [driver] : [] });
  }
  return jsonOk({ drivers: listDrivers() });
}

export async function POST(request: Request) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const body = await request.json();
  const name = String(body.name ?? "").trim();
  if (!name) return jsonError("Driver name is required");
  const pin = String(body.pin ?? "").trim();
  if (pin && !/^\d{4}$/.test(pin)) return jsonError("PIN must be 4 digits");
  const driver = createDriver({
    name,
    tickets_certs: String(body.tickets_certs ?? "").trim(),
    primary_site: String(body.primary_site ?? "").trim(),
    client_email: String(body.client_email ?? "").trim() || null,
    login_email: String(body.login_email ?? "").trim() || null,
    pin: pin || null,
    assigned_machine_ids: Array.isArray(body.assigned_machine_ids)
      ? body.assigned_machine_ids.map(String)
      : [],
  });
  return jsonOk({ driver }, 201);
}
