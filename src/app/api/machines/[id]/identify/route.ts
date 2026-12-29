import fs from "fs";
import path from "path";
import { driverAssignedTo, requireSession } from "@/lib/auth-guard";
import { getMachine, recentSetupHints, recordSetupLearning, updateMachine } from "@/lib/db";
import { guessLabel, type SetupGuess } from "@/lib/machine-setup";
import { jsonError, jsonOk } from "@/lib/http";
import { uploadsDir } from "@/lib/paths";
import { askVision, parseJsonObject, visionProvider } from "@/lib/vision";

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
  const photoUrl = String(body.photo_url ?? "");
  const filename = photoUrl.split("/").pop() || "";
  if (!filename || filename.includes("..")) return jsonError("Take a photo of the machine first");
  const filePath = path.join(uploadsDir(), filename);
  if (!fs.existsSync(filePath)) return jsonError("Photo not found", 404);
  const buffer = fs.readFileSync(filePath);
  if (buffer.length > 450_000) return jsonError("Photo is too large. Retake it.");

  if (!visionProvider()) {
    return jsonOk({
      fallback: true,
      guess: null,
      message: "No vision key is set. Choose the machine type yourself.",
    });
  }

  const hints = recentSetupHints();
  const prompt = [
    "Identify this construction machine or road vehicle.",
    "Return JSON only with keys: category, make, model, size, needs_loler, confidence.",
    "category must be one of: excavator, mini excavator, dumper, roller, telehandler, dozer, backhoe loader, van, lorry.",
    "confidence is a number from 0 to 1.",
    hints.length ? `Past confirmed corrections for this company:\n${hints.join("\n")}` : "",
  ].join("\n");
  const result = await askVision(prompt, buffer.toString("base64"));
  const parsed = result ? parseJsonObject(result.text) : null;
  if (!parsed) {
    return jsonOk({
      fallback: true,
      guess: null,
      message: "Could not read the photo. Choose the machine type yourself.",
    });
  }
  const guess: SetupGuess = {
    category: String(parsed.category ?? ""),
    make: String(parsed.make ?? ""),
    model: String(parsed.model ?? ""),
    size: String(parsed.size ?? ""),
    needs_loler: Boolean(parsed.needs_loler),
    confidence: Number(parsed.confidence ?? 0),
    label: "",
  };
  guess.label = guessLabel(guess);
  updateMachine(machineId, { setup_status: "guessed", setup_guess: JSON.stringify(guess) });
  recordSetupLearning({
    machineId,
    photoUrl,
    guess,
    corrected: false,
    actorRole: auth.user.role,
  });
  return jsonOk({ fallback: false, guess });
}
