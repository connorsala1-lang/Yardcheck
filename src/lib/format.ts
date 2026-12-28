export function gbp(value: number | null | undefined): string {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(amount);
}

export function hours(value: number | null | undefined): string {
  const amount = Number(value ?? 0);
  return `${amount.toLocaleString("en-GB", { maximumFractionDigits: 1 })} h`;
}

export function miles(value: number | null | undefined): string {
  const amount = Number(value ?? 0);
  return `${amount.toLocaleString("en-GB", { maximumFractionDigits: 0 })} miles`;
}

export function meterLabel(vehicleClass: string | null | undefined): string {
  return vehicleClass === "Van" || vehicleClass === "Lorry"
    ? "Odometer reading (miles)"
    : "Engine hours now";
}

export function meterReading(
  vehicleClass: string | null | undefined,
  hoursValue: number | null | undefined,
  mileageValue?: number | null,
): string {
  if (vehicleClass === "Van" || vehicleClass === "Lorry") {
    return miles(mileageValue ?? hoursValue);
  }
  return hours(hoursValue);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.length <= 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function todayInput(): string {
  return new Date().toISOString().slice(0, 10);
}

export function statusLabel(status: string): string {
  if (status === "Green") return "Green (Good)";
  if (status === "Orange") return "Orange (Monitor)";
  if (status === "Red") return "Red (Defect)";
  if (status === "NA") return "N/A";
  return status;
}
