import { requireOffice } from "@/lib/auth-guard";
import { getMachine, markMachineServiced, recordServiceEvent } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machineId = decodeURIComponent(id);
  const before = getMachine(machineId);
  const machine = markMachineServiced(machineId);
  if (!machine) return jsonError("Machine not found", 404);
  recordServiceEvent({
    machineId,
    actorId: auth.user.id,
    actorName: auth.user.name,
    reading: before?.current_reading ?? null,
  });
  return jsonOk({ machine });
}
