import fs from "fs";
import path from "path";
import { driverAssignedTo, requireSession } from "@/lib/auth-guard";
import { getMachine } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { uploadsDir } from "@/lib/paths";
import { askVision, parseJsonObject, visionProvider } from "@/lib/vision";
import { isRoadVehicle } from "@/lib/types";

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
  const filename = String(body.photo_url ?? "").split("/").pop() || "";
  if (!filename || filename.includes("..")) return jsonError("Take a photo of the meter first");
  const filePath = path.join(uploadsDir(), filename);
  if (!fs.existsSync(filePath)) return jsonError("Photo not found", 404);
  const current = Number(machine.current_reading ?? 0);
  if (!visionProvider()) {
    return jsonOk({ fallback: true, reading: null, message: "Enter the reading yourself." });
  }
  const kind = isRoadVehicle(machine.vehicle_class) ? "odometer mileage" : "hour meter";
  const result = await askVision(
    `Read the ${kind} in this photo. Return JSON only: {"reading": number}. If unreadable, {"reading": null}.`,
    fs.readFileSync(filePath).toString("base64"),
  );
  const parsed = result ? parseJsonObject(result.text) : null;
  const reading = parsed?.reading == null ? null : Number(parsed.reading);
  if (reading == null || !Number.isFinite(reading)) {
    return jsonOk({ fallback: true, reading: null, message: "Could not read the meter. Enter it yourself." });
  }
  if (reading < current) {
    return jsonOk({
      fallback: true,
      reading: null,
      message: `That reading is lower than the last recorded ${current}. Enter it yourself.`,
    });
  }
  return jsonOk({ fallback: false, reading });
}
