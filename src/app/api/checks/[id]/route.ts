import { driverOwnsCheck, requireSession } from "@/lib/auth-guard";
import { getCheck } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const checkId = decodeURIComponent(id);
  if (auth.user.role === "driver" && !driverOwnsCheck(auth.user.driver_id || auth.user.id, checkId)) {
    return jsonError("Office access required", 403);
  }
  const check = getCheck(checkId);
  if (!check) return jsonError("Check not found", 404);
  return jsonOk({ check });
}

function lockedResponse() {
  return jsonError(
    "This inspection is submitted and locked. No further edits are allowed.",
    409,
  );
}

export async function PATCH() {
  return lockedResponse();
}

export async function PUT() {
  return lockedResponse();
}

export async function DELETE() {
  return lockedResponse();
}
