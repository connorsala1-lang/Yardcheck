import { requireOffice } from "@/lib/auth-guard";
import { costingSummary, createJob } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  return jsonOk(costingSummary());
}

export async function POST(request: Request) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  try {
    const body = await request.json();
    const date = String(body.date ?? "").slice(0, 10);
    const job_site = String(body.job_site ?? "").trim();
    if (!date || !job_site) return jsonError("Date and job site are required");
    const job = createJob({
      date,
      machine_id: String(body.machine_id ?? ""),
      job_site,
      hours_worked: Number(body.hours_worked ?? 0),
      fuel_cost_gbp: Number(body.fuel_cost_gbp ?? 0),
      repair_parts_gbp: Number(body.repair_parts_gbp ?? 0),
      fitter_labour_gbp: Number(body.fitter_labour_gbp ?? 0),
      notes: body.notes ? String(body.notes) : null,
    });
    return jsonOk({ job }, 201);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save job cost");
  }
}
