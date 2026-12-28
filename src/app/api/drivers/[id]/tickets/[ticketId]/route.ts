import { canAccessDriverRecord, requireSession } from "@/lib/auth-guard";
import { deleteDriverTicket, getDriver } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; ticketId: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id, ticketId } = await context.params;
  const driverId = decodeURIComponent(id);
  if (!canAccessDriverRecord(auth.user, driverId)) {
    return jsonError("You can only manage your own tickets", 403);
  }
  if (!getDriver(driverId)) return jsonError("Driver not found", 404);
  if (!deleteDriverTicket(driverId, decodeURIComponent(ticketId))) {
    return jsonError("Ticket not found", 404);
  }
  return jsonOk({ ok: true });
}
