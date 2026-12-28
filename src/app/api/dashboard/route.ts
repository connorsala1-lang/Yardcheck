import { requireOffice } from "@/lib/auth-guard";
import { dashboardStats, listComplianceAlerts } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  return jsonOk({
    stats: dashboardStats(),
    alerts: listComplianceAlerts(),
  });
}
