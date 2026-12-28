import { requireOffice } from "@/lib/auth-guard";
import { resolveDefect } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const cost =
    body.repair_cost_gbp === "" || body.repair_cost_gbp == null
      ? null
      : Number(body.repair_cost_gbp);
  if (cost != null && (!Number.isFinite(cost) || cost < 0)) {
    return jsonError("Repair cost must be a valid amount");
  }
  const defect = resolveDefect(decodeURIComponent(id), cost);
  if (!defect) return jsonError("Defect not found", 404);
  return jsonOk({ defect });
}
