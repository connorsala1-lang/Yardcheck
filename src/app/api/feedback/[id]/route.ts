import { requireOffice } from "@/lib/auth-guard";
import { updateFeedback } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import type { FeedbackStatus } from "@/lib/types";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireOffice();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    status?: unknown;
    office_note?: unknown;
  };
  const status = body.status == null ? undefined : String(body.status);
  if (status && !["NEW", "REVIEWED", "DONE"].includes(status)) {
    return jsonError("Choose NEW, REVIEWED or DONE");
  }
  const feedback = updateFeedback(decodeURIComponent(id), {
    status: status as FeedbackStatus | undefined,
    office_note:
      body.office_note === undefined
        ? undefined
        : body.office_note
          ? String(body.office_note)
          : null,
  });
  if (!feedback) return jsonError("Feedback not found", 404);
  return jsonOk({ feedback });
}
