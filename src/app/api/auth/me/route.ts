import { getDriver } from "@/lib/db";
import { publicUser } from "@/lib/auth";
import { requireSession } from "@/lib/auth-guard";
import { jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const driver =
    auth.user.role === "driver" ? getDriver(auth.user.driver_id || auth.user.id) : null;
  return jsonOk({
    ok: true,
    user: publicUser(auth.user),
    driver,
  });
}
