import { getDb } from "@/lib/db";
import { jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export function GET() {
  const db = getDb();
  const machines = db.prepare("SELECT COUNT(*) AS n FROM machines").get() as { n: number };
  return jsonOk({ ok: true, machines: machines.n });
}
