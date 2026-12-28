import { createDriver, listDrivers } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export function GET() {
  return jsonOk({ drivers: listDrivers() });
}

export async function POST(request: Request) {
  const body = await request.json();
  const name = String(body.name ?? "").trim();
  if (!name) return jsonError("Driver name is required");
  const driver = createDriver({
    name,
    tickets_certs: String(body.tickets_certs ?? "").trim(),
    primary_site: String(body.primary_site ?? "").trim(),
    client_email: String(body.client_email ?? "").trim() || null,
    assigned_machine_ids: Array.isArray(body.assigned_machine_ids)
      ? body.assigned_machine_ids.map(String)
      : [],
  });
  return jsonOk({ driver }, 201);
}
