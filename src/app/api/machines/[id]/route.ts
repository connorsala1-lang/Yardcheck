import { driverAssignedTo, requireOffice, requireSession } from "@/lib/auth-guard";
import { deleteMachine, getMachine, machineHasOpenStopWork, updateMachine, withLatestChecks } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import {
  MACHINE_CATEGORIES,
  VEHICLE_CLASSES,
  vehicleClassForCategory,
  type MachineCategory,
  type MachineStatus,
  type VehicleClass,
} from "@/lib/types";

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
  const machine = getMachine(machineId);
  if (!machine) return jsonError("Machine not found", 404);
  if (auth.user.role === "office") {
    return jsonOk({ machine: withLatestChecks([machine])[0] });
  }
  return jsonOk({ machine });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machineId = decodeURIComponent(id);
  if (!getMachine(machineId)) return jsonError("Machine not found", 404);
  const body = await request.json();
  if (body.status === "In service" && machineHasOpenStopWork(machineId)) {
    return jsonError("This machine stays stopped until every stop-work defect is signed off", 409);
  }
  if (body.category && !MACHINE_CATEGORIES.includes(body.category)) {
    return jsonError("Choose a valid machine category");
  }
  const category = body.category as MachineCategory | undefined;
  const before = getMachine(machineId);
  const machine = updateMachine(machineId, {
    name: body.name != null ? String(body.name).trim() : undefined,
    vehicle_class:
      body.vehicle_class && VEHICLE_CLASSES.includes(body.vehicle_class)
        ? (body.vehicle_class as VehicleClass)
        : category
          ? vehicleClassForCategory(category)
          : undefined,
    category,
    make_model: body.make_model != null ? String(body.make_model).trim() : undefined,
    serial_no: body.serial_no != null ? String(body.serial_no).trim() : undefined,
    registration:
      body.registration === undefined
        ? undefined
        : body.registration
          ? String(body.registration).trim()
          : null,
    current_hours: body.current_hours != null ? Number(body.current_hours) : undefined,
    last_service_hours:
      body.last_service_hours != null ? Number(body.last_service_hours) : undefined,
    next_service_hours:
      body.next_service_hours != null ? Number(body.next_service_hours) : undefined,
    current_mileage:
      body.current_mileage === undefined
        ? undefined
        : body.current_mileage == null || body.current_mileage === ""
          ? null
          : Number(body.current_mileage),
    current_reading:
      body.current_reading === undefined
        ? undefined
        : body.current_reading == null || body.current_reading === ""
          ? null
          : Number(body.current_reading),
    service_interval_units:
      body.service_interval_units === undefined
        ? undefined
        : body.service_interval_units == null || body.service_interval_units === ""
          ? null
          : Number(body.service_interval_units),
    next_service_reading:
      body.next_service_reading === undefined
        ? undefined
        : body.next_service_reading == null || body.next_service_reading === ""
          ? null
          : Number(body.next_service_reading),
    usage_unit:
      body.usage_unit === "miles" || body.usage_unit === "hours" ? body.usage_unit : undefined,
    loler_due_date:
      body.loler_due_date === undefined
        ? undefined
        : body.loler_due_date
          ? String(body.loler_due_date)
          : null,
    puwer_due_date:
      body.puwer_due_date === undefined
        ? undefined
        : body.puwer_due_date
          ? String(body.puwer_due_date)
          : null,
    mot_due_date:
      body.mot_due_date === undefined
        ? undefined
        : body.mot_due_date
          ? String(body.mot_due_date)
          : null,
    service_due_date:
      body.service_due_date === undefined
        ? undefined
        : body.service_due_date
          ? String(body.service_due_date)
          : null,
    pmi_due_date:
      body.pmi_6wk_due_date === undefined && body.pmi_due_date === undefined
        ? undefined
        : body.pmi_6wk_due_date
          ? String(body.pmi_6wk_due_date)
          : body.pmi_due_date
            ? String(body.pmi_due_date)
            : null,
    pmi_6wk_due_date:
      body.pmi_6wk_due_date === undefined && body.pmi_due_date === undefined
        ? undefined
        : body.pmi_6wk_due_date
          ? String(body.pmi_6wk_due_date)
          : body.pmi_due_date
            ? String(body.pmi_due_date)
            : null,
    status:
      body.status == null
        ? undefined
        : ((body.status === "Stopped" ? "Stopped" : "In service") as MachineStatus),
  });
  let lookup = null;
  if (machine?.registration && machine.registration !== before?.registration) {
    const { applyRegistrationLookup } = await import("@/lib/registration-lookup");
    lookup = await applyRegistrationLookup(machineId, machine.registration).catch(() => null);
  }
  const { getMachine: reloadMachine } = await import("@/lib/db");
  return jsonOk({ machine: reloadMachine(machineId) ?? machine, lookup });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const result = deleteMachine(decodeURIComponent(id));
  if (!result.ok) return jsonError(result.error ?? "Machine not found", result.error ? 409 : 404);
  return jsonOk({ ok: true });
}
