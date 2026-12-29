import { readEnv } from "./vision";

export type VehicleCheck = {
  registration: string;
  make: string | null;
  colour: string | null;
  fuel: string | null;
  tax_status: string | null;
  tax_due: string | null;
  mot_status: string | null;
  mot_due: string | null;
  checked_at: string;
  source: string;
};

export function normaliseRegistration(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}

export function formatLookupDate(value: string | null | undefined): string {
  if (!value) return "not set";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function foundSummary(check: {
  make?: string | null;
  model?: string | null;
  colour?: string | null;
  mot_due?: string | null;
  tax_due?: string | null;
}): string {
  const vehicle = [check.make, check.model].filter(Boolean).join(" ") || "vehicle";
  const colour = check.colour ? `, ${check.colour.toLowerCase()}` : "";
  return `Found: ${vehicle}${colour} - MOT ${formatLookupDate(check.mot_due)}, tax ${formatLookupDate(check.tax_due)}`;
}

export function motIndicator(check: VehicleCheck | null, manualDue?: string | null): "tick" | "cross" | "unknown" {
  const due = check?.mot_due || manualDue || null;
  const status = (check?.mot_status || "").toLowerCase();
  if (!check && !manualDue) return "unknown";
  if (status.includes("not valid") || status.includes("expired")) return "cross";
  if (due && due < new Date().toISOString().slice(0, 10)) return "cross";
  if (status.includes("valid") || (due && due >= new Date().toISOString().slice(0, 10))) return "tick";
  return "unknown";
}

export function taxIndicator(check: VehicleCheck | null): "tick" | "cross" | "unknown" {
  if (!check?.tax_status) return "unknown";
  const status = check.tax_status.toLowerCase();
  if (status === "taxed" || status === "sorn") return status === "taxed" ? "tick" : "cross";
  if (status.includes("untaxed") || status.includes("not taxed")) return "cross";
  return "unknown";
}

export async function lookupDvla(registration: string): Promise<VehicleCheck | null> {
  const key = readEnv("DVLA_VES_API_KEY");
  if (!key) return null;
  const response = await fetch("https://driver-vehicle-licensing.api.gov.uk/vehicle-enquiry/v1/vehicles", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ registrationNumber: normaliseRegistration(registration) }),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as Record<string, string>;
  return {
    registration: normaliseRegistration(registration),
    make: data.make ?? null,
    colour: data.colour ?? null,
    fuel: data.fuelType ?? null,
    tax_status: data.taxStatus ?? null,
    tax_due: data.taxDueDate ?? null,
    mot_status: data.motStatus ?? null,
    mot_due: data.motExpiryDate ?? null,
    checked_at: new Date().toISOString(),
    source: "dvla",
  };
}

export type MotHistoryRow = { date: string; miles: number | null; result: string | null };

export async function lookupMotHistory(registration: string): Promise<{
  mot_due: string | null;
  history: MotHistoryRow[];
} | null> {
  const clientId = readEnv("DVSA_MOT_CLIENT_ID");
  const clientSecret = readEnv("DVSA_MOT_CLIENT_SECRET");
  const apiKey = readEnv("DVSA_MOT_API_KEY");
  const tokenUrl = readEnv("DVSA_MOT_TOKEN_URL");
  if (!clientId || !clientSecret || !apiKey || !tokenUrl) return null;
  const tokenResponse = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
      scope: "https://tapi.dvsa.gov.uk/.default",
    }),
  });
  if (!tokenResponse.ok) return null;
  const token = (await tokenResponse.json()) as { access_token?: string };
  if (!token.access_token) return null;
  const reg = normaliseRegistration(registration);
  const response = await fetch(
    `https://history.mot.api.gov.uk/v1/trade/vehicles/registration/${encodeURIComponent(reg)}`,
    {
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        "X-API-Key": apiKey,
        Accept: "application/json",
      },
    },
  );
  if (!response.ok) return null;
  const data = (await response.json()) as {
    motTests?: Array<{ completedDate?: string; odometerValue?: string; testResult?: string; expiryDate?: string }>;
  };
  const history = (data.motTests ?? []).map((test) => ({
    date: (test.completedDate || "").slice(0, 10),
    miles: test.odometerValue ? Number(test.odometerValue) : null,
    result: test.testResult ?? null,
  }));
  const latestExpiry = data.motTests?.find((test) => test.expiryDate)?.expiryDate ?? null;
  return { mot_due: latestExpiry ? latestExpiry.slice(0, 10) : null, history };
}
