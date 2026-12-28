import { listCheckItems } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export function GET(request: Request) {
  const category = new URL(request.url).searchParams.get("category") ?? undefined;
  return jsonOk({ items: listCheckItems(category) });
}
