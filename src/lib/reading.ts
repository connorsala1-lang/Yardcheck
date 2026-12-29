import { isRoadVehicle, type Machine } from "./types";

export function currentReading(
  machine: Pick<Machine, "vehicle_class" | "current_reading" | "current_hours" | "current_mileage">,
): number {
  if (machine.current_reading != null && Number.isFinite(Number(machine.current_reading))) {
    return Number(machine.current_reading);
  }
  if (isRoadVehicle(machine.vehicle_class)) return Number(machine.current_mileage ?? 0);
  return Number(machine.current_hours ?? 0);
}
