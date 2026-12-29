import { requireOffice } from "@/lib/auth-guard";
import { transitionDefect } from "@/lib/db";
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
  if (!body.action) {
    return jsonError("Refresh the page to use the new defect actions", 409);
  }
  if (!["mark_fixed", "sign_off", "send_back"].includes(body.action)) {
    return jsonError("Unknown defect action", 409);
  }
  const cost =
    body.repair_cost_gbp === "" || body.repair_cost_gbp == null
      ? null
      : Number(body.repair_cost_gbp);
  if (cost != null && (!Number.isFinite(cost) || cost < 0)) {
    return jsonError("Repair cost must be a valid amount");
  }
  try {
    const defect = transitionDefect({
      id: decodeURIComponent(id),
      action: body.action,
      expectedStatus: body.expected_status ? String(body.expected_status) : undefined,
      actorId: auth.user.id,
      actorName: auth.user.name,
      fitterName: body.fitter_name ? String(body.fitter_name) : undefined,
      note: body.note ? String(body.note) : undefined,
      photoUrl: body.fixed_photo_url ? String(body.fixed_photo_url) : undefined,
      repairCost: cost,
    });
    return jsonOk({ defect });
  } catch (error) {
    const status = (error as { status?: number }).status ?? 400;
    return jsonError(error instanceof Error ? error.message : "Could not update defect", status);
  }
}
