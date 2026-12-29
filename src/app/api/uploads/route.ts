import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { requireSession } from "@/lib/auth-guard";
import { recordUploadOwner } from "@/lib/db";
import { uploadsDir } from "@/lib/paths";
import { jsonError, jsonOk } from "@/lib/http";

export const runtime = "nodejs";

const ALLOWED = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
  ["image/heic", ".heic"],
  ["image/heif", ".heif"],
]);

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("Choose a photo to upload");
  if (file.size > 8 * 1024 * 1024) return jsonError("Photo must be 8 MB or smaller");

  const type = file.type || "image/jpeg";
  const ext = ALLOWED.get(type) ?? (file.name.match(/\.(jpe?g|png|webp|gif|heic|heif)$/i)
    ? path.extname(file.name).toLowerCase().replace(".jpeg", ".jpg")
    : null);
  if (!ext) return jsonError("Upload a photo (JPEG, PNG, WEBP or HEIC)");

  const filename = `${randomUUID()}${ext === ".jpeg" ? ".jpg" : ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  fs.writeFileSync(path.join(uploadsDir(), filename), buffer);
  recordUploadOwner(filename, auth.user.driver_id || auth.user.id, auth.user.role);
  return jsonOk({ url: `/api/uploads/${filename}`, filename }, 201);
}
