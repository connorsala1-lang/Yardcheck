import { requireOffice } from "@/lib/auth-guard";
import {
  deleteCustomCheckItem,
  getCustomCheckItem,
  updateCustomCheckItem,
} from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || !getCustomCheckItem(itemId)) {
    return jsonError("Custom check item not found", 404);
  }
  const body = await request.json().catch(() => ({}));
  const item = updateCustomCheckItem(itemId, {
    label: body.label != null ? String(body.label).trim() : undefined,
    category_group:
      body.category_group != null ? String(body.category_group).trim() : undefined,
    active: body.active != null ? Boolean(body.active) : undefined,
  });
  return jsonOk({ item });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || !deleteCustomCheckItem(itemId)) {
    return jsonError("Custom check item not found", 404);
  }
  return jsonOk({ ok: true });
}
