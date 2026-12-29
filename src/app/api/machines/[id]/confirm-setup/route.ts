import { driverAssignedTo, requireSession } from "@/lib/auth-guard";
import { getMachine, recordSetupLearning, updateMachine } from "@/lib/db";
import { checklistCategoryFor, guessLabel, type SetupGuess } from "@/lib/machine-setup";
import { jsonError, jsonOk } from "@/lib/http";
import { suggestServiceInterval } from "@/lib/service-prediction";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const machineId = decodeURIComponent(id);
  if (auth.user.role === "driver" && !driverAssignedTo(auth.user.driver_id || auth.user.id, machineId)) {
    return jsonError("Not assigned to your profile", 403);
  }
  const machine = getMachine(machineId);
  if (!machine) return jsonError("Machine not found", 404);
  const body = await request.json().catch(() => ({}));
  const guess: SetupGuess = {
    category: String(body.category ?? ""),
    make: String(body.make ?? "").trim(),
    model: String(body.model ?? "").trim(),
    size: String(body.size ?? "").trim(),
    needs_loler: Boolean(body.needs_loler),
    confidence: Number(body.confidence ?? 1),
    label: "",
  };
  if (!guess.category) return jsonError("Choose the machine type");
  guess.label = guessLabel(guess);
  const mapped = checklistCategoryFor(guess.category);
  const makeModel = [guess.make, guess.model].filter(Boolean).join(" ") || guess.label;
  const suggestion = suggestServiceInterval(makeModel, mapped.category);
  const officeConfirm = auth.user.role === "office" && body.office_confirm === true;
  const previous = machine.setup_guess ? JSON.parse(machine.setup_guess) : null;
  const corrected = Boolean(
    previous &&
      (previous.category !== guess.category || previous.make !== guess.make || previous.model !== guess.model),
  );
  const updated = updateMachine(machineId, {
    name: guess.label,
    make_model: makeModel,
    category: mapped.category,
    vehicle_class: mapped.vehicle_class,
    service_interval_units: suggestion.interval_units,
    usage_unit: suggestion.usage_unit,
    setup_status: officeConfirm ? "confirmed" : "operator_confirmed",
    setup_guess: JSON.stringify(guess),
  });
  recordSetupLearning({
    machineId,
    guess: previous ?? guess,
    confirmed: guess,
    corrected,
    actorRole: auth.user.role,
  });
  return jsonOk({ machine: updated });
}
