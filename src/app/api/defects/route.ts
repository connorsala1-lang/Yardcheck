import { requireOffice } from "@/lib/auth-guard";
import { listDefects } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const params = new URL(request.url).searchParams;
  const rating = params.get("rating");
  const status = params.get("status");
  const workflow = params.get("workflow") || undefined;
  return jsonOk({
    defects: listDefects({
      rating: rating === "Red" || rating === "Orange" ? rating : undefined,
      status: status === "Open" || status === "Resolved" ? status : undefined,
      workflow,
    }),
  });
}
