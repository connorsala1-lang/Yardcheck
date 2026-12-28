import { listDefects } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const rating = params.get("rating");
  const status = params.get("status");
  return jsonOk({
    defects: listDefects({
      rating: rating === "Red" || rating === "Orange" ? rating : undefined,
      status: status === "Open" || status === "Resolved" ? status : undefined,
    }),
  });
}
