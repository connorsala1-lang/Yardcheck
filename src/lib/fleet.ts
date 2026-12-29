import type { Driver, FleetSection, Machine } from "./types";

export const FLEET_SECTIONS: { id: FleetSection; label: string }[] = [
  { id: "all", label: "All" },
  { id: "excavators", label: "Excavators" },
  { id: "rollers", label: "Rollers" },
  { id: "dumpers", label: "Dumpers" },
  { id: "other_plant", label: "Other Plant" },
  { id: "lorries", label: "Lorries" },
  { id: "vans", label: "Vans" },
];

export const CUSTOM_CATEGORY_SCOPES: { value: string; label: string }[] = [
  { value: "excavator", label: "All Excavators" },
  { value: "roller", label: "All Rollers" },
  { value: "dumper", label: "All Dumpers" },
  { value: "other_plant", label: "All Other Plant" },
  { value: "lorry", label: "All Lorries" },
  { value: "van", label: "All Vans" },
];

export type DueKind = "MOT" | "TAX" | "SERVICE" | "PMI" | "LOLER" | "PUWER";

export type DueEntry = {
  kind: DueKind;
  date: string;
  days: number;
  badge: string;
};

export type CompliancePriority = "overdue" | "due_14" | "due_30" | "ok";

export function fleetSectionForMachine(machine: Machine): Exclude<FleetSection, "all"> {
  if (machine.vehicle_class === "Van" || machine.category === "Van") return "vans";
  if (machine.vehicle_class === "Lorry" || machine.category === "Lorry") return "lorries";
  if (machine.category === "360° Excavator") return "excavators";
  if (machine.category === "Ride-on Roller") return "rollers";
  if (machine.category === "Site Dumper") return "dumpers";
  return "other_plant";
}

export function customScopeForMachine(machine: Machine): string {
  const section = fleetSectionForMachine(machine);
  if (section === "excavators") return "excavator";
  if (section === "rollers") return "roller";
  if (section === "dumpers") return "dumper";
  if (section === "lorries") return "lorry";
  if (section === "vans") return "van";
  return "other_plant";
}

export function daysUntil(dateStr: string, today = new Date()): number {
  const due = new Date(`${dateStr}T00:00:00`);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due.getTime() - start.getTime()) / 86400000);
}

function pmiDate(machine: Machine): string | null {
  return machine.pmi_6wk_due_date || machine.pmi_due_date;
}

export function applicableDueDates(machine: Machine): { kind: DueKind; date: string }[] {
  const rows: { kind: DueKind; date: string | null }[] = [];
  if (machine.vehicle_class === "Van") {
    rows.push(
      { kind: "MOT", date: machine.mot_due_date },
      { kind: "TAX", date: machine.tax_due_date ?? null },
      { kind: "SERVICE", date: machine.service_due_date },
    );
  } else if (machine.vehicle_class === "Lorry") {
    rows.push(
      { kind: "MOT", date: machine.mot_due_date },
      { kind: "TAX", date: machine.tax_due_date ?? null },
      { kind: "SERVICE", date: machine.service_due_date },
      { kind: "PMI", date: pmiDate(machine) },
    );
  } else {
    rows.push(
      { kind: "SERVICE", date: machine.service_due_date },
      { kind: "LOLER", date: machine.loler_due_date },
      { kind: "PUWER", date: machine.puwer_due_date },
    );
  }
  return rows.filter((row): row is { kind: DueKind; date: string } => Boolean(row.date));
}

export function dueBadge(kind: DueKind, days: number): string {
  const label = kind === "PMI" ? "6-WK PMI" : kind;
  if (days < 0) return `${label} OVERDUE (${Math.abs(days)}d)`;
  if (days === 0) return `${label} DUE TODAY`;
  return `${label} IN ${days} DAY${days === 1 ? "" : "S"}`;
}

export function machineDueEntries(machine: Machine, today = new Date()): DueEntry[] {
  return applicableDueDates(machine)
    .map((row) => {
      const days = daysUntil(row.date, today);
      return { ...row, days, badge: dueBadge(row.kind, days) };
    })
    .sort((a, b) => a.days - b.days);
}

export function soonestDue(machine: Machine, today = new Date()): DueEntry | null {
  return machineDueEntries(machine, today)[0] ?? null;
}

export function meterUrgencyDays(machine: Machine): number | null {
  const prediction = machine.service_prediction;
  if (!prediction) return null;
  if (prediction.status === "OVERDUE" || prediction.units_remaining <= 0) {
    return prediction.predicted_days_until_service != null
      ? Math.min(prediction.predicted_days_until_service, -1)
      : -1;
  }
  if (prediction.status === "DUE SOON") {
    return prediction.predicted_days_until_service ?? 14;
  }
  return prediction.predicted_days_until_service;
}

export function compliancePriority(machine: Machine, today = new Date()): CompliancePriority {
  const soonest = soonestDue(machine, today);
  const meterDays = meterUrgencyDays(machine);
  const calendarDays = soonest?.days ?? 99999;
  const days = Math.min(calendarDays, meterDays ?? 99999);
  if (machine.service_prediction?.status === "OVERDUE" || days < 0) return "overdue";
  if (machine.service_prediction?.status === "DUE SOON" || days <= 14) return "due_14";
  if (days <= 30) return "due_30";
  return "ok";
}

const PRIORITY_ORDER: Record<CompliancePriority, number> = {
  overdue: 0,
  due_14: 1,
  due_30: 2,
  ok: 3,
};

export function sortMachinesByUrgency(machines: Machine[], today = new Date()): Machine[] {
  return [...machines].sort((a, b) => {
    const aDue = soonestDue(a, today);
    const bDue = soonestDue(b, today);
    const aPriority = compliancePriority(a, today);
    const bPriority = compliancePriority(b, today);
    const aDays = Math.min(aDue?.days ?? 99999, meterUrgencyDays(a) ?? 99999);
    const bDays = Math.min(bDue?.days ?? 99999, meterUrgencyDays(b) ?? 99999);
    return (
      PRIORITY_ORDER[aPriority] - PRIORITY_ORDER[bPriority] ||
      aDays - bDays ||
      a.id.localeCompare(b.id)
    );
  });
}

export function machineMatchesSearch(
  machine: Machine,
  query: string,
  drivers: Driver[] = [],
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const sites = drivers
    .filter((driver) => driver.assigned_machine_ids.includes(machine.id))
    .map((driver) => driver.primary_site);
  const haystack = [
    machine.id,
    machine.name,
    machine.registration,
    machine.make_model,
    machine.category,
    machine.serial_no,
    ...sites,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

export function priorityLabel(priority: CompliancePriority): string {
  if (priority === "overdue") return "Overdue";
  if (priority === "due_14") return "Due within 14 days";
  if (priority === "due_30") return "Due within 30 days";
  return "OK";
}
