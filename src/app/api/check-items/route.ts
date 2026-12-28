import {
  createCustomCheckItem,
  getMachine,
  listCheckItems,
  listCustomCheckItems,
  listSheetItems,
} from "@/lib/db";
import { CUSTOM_CATEGORY_SCOPES } from "@/lib/fleet";
import { jsonError, jsonOk } from "@/lib/http";
import type { CustomCheckScope } from "@/lib/types";

export const runtime = "nodejs";

const CATEGORY_SCOPES = new Set(CUSTOM_CATEGORY_SCOPES.map((item) => item.value));

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const machineId = params.get("machine_id");
  if (machineId) {
    const machine = getMachine(machineId);
    if (!machine) return jsonError("Machine not found", 404);
    return jsonOk({ items: listSheetItems(machine) });
  }
  if (params.get("custom") === "1") {
    return jsonOk({
      items: listCustomCheckItems(params.get("include_inactive") === "1"),
    });
  }
  const category = params.get("category") ?? undefined;
  return jsonOk({ items: listCheckItems(category) });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const scope_type = String(body.scope_type ?? "") as CustomCheckScope;
  const scope_value = String(body.scope_value ?? "").trim();
  const label = String(body.label ?? "").trim();
  if (scope_type !== "category" && scope_type !== "machine") {
    return jsonError("Choose a category or a specific machine");
  }
  if (!scope_value) return jsonError("Choose where this check item applies");
  if (!label) return jsonError("Enter the check item text");
  if (scope_type === "category" && !CATEGORY_SCOPES.has(scope_value)) {
    return jsonError("Choose a valid fleet category");
  }
  if (scope_type === "machine" && !getMachine(scope_value)) {
    return jsonError("Machine not found", 404);
  }
  const item = createCustomCheckItem({
    scope_type,
    scope_value: scope_type === "machine" ? scope_value.toUpperCase() : scope_value,
    label,
    category_group: String(body.category_group ?? "").trim() || "Office Custom Checks",
    active: body.active === false ? false : true,
  });
  return jsonOk({ item }, 201);
}
