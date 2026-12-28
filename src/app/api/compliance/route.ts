import { listComplianceAlerts } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export function GET() {
  return jsonOk({ alerts: listComplianceAlerts() });
}
