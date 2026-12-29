import { requireOffice } from "@/lib/auth-guard";
import { companySettings, setMeta } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const company = companySettings();
  return jsonOk({ name: company.name, location: company.location });
}

export async function PATCH(request: Request) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? "").trim();
  if (name.length < 1 || name.length > 80) return jsonError("Company name must be 1 to 80 characters");
  setMeta("company_name", name);
  setMeta("company_location", String(body.location ?? "").trim());
  setMeta("company_phone", String(body.phone ?? "").trim());
  return jsonOk({ company: companySettings() });
}
