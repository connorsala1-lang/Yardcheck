import type {
  Machine,
  ServiceIntervalSuggestion,
  ServicePrediction,
  UsageUnit,
} from "./types";

type ReadingPoint = { reading: number; recorded_at: string };

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

export function usageUnitFor(machine: {
  vehicle_class?: string | null;
  category?: string | null;
}): UsageUnit {
  if (machine.vehicle_class === "Van" || machine.vehicle_class === "Lorry") return "miles";
  if (machine.category === "Van" || machine.category === "Lorry") return "miles";
  return "hours";
}

export function suggestServiceInterval(
  makeModel: string,
  category: string,
): ServiceIntervalSuggestion {
  const haystack = `${normalize(makeModel)} ${normalize(category)}`;
  const unit = usageUnitFor({ category, vehicle_class: category === "Van" || category === "Lorry" ? category : "Plant" });

  if (/(scania|volvo|daf|man|iveco eurocargo|mercedes arocs|renault trucks)/.test(haystack) || category === "Lorry") {
    return {
      interval_units: 20000,
      interval_months: 12,
      usage_unit: "miles",
      label: "HGV 20,000 mi / 12 mo + 6-weekly PMI",
    };
  }
  if (/(sprinter|vito)/.test(haystack)) {
    return {
      interval_units: 15000,
      interval_months: 12,
      usage_unit: "miles",
      label: "Mercedes Sprinter/Vito 15,000 mi / 12 mo",
    };
  }
  if (/(transporter|crafter)/.test(haystack)) {
    return {
      interval_units: 12000,
      interval_months: 12,
      usage_unit: "miles",
      label: "VW Transporter/Crafter 12,000 mi / 12 mo",
    };
  }
  if (/(vivaro|movano)/.test(haystack)) {
    return {
      interval_units: 12500,
      interval_months: 12,
      usage_unit: "miles",
      label: "Vauxhall Vivaro/Movano 12,500 mi / 12 mo",
    };
  }
  if (/(hilux|ranger)/.test(haystack)) {
    return {
      interval_units: 10000,
      interval_months: 12,
      usage_unit: "miles",
      label: "Toyota Hilux / Ford Ranger 10,000 mi / 12 mo",
    };
  }
  if (/(transit)/.test(haystack) || category === "Van") {
    return {
      interval_units: 12500,
      interval_months: 12,
      usage_unit: "miles",
      label: "Ford Transit / Transit Custom 12,500 mi / 12 mo",
    };
  }
  if (unit === "miles") {
    return {
      interval_units: 12500,
      interval_months: 12,
      usage_unit: "miles",
      label: "Road vehicle 12,500 mi / 12 mo",
    };
  }
  return {
    interval_units: 500,
    interval_months: 6,
    usage_unit: "hours",
    label: "Plant 500 hrs / 6 mo",
  };
}

function addDays(date: Date, days: number): string {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  const year = next.getFullYear();
  const month = String(next.getMonth() + 1).padStart(2, "0");
  const day = String(next.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function usageRatePerWeek(readings: ReadingPoint[]): number | null {
  const points = readings
    .map((row) => ({
      reading: Number(row.reading),
      time: new Date(row.recorded_at).getTime(),
    }))
    .filter((row) => Number.isFinite(row.reading) && Number.isFinite(row.time))
    .sort((a, b) => a.time - b.time);
  if (points.length < 2) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const weeks = (last.time - first.time) / (7 * 86400000);
  if (weeks < 0.4) return null;
  const delta = last.reading - first.reading;
  if (delta <= 0) return null;
  return delta / weeks;
}

export function predictService(
  machine: Pick<
    Machine,
    | "vehicle_class"
    | "category"
    | "make_model"
    | "current_hours"
    | "current_mileage"
    | "next_service_hours"
    | "current_reading"
    | "next_service_reading"
    | "service_interval_units"
    | "usage_unit"
  >,
  readings: ReadingPoint[] = [],
  today = new Date(),
): ServicePrediction {
  const suggestion = suggestServiceInterval(machine.make_model, machine.category);
  const usage_unit = (machine.usage_unit as UsageUnit | null) || usageUnitFor(machine);
  const current_reading =
    machine.current_reading ??
    (usage_unit === "miles" ? Number(machine.current_mileage ?? 0) : Number(machine.current_hours ?? 0));
  const service_interval_units =
    machine.service_interval_units ?? suggestion.interval_units;
  const next_service_reading =
    machine.next_service_reading ??
    (usage_unit === "hours"
      ? Number(machine.next_service_hours || current_reading + service_interval_units)
      : current_reading + service_interval_units);
  const units_remaining = next_service_reading - current_reading;
  const usage_per_week = usageRatePerWeek(readings);
  const predicted_days_until_service =
    usage_per_week && usage_per_week > 0
      ? Math.round((units_remaining / usage_per_week) * 7)
      : null;
  const predicted_service_date =
    predicted_days_until_service == null
      ? null
      : addDays(today, Math.max(predicted_days_until_service, units_remaining <= 0 ? predicted_days_until_service : 0));

  const dueSoonUnits = usage_unit === "miles" ? 1000 : 50;
  let status: ServicePrediction["status"] = "OK";
  if (units_remaining <= 0) status = "OVERDUE";
  else if (
    units_remaining <= dueSoonUnits ||
    (predicted_days_until_service != null && predicted_days_until_service <= 21)
  ) {
    status = "DUE SOON";
  }

  const unitLabel = usage_unit === "miles" ? "mi" : "h";
  const remainingLabel =
    units_remaining <= 0
      ? `${Math.abs(Math.round(units_remaining))} ${unitLabel} over`
      : `${Math.round(units_remaining)} ${unitLabel} left`;
  const rateLabel =
    usage_per_week != null
      ? `~${Math.round(usage_per_week)} ${unitLabel}/wk`
      : "rate pending";
  const daysLabel =
    predicted_days_until_service == null
      ? ""
      : predicted_days_until_service <= 0
        ? " · Est. now"
        : ` · Est. ~${predicted_days_until_service} days`;
  const pill = `${remainingLabel}${daysLabel} (${rateLabel})`;

  return {
    current_reading,
    next_service_reading,
    service_interval_units,
    usage_unit,
    units_remaining,
    usage_per_week,
    predicted_days_until_service,
    predicted_service_date,
    status,
    pill,
  };
}

export function addMonthsIso(dateStr: string, months: number): string {
  const date = new Date(`${dateStr}T00:00:00`);
  date.setMonth(date.getMonth() + months);
  return date.toISOString().slice(0, 10);
}
