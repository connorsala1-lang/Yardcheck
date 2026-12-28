import { requireOffice } from "@/lib/auth-guard";
import { markMachineServiced } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machine = markMachineServiced(decodeURIComponent(id));
  if (!machine) return jsonError("Machine not found", 404);
  return jsonOk({ machine });
}
