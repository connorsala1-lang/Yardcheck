import fs from "fs";
import path from "path";
import { requireSession } from "@/lib/auth-guard";
import { driverCanAccessUpload } from "@/lib/db";
import { uploadsDir } from "@/lib/paths";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".heic": "image/heic",
  ".heif": "image/heif",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { filename } = await context.params;
  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) return jsonError("Invalid file", 400);
  if (
    auth.user.role === "driver" &&
    !driverCanAccessUpload(auth.user.driver_id || auth.user.id, filename)
  ) {
    return jsonError("Photo not found", 404);
  }
  const filePath = path.join(uploadsDir(), filename);
  if (!filePath.startsWith(uploadsDir()) || !fs.existsSync(filePath)) {
    return jsonError("Photo not found", 404);
  }
  const ext = path.extname(filename).toLowerCase();
  const data = fs.readFileSync(filePath);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "private, no-store",
    },
  });
}
