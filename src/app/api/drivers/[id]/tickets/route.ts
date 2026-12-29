import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { canAccessDriverRecord, requireSession } from "@/lib/auth-guard";
import { createDriverTicket, getDriver, listDriverTickets, recordUploadOwner } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { uploadsDir } from "@/lib/paths";
import { TICKET_TYPES } from "@/lib/types";

export const runtime = "nodejs";

const ALLOWED = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);

async function authorize(driverId: string) {
  const auth = await requireSession();
  if (auth.error) return auth;
  if (!canAccessDriverRecord(auth.user, driverId)) {
    return { error: jsonError("You can only manage your own tickets", 403) };
  }
  if (!getDriver(driverId)) return { error: jsonError("Driver not found", 404) };
  return auth;
}

async function savePhoto(file: File, driverId: string): Promise<string> {
  if (file.size > 8 * 1024 * 1024) throw new Error("Photo must be 8 MB or smaller");
  const type = file.type || "image/jpeg";
  const ext =
    ALLOWED.get(type) ??
    (file.name.match(/\.(jpe?g|png|webp|gif)$/i)
      ? path.extname(file.name).toLowerCase().replace(".jpeg", ".jpg")
      : null);
  if (!ext) throw new Error("Upload a JPEG or PNG card photo");
  const filename = `${randomUUID()}${ext === ".jpeg" ? ".jpg" : ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  fs.writeFileSync(path.join(uploadsDir(), filename), buffer);
  recordUploadOwner(filename, driverId, "driver");
  return `/api/uploads/${filename}`;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const driverId = decodeURIComponent(id);
  const auth = await authorize(driverId);
  if (auth.error) return auth.error;
  return jsonOk({ tickets: listDriverTickets(driverId) });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const driverId = decodeURIComponent(id);
  const auth = await authorize(driverId);
  if (auth.error) return auth.error;

  const contentType = request.headers.get("content-type") || "";
  let ticket_type = "";
  let title = "";
  let card_number = "";
  let expiry_date = "";
  let photo_path: string | null = null;

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      ticket_type = String(form.get("ticket_type") ?? "").trim();
      title = String(form.get("title") ?? "").trim();
      card_number = String(form.get("card_number") ?? "").trim();
      expiry_date = String(form.get("expiry_date") ?? "").trim();
      photo_path = String(form.get("photo_path") ?? "").trim() || null;
      const file = form.get("file") ?? form.get("photo");
      if (file instanceof File && file.size > 0) {
        photo_path = await savePhoto(file, driverId);
      }
    } else {
      const body = await request.json().catch(() => ({}));
      ticket_type = String(body.ticket_type ?? "").trim();
      title = String(body.title ?? "").trim();
      card_number = String(body.card_number ?? "").trim();
      expiry_date = String(body.expiry_date ?? "").trim();
      photo_path = body.photo_path ? String(body.photo_path).trim() : null;
    }
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save ticket");
  }

  if (!title) return jsonError("Enter the ticket title");
  if (!ticket_type) return jsonError("Choose a ticket type");
  if (!TICKET_TYPES.includes(ticket_type as (typeof TICKET_TYPES)[number])) {
    return jsonError("Choose a valid ticket type");
  }

  const ticket = createDriverTicket({
    driver_id: driverId,
    ticket_type,
    title,
    card_number,
    expiry_date,
    photo_path,
  });
  return jsonOk({ ticket }, 201);
}
