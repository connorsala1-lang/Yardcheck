import { getCheck } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const check = getCheck(decodeURIComponent(id));
  if (!check) return jsonError("Check not found", 404);
  return jsonOk({ check });
}
