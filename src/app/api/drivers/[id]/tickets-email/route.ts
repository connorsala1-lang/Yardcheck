import { canAccessDriverRecord, requireSession } from "@/lib/auth-guard";
import { getDriver } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/http";
import { buildDriverTicketsPdf, ticketsEmailCopy } from "@/lib/tickets-pdf";

export const runtime = "nodejs";

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await context.params;
  const driverId = decodeURIComponent(id);
  if (!canAccessDriverRecord(auth.user, driverId)) {
    return jsonError("You can only send your own tickets", 403);
  }
  const driver = getDriver(driverId);
  if (!driver) return jsonError("Driver not found", 404);

  const body = (await request.json().catch(() => ({}))) as { to?: unknown };
  const to = String(body.to ?? "").trim();
  if (!isEmail(to)) return jsonError("Enter a valid recipient email address");

  const pdf = await buildDriverTicketsPdf(driverId);
  if (!pdf) return jsonError("Driver not found", 404);
  const copy = ticketsEmailCopy(driver);
  const pdfUrl = `/api/drivers/${encodeURIComponent(driverId)}/tickets-pdf`;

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
