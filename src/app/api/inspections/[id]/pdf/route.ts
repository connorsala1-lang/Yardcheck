import { driverOwnsCheck, requireSession } from "@/lib/auth-guard";
import { buildInspectionPdf } from "@/lib/inspection-pdf";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const checkId = decodeURIComponent(id);
  if (auth.user.role === "driver" && !driverOwnsCheck(auth.user.driver_id || auth.user.id, checkId)) {
    return jsonError("Office access required", 403);
  }
  const pdf = await buildInspectionPdf(checkId);
  if (!pdf) return jsonError("Inspection not found", 404);

  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${pdf.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
