import { buildInspectionPdf } from "@/lib/inspection-pdf";
import { jsonError } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const pdf = await buildInspectionPdf(decodeURIComponent(id));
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
