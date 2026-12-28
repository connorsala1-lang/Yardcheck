import { canAccessDriverRecord, requireSession } from "@/lib/auth-guard";
import { buildDriverTicketsPdf } from "@/lib/tickets-pdf";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const driverId = decodeURIComponent(id);
  if (!canAccessDriverRecord(auth.user, driverId)) {
    return jsonError("You can only view your own tickets", 403);
  }
  const pdf = await buildDriverTicketsPdf(driverId);
  if (!pdf) return jsonError("Driver not found", 404);
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new Response(Buffer.from(pdf.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${pdf.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
