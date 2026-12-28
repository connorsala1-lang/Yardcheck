import { getCheck } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { buildInspectionPdf, inspectionEmailCopy } from "@/lib/inspection-pdf";

export const runtime = "nodejs";

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const checkId = decodeURIComponent(id);
  const check = getCheck(checkId);
  if (!check) return jsonError("Inspection not found", 404);

  const body = (await request.json().catch(() => ({}))) as { to?: unknown };
  const to = String(body.to ?? "").trim();
  if (!isEmail(to)) return jsonError("Enter a valid recipient email address");

  const pdf = await buildInspectionPdf(checkId);
  if (!pdf) return jsonError("Inspection not found", 404);
  const copy = inspectionEmailCopy(check);
  const pdfUrl = `/api/inspections/${encodeURIComponent(check.id)}/pdf`;

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return jsonOk({
      ok: true,
      mode: "device_share",
      pdfUrl,
      to,
      subject: copy.subject,
      body: copy.body,
    });
  }

  const from =
    process.env.RESEND_FROM_EMAIL?.trim() || "YardCheck <onboarding@resend.dev>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: copy.subject,
      text: copy.body,
      attachments: [
        {
          filename: pdf.filename,
          content: Buffer.from(pdf.bytes).toString("base64"),
        },
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    return jsonError(
      detail ? `Could not send email: ${detail}` : "Could not send email",
      502,
    );
  }

  return jsonOk({
    ok: true,
    mode: "resend",
    pdfUrl,
    to,
    subject: copy.subject,
    body: copy.body,
  });
}
