import { requireOffice, requireSession } from "@/lib/auth-guard";
import { createMachine, getDriver, listMachines, withLatestChecks } from "@/lib/db";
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

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const machines = listMachines();
  if (auth.user.role === "driver") {
    const driver = getDriver(auth.user.driver_id || auth.user.id);
    const assigned = new Set(driver?.assigned_machine_ids ?? []);
    return jsonOk({ machines: machines.filter((machine) => assigned.has(machine.id)) });
  }
  return jsonOk({ machines: withLatestChecks(machines) });
}

export async function POST(request: Request) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const id = String(body.id ?? "").trim().toUpperCase();
    if (!id) return jsonError("Machine ID is required");
    const bare = body.bare === true || !body.category;
    if (!bare && !MACHINE_CATEGORIES.includes(body.category)) {
      return jsonError("Choose a valid machine category");
    }
    const category = (bare ? "360° Excavator" : body.category) as MachineCategory;
    const vehicle_class = (
      VEHICLE_CLASSES.includes(body.vehicle_class)
        ? body.vehicle_class
        : vehicleClassForCategory(category)
    ) as VehicleClass;
    const machine = createMachine({
      id,
      name: String(body.name ?? "").trim() || id,
      vehicle_class,
      category,
      make_model: String(body.make_model ?? "").trim(),
      serial_no: String(body.serial_no ?? "").trim(),
      registration: body.registration ? String(body.registration).trim() : null,
      current_hours: Number(body.current_hours ?? 0),
      last_service_hours: Number(body.last_service_hours ?? 0),
      next_service_hours: Number(body.next_service_hours ?? 0),
      current_mileage:
        body.current_mileage == null || body.current_mileage === ""
          ? null
          : Number(body.current_mileage),
      loler_due_date: body.loler_due_date ? String(body.loler_due_date) : null,
      puwer_due_date: body.puwer_due_date ? String(body.puwer_due_date) : null,
      mot_due_date: body.mot_due_date ? String(body.mot_due_date) : null,
      service_due_date: body.service_due_date ? String(body.service_due_date) : null,
      pmi_due_date: body.pmi_6wk_due_date
        ? String(body.pmi_6wk_due_date)
        : body.pmi_due_date
          ? String(body.pmi_due_date)
          : null,
      pmi_6wk_due_date: body.pmi_6wk_due_date
        ? String(body.pmi_6wk_due_date)
        : body.pmi_due_date
          ? String(body.pmi_due_date)
          : null,
      status: (body.status === "Stopped" ? "Stopped" : "In service") as MachineStatus,
    });
    if (bare) {
      const { updateMachine } = await import("@/lib/db");
      return jsonOk({ machine: updateMachine(machine.id, { setup_status: "unset", make_model: "" }) }, 201);
    }
    let lookup = null;
    if (machine.registration) {
      const { applyRegistrationLookup } = await import("@/lib/registration-lookup");
      lookup = await applyRegistrationLookup(machine.id, machine.registration).catch(() => null);
    }
    const { getMachine } = await import("@/lib/db");
    return jsonOk({ machine: getMachine(machine.id) ?? machine, lookup }, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add machine";
    return jsonError(message.includes("UNIQUE") ? "That machine ID already exists" : message);
  }
}
