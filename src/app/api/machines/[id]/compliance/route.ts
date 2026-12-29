import { driverAssignedTo, requireSession } from "@/lib/auth-guard";
import { getMachine, getVehicleCompliance, updateMachine } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { applyRegistrationLookup } from "@/lib/registration-lookup";
import { motIndicator, taxIndicator, type VehicleCheck } from "@/lib/vehicle-compliance";

export const runtime = "nodejs";

function asCheck(row: Record<string, unknown> | null): VehicleCheck | null {
  if (!row) return null;
  return {
    registration: String(row.registration),
    make: (row.make as string | null) ?? null,
    colour: (row.colour as string | null) ?? null,
    fuel: (row.fuel as string | null) ?? null,
    tax_status: (row.tax_status as string | null) ?? null,
    tax_due: (row.tax_due as string | null) ?? null,
    mot_status: (row.mot_status as string | null) ?? null,
    mot_due: (row.mot_due as string | null) ?? null,
    checked_at: String(row.checked_at),
    source: String(row.source),
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machineId = decodeURIComponent(id);
  if (auth.user.role === "driver" && !driverAssignedTo(auth.user.driver_id || auth.user.id, machineId)) {
    return jsonError("Not assigned to your profile", 403);
  }
  const machine = getMachine(machineId);
  if (!machine) return jsonError("Machine not found", 404);
  let row = getVehicleCompliance(machineId);
  const stale = !row || Date.now() - new Date(String(row.checked_at)).getTime() > 24 * 60 * 60 * 1000;
  if (stale && machine.registration) {
    await applyRegistrationLookup(machineId, machine.registration).catch(() => undefined);
    row = getVehicleCompliance(machineId);
  }
  const check = asCheck(row);
  if (auth.user.role === "driver") {
    return jsonOk({
      mot: motIndicator(check, machine.mot_due_date),
      tax: taxIndicator(check),
    });
  }
  return jsonOk({
    check,
    mot_history: row?.mot_history ? JSON.parse(String(row.mot_history)) : [],
    mot: motIndicator(check, machine.mot_due_date),
    tax: taxIndicator(check),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machineId = decodeURIComponent(id);
  if (auth.user.role === "driver" && !driverAssignedTo(auth.user.driver_id || auth.user.id, machineId)) {
    return jsonError("Not assigned to your profile", 403);
  }
  const body = await request.json().catch(() => ({}));
  const registration = String(body.registration ?? "");
  if (!registration.trim() && (body.mot_due || body.tax_due)) {
    const machine = getMachine(machineId);
    if (!machine) return jsonError("Machine not found", 404);
    updateMachine(machineId, {
      mot_due_date: body.mot_due ? String(body.mot_due) : undefined,
      tax_due_date: body.tax_due ? String(body.tax_due) : undefined,
    });
    return GET(request, context);
  }
  try {
    const result = await applyRegistrationLookup(machineId, registration);
    if (!result.found && (body.mot_due || body.tax_due)) {
      updateMachine(machineId, {
        mot_due_date: body.mot_due ? String(body.mot_due) : undefined,
        tax_due_date: body.tax_due ? String(body.tax_due) : undefined,
      });
    }
    const response = await GET(request, context);
    const payload = await response.json();
    return jsonOk({ ...payload, ...result });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not look up that registration");
  }
}
