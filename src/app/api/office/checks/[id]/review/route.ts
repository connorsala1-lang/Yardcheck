import { requireOffice } from "@/lib/auth-guard";
import { getCheck, markCheckReviewed } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const check = getCheck(decodeURIComponent(id));
  if (!check) return jsonError("Check not found", 404);
  markCheckReviewed(check.id, auth.user.name || auth.user.id);
  return jsonOk({ ok: true, check: getCheck(check.id) });
}
