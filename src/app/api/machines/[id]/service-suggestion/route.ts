import { requireOffice } from "@/lib/auth-guard";
import { getMachine } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { suggestServiceInterval } from "@/lib/service-prediction";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machine = getMachine(decodeURIComponent(id));
  if (!machine) return jsonError("Machine not found", 404);
  return jsonOk({
    suggestion: suggestServiceInterval(machine.make_model, machine.category),
  });
}
