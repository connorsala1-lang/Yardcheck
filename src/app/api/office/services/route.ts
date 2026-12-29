import { requireOffice } from "@/lib/auth-guard";
import { jsonOk } from "@/lib/http";
import { connectedServices } from "@/lib/vision";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  return jsonOk({ services: connectedServices() });
}
