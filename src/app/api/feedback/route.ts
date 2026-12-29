import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { requireOffice, requireSession } from "@/lib/auth-guard";
import { createFeedback, feedbackCounts, listFeedback, recordUploadOwner } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { uploadsDir } from "@/lib/paths";
import { FEEDBACK_CATEGORIES } from "@/lib/types";

export const runtime = "nodejs";

const ALLOWED = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);

async function savePhoto(file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) throw new Error("Photo must be 8 MB or smaller");
  const type = file.type || "image/jpeg";
  const ext =
    ALLOWED.get(type) ??
    (file.name.match(/\.(jpe?g|png|webp|gif)$/i)
      ? path.extname(file.name).toLowerCase().replace(".jpeg", ".jpg")
      : null);
  if (!ext) throw new Error("Upload a JPEG or PNG photo");
  const filename = `${randomUUID()}${ext === ".jpeg" ? ".jpg" : ext}`;
  fs.writeFileSync(path.join(uploadsDir(), filename), Buffer.from(await file.arrayBuffer()));
  return `/api/uploads/${filename}`;
}

export async function GET() {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  return jsonOk({ feedback: listFeedback(), counts: feedbackCounts() });
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  const contentType = request.headers.get("content-type") || "";
  let category = "";
  let message = "";
  let page_path = "";
  let photo_path: string | null = null;

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      category = String(form.get("category") ?? "").trim();
      message = String(form.get("message") ?? "").trim();
      page_path = String(form.get("page_path") ?? "").trim();
      photo_path = String(form.get("photo_path") ?? "").trim() || null;
      const file = form.get("file") ?? form.get("photo");
      if (file instanceof File && file.size > 0) photo_path = await savePhoto(file);
    } else {
      const body = await request.json().catch(() => ({}));
      category = String(body.category ?? "").trim();
      message = String(body.message ?? "").trim();
      page_path = String(body.page_path ?? "").trim();
      photo_path = body.photo_path ? String(body.photo_path).trim() : null;
    }
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not save feedback");
  }

  if (!FEEDBACK_CATEGORIES.includes(category as (typeof FEEDBACK_CATEGORIES)[number])) {
    return jsonError("Choose a feedback category");
  }
  if (!message) return jsonError("Enter your feedback message");

  const feedback = createFeedback({
    user_id: auth.user.driver_id || auth.user.id,
    user_name: auth.user.name,
    user_role: auth.user.role,
    category,
    message,
    page_path: page_path || null,
    photo_path,
  });
  if (photo_path) {
    const filename = photo_path.replace(/^\/api\/uploads\//, "");
    recordUploadOwner(filename, auth.user.driver_id || auth.user.id, auth.user.role);
  }
  return jsonOk({ feedback }, 201);
}
